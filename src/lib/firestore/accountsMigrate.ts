import { getTransactions, type Transaction } from '@/lib/firestore/accounts';
import { createLedger, getLedgers } from '@/lib/firestore/ledgers';
import { createVoucher, getVouchers, type PaymentType } from '@/lib/firestore/vouchers';
import { numberToWords } from '@/lib/utils/numberToWords';

function toPaymentType(value: string): PaymentType {
  const v = (value || '').toUpperCase();
  if (v === 'ONLINE' || v === 'CASH' || v === 'CHEQUE' || v === 'NEFT' || v === 'UPI') {
    return v;
  }
  return 'ONLINE';
}

function transactionToVoucher(t: Transaction) {
  const net = Number(t.debit) || 0;
  const credit = Number(t.credit) || 0;
  const total = net + credit || Math.abs(Number(t.balance) || 0);
  return {
    date: t.date || new Date().toISOString().slice(0, 10),
    ledgerFromName: (t.name || '').trim() || 'Unknown',
    ledgerToName: (t.ledger || '').trim() || 'General',
    netAmount: net,
    taxAmount: credit > 0 && net === 0 ? credit : 0,
    totalAmount: total,
    totalAmountInWords: t.amountInWords || numberToWords(total),
    paymentType: toPaymentType(t.transactionType),
    notes: t.notes || '',
  };
}

/**
 * One-time import from the legacy `accounts` collection (old transaction UI)
 * into `vouchers` + `ledgers` so existing data appears after the UI split.
 */
export async function migrateLegacyAccountsIfNeeded(): Promise<void> {
  const [vouchers, ledgers, legacy] = await Promise.all([
    getVouchers(),
    getLedgers(),
    getTransactions().catch(() => [] as Transaction[]),
  ]);

  if (legacy.length === 0) return;

  if (vouchers.length === 0) {
    await Promise.all(legacy.map((t) => createVoucher(transactionToVoucher(t)).catch(() => null)));
  }

  if (ledgers.length === 0) {
    const names = new Set<string>();
    for (const t of legacy) {
      if (t.name?.trim()) names.add(t.name.trim());
      if (t.ledger?.trim()) names.add(t.ledger.trim());
    }
    await Promise.all(
      [...names].map((name) =>
        createLedger({
          name,
          email: '',
          mobile: '',
          openingBalance: 0,
          type: '',
        }).catch(() => null),
      ),
    );
  }
}
