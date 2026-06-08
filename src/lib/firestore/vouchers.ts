import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type PaymentType = 'ONLINE' | 'CASH' | 'CHEQUE' | 'NEFT' | 'UPI';

export interface Voucher {
  id: string;
  date: string;
  ledgerFromName: string;
  ledgerToName: string;
  netAmount: number;
  taxAmount: number;
  totalAmount: number;
  totalAmountInWords: string;
  paymentType: PaymentType;
  notes?: string;
  createdAt: Timestamp | null;
}

const vouchersRef = collection(db, 'vouchers');

export async function getVouchers(): Promise<Voucher[]> {
  const snap = await getDocs(vouchersRef);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as Voucher))
    .sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      if (tb !== ta) return tb - ta;
      return (b.date || '').localeCompare(a.date || '');
    });
}

export async function getVoucher(id: string): Promise<Voucher | null> {
  const snap = await getDoc(doc(db, 'vouchers', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Voucher;
}

export async function createVoucher(data: Omit<Voucher, 'id' | 'createdAt'>) {
  return addDoc(vouchersRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateVoucher(id: string, data: Partial<Omit<Voucher, 'id'>>) {
  await updateDoc(doc(db, 'vouchers', id), data);
}

export async function deleteVoucher(id: string) {
  await deleteDoc(doc(db, 'vouchers', id));
}
