'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useChannelPartner } from '@/context/ChannelPartnerContext';
import type { CpTabId } from '@/components/channel-partner/CpBottomNav';
import CpReferLeadDialog from '@/components/channel-partner/CpReferLeadDialog';
import CpLeadActionsDialog from '@/components/channel-partner/CpLeadActionsDialog';
import CpPerformanceCharts from '@/components/channel-partner/CpPerformanceCharts';
import { subscribeCpLeads, filterCpLeads } from '@/lib/firestore/cpPortal/leads';
import { subscribeCpCalls } from '@/lib/firestore/cpPortal/calls';
import { subscribeCpFollowups, completeCpFollowup } from '@/lib/firestore/cpPortal/followups';
import { subscribeCpSiteVisits } from '@/lib/firestore/cpPortal/siteVisits';
import {
  subscribeAllCpLeads,
  subscribeAllCpCalls,
  subscribeAllCpFollowups,
  subscribeAllCpSiteVisits,
} from '@/lib/firestore/cpPortal/all';
import { getChannelPartners, type ChannelPartner } from '@/lib/firestore/channelPartners';
import type { CpCall, CpFollowup, CpLead, CpLeadFilter, CpSiteVisit } from '@/lib/firestore/cpPortal/types';
import { formatFirestoreDate, formatFirestoreDateTime, leadStatusColor } from '@/lib/channel-partner/format';
import { toast } from 'sonner';

