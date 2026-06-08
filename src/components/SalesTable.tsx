'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { IoCash, IoSearch, IoOpenOutline, IoArrowUndo } from 'react-icons/io5';
import {
  getBookings,
  updateBooking,
  type Booking,
} from '@/lib/firestore/bookings';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { writeActivityLogSafe, resolveExecutive } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';

function parseAmountValue(value: string | number | undefined | null): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const num = Number(String(value).replace(/[^0-9.]/g, ''));
  return Number.isFinite(num) ? num : 0;
}

const formatINR = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const formatDate = (ts: Booking['bookingDate']) => {
  if (!ts) return '—';
  return ts
    .toDate()
    .toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const SalesTable = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [revertId, setRevertId] = useState<string | null>(null);
  const [reverting, setReverting] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [b, t] = await Promise.all([
        getBookings(),
        getTasks().catch(() => [] as Task[]),
      ]);
      setBookings(b);
      setTasks(t);
      setFetchError('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load sales';
      setFetchError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  /** Most recent task per lead, used to backfill area / amount for the row. */
  const taskByLeadId = useMemo(() => {
    const sorted = [...tasks].sort((a, b) => {
      const at = a.createdAt?.toMillis?.() ?? 0;
      const bt = b.createdAt?.toMillis?.() ?? 0;
      return bt - at;
    });
    const map = new Map<string, Task>();
    for (const t of sorted) {
      const leadId = t.relatedLeadId;
      if (!leadId) continue;
      if (!map.has(leadId)) map.set(leadId, t);
    }
    return map;
  }, [tasks]);

  /** Search timer */
  useEffect(() => {
    const id = setTimeout(() => {
      setSearchTerm(searchInput.trim().toLowerCase());
      setCurrentPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [searchInput]);

  const completed = useMemo(
    () => bookings.filter((b) => b.status === 'Completed'),
    [bookings],
  );

  const filtered = useMemo(() => {
    if (!searchTerm) return completed;
    return completed.filter((b) =>
      [b.clientName, b.clientPhone, b.propertyTitle, b.agentName ?? '', b.source ?? '']
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(searchTerm)),
    );
  }, [completed, searchTerm]);

  const totals = useMemo(() => {
    let booking = 0;
    let sale = 0;
    for (const b of filtered) {
      const leadTask = b.leadId ? taskByLeadId.get(b.leadId) : undefined;
      const bookingAmt =
        b.bookingAmount && b.bookingAmount > 0
          ? b.bookingAmount
          : parseAmountValue(leadTask?.plotPrice);
      booking += bookingAmt;
      sale += b.amount || 0;
    }
    return {
      bookingTotal: booking,
      saleTotal: sale,
      pending: Math.max(sale - booking, 0),
      count: filtered.length,
    };
  }, [filtered, taskByLeadId]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const startIndex = (currentPage - 1) * rowsPerPage;
  const current = filtered.slice(startIndex, startIndex + rowsPerPage);

  const handleRevert = async (id: string) => {
    const booking = bookings.find((b) => b.id === id);
    if (!booking) return;
    setReverting(true);
    try {
      await updateBooking(id, { status: 'Book Site Visit' });
      await writeActivityLogSafe({
        logsType: 'Property Stage Changed',
        details: `Sale reverted to Booked: ${booking.clientName} — ${booking.propertyTitle}`,
        executive: resolveExecutive(user, booking.agentName),
        project: booking.propertyTitle,
        source: booking.clientName,
        stage: 'Book Site Visit',
        entityType: 'Property',
        remark: booking.clientPhone,
      }).catch(() => null);
      toast.success('Booking moved back to Bookings.');
      setRevertId(null);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to revert sale';
      toast.error(msg);
    } finally {
      setReverting(false);
    }
  };

  return (
    <div className="bg-white rounded-b-lg shadow-sm border border-gray-100 border-t-0">
      {fetchError && (
        <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {fetchError}
        </div>
      )}

      {/* Summary */}
      <div className="p-4 border-b border-gray-200 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <SummaryTile label="Completed Sales" value={totals.count.toString()} />
        <SummaryTile label="Booking Amount Collected" value={formatINR(totals.bookingTotal)} />
        <SummaryTile label="Total Sale Value" value={formatINR(totals.saleTotal)} accent />
        <SummaryTile label="Balance to Receive" value={formatINR(totals.pending)} />
      </div>

      <div className="p-4 border-b border-gray-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <IoCash className="w-6 h-6 text-blue-600" />
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Completed Sales</h2>
            <p className="text-xs text-gray-500">
              {filtered.length} of {completed.length} sales
            </p>
          </div>
        </div>
        <div className="relative">
          <input
            type="text"
            placeholder="Search client, property, agent, source..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-80"
          />
          <IoSearch className="w-5 h-5 text-gray-400 absolute left-3 top-2.5" />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-sm text-gray-500 border-b border-gray-200 bg-gray-50">
              <th className="p-3 font-medium">#</th>
              <th className="p-3 font-medium">Client</th>
              <th className="p-3 font-medium">Phone</th>
              <th className="p-3 font-medium">Property</th>
              <th className="p-3 font-medium">Area</th>
              <th className="p-3 font-medium text-right">Booking Amt</th>
              <th className="p-3 font-medium text-right">Sale Amt</th>
              <th className="p-3 font-medium text-right">Balance</th>
              <th className="p-3 font-medium">Booking Date</th>
              <th className="p-3 font-medium">Agent</th>
              <th className="p-3 font-medium">Source</th>
              <th className="p-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {current.map((b, idx) => {
              const leadTask = b.leadId ? taskByLeadId.get(b.leadId) : undefined;
              const areaValue = leadTask?.plotArea?.trim() || '';
              const bookingAmt =
                b.bookingAmount && b.bookingAmount > 0
                  ? b.bookingAmount
                  : parseAmountValue(leadTask?.plotPrice);
              const saleAmt = b.amount || 0;
              const balance = Math.max(saleAmt - bookingAmt, 0);
              return (
                <tr key={b.id} className="border-b border-gray-100 text-sm hover:bg-blue-50/60 transition-colors">
                  <td className="p-3 text-gray-600">{startIndex + idx + 1}</td>
                  <td className="p-3 font-medium text-gray-900">{b.clientName}</td>
                  <td className="p-3 text-gray-700 font-mono text-xs">{b.clientPhone || '—'}</td>
                  <td className="p-3 text-gray-700">{b.propertyTitle || '—'}</td>
                  <td className="p-3 text-gray-700">
                    {areaValue ? (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-medium">
                        {areaValue}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="p-3 text-right font-medium text-gray-800">
                    {bookingAmt > 0 ? formatINR(bookingAmt) : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="p-3 text-right font-semibold text-emerald-700">
                    {saleAmt > 0 ? formatINR(saleAmt) : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="p-3 text-right text-gray-700">
                    {balance > 0 ? formatINR(balance) : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="p-3 text-gray-700">{formatDate(b.bookingDate)}</td>
                  <td className="p-3 text-gray-700">{b.agentName ?? '—'}</td>
                  <td className="p-3 text-gray-700">{b.source || '—'}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      {b.leadId ? (
                        <Link
                          href={`/leads`}
                          className="p-1 hover:bg-gray-100 rounded"
                          title="Open related lead"
                        >
                          <IoOpenOutline className="w-4 h-4 text-gray-500" />
                        </Link>
                      ) : null}
                      <button
                        onClick={() => setRevertId(b.id)}
                        className="p-1 hover:bg-amber-50 rounded"
                        title="Revert to Booked"
                      >
                        <IoArrowUndo className="w-4 h-4 text-amber-500" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {current.length === 0 && (
              <tr>
                <td colSpan={12} className="p-8 text-center text-sm text-gray-400">
                  {loading
                    ? 'Loading…'
                    : completed.length === 0
                      ? 'No completed sales yet. Mark a booking as Completed to see it here.'
                      : 'No sales match the search.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="p-4 border-t border-gray-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">Show</span>
          <select
            value={rowsPerPage}
            onChange={(e) => {
              setRowsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="border border-gray-300 rounded px-2 py-1 text-sm"
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <span className="text-sm text-gray-600">entries</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Previous
          </button>
          {[...Array(Math.min(totalPages, 5))].map((_, i) => (
            <button
              key={i + 1}
              onClick={() => setCurrentPage(i + 1)}
              className={`px-3 py-1 rounded text-sm ${
                currentPage === i + 1
                  ? 'bg-blue-600 text-white'
                  : 'border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {i + 1}
            </button>
          ))}
          <button
            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>

      {revertId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Revert sale?</h3>
            <p className="text-sm text-gray-500 mb-6">
              This will move the booking back to <strong>Booked</strong> and remove it from
              the Sales list.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setRevertId(null)}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
                disabled={reverting}
              >
                Cancel
              </button>
              <button
                onClick={() => handleRevert(revertId)}
                disabled={reverting}
                className="px-4 py-2 text-sm bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
              >
                {reverting ? 'Reverting…' : 'Revert'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const SummaryTile = ({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) => (
  <div
    className={`rounded-lg border p-3 ${
      accent ? 'border-emerald-200 bg-emerald-50' : 'border-gray-100 bg-gray-50'
    }`}
  >
    <p className="text-xs text-gray-500">{label}</p>
    <p
      className={`mt-1 text-base sm:text-lg font-semibold truncate ${
        accent ? 'text-emerald-700' : 'text-gray-800'
      }`}
      title={value}
    >
      {value}
    </p>
  </div>
);

export default SalesTable;
