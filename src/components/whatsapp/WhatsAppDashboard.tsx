'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Timestamp } from 'firebase/firestore';
import {
  IoCheckmarkDone,
  IoCheckmarkDoneOutline,
  IoEyeOutline,
  IoArrowUndoOutline,
  IoSend,
  IoCloseCircleOutline,
  IoRefresh,
  IoTimeOutline,
  IoCheckmarkOutline,
  IoSearchOutline,
  IoEyeSharp,
  IoStatsChartOutline,
  IoTrashOutline,
  IoCalendarOutline,
  IoAddCircle,
  IoCardOutline,
  IoInformationCircleOutline,
} from 'react-icons/io5';
import PercentRing from './PercentRing';
import {
  getBroadcasts,
  createBroadcast,
  deleteBroadcast,
  type WhatsAppBroadcast,
  type BroadcastStatus,
} from '@/lib/firestore/whatsappBroadcasts';
import { useAuth } from '@/context/AuthContext';

type PeriodKey = 'today' | 'last7' | 'last30' | 'thisMonth' | 'custom';

const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'last7', label: 'Last 7 days' },
  { key: 'last30', label: 'Last 30 days' },
  { key: 'thisMonth', label: 'This month' },
  { key: 'custom', label: 'Custom' },
];

const toInput = (d: Date) => d.toISOString().slice(0, 10);

function rangeFromPeriod(period: PeriodKey): { from: string; to: string } {
  const now = new Date();
  const to = toInput(now);
  if (period === 'today') return { from: to, to };
  if (period === 'last7') {
    const d = new Date(now);
    d.setDate(d.getDate() - 6);
    return { from: toInput(d), to };
  }
  if (period === 'last30') {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    return { from: toInput(d), to };
  }
  if (period === 'thisMonth') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toInput(start), to };
  }
  return { from: '', to: '' };
}

function formatScheduled(ts: WhatsAppBroadcast['scheduledAt']) {
  if (!ts) return '—';
  const d = ts.toDate();
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function statusPillStyle(status: BroadcastStatus) {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-200';
    case 'Sending':
      return 'bg-blue-50 text-blue-700 border border-blue-200';
    case 'Processing':
      return 'bg-violet-50 text-violet-700 border border-violet-200';
    case 'Queued':
      return 'bg-amber-50 text-amber-700 border border-amber-200';
    case 'Failed':
      return 'bg-rose-50 text-rose-700 border border-rose-200';
    case 'Draft':
    default:
      return 'bg-gray-100 text-gray-700 border border-gray-200';
  }
}

interface OverviewCardProps {
  label: string;
  value: number;
  icon: React.ReactNode;
  tone: string;
  ringTone: string;
}

function OverviewCard({ label, value, icon, tone, ringTone }: OverviewCardProps) {
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-2xl font-bold text-gray-900 tabular-nums leading-none">
            {value.toLocaleString('en-IN')}
          </p>
          <p className="text-xs font-medium text-gray-500 mt-2">{label}</p>
        </div>
        <span
          className={`w-7 h-7 rounded-full flex items-center justify-center ${tone} ring-2 ${ringTone}`}
        >
          {icon}
        </span>
      </div>
    </div>
  );
}

interface ComposerState {
  name: string;
  audience: string;
  message: string;
  recipients: number;
  scheduledAt: string;
  status: BroadcastStatus;
}

const EMPTY_COMPOSER: ComposerState = {
  name: '',
  audience: 'Leads',
  message: '',
  recipients: 0,
  scheduledAt: '',
  status: 'Queued',
};

