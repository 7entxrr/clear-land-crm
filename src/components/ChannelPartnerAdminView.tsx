'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { collection, getDocs, orderBy, query, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getChannelPartners, type ChannelPartner } from '@/lib/firestore/channelPartners';
import { createChannelPartnerInvite } from '@/lib/firestore/channelPartnerInvites';
import { useAuth } from '@/context/AuthContext';
import ChannelPartnerFormModal from '@/components/channel-partner/ChannelPartnerFormModal';
import { toast } from 'sonner';

const ALL_COLUMNS = [
  { id: 'sr', label: 'SR. NO.' },
  { id: 'cpId', label: 'CP ID' },
  { id: 'date', label: 'DATE' },
  { id: 'assignedDate', label: 'ASSIGNED DATE' },
  { id: 'contact', label: 'CONTACT PERSON' },
  { id: 'mobile', label: 'MOBILE' },
  { id: 'email', label: 'EMAIL' },
  { id: 'stage', label: 'STAGE' },
  { id: 'sourcingManager', label: 'SOURCING MANAGER' },
  { id: 'company', label: 'COMPANY' },
  { id: 'companyCategory', label: 'COMPANY CATEGORY' },
  { id: 'rera', label: 'RERA NUMBERS' },
  { id: 'lastActivityDate', label: 'LAST ACTIVITY DATE' },
  { id: 'lastActivityRemark', label: 'LAST ACTIVITY REMARK' },
  { id: 'action', label: 'ACTION' },
] as const;

type ColumnId = (typeof ALL_COLUMNS)[number]['id'];
const DEFAULT_VISIBLE: ColumnId[] = ALL_COLUMNS.map((c) => c.id);

type PartnerAgg = {
  leads: number;
  projects: number;
  siteVisits: number;
  bookings: number;
  lastActivityDate: Date | null;
  lastActivityRemark: string;
  hasFutureFollowup: boolean;
  hasOverdueFollowup: boolean;
  sourcingManager: string;
};

function tsToDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'object') {
    const v = value as { seconds?: number; toDate?: () => Date };
    if (typeof v.toDate === 'function') {
      try {
        return v.toDate();
      } catch {
        return null;
      }
    }
    if (typeof v.seconds === 'number') return new Date(v.seconds * 1000);
  }
  return null;
}

function fmtDateTime(d: Date | null): string {
  if (!d) return '';
  return `${d.toLocaleString('en-IN', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  })}, ${d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })}`;
}

