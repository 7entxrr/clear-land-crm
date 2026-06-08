'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  getVouchers,
  createVoucher,
  updateVoucher,
  deleteVoucher,
  type Voucher,
  type PaymentType,
} from '@/lib/firestore/vouchers';
import { getLedgers } from '@/lib/firestore/ledgers';
import { numberToWords } from '@/lib/utils/numberToWords';
import { migrateLegacyAccountsIfNeeded } from '@/lib/firestore/accountsMigrate';
import { toast } from 'sonner';

const PAYMENT_TYPES: PaymentType[] = ['ONLINE', 'CASH', 'CHEQUE', 'NEFT', 'UPI'];

const EMPTY_FORM = {
  date: '',
  ledgerFromName: '',
  ledgerToName: '',
  netAmount: 0,
  taxAmount: 0,
  paymentType: 'ONLINE' as PaymentType,
  notes: '',
};

const formatAmount = (n: number) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

export default function VouchersTable() {
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [ledgerNames, setLedgerNames] = useState<string[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(50);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = async () => {
    try {
      await migrateLegacyAccountsIfNeeded();
      const [v, ledgers] = await Promise.all([
        getVouchers(),
        getLedgers().catch(() => []),
      ]);
      setVouchers(v);
      setLedgerNames(ledgers.map((l) => l.name).sort((a, b) => a.localeCompare(b)));
      setFetchError('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load vouchers';
      setFetchError(msg);
      toast.error(msg);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return vouchers;
    return vouchers.filter((v) =>
      [
        v.ledgerFromName,
        v.ledgerToName,
        v.paymentType,
        v.date,
        v.totalAmountInWords,
      ].some((field) => (field || '').toLowerCase().includes(q)),
    );
  }, [vouchers, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const startIndex = (currentPage - 1) * rowsPerPage;
  const current = filtered.slice(startIndex, startIndex + rowsPerPage);

  const pageNumbers = useMemo(() => {
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    let start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, start + maxVisible - 1);
    start = Math.max(1, end - maxVisible + 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [currentPage, totalPages]);

  const totalAmount = form.netAmount + form.taxAmount;

  const runSearch = () => {
    setSearchTerm(searchInput);
    setCurrentPage(1);
  };

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, date: new Date().toISOString().slice(0, 10) });
    setShowModal(true);
  };

  const openEdit = (v: Voucher) => {
    setEditingId(v.id);
    setForm({
      date: v.date,
      ledgerFromName: v.ledgerFromName,
      ledgerToName: v.ledgerToName,
      netAmount: v.netAmount,
      taxAmount: v.taxAmount,
      paymentType: v.paymentType,
      notes: v.notes ?? '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.ledgerFromName.trim() || !form.ledgerToName.trim() || !form.date) return;
    setSaving(true);
    try {
      const net = Number(form.netAmount) || 0;
      const tax = Number(form.taxAmount) || 0;
      const total = net + tax;
      const payload = {
        date: form.date,
        ledgerFromName: form.ledgerFromName.trim(),
        ledgerToName: form.ledgerToName.trim(),
        netAmount: net,
        taxAmount: tax,
        totalAmount: total,
        totalAmountInWords: numberToWords(total),
        paymentType: form.paymentType,
        notes: form.notes.trim(),
      };
      if (editingId) {
        await updateVoucher(editingId, payload);
      } else {
        await createVoucher(payload);
      }
      await load();
      setShowModal(false);
      toast.success(editingId ? 'Voucher updated' : 'Voucher added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save voucher');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteVoucher(id);
      setDeleteId(null);
      await load();
      toast.success('Voucher deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete voucher');
    }
  };

  const paymentColor = (t: string) => {
    const m: Record<string, string> = {
      ONLINE: 'bg-blue-100 text-blue-700',
      CASH: 'bg-green-100 text-green-700',
      CHEQUE: 'bg-purple-100 text-purple-700',
      NEFT: 'bg-teal-100 text-teal-700',
      UPI: 'bg-orange-100 text-orange-700',
    };
    return m[t] ?? 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 rounded-t-none">
      {fetchError && (
        <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {fetchError}
        </div>
      )}

      <div className="px-4 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-800">Voucher ({vouchers.length})</h2>
        <button
          type="button"
          onClick={openAdd}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md text-sm font-medium"
        >
          + Add Voucher
        </button>
      </div>

      <div className="px-4 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            Previous
          </button>
          {pageNumbers.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setCurrentPage(n)}
              className={`min-w-[2rem] px-3 py-1.5 rounded text-sm ${
                currentPage === n
                  ? 'bg-blue-600 text-white'
                  : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1.5 border border-gray-300 rounded text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
          >
            Next
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center">
            <input
              type="text"
              placeholder="Search Vouchers"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
              className="border border-gray-300 rounded-l-md px-3 py-2 text-sm w-48 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={runSearch}
              className="px-3 py-2 bg-blue-600 text-white rounded-r-md hover:bg-blue-700"
              title="Search"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </div>
          <select
            value={rowsPerPage}
            onChange={(e) => {
              setRowsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="border border-gray-300 rounded-md px-2 py-2 text-sm bg-white"
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[1100px]">
          <thead>
            <tr className="text-left text-xs font-semibold text-gray-600 uppercase tracking-wide border-b border-gray-200 bg-gray-50">
              <th className="px-3 py-3 w-14">SR.NO</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3">Ledger From Name</th>
              <th className="px-3 py-3">Ledger To Name</th>
              <th className="px-3 py-3 text-right">Net Amount</th>
              <th className="px-3 py-3 text-right">Tax Amount</th>
              <th className="px-3 py-3 text-right">Total Amount</th>
              <th className="px-3 py-3 min-w-[200px]">Total Amount In Words</th>
              <th className="px-3 py-3">Payment Type</th>
              <th className="px-3 py-3 w-20">Action</th>
            </tr>
          </thead>
          <tbody>
            {current.map((v, idx) => (
              <tr key={v.id} className="border-b border-gray-100 hover:bg-blue-50/40">
                <td className="px-3 py-2.5 text-gray-500">{startIndex + idx + 1}</td>
                <td className="px-3 py-2.5 text-gray-700 whitespace-nowrap">{formatDateDisplay(v.date)}</td>
                <td className="px-3 py-2.5 text-gray-800">{v.ledgerFromName}</td>
                <td className="px-3 py-2.5 text-gray-800">{v.ledgerToName}</td>
                <td className="px-3 py-2.5 text-right text-gray-800">{formatAmount(v.netAmount)}</td>
                <td className="px-3 py-2.5 text-right text-gray-800">{formatAmount(v.taxAmount)}</td>
                <td className="px-3 py-2.5 text-right font-medium text-gray-900">{formatAmount(v.totalAmount)}</td>
                <td className="px-3 py-2.5 text-xs text-gray-600 max-w-xs truncate" title={v.totalAmountInWords}>
                  {v.totalAmountInWords}
                </td>
                <td className="px-3 py-2.5">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${paymentColor(v.paymentType)}`}>
                    {v.paymentType}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="p-1.5 rounded bg-blue-600 text-white hover:bg-blue-700"
                      title="Edit"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12H9" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteId(v.id)}
                      className="p-1.5 rounded hover:bg-red-50"
                      title="Delete"
                    >
                      <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {current.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-12 text-center text-gray-400">
                  {vouchers.length === 0
                    ? 'No vouchers yet. Click "+ Add Voucher" to create your first entry.'
                    : 'No vouchers match your search.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              {editingId ? 'Edit Voucher' : 'Add Voucher'}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Date *</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Payment Type</label>
                <select
                  value={form.paymentType}
                  onChange={(e) => setForm((f) => ({ ...f, paymentType: e.target.value as PaymentType }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {PAYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Ledger From Name *</label>
                {ledgerNames.length > 0 ? (
                  <select
                    value={form.ledgerFromName}
                    onChange={(e) => setForm((f) => ({ ...f, ledgerFromName: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select ledger</option>
                    {ledgerNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.ledgerFromName}
                    onChange={(e) => setForm((f) => ({ ...f, ledgerFromName: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Party / ledger name"
                  />
                )}
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Ledger To Name *</label>
                {ledgerNames.length > 0 ? (
                  <select
                    value={form.ledgerToName}
                    onChange={(e) => setForm((f) => ({ ...f, ledgerToName: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select ledger</option>
                    {ledgerNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.ledgerToName}
                    onChange={(e) => setForm((f) => ({ ...f, ledgerToName: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Target ledger"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Net Amount (₹)</label>
                <input
                  type="number"
                  value={form.netAmount}
                  onChange={(e) => setForm((f) => ({ ...f, netAmount: Number(e.target.value) }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min={0}
                  step="0.01"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Tax Amount (₹)</label>
                <input
                  type="number"
                  value={form.taxAmount}
                  onChange={(e) => setForm((f) => ({ ...f, taxAmount: Number(e.target.value) }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  min={0}
                  step="0.01"
                />
              </div>
              <div className="col-span-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span className="text-gray-500">Total: </span>
                <span className="font-semibold text-gray-900">₹{formatAmount(totalAmount)}</span>
                <p className="text-xs text-gray-500 mt-1 truncate">{numberToWords(totalAmount)}</p>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Optional"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={
                  saving ||
                  !form.date ||
                  !form.ledgerFromName.trim() ||
                  !form.ledgerToName.trim()
                }
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving…' : editingId ? 'Update' : 'Add Voucher'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Delete Voucher?</h3>
            <p className="text-sm text-gray-500 mb-6">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteId(null)}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteId)}
                className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