export default function WhatsAppDashboard() {
  const { user } = useAuth();
  const [broadcasts, setBroadcasts] = useState<WhatsAppBroadcast[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [period, setPeriod] = useState<PeriodKey>('last7');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'name' | 'recipients'>('updated');

  const [showComposer, setShowComposer] = useState(false);
  const [composer, setComposer] = useState<ComposerState>({ ...EMPTY_COMPOSER });
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WhatsAppBroadcast | null>(null);

  // Initial date range matches the chosen period (default last 7 days).
  useEffect(() => {
    const { from, to } = rangeFromPeriod('last7');
    setFromDate(from);
    setToDate(to);
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const rows = await getBroadcasts();
      setBroadcasts(rows);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load broadcasts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  /** Filter broadcasts by current date range (scheduled or created). */
  const inRange = useMemo(() => {
    if (!fromDate && !toDate) return broadcasts;
    const fromTs = fromDate ? new Date(fromDate + 'T00:00:00').getTime() : 0;
    const toTs = toDate
      ? new Date(toDate + 'T23:59:59').getTime()
      : Number.POSITIVE_INFINITY;
    return broadcasts.filter((b) => {
      const ts =
        b.scheduledAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0;
      return ts >= fromTs && ts <= toTs;
    });
  }, [broadcasts, fromDate, toDate]);

  /** Header overview tallies for the selected range. */
  const overview = useMemo(() => {
    const sum = (key: keyof WhatsAppBroadcast) =>
      inRange.reduce((acc, b) => acc + ((b[key] as number) || 0), 0);
    return {
      sent: sum('sent'),
      delivered: sum('delivered'),
      read: sum('read'),
      replied: sum('replied'),
      sending: sum('sending'),
      failed: sum('failed'),
      processing: sum('processing'),
      queued: sum('queued'),
    };
  }, [inRange]);

  /** Filter + sort the broadcast list. */
  const visibleBroadcasts = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = inRange.filter((b) =>
      !q
        ? true
        : [b.name, b.audience ?? '', b.status, b.message ?? '']
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(q)),
    );
    list = [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'recipients') return b.recipients - a.recipients;
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return list;
  }, [inRange, search, sortBy]);

  const applyPeriod = (key: PeriodKey) => {
    setPeriod(key);
    if (key !== 'custom') {
      const r = rangeFromPeriod(key);
      setFromDate(r.from);
      setToDate(r.to);
    }
  };

  const openNewBroadcast = () => {
    setComposer({ ...EMPTY_COMPOSER });
    setShowComposer(true);
  };

  const handleSaveBroadcast = async () => {
    if (!composer.name.trim()) {
      toast.error('Give the broadcast a name.');
      return;
    }
    setSaving(true);
    try {
      const recipients = Math.max(0, Math.floor(composer.recipients || 0));
      const scheduledAt = composer.scheduledAt
        ? Timestamp.fromDate(new Date(composer.scheduledAt))
        : Timestamp.now();
      await createBroadcast({
        name: composer.name.trim(),
        audience: composer.audience,
        message: composer.message.trim(),
        scheduledAt,
        status: composer.status,
        recipients,
        sent: 0,
        delivered: 0,
        read: 0,
        replied: 0,
        sending: composer.status === 'Sending' ? recipients : 0,
        failed: 0,
        processing: composer.status === 'Processing' ? recipients : 0,
        queued: composer.status === 'Queued' ? recipients : 0,
        createdBy: user?.email || user?.displayName || 'Admin',
      });
      toast.success('Broadcast scheduled.');
      setShowComposer(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save broadcast');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (b: WhatsAppBroadcast) => {
    setDeletingId(b.id);
    try {
      await deleteBroadcast(b.id);
      toast.success('Broadcast deleted.');
      setConfirmDelete(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Date range filter */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-800 mb-3">Date range filter</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl">
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-gray-500 mb-1">
              Date picker from
            </label>
            <div className="relative">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPeriod('custom');
                }}
                className="w-full border border-gray-200 rounded-lg pl-3 pr-9 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <IoCalendarOutline className="w-4 h-4 text-gray-400 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-gray-500 mb-1">
              Date picker to
            </label>
            <div className="relative">
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPeriod('custom');
                }}
                className="w-full border border-gray-200 rounded-lg pl-3 pr-9 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <IoCalendarOutline className="w-4 h-4 text-gray-400 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-gray-500 mb-1">
              Period
            </label>
            <select
              value={period}
              onChange={(e) => applyPeriod(e.target.value as PeriodKey)}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {PERIOD_OPTIONS.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Overview */}
      <section>
        <h2 className="text-sm font-semibold text-gray-800 mb-3">Overview</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
          <OverviewCard
            label="Sent"
            value={overview.sent}
            icon={<IoCheckmarkOutline className="w-3.5 h-3.5" />}
            tone="bg-emerald-500 text-white"
            ringTone="ring-emerald-100"
          />
          <OverviewCard
            label="Delivered"
            value={overview.delivered}
            icon={<IoCheckmarkDone className="w-3.5 h-3.5" />}
            tone="bg-emerald-500 text-white"
            ringTone="ring-emerald-100"
          />
          <OverviewCard
            label="Read"
            value={overview.read}
            icon={<IoEyeOutline className="w-3.5 h-3.5" />}
            tone="bg-blue-500 text-white"
            ringTone="ring-blue-100"
          />
          <OverviewCard
            label="Replied"
            value={overview.replied}
            icon={<IoArrowUndoOutline className="w-3.5 h-3.5" />}
            tone="bg-violet-500 text-white"
            ringTone="ring-violet-100"
          />
          <OverviewCard
            label="Sending"
            value={overview.sending}
            icon={<IoSend className="w-3.5 h-3.5" />}
            tone="bg-cyan-500 text-white"
            ringTone="ring-cyan-100"
          />
          <OverviewCard
            label="Failed"
            value={overview.failed}
            icon={<IoCloseCircleOutline className="w-3.5 h-3.5" />}
            tone="bg-rose-500 text-white"
            ringTone="ring-rose-100"
          />
          <OverviewCard
            label="Processing"
            value={overview.processing}
            icon={<IoRefresh className="w-3.5 h-3.5" />}
            tone="bg-amber-500 text-white"
            ringTone="ring-amber-100"
          />
          <OverviewCard
            label="Queued"
            value={overview.queued}
            icon={<IoTimeOutline className="w-3.5 h-3.5" />}
            tone="bg-slate-500 text-white"
            ringTone="ring-slate-100"
          />
        </div>
      </section>

      {/* Credits + limits */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 text-sm text-gray-600">
            <IoCardOutline className="w-4 h-4" />
            <span>Message Credits</span>
            <span className="text-gray-900 font-semibold">: $0.50</span>
          </div>
          <button className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 shadow-sm">
            Buy Credits
          </button>
          <a className="text-xs text-blue-600 hover:underline" href="#">
            Click here to know more about template message fees
          </a>
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm text-gray-600">
            Messaging limit
            <span className="text-gray-900 font-semibold">: 1000 Customers/24 Hours</span>
            <IoInformationCircleOutline className="w-4 h-4 text-gray-400" />
          </span>
          <button
            onClick={openNewBroadcast}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 shadow-sm"
          >
            <IoAddCircle className="w-4 h-4" /> New Broadcast
          </button>
        </div>
      </section>

      {/* Broadcast list */}
      <section className="rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-100 bg-gray-50/40">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold text-gray-800">Broadcast list</h3>
            <div className="flex items-center gap-2 text-xs text-gray-500">
              Sorted by:
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="border border-gray-200 rounded-lg px-2 py-1 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="updated">Last updated</option>
                <option value="name">Name</option>
                <option value="recipients">Recipients</option>
              </select>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 w-64"
              />
              <IoSearchOutline className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            </div>
            <button
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              title="Refresh"
              onClick={() => load()}
            >
              <IoRefresh className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="m-4 px-4 py-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-gray-500 bg-gray-50">
                <th className="px-4 py-3 font-semibold">Broadcast Name</th>
                <th className="px-4 py-3 font-semibold">Scheduled</th>
                <th className="px-4 py-3 font-semibold">Successful</th>
                <th className="px-4 py-3 font-semibold">Read</th>
                <th className="px-4 py-3 font-semibold">Replied</th>
                <th className="px-4 py-3 font-semibold">Recipients</th>
                <th className="px-4 py-3 font-semibold">Failed</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-gray-400">
                    Loading broadcasts…
                  </td>
                </tr>
              ) : visibleBroadcasts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-gray-400">
                    No broadcasts in this date range.
                  </td>
                </tr>
              ) : (
                visibleBroadcasts.map((b) => {
                  const ratio = (n: number) =>
                    b.recipients > 0 ? (n / b.recipients) * 100 : 0;
                  const successful = ratio(b.delivered + b.read + b.replied);
                  const readPct = ratio(b.read);
                  const repliedPct = ratio(b.replied);
                  return (
                    <tr
                      key={b.id}
                      className="border-t border-gray-100 hover:bg-gray-50/60 transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-gray-900 max-w-[220px] truncate" title={b.name}>
                        {b.name}
                      </td>
                      <td className="px-4 py-3 text-gray-700 whitespace-nowrap">
                        {formatScheduled(b.scheduledAt)}
                      </td>
                      <td className="px-4 py-3">
                        <PercentRing
                          value={successful}
                          colorClass={successful >= 80 ? 'text-emerald-500' : successful >= 40 ? 'text-amber-500' : 'text-rose-400'}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <PercentRing value={readPct} colorClass="text-amber-500" />
                      </td>
                      <td className="px-4 py-3">
                        <PercentRing value={repliedPct} colorClass="text-emerald-500" />
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {b.recipients} Contact{b.recipients === 1 ? '' : 's'}
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {b.failed} Contact{b.failed === 1 ? '' : 's'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${statusPillStyle(
                            b.status,
                          )}`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            className="p-1.5 rounded text-blue-600 hover:bg-blue-50"
                            title="View report"
                          >
                            <IoStatsChartOutline className="w-4 h-4" />
                          </button>
                          <button
                            className="p-1.5 rounded text-gray-500 hover:bg-gray-100"
                            title="Preview"
                          >
                            <IoEyeSharp className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setConfirmDelete(b)}
                            disabled={deletingId === b.id}
                            className="p-1.5 rounded text-rose-500 hover:bg-rose-50 disabled:opacity-50"
                            title="Delete"
                          >
                            <IoTrashOutline className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* New Broadcast modal */}
      {showComposer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">New Broadcast</h3>
              <button
                onClick={() => setShowComposer(false)}
                className="p-1 rounded text-gray-500 hover:bg-gray-100"
                aria-label="Close"
              >
                <IoCloseCircleOutline className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Broadcast name *
                </label>
                <input
                  type="text"
                  value={composer.name}
                  onChange={(e) => setComposer((c) => ({ ...c, name: e.target.value }))}
                  placeholder="e.g. Diwali greetings"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Audience</label>
                <select
                  value={composer.audience}
                  onChange={(e) => setComposer((c) => ({ ...c, audience: e.target.value }))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {['Leads', 'Customers', 'Channel Partners', 'Employees', 'Custom'].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Recipients</label>
                <input
                  type="number"
                  min={0}
                  value={composer.recipients}
                  onChange={(e) =>
                    setComposer((c) => ({ ...c, recipients: Number(e.target.value) }))
                  }
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Schedule at</label>
                <input
                  type="datetime-local"
                  value={composer.scheduledAt}
                  onChange={(e) =>
                    setComposer((c) => ({ ...c, scheduledAt: e.target.value }))
                  }
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                <select
                  value={composer.status}
                  onChange={(e) =>
                    setComposer((c) => ({
                      ...c,
                      status: e.target.value as BroadcastStatus,
                    }))
                  }
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {(
                    ['Draft', 'Queued', 'Processing', 'Sending', 'Completed', 'Failed'] as BroadcastStatus[]
                  ).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Message</label>
                <textarea
                  rows={4}
                  value={composer.message}
                  onChange={(e) => setComposer((c) => ({ ...c, message: e.target.value }))}
                  placeholder="Type the WhatsApp message template"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
            <div className="px-5 py-4 border-t border-gray-100 flex justify-end gap-2 bg-gray-50/40">
              <button
                onClick={() => setShowComposer(false)}
                disabled={saving}
                className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveBroadcast}
                disabled={saving || !composer.name.trim()}
                className="px-4 py-2 text-sm rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? 'Saving…' : 'Schedule broadcast'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => deletingId !== confirmDelete.id && setConfirmDelete(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 pt-5 pb-3 flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <IoTrashOutline className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-gray-900">Delete broadcast?</h3>
                <p className="text-sm text-gray-500 mt-1">
                  <span className="font-medium text-gray-700">{confirmDelete.name}</span> will be
                  permanently removed.
                </p>
              </div>
            </div>
            <div className="px-5 pb-5 pt-2 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                disabled={deletingId === confirmDelete.id}
                className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDelete)}
                disabled={deletingId === confirmDelete.id}
                className="px-4 py-2 text-sm rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingId === confirmDelete.id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