function fmtDate(d: Date | null): string {
  if (!d) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ChannelPartnerAdminView() {
  const [partners, setPartners] = useState<ChannelPartner[]>([]);
  const [aggMap, setAggMap] = useState<Map<string, PartnerAgg>>(new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState<ColumnId[]>(DEFAULT_VISIBLE);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [actionOpen, setActionOpen] = useState<string | null>(null);
  const [advancedFilter, setAdvancedFilter] = useState<'all' | 'untouched' | 'noFollowups' | 'overdue'>(
    'all',
  );
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [showModal, setShowModal] = useState(false);
  const [editingPartner, setEditingPartner] = useState<ChannelPartner | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const { user } = useAuth();
  const router = useRouter();
  const openPartner = (p: ChannelPartner) => router.push(`/channel-partners/${p.id}`);

  const openAdd = () => {
    setEditingPartner(null);
    setShowModal(true);
  };

  const openEdit = (p: ChannelPartner) => {
    setEditingPartner(p);
    setShowModal(true);
    setActionOpen(null);
  };

  const generateInviteLink = async () => {
    if (generatingLink) return;
    setGeneratingLink(true);
    try {
      const createdBy =
        (user as { email?: string; uid?: string } | null)?.email ??
        (user as { uid?: string } | null)?.uid ??
        '';
      const { token } = await createChannelPartnerInvite(createdBy);
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const url = `${origin}/channel-partners/signup/${token}`;
      setLastInviteUrl(url);
      setShowShareModal(true);
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(url);
          toast.success('Form link copied to clipboard');
        }
      } catch {
        // ignore — modal still shows the link for manual copy
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create invite link');
    } finally {
      setGeneratingLink(false);
    }
  };

  const copyExistingLink = async () => {
    if (!lastInviteUrl) return;
    try {
      await navigator.clipboard.writeText(lastInviteUrl);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy — please copy manually');
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const [partnerList, leadsSnap, followupsSnap, siteVisitsSnap] = await Promise.all([
          getChannelPartners(),
          getDocs(query(collection(db, 'leads'), orderBy('createdAt', 'desc'))),
          getDocs(collection(db, 'followups')),
          getDocs(collection(db, 'siteVisits')),
        ]);

        if (cancelled) return;

        const next = new Map<string, PartnerAgg>();
        const ensure = (name: string): PartnerAgg => {
          const key = name.trim();
          if (!next.has(key)) {
            next.set(key, {
              leads: 0,
              projects: 0,
              siteVisits: 0,
              bookings: 0,
              lastActivityDate: null,
              lastActivityRemark: '',
              hasFutureFollowup: false,
              hasOverdueFollowup: false,
              sourcingManager: '',
            });
          }
          return next.get(key)!;
        };

        const projectsByPartner = new Map<string, Set<string>>();

        leadsSnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const partner = String(data.referredBy ?? data.channelPartner ?? '').trim();
          if (!partner) return;
          const row = ensure(partner);
          row.leads += 1;
          if (data.sourcingManager && !row.sourcingManager) {
            row.sourcingManager = String(data.sourcingManager);
          }
          const project = String(data.project ?? '').trim();
          if (project) {
            if (!projectsByPartner.has(partner)) projectsByPartner.set(partner, new Set());
            projectsByPartner.get(partner)!.add(project);
          }
          if (data.bookingStatus === 'Booked' || data.booking === true || data.status === 'Converted') {
            row.bookings += 1;
          }
          const activityDate =
            tsToDate(data.lastActivity) || tsToDate(data.updatedAt) || tsToDate(data.createdAt);
          if (activityDate && (!row.lastActivityDate || activityDate > row.lastActivityDate)) {
            row.lastActivityDate = activityDate;
            row.lastActivityRemark = String(data.remark ?? data.status ?? '');
          }
        });

        projectsByPartner.forEach((set, partner) => {
          ensure(partner).projects = set.size;
        });

        siteVisitsSnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const partner = String(data.employeeName ?? data.partnerName ?? '').trim();
          if (!partner) return;
          ensure(partner).siteVisits += 1;
        });

        const now = new Date();
        followupsSnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const partner = String(data.partnerName ?? data.referredBy ?? '').trim();
          if (!partner) return;
          const row = ensure(partner);
          const scheduled = tsToDate(data.scheduledDate);
          const status = String(data.status ?? '');
          if (scheduled) {
            if (status !== 'Completed' && scheduled.getTime() >= now.getTime()) {
              row.hasFutureFollowup = true;
            }
            if (status !== 'Completed' && scheduled.getTime() < now.getTime()) {
              row.hasOverdueFollowup = true;
            }
          }
        });

        setPartners(partnerList);
        setAggMap(next);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load channel partners');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const stats = useMemo(() => {
    let totalLeads = 0;
    let untouched = 0;
    let noFollowups = 0;
    let overdue = 0;
    partners.forEach((p) => {
      const agg = aggMap.get(p.name) ?? null;
      const leads = agg?.leads ?? 0;
      totalLeads += leads;
      if (leads === 0) untouched += 1;
      if (leads > 0 && !agg?.hasFutureFollowup) noFollowups += 1;
      if (agg?.hasOverdueFollowup) overdue += 1;
    });
    return { totalLeads, untouched, noFollowups, overdue };
  }, [partners, aggMap]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p) => {
      if (q) {
        const hay = `${p.name} ${p.phone} ${p.email ?? ''} ${p.companyName ?? ''} ${p.reraNumber ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const agg = aggMap.get(p.name);
      const leads = agg?.leads ?? 0;
      if (advancedFilter === 'untouched' && leads !== 0) return false;
      if (advancedFilter === 'noFollowups' && !(leads > 0 && !agg?.hasFutureFollowup)) return false;
      if (advancedFilter === 'overdue' && !agg?.hasOverdueFollowup) return false;
      return true;
    });
  }, [partners, aggMap, search, advancedFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [search, advancedFilter, pageSize]);

  const showCol = (id: ColumnId) => visibleCols.includes(id);
  const toggleCol = (id: ColumnId) =>
    setVisibleCols((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const pageNumbers = useMemo(() => {
    const nums: number[] = [];
    const maxToShow = 4;
    const start = Math.max(1, currentPage - 1);
    const end = Math.min(totalPages, start + maxToShow - 1);
    for (let i = start; i <= end; i++) nums.push(i);
    if (nums.length === 0) nums.push(1);
    return nums;
  }, [currentPage, totalPages]);

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setAdvancedFilter('all')}
          className={`rounded-xl border bg-white p-4 text-left shadow-sm transition-colors ${
            advancedFilter === 'all' ? 'border-blue-300 ring-1 ring-blue-200' : 'border-gray-100'
          }`}
        >
          <p className="text-xs text-gray-500">Leads</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">{stats.totalLeads}</p>
          <p className="text-[11px] text-gray-400 mt-2">Lead claimed but not contacted</p>
        </button>
        <button
          type="button"
          onClick={() => setAdvancedFilter('untouched')}
          className={`rounded-xl border bg-white p-4 text-left shadow-sm transition-colors ${
            advancedFilter === 'untouched'
              ? 'border-blue-300 ring-1 ring-blue-200'
              : 'border-gray-100'
          }`}
        >
          <p className="text-xs text-gray-500">Untouched Channel Partner</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">{stats.untouched}</p>
          <p className="text-[11px] text-gray-400 mt-2">Channel Partner claimed but not contacted</p>
        </button>
        <button
          type="button"
          onClick={() => setAdvancedFilter('noFollowups')}
          className={`rounded-xl border bg-white p-4 text-left shadow-sm transition-colors ${
            advancedFilter === 'noFollowups'
              ? 'border-blue-300 ring-1 ring-blue-200'
              : 'border-gray-100'
          }`}
        >
          <p className="text-xs text-gray-500">No Followups Channel Partner</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">{stats.noFollowups}</p>
          <p className="text-[11px] text-gray-400 mt-2">Contacted but no future followups</p>
        </button>
        <button
          type="button"
          onClick={() => setAdvancedFilter('overdue')}
          className={`rounded-xl border bg-white p-4 text-left shadow-sm transition-colors ${
            advancedFilter === 'overdue'
              ? 'border-blue-300 ring-1 ring-blue-200'
              : 'border-gray-100'
          }`}
        >
          <p className="text-xs text-gray-500">Overdue Task Channel Partner</p>
          <p className="text-2xl font-semibold text-gray-900 mt-1">{stats.overdue}</p>
          <p className="text-[11px] text-gray-400 mt-2">Channel Partner with overdue followups</p>
        </button>
      </section>

      <section className="rounded-xl bg-white border border-gray-100 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">
            Channel Partner ({filtered.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={advancedFilter}
              onChange={(e) =>
                setAdvancedFilter(e.target.value as typeof advancedFilter)
              }
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700"
            >
              <option value="all">Select Advance Filter</option>
              <option value="untouched">Untouched</option>
              <option value="noFollowups">No follow-ups</option>
              <option value="overdue">Overdue follow-ups</option>
            </select>
            <button
              type="button"
              className="rounded-md bg-orange-500 px-2 py-1.5 text-white text-sm"
              title="Refresh filters"
              onClick={() => {
                setSearch('');
                setAdvancedFilter('all');
              }}
            >
              ⟳
            </button>
            <button
              type="button"
              onClick={generateInviteLink}
              disabled={generatingLink}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-60"
              title="Generate a public form link the partner can fill"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13.828 10.172a4 4 0 015.656 0l1.415 1.415a4 4 0 010 5.656l-2.829 2.829a4 4 0 01-5.656 0l-1.415-1.414M10.172 13.828a4 4 0 01-5.656 0l-1.415-1.415a4 4 0 010-5.656L5.93 3.929a4 4 0 015.656 0l1.415 1.414"
                />
              </svg>
              {generatingLink ? 'Generating…' : 'Copy Form Link'}
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              + Add Channel Partner
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="rounded border border-gray-200 px-3 py-1 text-sm text-gray-600 disabled:opacity-40"
            >
              Previous
            </button>
            {pageNumbers.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                className={`rounded px-3 py-1 text-sm ${
                  n === currentPage
                    ? 'bg-blue-600 text-white'
                    : 'border border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="rounded border border-gray-200 px-3 py-1 text-sm text-gray-600 disabled:opacity-40"
            >
              Next
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md border border-gray-300 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 text-sm flex items-center gap-1 ${
                  viewMode === 'table' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
                }`}
                title="Table view"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
                </svg>
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 text-sm flex items-center gap-1 ${
                  viewMode === 'grid' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
                }`}
                title="Grid view"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                </svg>
                Grid
              </button>
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setColMenuOpen((v) => !v)}
                className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                Select Columns ▾
              </button>
              {colMenuOpen && (
                <div className="absolute right-0 z-10 mt-1 w-56 rounded-md border border-gray-200 bg-white p-2 shadow-lg max-h-72 overflow-y-auto">
                  {ALL_COLUMNS.map((c) => (
                    <label
                      key={c.id}
                      className="flex items-center gap-2 rounded px-2 py-1 text-sm text-gray-700 hover:bg-gray-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={visibleCols.includes(c.id)}
                        onChange={() => toggleCol(c.id)}
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center rounded-md border border-gray-300 overflow-hidden">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search"
                className="px-3 py-1.5 text-sm outline-none"
              />
              <button
                type="button"
                className="bg-blue-600 px-3 py-1.5 text-white"
                aria-label="Search"
              >
                🔍
              </button>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="px-3 py-1.5 text-gray-400 hover:text-gray-600"
                aria-label="Clear search"
              >
                ×
              </button>
            </div>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700"
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {viewMode === 'table' && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1400px] text-sm border-collapse">
            <thead className="bg-gray-50 text-[11px] uppercase tracking-wide text-gray-500">
              <tr>
                {ALL_COLUMNS.filter((c) => showCol(c.id)).map((c) => (
                  <th
                    key={c.id}
                    className="px-3 py-3 text-left font-semibold border-b border-gray-200 whitespace-nowrap"
                  >
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={visibleCols.length} className="text-center py-12 text-gray-400">
                    Loading channel partners…
                  </td>
                </tr>
              )}
              {!loading && pageItems.length === 0 && (
                <tr>
                  <td colSpan={visibleCols.length} className="text-center py-12 text-gray-400">
                    No channel partners found
                  </td>
                </tr>
              )}
              {!loading &&
                pageItems.map((p, idx) => {
                  const agg = aggMap.get(p.name);
                  const createdDate = tsToDate(p.createdAt);
                  const sr = (currentPage - 1) * pageSize + idx + 1;
                  const cpId = (p.id ?? '').slice(-4) || String(1780 + idx);

                  return (
                    <tr
                      key={p.id}
                      className="border-b border-gray-100 hover:bg-blue-50/30 transition-colors"
                    >
                      {showCol('sr') && (
                        <td className="px-3 py-3 text-gray-700">{sr}</td>
                      )}
                      {showCol('cpId') && (
                        <td className="px-3 py-3 text-gray-700">{cpId}</td>
                      )}
                      {showCol('date') && (
                        <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                          {fmtDateTime(createdDate) || '—'}
                        </td>
                      )}
                      {showCol('assignedDate') && (
                        <td className="px-3 py-3 text-gray-500">—</td>
                      )}
                      {showCol('contact') && (
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => openPartner(p)}
                            className="text-blue-600 font-medium hover:underline text-left"
                          >
                            {p.name || '—'}
                          </button>
                          <div className="text-[11px] text-gray-500 mt-0.5">
                            Leads: {agg?.leads ?? 0}| Project: {agg?.projects ?? 0}| SV:{' '}
                            {agg?.siteVisits ?? 0}| Booking: {agg?.bookings ?? 0}
                          </div>
                        </td>
                      )}
                      {showCol('mobile') && (
                        <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                          {p.phone || '—'}
                        </td>
                      )}
                      {showCol('email') && (
                        <td className="px-3 py-3 text-gray-700">
                          {p.email || 'NA'}
                        </td>
                      )}
                      {showCol('stage') && (
                        <td className="px-3 py-3">
                          <span className="text-gray-700">
                            {p.status === 'Active' ? 'Open' : p.status || 'Open'}
                          </span>
                        </td>
                      )}
                      {showCol('sourcingManager') && (
                        <td className="px-3 py-3 text-gray-500">
                          {agg?.sourcingManager || '-'}
                        </td>
                      )}
                      {showCol('company') && (
                        <td className="px-3 py-3 text-gray-700">
                          {p.companyName
                            ? `${p.companyName}${
                                agg?.leads ? ` (${agg.leads * 100 + (sr % 100)})` : ''
                              }`
                            : '—'}
                        </td>
                      )}
                      {showCol('companyCategory') && (
                        <td className="px-3 py-3 text-gray-500">-</td>
                      )}
                      {showCol('rera') && (
                        <td className="px-3 py-3 text-gray-700">{p.reraNumber || '-'}</td>
                      )}
                      {showCol('lastActivityDate') && (
                        <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                          {fmtDate(agg?.lastActivityDate ?? null) || '-'}
                        </td>
                      )}
                      {showCol('lastActivityRemark') && (
                        <td className="px-3 py-3 text-gray-600">
                          {agg?.lastActivityRemark || '-'}
                        </td>
                      )}
                      {showCol('action') && (
                        <td className="px-3 py-3 relative">
                          <button
                            type="button"
                            onClick={() =>
                              setActionOpen((prev) => (prev === p.id ? null : p.id))
                            }
                            className="rounded bg-blue-600 text-white text-xs px-3 py-1.5 hover:bg-blue-700"
                          >
                            ⋮
                          </button>
                          {actionOpen === p.id && (
                            <div className="absolute right-2 top-12 z-10 w-36 rounded-md border border-gray-200 bg-white shadow-lg">
                              <button
                                type="button"
                                className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                                onClick={() => {
                                  setActionOpen(null);
                                  openPartner(p);
                                }}
                              >
                                View details
                              </button>
                              <button
                                type="button"
                                className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                                onClick={() => openEdit(p)}
                              >
                                Edit
                              </button>
                              <a
                                href={`tel:${p.phone}`}
                                className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                                onClick={() => setActionOpen(null)}
                              >
                                Call
                              </a>
                              <a
                                href={`https://wa.me/${p.phone.replace(/[^\d]/g, '')}`}
                                target="_blank"
                                rel="noreferrer"
                                className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                                onClick={() => setActionOpen(null)}
                              >
                                WhatsApp
                              </a>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        )}

        {viewMode === 'grid' && (
          <div className="p-4">
            {loading && (
              <div className="text-center py-12 text-gray-400">Loading channel partners…</div>
            )}
            {!loading && pageItems.length === 0 && (
              <div className="text-center py-12 text-gray-400">No channel partners found</div>
            )}
            {!loading && pageItems.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {pageItems.map((p, idx) => {
                  const agg = aggMap.get(p.name);
                  const createdDate = tsToDate(p.createdAt);
                  const sr = (currentPage - 1) * pageSize + idx + 1;
                  const cpId = (p.id ?? '').slice(-4) || String(1780 + idx);
                  const initial = (p.name || '?').trim().charAt(0).toUpperCase();
                  const stageLabel = p.status === 'Active' ? 'Open' : p.status || 'Open';
                  const stageClass =
                    p.status === 'Active'
                      ? 'bg-emerald-100 text-emerald-700'
                      : p.status === 'Inactive'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-amber-100 text-amber-700';

                  return (
                    <div
                      key={p.id}
                      className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => openPartner(p)}
                        className="flex items-start gap-3 text-left hover:opacity-90"
                      >
                        <div className="h-11 w-11 shrink-0 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-semibold">
                          {p.profileImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.profileImageUrl}
                              alt={p.name}
                              className="h-11 w-11 rounded-full object-cover"
                            />
                          ) : (
                            initial
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-gray-900 truncate hover:underline">
                            {p.name || '—'}
                          </p>
                          <p className="text-xs text-gray-500 truncate">
                            CP {cpId} · #{sr}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${stageClass}`}
                        >
                          {stageLabel}
                        </span>
                      </button>

                      <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                        <div className="rounded-lg bg-blue-50 py-2">
                          <p className="text-[10px] text-blue-700 uppercase tracking-wide">Leads</p>
                          <p className="text-base font-bold text-blue-700">{agg?.leads ?? 0}</p>
                        </div>
                        <div className="rounded-lg bg-purple-50 py-2">
                          <p className="text-[10px] text-purple-700 uppercase tracking-wide">Proj</p>
                          <p className="text-base font-bold text-purple-700">
                            {agg?.projects ?? 0}
                          </p>
                        </div>
                        <div className="rounded-lg bg-emerald-50 py-2">
                          <p className="text-[10px] text-emerald-700 uppercase tracking-wide">SV</p>
                          <p className="text-base font-bold text-emerald-700">
                            {agg?.siteVisits ?? 0}
                          </p>
                        </div>
                        <div className="rounded-lg bg-amber-50 py-2">
                          <p className="text-[10px] text-amber-700 uppercase tracking-wide">Book</p>
                          <p className="text-base font-bold text-amber-700">
                            {agg?.bookings ?? 0}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-gray-600">
                        <p className="flex items-center gap-2">
                          <span className="text-gray-400">📞</span>
                          <span className="truncate">{p.phone || '—'}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <span className="text-gray-400">✉️</span>
                          <span className="truncate">{p.email || 'NA'}</span>
                        </p>
                        {p.companyName && (
                          <p className="flex items-center gap-2">
                            <span className="text-gray-400">🏢</span>
                            <span className="truncate">{p.companyName}</span>
                          </p>
                        )}
                        {p.reraNumber && (
                          <p className="flex items-center gap-2">
                            <span className="text-gray-400">#</span>
                            <span className="truncate">RERA: {p.reraNumber}</span>
                          </p>
                        )}
                        <p className="flex items-center gap-2 text-gray-400">
                          <span>📅</span>
                          <span className="truncate">{fmtDate(createdDate) || '—'}</span>
                        </p>
                      </div>

                      {agg?.lastActivityDate && (
                        <div className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-[11px] text-gray-600">
                          <p className="font-medium text-gray-700">
                            Last activity: {fmtDate(agg.lastActivityDate)}
                          </p>
                          {agg.lastActivityRemark && (
                            <p className="truncate">{agg.lastActivityRemark}</p>
                          )}
                        </div>
                      )}

                      <div className="mt-auto pt-3 flex gap-2">
                        <a
                          href={`tel:${p.phone}`}
                          className="flex-1 rounded-lg border border-gray-200 py-1.5 text-center text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          Call
                        </a>
                        <a
                          href={`https://wa.me/${p.phone.replace(/[^\d]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="flex-1 rounded-lg border border-green-200 py-1.5 text-center text-xs font-medium text-green-700 hover:bg-green-50"
                        >
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setActionOpen((prev) => (prev === p.id ? null : p.id))
                          }
                          className="rounded-lg bg-blue-600 text-white text-xs px-3 hover:bg-blue-700"
                          aria-label="More actions"
                        >
                          ⋮
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <ChannelPartnerFormModal
        open={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingPartner(null);
        }}
        partner={editingPartner}
        onSaved={() => setReloadKey((k) => k + 1)}
      />

      {showShareModal && lastInviteUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-1">Share registration form</h3>
            <p className="text-xs text-gray-500 mb-4">
              Send this single-use link to your channel partner. They can only fill the form — no
              portal access.
            </p>

            <div className="flex items-stretch gap-2">
              <input
                readOnly
                value={lastInviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-700"
              />
              <button
                type="button"
                onClick={copyExistingLink}
                className="px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Copy
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Please fill out your channel partner registration here: ${lastInviteUrl}`,
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-green-200 bg-green-50 px-3 py-1.5 text-sm text-green-700 hover:bg-green-100"
              >
                Share via WhatsApp
              </a>
              <a
                href={`mailto:?subject=${encodeURIComponent(
                  'Channel partner registration',
                )}&body=${encodeURIComponent(
                  `Please fill out your channel partner registration here:\n\n${lastInviteUrl}`,
                )}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
              >
                Share via Email
              </a>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