function LeadRow({
  lead,
  onOpen,
  showPartner,
}: {
  lead: CpLead;
  onOpen: () => void;
  showPartner?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-xl border border-gray-100 bg-white p-4 text-left shadow-sm hover:border-blue-200 transition-colors"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-gray-900">{lead.name}</p>
          <p className="text-sm text-gray-500">{lead.phone}</p>
          {lead.project && <p className="text-xs text-gray-400 mt-1">{lead.project}</p>}
          {showPartner && lead.referredBy && (
            <p className="text-xs text-blue-600 mt-1">Partner: {lead.referredBy}</p>
          )}
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${leadStatusColor(lead.status)}`}>
          {lead.status}
        </span>
      </div>
      <p className="text-xs text-gray-400 mt-2">{formatFirestoreDate(lead.createdAt)}</p>
    </button>
  );
}

export default function ChannelPartnerDashboard({
  viewAll = false,
  embedded = false,
}: {
  viewAll?: boolean;
  embedded?: boolean;
}) {
  const router = useRouter();
  const { partnerName, profile, signOut } = useChannelPartner();
  const [tab, setTab] = useState<CpTabId>('home');
  const [leads, setLeads] = useState<CpLead[]>([]);
  const [calls, setCalls] = useState<CpCall[]>([]);
  const [followups, setFollowups] = useState<CpFollowup[]>([]);
  const [siteVisits, setSiteVisits] = useState<CpSiteVisit[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [leadFilter, setLeadFilter] = useState<CpLeadFilter>('All');
  const [activitySection, setActivitySection] = useState<'followups' | 'calls' | 'siteVisits'>('followups');
  const [followupFilter, setFollowupFilter] = useState<'All' | 'Pending' | 'Completed'>('All');
  const [referOpen, setReferOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<CpLead | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [partners, setPartners] = useState<ChannelPartner[]>([]);
  const [partnerFilter, setPartnerFilter] = useState('');

  const name = partnerName ?? '';
  const showAll = viewAll || !name;

  useEffect(() => {
    if (!showAll) return;
    getChannelPartners().then(setPartners).catch(() => setPartners([]));
  }, [showAll]);

  useEffect(() => {
    setLoadError(null);
    const onErr = (e: Error) => setLoadError(e.message);
    if (showAll) {
      const u1 = subscribeAllCpLeads(setLeads, onErr);
      const u2 = subscribeAllCpCalls(setCalls, onErr);
      const u3 = subscribeAllCpFollowups(setFollowups, onErr);
      const u4 = subscribeAllCpSiteVisits(setSiteVisits, onErr);
      return () => {
        u1();
        u2();
        u3();
        u4();
      };
    }
    if (!name) return;
    const u1 = subscribeCpLeads(name, setLeads, onErr);
    const u2 = subscribeCpCalls(name, setCalls, onErr);
    const u3 = subscribeCpFollowups(name, setFollowups, onErr);
    const u4 = subscribeCpSiteVisits(name, setSiteVisits, onErr);
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [name, showAll]);

  const scopedLeads = useMemo(() => {
    if (!partnerFilter) return leads;
    return leads.filter((l) => l.referredBy === partnerFilter);
  }, [leads, partnerFilter]);

  const filteredLeads = useMemo(
    () => filterCpLeads(scopedLeads, leadFilter),
    [scopedLeads, leadFilter],
  );

  const partnerOptions = useMemo(() => partners.map((p) => p.name).filter(Boolean), [partners]);

  const scopedSiteVisits = useMemo(() => {
    if (!partnerFilter) return siteVisits;
    return siteVisits.filter((sv) => sv.employeeName === partnerFilter);
  }, [siteVisits, partnerFilter]);

  const [siteVisitSearch, setSiteVisitSearch] = useState('');
  const [siteVisitDateFilter, setSiteVisitDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');

  const filteredSiteVisits = useMemo(() => {
    const q = siteVisitSearch.trim().toLowerCase();
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const monthAgo = new Date(today);
    monthAgo.setMonth(monthAgo.getMonth() - 1);

    return scopedSiteVisits.filter((sv) => {
      if (q) {
        const hay = `${sv.leadName} ${sv.employeeName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (siteVisitDateFilter !== 'all' && sv.timestamp) {
        const ts = sv.timestamp.toDate();
        if (siteVisitDateFilter === 'today' && ts < today) return false;
        if (siteVisitDateFilter === 'week' && ts < weekAgo) return false;
        if (siteVisitDateFilter === 'month' && ts < monthAgo) return false;
      }
      return true;
    });
  }, [scopedSiteVisits, siteVisitSearch, siteVisitDateFilter]);

  const siteVisitStats = useMemo(() => {
    const totalPhotos = scopedSiteVisits.reduce(
      (sum, sv) => sum + (sv.imageCount || sv.imageUrls.length),
      0,
    );
    const partnersInvolved = new Set(scopedSiteVisits.map((sv) => sv.employeeName).filter(Boolean));
    const withGps = scopedSiteVisits.filter((sv) => sv.latitude && sv.longitude).length;
    return {
      total: scopedSiteVisits.length,
      photos: totalPhotos,
      partners: partnersInvolved.size,
      withGps,
    };
  }, [scopedSiteVisits]);

  const stats = useMemo(() => {
    const newCount = filterCpLeads(scopedLeads, 'New').length;
    const contacted = scopedLeads.filter((l) => l.status === 'Contacted').length;
    const converted = scopedLeads.filter((l) => l.status === 'Converted').length;
    return { total: scopedLeads.length, newCount, contacted, converted, calls: calls.length };
  }, [scopedLeads, calls]);

  const todayLeads = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return scopedLeads.filter((l) => l.createdAt && l.createdAt.toDate() >= today);
  }, [scopedLeads]);

  const filteredFollowups = useMemo(() => {
    if (followupFilter === 'All') return followups;
    return followups.filter((f) => f.status === followupFilter);
  }, [followups, followupFilter]);

  const handleLogout = () => {
    signOut();
    router.replace('/channel-partners/login');
  };

  const markFollowupDone = async (id: string) => {
    try {
      await completeCpFollowup(id);
      toast.success('Follow-up completed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  if (!showAll && !partnerName) return null;

  const actionPartnerName = (lead: CpLead | null) =>
    lead?.referredBy?.trim() || partnerFilter || name || 'Unknown';

  const shellClass = embedded
    ? 'bg-gray-50 rounded-lg border border-gray-100'
    : 'min-h-screen bg-gray-50 pb-24';

  const TOP_TABS: { id: CpTabId; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'leads', label: 'My Leads' },
    { id: 'activity', label: 'Activity' },
    { id: 'siteVisits', label: 'Site Visits' },
    { id: 'performance', label: 'Performance' },
    { id: 'profile', label: 'Profile' },
  ];

  return (
    <div className={shellClass}>
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur px-4 py-4">
        <div className={`mx-auto flex flex-col gap-3 ${embedded ? 'max-w-6xl' : 'max-w-lg'}`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-gray-500">{showAll ? 'Channel partners' : 'Partner portal'}</p>
              <h1 className="text-lg font-bold text-gray-900 truncate">
                {showAll ? 'All partners' : profile?.name ?? partnerName}
              </h1>
            </div>
          </div>
          <nav className="flex flex-wrap gap-1 border-t border-gray-100 pt-2 -mb-2">
            {TOP_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  tab === t.id
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className={`mx-auto px-4 py-4 space-y-4 ${embedded ? 'max-w-6xl' : 'max-w-lg'}`}>
        {showAll && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-gray-500">Filter by partner</label>
            <select
              value={partnerFilter}
              onChange={(e) => setPartnerFilter(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            >
              <option value="">All partners</option>
              {partnerOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <span className="text-xs text-gray-400">{partners.length} registered</span>
          </div>
        )}
        {loadError && (
          <p className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm p-3">
            Firestore: {loadError}. You may need composite indexes — see docs/CHANNEL_PARTNER_FIREBASE_FLOW.md
          </p>
        )}

        {tab === 'home' && (
          <>
            <section className="grid grid-cols-2 gap-3">
              {[
                { label: 'Total leads', value: stats.total },
                { label: 'New', value: stats.newCount },
                { label: 'Contacted', value: stats.contacted },
                { label: 'Converted', value: stats.converted },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-white border border-gray-100 p-4 shadow-sm">
                  <p className="text-xs text-gray-500">{s.label}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">{s.value}</p>
                </div>
              ))}
            </section>

            <section className="rounded-xl bg-white border border-gray-100 p-4 shadow-sm">
              <p className="text-sm font-semibold text-gray-800 mb-3">Quick actions</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReferOpen(true)}
                  className="rounded-lg bg-blue-600 py-2.5 text-sm font-medium text-white"
                >
                  Refer lead
                </button>
                <button
                  type="button"
                  onClick={() => setTab('activity')}
                  className="rounded-lg border border-gray-200 py-2.5 text-sm font-medium text-gray-700"
                >
                  Activity
                </button>
                <button
                  type="button"
                  onClick={() => setTab('siteVisits')}
                  className="rounded-lg border border-gray-200 py-2.5 text-sm font-medium text-gray-700"
                >
                  Site visits
                </button>
                <button
                  type="button"
                  onClick={() => setTab('performance')}
                  className="rounded-lg border border-gray-200 py-2.5 text-sm font-medium text-gray-700 col-span-2"
                >
                  View performance
                </button>
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold text-gray-800">Today&apos;s leads</h2>
                <span className="text-xs text-gray-500">{todayLeads.length}</span>
              </div>
              {todayLeads.length === 0 ? (
                <p className="text-sm text-gray-500 py-6 text-center">No leads referred today</p>
              ) : (
                <div className="space-y-2">
                  {todayLeads.slice(0, 5).map((l) => (
                    <LeadRow key={l.id} lead={l} showPartner={showAll} onOpen={() => setSelectedLead(l)} />
                  ))}
                </div>
              )}
            </section>

            <section>
              <h2 className="text-sm font-semibold text-gray-800 mb-2">Recent leads</h2>
              <div className="space-y-2">
                {scopedLeads.slice(0, 8).map((l) => (
                  <LeadRow key={l.id} lead={l} showPartner={showAll} onOpen={() => setSelectedLead(l)} />
                ))}
                {scopedLeads.length === 0 && (
                  <p className="text-sm text-gray-500 py-8 text-center">Refer your first lead to get started</p>
                )}
              </div>
            </section>
          </>
        )}

        {tab === 'leads' && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">My Leads</h2>
              <button
                type="button"
                onClick={() => setReferOpen(true)}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white"
              >
                + Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(['All', 'New', 'Contacted', 'Converted'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLeadFilter(f)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    leadFilter === f ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-600'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              {filteredLeads.map((l) => (
                <LeadRow key={l.id} lead={l} showPartner={showAll} onOpen={() => setSelectedLead(l)} />
              ))}
              {filteredLeads.length === 0 && (
                <div className="py-12 text-center">
                  <p className="text-sm text-gray-500 mb-3">No leads in this filter</p>
                  <button
                    type="button"
                    onClick={() => setReferOpen(true)}
                    className="text-sm text-blue-600 font-medium"
                  >
                    Refer a lead
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'activity' && (
          <>
            <h2 className="text-lg font-semibold text-gray-900">Activity</h2>
            <div className="flex gap-2">
              {(
                [
                  ['followups', 'Follow-ups'],
                  ['calls', 'Calls'],
                  ['siteVisits', 'Site visits'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActivitySection(id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    activitySection === id ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activitySection === 'followups' && (
              <>
                <div className="flex gap-2">
                  {(['All', 'Pending', 'Completed'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFollowupFilter(f)}
                      className={`text-xs px-2 py-1 rounded ${
                        followupFilter === f ? 'bg-gray-900 text-white' : 'text-gray-600'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <div className="space-y-2">
                  {filteredFollowups.map((f) => (
                    <article key={f.id} className="rounded-xl bg-white border border-gray-100 p-4 shadow-sm">
                    <p className="font-medium text-gray-900">{f.leadName}</p>
                    {showAll && f.partnerName && <p className="text-xs text-blue-600">Partner: {f.partnerName}</p>}
                    <p className="text-sm text-gray-500 mt-1">{f.note}</p>
                      <p className="text-xs text-gray-400 mt-2">{formatFirestoreDateTime(f.scheduledDate)}</p>
                      <div className="flex items-center justify-between mt-3">
                        <span className="text-xs font-medium text-gray-600">{f.status}</span>
                        {f.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => markFollowupDone(f.id)}
                            className="text-xs text-blue-600 font-semibold"
                          >
                            Mark done
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                  {filteredFollowups.length === 0 && (
                    <p className="text-sm text-gray-500 text-center py-8">No follow-ups yet</p>
                  )}
                </div>
              </>
            )}

            {activitySection === 'calls' && (
              <div className="space-y-2">
                {calls.map((c) => (
                  <article key={c.id} className="rounded-xl bg-white border border-gray-100 p-4 shadow-sm">
                    <p className="font-medium text-gray-900">{c.leadName}</p>
                    {showAll && c.partnerName && <p className="text-xs text-blue-600">Partner: {c.partnerName}</p>}
                    <p className="text-sm text-gray-500 mt-1">{c.note}</p>
                    <p className="text-xs text-gray-400 mt-2">{formatFirestoreDateTime(c.timestamp)}</p>
                  </article>
                ))}
                {calls.length === 0 && <p className="text-sm text-gray-500 text-center py-8">No calls logged</p>}
              </div>
            )}

            {activitySection === 'siteVisits' && (
              <div className="space-y-3">
                {siteVisits.map((sv) => (
                  <article key={sv.id} className="rounded-xl bg-white border border-gray-100 p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-gray-900">{sv.leadName || 'Site visit'}</p>
                        {showAll && sv.employeeName && (
                          <p className="text-xs text-blue-600">Partner: {sv.employeeName}</p>
                        )}
                        <p className="text-xs text-gray-400 mt-1">
                          {formatFirestoreDateTime(sv.timestamp)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-blue-50 text-blue-700 text-xs px-2 py-0.5 font-medium">
                        {sv.imageCount || sv.imageUrls.length} photo
                        {(sv.imageCount || sv.imageUrls.length) === 1 ? '' : 's'}
                      </span>
                    </div>

                    {sv.imageUrls.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2 mt-3">
                        {sv.imageUrls.map((url, i) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setPreviewImage(url)}
                            className="block rounded-lg overflow-hidden border border-gray-100 hover:border-blue-300"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Site visit ${i + 1}`}
                              className="h-24 w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400 mt-2 italic">No images uploaded</p>
                    )}

                    {(sv.latitude || sv.longitude) && (
                      <a
                        href={`https://www.google.com/maps?q=${sv.latitude},${sv.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-blue-600 hover:underline mt-2 inline-block"
                      >
                        View on map
                      </a>
                    )}
                  </article>
                ))}
                {siteVisits.length === 0 && (
                  <p className="text-sm text-gray-500 text-center py-8">No site visits yet</p>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'siteVisits' && (
          <>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Site Visits</h2>
              <span className="text-xs text-gray-500">
                {filteredSiteVisits.length} of {scopedSiteVisits.length}
              </span>
            </div>

            <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Total visits', value: siteVisitStats.total, color: 'bg-blue-50 text-blue-700 border-blue-100' },
                { label: 'Photos uploaded', value: siteVisitStats.photos, color: 'bg-purple-50 text-purple-700 border-purple-100' },
                { label: 'Partners', value: siteVisitStats.partners, color: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
                { label: 'With GPS', value: siteVisitStats.withGps, color: 'bg-amber-50 text-amber-700 border-amber-100' },
              ].map((s) => (
                <div key={s.label} className={`rounded-xl border px-3 py-2 ${s.color}`}>
                  <p className="text-xs">{s.label}</p>
                  <p className="text-xl font-bold">{s.value}</p>
                </div>
              ))}
            </section>

            <section className="flex flex-wrap items-center gap-2">
              <input
                value={siteVisitSearch}
                onChange={(e) => setSiteVisitSearch(e.target.value)}
                placeholder="Search by lead or partner…"
                className="flex-1 min-w-[200px] rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
              <div className="flex gap-1">
                {(
                  [
                    ['all', 'All time'],
                    ['today', 'Today'],
                    ['week', '7d'],
                    ['month', '30d'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSiteVisitDateFilter(id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      siteVisitDateFilter === id ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              {filteredSiteVisits.map((sv) => {
                const photoCount = sv.imageCount || sv.imageUrls.length;
                return (
                  <article key={sv.id} className="rounded-xl bg-white border border-gray-100 p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 truncate">{sv.leadName || 'Site visit'}</p>
                        {sv.employeeName && (
                          <p className="text-xs text-blue-600 truncate">Partner: {sv.employeeName}</p>
                        )}
                        <p className="text-xs text-gray-400 mt-0.5">
                          {formatFirestoreDateTime(sv.timestamp)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-blue-50 text-blue-700 text-xs px-2 py-0.5 font-medium">
                        {photoCount} photo{photoCount === 1 ? '' : 's'}
                      </span>
                    </div>

                    {sv.imageUrls.length > 0 ? (
                      <div className="grid grid-cols-3 md:grid-cols-4 gap-2">
                        {sv.imageUrls.map((url, i) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setPreviewImage(url)}
                            className="block rounded-lg overflow-hidden border border-gray-100 hover:border-blue-300 transition-colors"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Site visit ${i + 1}`}
                              className="h-28 w-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.opacity = '0.3';
                              }}
                            />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-gray-400 italic">No images uploaded for this visit</p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-gray-600">
                      {sv.latitude != null && sv.longitude != null && (
                        <a
                          href={`https://www.google.com/maps?q=${sv.latitude},${sv.longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-600 hover:underline"
                        >
                          📍 View on map ({sv.latitude.toFixed(4)}, {sv.longitude.toFixed(4)})
                        </a>
                      )}
                      {sv.accuracy != null && (
                        <span>Accuracy: {Math.round(sv.accuracy)}m</span>
                      )}
                      {sv.taskId && (
                        <span className="text-gray-400">Lead ID: {sv.taskId.slice(0, 8)}…</span>
                      )}
                    </div>
                  </article>
                );
              })}
              {filteredSiteVisits.length === 0 && (
                <div className="text-center py-16 text-gray-400">
                  <svg className="w-12 h-12 mx-auto text-gray-200 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <p className="text-sm">No site visits found</p>
                  <p className="text-xs mt-1">
                    {siteVisits.length === 0
                      ? 'Submit a site visit from any lead to see it here'
                      : 'Try clearing filters'}
                  </p>
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'performance' && (
          <>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Performance</h2>
            <CpPerformanceCharts leads={scopedLeads} calls={calls} />
          </>
        )}

        {tab === 'profile' && (
          <>
            <section className="grid grid-cols-2 gap-3">
              <StatCard label="Total leads" value={stats.total} />
              <StatCard label="Calls" value={stats.calls} />
              <StatCard label="Converted" value={stats.converted} />
              <StatCard label="Partners" value={partners.length} />
            </section>
            {showAll ? (
              <section className="space-y-2">
                <h2 className="text-lg font-semibold text-gray-900">Registered partners</h2>
                {partners.map((p) => {
                  const c = getPartnerCountsFromLeads(leads, p.name);
                  return (
                    <article key={p.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm flex justify-between gap-3">
                      <div>
                        <p className="font-semibold text-gray-900">{p.name}</p>
                        <p className="text-xs text-gray-500">{p.email || p.phone} · {p.status}</p>
                      </div>
                      <div className="text-right text-xs text-gray-600">
                        <p>{c.leads} leads</p>
                        <p>{c.converted} converted</p>
                      </div>
                    </article>
                  );
                })}
              </section>
            ) : (
              <>
                <section className="rounded-xl bg-white border border-gray-100 p-6 shadow-sm text-center">
                  <h2 className="text-xl font-bold">{profile?.name ?? partnerName}</h2>
                </section>
                <button type="button" onClick={handleLogout} className="w-full rounded-lg border border-red-200 py-3 text-sm font-semibold text-red-600">
                  Log out
                </button>
              </>
            )}
          </>
        )}
      </main>


      <CpReferLeadDialog
        partnerName={partnerFilter || name}
        partnerOptions={showAll ? partnerOptions : []}
        open={referOpen}
        onClose={() => setReferOpen(false)}
      />
      <CpLeadActionsDialog
        lead={selectedLead}
        partnerName={actionPartnerName(selectedLead)}
        open={!!selectedLead}
        onClose={() => setSelectedLead(null)}
        calls={calls}
        followups={followups}
        siteVisits={siteVisits}
        onPreviewImage={setPreviewImage}
      />

      {previewImage && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewImage(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 text-white text-3xl leading-none"
            aria-label="Close preview"
          >
            ×
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewImage}
            alt="Site visit"
            className="max-h-[90vh] max-w-[95vw] rounded-lg object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

function getPartnerCountsFromLeads(leads: CpLead[], partnerName: string) {
  const scoped = leads.filter((l) => l.referredBy === partnerName);
  return {
    leads: scoped.length,
    converted: scoped.filter((l) => l.status === 'Converted').length,
  };
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-white border border-gray-100 p-4 shadow-sm text-center">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-xl font-bold text-gray-900">{value}</p>
    </div>
  );
}
