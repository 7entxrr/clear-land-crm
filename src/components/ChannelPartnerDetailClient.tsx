'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '@/lib/firebase';
import type { ChannelPartner } from '@/lib/firestore/channelPartners';
import { deleteChannelPartner } from '@/lib/firestore/channelPartners';
import { updateLead, type LeadStage as FsLeadStage } from '@/lib/firestore/leads';
import { writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';
import { formatFirestoreDateTime } from '@/lib/channel-partner/format';
import ChannelPartnerFormModal from '@/components/channel-partner/ChannelPartnerFormModal';
import { deleteStorageObject } from '@/lib/storage/uploadImage';
import { toast } from 'sonner';

type LeadRow = {
  id: string;
  name: string;
  phone: string;
  status: string;
  stage: string;
  project: string;
  createdAt: Timestamp | null;
  source: string;
};

const LEAD_STAGES = [
  'New',
  'Open',
  'Follow',
  'Unfollow',
  'Untouched',
  'On Followup',
  'Ringing',
  'Site Visit Done',
  'Re-visit Scheduled',
] as const;
type LeadStage = (typeof LEAD_STAGES)[number];
type StageFilter = 'All' | LeadStage;

const STAGE_STYLE: Record<LeadStage, { bg: string; text: string; bar: string; dot: string }> = {
  New: { bg: 'bg-blue-50', text: 'text-blue-700', bar: 'bg-blue-500', dot: '#3b82f6' },
  Open: { bg: 'bg-emerald-50', text: 'text-emerald-700', bar: 'bg-emerald-500', dot: '#10b981' },
  Follow: { bg: 'bg-sky-50', text: 'text-sky-700', bar: 'bg-sky-500', dot: '#0ea5e9' },
  Unfollow: { bg: 'bg-slate-50', text: 'text-slate-700', bar: 'bg-slate-500', dot: '#64748b' },
  Untouched: { bg: 'bg-amber-50', text: 'text-amber-700', bar: 'bg-amber-500', dot: '#f59e0b' },
  'On Followup': { bg: 'bg-rose-50', text: 'text-rose-700', bar: 'bg-rose-500', dot: '#f43f5e' },
  Ringing: { bg: 'bg-teal-50', text: 'text-teal-700', bar: 'bg-teal-500', dot: '#14b8a6' },
  'Site Visit Done': { bg: 'bg-indigo-50', text: 'text-indigo-700', bar: 'bg-indigo-500', dot: '#6366f1' },
  'Re-visit Scheduled': { bg: 'bg-pink-50', text: 'text-pink-700', bar: 'bg-pink-500', dot: '#ec4899' },
};

function normalizeStage(value: unknown): LeadStage {
  const raw = String(value ?? '').trim();
  const found = LEAD_STAGES.find((s) => s.toLowerCase() === raw.toLowerCase());
  return found ?? 'New';
}

type CallRow = {
  id: string;
  leadId: string;
  leadName: string;
  note: string;
  timestamp: Timestamp | null;
};

type FollowupRow = {
  id: string;
  leadId: string;
  leadName: string;
  note: string;
  status: string;
  scheduledDate: Timestamp | null;
};

type SiteVisitRow = {
  id: string;
  leadName: string;
  taskId: string;
  imageUrls: string[];
  imageCount: number;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  timestamp: Timestamp | null;
};

type ActivityItem = {
  id: string;
  type: 'lead' | 'call' | 'followup' | 'visit';
  title: string;
  subtitle?: string;
  at: Timestamp | null;
};

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(key: string) {
  const [y, m] = key.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m) - 1]} ${y?.slice(2)}`;
}

export default function ChannelPartnerDetailClient() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const id = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  const [partner, setPartner] = useState<ChannelPartner | null>(null);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [followups, setFollowups] = useState<FollowupRow[]>([]);
  const [siteVisits, setSiteVisits] = useState<SiteVisitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [updatingLeadId, setUpdatingLeadId] = useState<string | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [deleting, setDeleting] = useState(false);

  const handleDeletePartner = async () => {
    if (!partner) return;
    if (
      !confirm(
        `Delete channel partner "${partner.name}"? This removes the partner record only — leads they referred are kept.`,
      )
    )
      return;
    setDeleting(true);
    try {
      await deleteChannelPartner(partner.id);
      if (partner.profileImagePath) {
        void deleteStorageObject(partner.profileImagePath);
      }
      toast.success('Channel partner deleted');
      router.push('/channel-partners');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete channel partner');
    } finally {
      setDeleting(false);
    }
  };

  const handleStageChange = async (leadId: string, newStage: LeadStage) => {
    const previous = leads.find((l) => l.id === leadId)?.stage;
    if (previous === newStage) return;
    setUpdatingLeadId(leadId);
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, stage: newStage } : l)));
    try {
      await updateLead(leadId, { leadStage: newStage as FsLeadStage });
      toast.success(`Stage updated to ${newStage}`);
      const leadName = leads.find((l) => l.id === leadId)?.name || 'lead';
      await writeActivityLogSafe(
        {
          details: `Updated stage of ${leadName} → ${newStage}${
            partner ? ` (partner ${partner.name})` : ''
          }`,
          executive: user?.displayName || user?.email || 'Admin',
          stage: newStage,
          logsType: 'Lead Stage',
          entityType: 'lead',
        },
        { silent: true },
      );
    } catch (err) {
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId && previous ? { ...l, stage: previous } : l)),
      );
      toast.error(err instanceof Error ? err.message : 'Failed to update stage');
    } finally {
      setUpdatingLeadId(null);
    }
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    (async () => {
      try {
        const snap = await getDoc(doc(db, 'channelPartners', id));
        if (!snap.exists()) {
          if (!cancelled) {
            setNotFound(true);
            setLoading(false);
          }
          return;
        }
        const partnerDoc = { id: snap.id, ...(snap.data() as Omit<ChannelPartner, 'id'>) };
        if (cancelled) return;
        setPartner(partnerDoc);

        const name = partnerDoc.name;
        const [leadsSnap, callsSnap, followupsSnap, siteVisitsSnap] = await Promise.all([
          getDocs(query(collection(db, 'leads'), orderBy('createdAt', 'desc'))),
          getDocs(query(collection(db, 'calls'), orderBy('timestamp', 'desc'))),
          getDocs(query(collection(db, 'followups'), orderBy('scheduledDate', 'desc'))),
          getDocs(query(collection(db, 'siteVisits'), orderBy('timestamp', 'desc'))),
        ]);

        if (cancelled) return;

        const partnerLeads: LeadRow[] = [];
        leadsSnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const partnerRef = String(data.referredBy ?? data.channelPartner ?? '').trim();
          if (partnerRef !== name) return;
          partnerLeads.push({
            id: d.id,
            name: String(data.name ?? ''),
            phone: String(data.phone ?? data.primaryNo ?? ''),
            status: String(data.status ?? 'New'),
            stage: normalizeStage(data.leadStage ?? data.stage ?? data.status),
            project: String(data.project ?? ''),
            createdAt: (data.createdAt as Timestamp) ?? null,
            source: String(data.source ?? ''),
          });
        });
        const leadIds = new Set(partnerLeads.map((l) => l.id));
        const leadNames = new Set(partnerLeads.map((l) => l.name));

        const partnerCalls: CallRow[] = [];
        callsSnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          if (String(data.partnerName ?? '').trim() !== name) return;
          partnerCalls.push({
            id: d.id,
            leadId: String(data.leadId ?? ''),
            leadName: String(data.leadName ?? ''),
            note: String(data.note ?? ''),
            timestamp: (data.timestamp as Timestamp) ?? null,
          });
        });

        const partnerFollowups: FollowupRow[] = [];
        followupsSnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          if (String(data.partnerName ?? '').trim() !== name) return;
          partnerFollowups.push({
            id: d.id,
            leadId: String(data.leadId ?? ''),
            leadName: String(data.leadName ?? ''),
            note: String(data.note ?? ''),
            status: String(data.status ?? 'Pending'),
            scheduledDate: (data.scheduledDate as Timestamp) ?? null,
          });
        });

        const partnerSiteVisits: SiteVisitRow[] = [];
        siteVisitsSnap.forEach((d) => {
          const data = d.data() as Record<string, unknown>;
          const empName = String(data.employeeName ?? data.partnerName ?? '').trim();
          const taskId = String(data.taskId ?? '');
          const lName = String(data.leadName ?? '');
          const matchesPartner = empName === name;
          const matchesLead = taskId && leadIds.has(taskId);
          const matchesLeadName = lName && leadNames.has(lName);
          if (!matchesPartner && !matchesLead && !matchesLeadName) return;
          const imageUrls = Array.isArray(data.imageUrls) ? (data.imageUrls as string[]) : [];
          partnerSiteVisits.push({
            id: d.id,
            leadName: lName,
            taskId,
            imageUrls,
            imageCount: Number(data.imageCount ?? imageUrls.length),
            latitude: data.latitude != null ? Number(data.latitude) : undefined,
            longitude: data.longitude != null ? Number(data.longitude) : undefined,
            accuracy: data.accuracy != null ? Number(data.accuracy) : undefined,
            timestamp: (data.timestamp as Timestamp) ?? null,
          });
        });

        setLeads(partnerLeads);
        setCalls(partnerCalls);
        setFollowups(partnerFollowups);
        setSiteVisits(partnerSiteVisits);
      } catch (err) {
        console.error('Failed to load partner detail', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  const totalPhotos = useMemo(
    () => siteVisits.reduce((sum, sv) => sum + (sv.imageCount || sv.imageUrls.length), 0),
    [siteVisits],
  );

  const allImages = useMemo(() => {
    const out: {
      url: string;
      leadName: string;
      at: Timestamp | null;
      latitude?: number;
      longitude?: number;
      accuracy?: number;
    }[] = [];
    siteVisits.forEach((sv) => {
      sv.imageUrls.forEach((url) =>
        out.push({
          url,
          leadName: sv.leadName,
          at: sv.timestamp,
          latitude: sv.latitude,
          longitude: sv.longitude,
          accuracy: sv.accuracy,
        }),
      );
    });
    return out;
  }, [siteVisits]);

  const leadsByStage = useMemo(() => {
    const map = new Map<LeadStage, number>();
    leads.forEach((l) => {
      const s = l.stage as LeadStage;
      map.set(s, (map.get(s) ?? 0) + 1);
    });
    return LEAD_STAGES.filter((s) => (map.get(s) ?? 0) > 0).map((name) => ({
      name,
      value: map.get(name) ?? 0,
    }));
  }, [leads]);

  const stageCounts = useMemo(() => {
    const out: Record<LeadStage, number> = {
      New: 0,
      Open: 0,
      Follow: 0,
      Unfollow: 0,
      Untouched: 0,
      'On Followup': 0,
      Ringing: 0,
      'Site Visit Done': 0,
      'Re-visit Scheduled': 0,
    };
    leads.forEach((l) => {
      const s = l.stage as LeadStage;
      out[s] = (out[s] ?? 0) + 1;
    });
    return out;
  }, [leads]);

  const [stageFilter, setStageFilter] = useState<StageFilter>('All');
  const visibleLeadIds = useMemo(() => {
    const set = new Set<string>();
    leads.forEach((l) => {
      if (stageFilter === 'All' || l.stage === stageFilter) set.add(l.id);
    });
    return set;
  }, [leads, stageFilter]);

  const monthly = useMemo(() => {
    const map = new Map<string, { month: string; leads: number; calls: number; visits: number }>();
    const upsert = (k: string) => {
      if (!map.has(k)) map.set(k, { month: monthLabel(k), leads: 0, calls: 0, visits: 0 });
      return map.get(k)!;
    };
    leads.forEach((l) => {
      if (!l.createdAt) return;
      upsert(monthKey(l.createdAt.toDate())).leads += 1;
    });
    calls.forEach((c) => {
      if (!c.timestamp) return;
      upsert(monthKey(c.timestamp.toDate())).calls += 1;
    });
    siteVisits.forEach((sv) => {
      if (!sv.timestamp) return;
      upsert(monthKey(sv.timestamp.toDate())).visits += 1;
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-6).map(([, v]) => v);
  }, [leads, calls, siteVisits]);

  const conversionFunnel = useMemo(() => {
    const total = leads.length;
    const contacted =
      stageCounts.Follow +
      stageCounts['On Followup'] +
      stageCounts.Ringing +
      stageCounts['Site Visit Done'] +
      stageCounts['Re-visit Scheduled'];
    const visited = stageCounts['Site Visit Done'] + stageCounts['Re-visit Scheduled'];
    return [
      { stage: 'Leads', value: total },
      { stage: 'Contacted', value: contacted },
      { stage: 'Visited', value: visited },
    ];
  }, [leads.length, stageCounts]);

  const leadDetails = useMemo(() => {
    return leads.map((lead) => {
      const leadCalls = calls.filter((c) => c.leadId === lead.id || c.leadName === lead.name);
      const leadFollowups = followups.filter(
        (f) => f.leadId === lead.id || f.leadName === lead.name,
      );
      const leadVisits = siteVisits.filter(
        (sv) => sv.taskId === lead.id || sv.leadName === lead.name,
      );
      const photos = leadVisits.reduce(
        (sum, sv) => sum + (sv.imageCount || sv.imageUrls.length),
        0,
      );
      const lastVisit = leadVisits[0]?.timestamp ?? null;
      return {
        lead,
        calls: leadCalls,
        followups: leadFollowups,
        visits: leadVisits,
        photos,
        lastVisit,
      };
    });
  }, [leads, calls, followups, siteVisits]);

  const [expandedLeads, setExpandedLeads] = useState<Set<string>>(new Set());
  const toggleLead = (id: string) =>
    setExpandedLeads((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const activity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];
    leads.forEach((l) =>
      items.push({
        id: `lead-${l.id}`,
        type: 'lead',
        title: `New lead referred: ${l.name || 'Unknown'}`,
        subtitle: [l.phone, l.project, l.stage].filter(Boolean).join(' · '),
        at: l.createdAt,
      }),
    );
    calls.forEach((c) =>
      items.push({
        id: `call-${c.id}`,
        type: 'call',
        title: `Logged call${c.leadName ? ` with ${c.leadName}` : ''}`,
        subtitle: c.note || undefined,
        at: c.timestamp,
      }),
    );
    followups.forEach((f) =>
      items.push({
        id: `fu-${f.id}`,
        type: 'followup',
        title: `Follow-up ${f.status.toLowerCase()}${f.leadName ? ` · ${f.leadName}` : ''}`,
        subtitle: f.note || undefined,
        at: f.scheduledDate,
      }),
    );
    siteVisits.forEach((sv) =>
      items.push({
        id: `sv-${sv.id}`,
        type: 'visit',
        title: `Site visit${sv.leadName ? ` at ${sv.leadName}` : ''}`,
        subtitle: `${sv.imageCount || sv.imageUrls.length} photo${
          (sv.imageCount || sv.imageUrls.length) === 1 ? '' : 's'
        }${sv.latitude && sv.longitude ? ' · GPS captured' : ''}`,
        at: sv.timestamp,
      }),
    );
    items.sort((a, b) => {
      const ta = a.at?.toMillis?.() ?? 0;
      const tb = b.at?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return items.slice(0, 30);
  }, [leads, calls, followups, siteVisits]);

  if (!id || notFound) {
    return (
      <div className="p-6">
        <button
          type="button"
          onClick={() => router.push('/channel-partners')}
          className="text-sm text-blue-600 hover:underline mb-3"
        >
          ← Back to channel partners
        </button>
        <p className="text-gray-500">Channel partner not found.</p>
      </div>
    );
  }

  if (loading || !partner) {
    return (
      <div className="p-6 text-gray-400 text-sm">Loading channel partner…</div>
    );
  }

  const tel = partner.phone || '';
  const waPhone = tel.replace(/[^\d]/g, '');
  const initial = (partner.name || '?').trim().charAt(0).toUpperCase();
  const conversionRate = leads.length
    ? Math.round((conversionFunnel[2].value / leads.length) * 100)
    : 0;

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <nav className="text-sm text-gray-500">
        <Link href="/channel-partners" className="text-blue-600 hover:underline">
          Channel Partners
        </Link>
        <span className="mx-2">/</span>
        <span className="text-gray-700">{partner.name}</span>
      </nav>

      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="h-16 w-16 shrink-0 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-semibold text-2xl">
            {partner.profileImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={partner.profileImageUrl}
                alt={partner.name}
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              initial
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold text-gray-900 truncate">{partner.name}</h1>
            <p className="text-sm text-gray-500">
              {partner.companyName || 'Independent partner'}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
              <span>{partner.phone}</span>
              {partner.email && <span>· {partner.email}</span>}
              {partner.city && (
                <span>
                  · {partner.city}
                  {partner.area ? `, ${partner.area}` : ''}
                </span>
              )}
              {partner.experience && <span>· {partner.experience}</span>}
              {partner.reraNumber && <span>· RERA: {partner.reraNumber}</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  partner.status === 'Active'
                    ? 'bg-emerald-100 text-emerald-700'
                    : partner.status === 'Inactive'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {partner.status}
              </span>
              <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-0.5">
                Joined {formatFirestoreDateTime(partner.createdAt)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowEditModal(true)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              ✏️ Edit Details
            </button>
            <a
              href={`tel:${tel}`}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              📞 Call
            </a>
            <a
              href={`https://wa.me/${waPhone}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-green-200 px-3 py-1.5 text-sm font-medium text-green-700 hover:bg-green-50"
            >
              💬 WhatsApp
            </a>
            {partner.email && (
              <a
                href={`mailto:${partner.email}`}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                ✉️ Email
              </a>
            )}
            <button
              type="button"
              onClick={handleDeletePartner}
              disabled={deleting}
              className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {deleting ? 'Deleting…' : '🗑 Delete'}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiTile label="Total leads" value={leads.length} color="blue" />
          <KpiTile label="Calls" value={calls.length} color="indigo" />
          <KpiTile label="Follow-ups" value={followups.length} color="amber" />
          <KpiTile label="Site visits" value={siteVisits.length} color="emerald" />
          <KpiTile label="Photos" value={totalPhotos} color="purple" />
          <KpiTile label="Conversion" value={`${conversionRate}%`} color="rose" />
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ChartCard title="Activity (last 6 months)">
          {monthly.length === 0 ? (
            <ChartEmpty />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="leads" stroke="#3b82f6" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="calls" stroke="#f59e0b" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="visits" stroke="#10b981" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
          <Legend
            entries={[
              { label: 'Leads', color: '#3b82f6' },
              { label: 'Calls', color: '#f59e0b' },
              { label: 'Visits', color: '#10b981' },
            ]}
          />
        </ChartCard>

        <ChartCard title="Leads by stage">
          {leadsByStage.length === 0 ? (
            <ChartEmpty />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={leadsByStage}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {leadsByStage.map((entry, i) => (
                    <Cell key={i} fill={STAGE_STYLE[entry.name].dot} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
          <Legend
            entries={leadsByStage.map((s) => ({
              label: `${s.name} (${s.value})`,
              color: STAGE_STYLE[s.name].dot,
            }))}
          />
        </ChartCard>

        <ChartCard title="Conversion funnel">
          {leads.length === 0 ? (
            <ChartEmpty />
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={conversionFunnel} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis type="category" dataKey="stage" tick={{ fontSize: 11 }} width={80} />
                <Tooltip />
                <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                  {conversionFunnel.map((_, i) => (
                    <Cell key={i} fill={['#3b82f6', '#f59e0b', '#10b981'][i]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </section>

      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">Site visit photos</h2>
          <span className="text-xs text-gray-500">
            {allImages.length} image{allImages.length === 1 ? '' : 's'} across {siteVisits.length} visit
            {siteVisits.length === 1 ? '' : 's'}
          </span>
        </div>
        {allImages.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-400">
            No site visit photos uploaded yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {allImages.map((img, i) => {
              const hasLocation = img.latitude != null && img.longitude != null;
              return (
                <div
                  key={`${img.url}-${i}`}
                  className="rounded-lg overflow-hidden border border-gray-100 bg-white shadow-sm hover:border-blue-300"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewImage(img.url)}
                    className="block w-full group"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.url}
                      alt={`Visit ${i + 1}`}
                      className="h-28 w-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </button>
                  <div className="px-2 py-2 space-y-1">
                    {img.leadName && (
                      <p className="text-[11px] text-gray-700 font-medium truncate">
                        {img.leadName}
                      </p>
                    )}
                    <p className="text-[10px] text-gray-400">
                      {formatFirestoreDateTime(img.at)}
                    </p>
                    {hasLocation ? (
                      <a
                        href={`https://www.google.com/maps?q=${img.latitude},${img.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-start gap-1 text-[10px] text-blue-600 hover:underline"
                        title="Open in Google Maps"
                      >
                        <span>📍</span>
                        <span className="truncate">
                          {img.latitude!.toFixed(4)}, {img.longitude!.toFixed(4)}
                          {img.accuracy != null ? ` · ±${Math.round(img.accuracy)}m` : ''}
                        </span>
                      </a>
                    ) : (
                      <p className="text-[10px] text-gray-400 italic">No location</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">Leads</h2>
          <span className="text-xs text-gray-500">
            {leadDetails.filter((d) => visibleLeadIds.has(d.lead.id)).length} of{' '}
            {leadDetails.length}
          </span>
        </div>

        <div className="-mx-5 mb-4 px-5 border-b border-gray-100 overflow-x-auto">
          <div className="flex gap-1 min-w-max">
            <StageTab
              label="All"
              count={leads.length}
              active={stageFilter === 'All'}
              barClass="bg-gray-900"
              onClick={() => setStageFilter('All')}
            />
            {LEAD_STAGES.map((s) => (
              <StageTab
                key={s}
                label={s.toUpperCase()}
                count={stageCounts[s] ?? 0}
                active={stageFilter === s}
                barClass={STAGE_STYLE[s].bar}
                onClick={() => setStageFilter(s)}
              />
            ))}
          </div>
        </div>

        {leadDetails.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-400">
            No leads referred yet.
          </div>
        ) : leadDetails.filter((d) => visibleLeadIds.has(d.lead.id)).length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-400">
            No leads in stage <strong>{stageFilter}</strong>.
          </div>
        ) : (
          <div className="space-y-3">
            {leadDetails
              .filter((d) => visibleLeadIds.has(d.lead.id))
              .map(({ lead, calls: lc, followups: lf, visits: lv, photos, lastVisit }) => {
              const isOpen = expandedLeads.has(lead.id);
              const stage = lead.stage as LeadStage;
              const stageStyle = STAGE_STYLE[stage];
              const leadWaPhone = lead.phone.replace(/[^\d]/g, '');
              const isUpdating = updatingLeadId === lead.id;
              return (
                <article key={lead.id} className="rounded-xl border border-gray-100">
                  <div className="w-full flex flex-wrap items-center gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleLead(lead.id)}
                      className="flex-1 min-w-[180px] text-left hover:opacity-90"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-gray-900">{lead.name || '—'}</p>
                      </div>
                      <p className="text-xs text-gray-500">
                        {lead.phone}
                        {lead.project ? ` · ${lead.project}` : ''}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        Created {formatFirestoreDateTime(lead.createdAt)}
                      </p>
                    </button>

                    <div className="flex items-center gap-2">
                      <div
                        className={`relative rounded-md px-1 py-0.5 ${stageStyle.bg} ring-1 ring-inset ring-gray-200`}
                      >
                        <select
                          value={stage}
                          disabled={isUpdating}
                          onChange={(e) =>
                            handleStageChange(lead.id, e.target.value as LeadStage)
                          }
                          className={`appearance-none bg-transparent pr-6 pl-2 py-1 text-xs font-semibold focus:outline-none ${stageStyle.text} disabled:opacity-50`}
                        >
                          {LEAD_STAGES.map((s) => (
                            <option key={s} value={s} className="text-gray-900">
                              {s}
                            </option>
                          ))}
                        </select>
                        <span
                          className={`pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-[9px] ${stageStyle.text}`}
                        >
                          ▼
                        </span>
                      </div>
                      {isUpdating && (
                        <span className="text-[10px] text-gray-400">Saving…</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleLead(lead.id)}
                      className="flex items-center gap-2 text-[11px] ml-auto"
                    >
                      <span className="rounded-md bg-amber-50 text-amber-700 px-2 py-1">
                        📞 {lc.length}
                      </span>
                      <span className="rounded-md bg-indigo-50 text-indigo-700 px-2 py-1">
                        ⏰ {lf.length}
                      </span>
                      <span className="rounded-md bg-emerald-50 text-emerald-700 px-2 py-1">
                        🏠 {lv.length}
                      </span>
                      <span className="rounded-md bg-purple-50 text-purple-700 px-2 py-1">
                        🖼️ {photos}
                      </span>
                      <span className="text-gray-400 ml-1">
                        {isOpen ? '▲' : '▼'}
                      </span>
                    </button>
                  </div>

                  {isOpen && (
                    <div className="border-t border-gray-100 px-4 py-4 space-y-4">
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={`tel:${lead.phone}`}
                          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        >
                          📞 Call lead
                        </a>
                        <a
                          href={`https://wa.me/${leadWaPhone}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg border border-green-200 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-50"
                        >
                          💬 WhatsApp
                        </a>
                        {lastVisit && (
                          <span className="ml-auto text-[11px] text-gray-500 self-center">
                            Last visit: {formatFirestoreDateTime(lastVisit)}
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="text-xs font-semibold uppercase text-gray-400 mb-2">
                          Site visits ({lv.length})
                        </p>
                        {lv.length === 0 ? (
                          <p className="text-xs text-gray-400 italic">No site visits for this lead.</p>
                        ) : (
                          <div className="space-y-3">
                            {lv.map((sv) => {
                              const count = sv.imageCount || sv.imageUrls.length;
                              return (
                                <div
                                  key={sv.id}
                                  className="rounded-lg bg-gray-50 border border-gray-100 p-3"
                                >
                                  <div className="flex items-start justify-between gap-2 mb-2">
                                    <p className="text-xs text-gray-600">
                                      {formatFirestoreDateTime(sv.timestamp)}
                                    </p>
                                    <span className="text-[10px] rounded-full bg-blue-100 text-blue-700 px-2 py-0.5 font-medium">
                                      {count} photo{count === 1 ? '' : 's'}
                                    </span>
                                  </div>
                                  {sv.imageUrls.length > 0 && (
                                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-1.5">
                                      {sv.imageUrls.map((url, i) => (
                                        <button
                                          key={url}
                                          type="button"
                                          onClick={() => setPreviewImage(url)}
                                          className="block rounded overflow-hidden border border-gray-200 hover:border-blue-300"
                                        >
                                          {/* eslint-disable-next-line @next/next/no-img-element */}
                                          <img
                                            src={url}
                                            alt={`Visit ${i + 1}`}
                                            className="h-16 w-full object-cover"
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                  {sv.latitude != null && sv.longitude != null && (
                                    <a
                                      href={`https://www.google.com/maps?q=${sv.latitude},${sv.longitude}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="mt-2 inline-block text-[11px] text-blue-600 hover:underline"
                                    >
                                      📍 View on map
                                    </a>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs font-semibold uppercase text-gray-400 mb-2">
                            Calls ({lc.length})
                          </p>
                          {lc.length === 0 ? (
                            <p className="text-xs text-gray-400 italic">No calls logged.</p>
                          ) : (
                            <ul className="space-y-1.5">
                              {lc.map((c) => (
                                <li
                                  key={c.id}
                                  className="rounded-md bg-amber-50 border border-amber-100 px-2 py-1.5 text-xs text-gray-700"
                                >
                                  <p>{c.note || 'Call'}</p>
                                  <p className="text-[10px] text-gray-500">
                                    {formatFirestoreDateTime(c.timestamp)}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div>
                          <p className="text-xs font-semibold uppercase text-gray-400 mb-2">
                            Follow-ups ({lf.length})
                          </p>
                          {lf.length === 0 ? (
                            <p className="text-xs text-gray-400 italic">No follow-ups scheduled.</p>
                          ) : (
                            <ul className="space-y-1.5">
                              {lf.map((f) => (
                                <li
                                  key={f.id}
                                  className="rounded-md bg-indigo-50 border border-indigo-100 px-2 py-1.5 text-xs text-gray-700"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <p>{f.note || 'Follow-up'}</p>
                                    <span
                                      className={`text-[10px] rounded-full px-1.5 py-0.5 font-medium ${
                                        f.status === 'Completed'
                                          ? 'bg-emerald-100 text-emerald-700'
                                          : 'bg-amber-100 text-amber-700'
                                      }`}
                                    >
                                      {f.status}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-gray-500">
                                    {formatFirestoreDateTime(f.scheduledDate)}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">Activity log</h2>
          <span className="text-xs text-gray-500">Showing latest {activity.length}</span>
        </div>
        {activity.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-400">
            No activity recorded yet.
          </div>
        ) : (
          <ol className="relative border-l border-gray-200 ml-3 space-y-4">
            {activity.map((a) => (
              <li key={a.id} className="ml-4">
                <span
                  className={`absolute -left-[7px] mt-1 h-3 w-3 rounded-full border-2 border-white ${
                    a.type === 'lead'
                      ? 'bg-blue-500'
                      : a.type === 'call'
                      ? 'bg-amber-500'
                      : a.type === 'followup'
                      ? 'bg-indigo-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <p className="text-sm font-medium text-gray-900">{a.title}</p>
                {a.subtitle && <p className="text-xs text-gray-500 mt-0.5">{a.subtitle}</p>}
                <p className="text-[11px] text-gray-400 mt-0.5">{formatFirestoreDateTime(a.at)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <ChannelPartnerFormModal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        partner={partner}
        onSaved={() => {
          setReloadKey((k) => k + 1);
          setShowEditModal(false);
        }}
      />

      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewImage(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewImage}
            alt="Preview"
            className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg"
          />
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 text-white text-3xl"
            aria-label="Close preview"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function KpiTile({
  label,
  value,
  color,
}: {
  label: string;
  value: number | string;
  color: 'blue' | 'indigo' | 'amber' | 'emerald' | 'purple' | 'rose';
}) {
  const styles: Record<typeof color, string> = {
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100',
    amber: 'bg-amber-50 text-amber-700 border-amber-100',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    purple: 'bg-purple-50 text-purple-700 border-purple-100',
    rose: 'bg-rose-50 text-rose-700 border-rose-100',
  };
  return (
    <div className={`rounded-xl border p-3 ${styles[color]}`}>
      <p className="text-[11px] uppercase tracking-wide opacity-80">{label}</p>
      <p className="text-xl font-semibold mt-0.5">{value}</p>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-white border border-gray-100 shadow-sm p-4">
      <p className="text-sm font-semibold text-gray-800 mb-3">{title}</p>
      {children}
    </div>
  );
}

function ChartEmpty() {
  return (
    <div className="h-[240px] flex items-center justify-center text-xs text-gray-400">
      No data yet
    </div>
  );
}

function StageTab({
  label,
  count,
  active,
  barClass,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  barClass: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative whitespace-nowrap px-3 pt-3 pb-2 text-[11px] font-semibold tracking-wide ${
        active ? 'text-gray-900' : 'text-gray-500 hover:text-gray-700'
      }`}
    >
      <span className={`absolute top-0 left-2 right-2 h-1 rounded-b-full ${barClass}`} />
      {label}
      <span className="ml-1 text-gray-400 font-normal">({count})</span>
    </button>
  );
}

function Legend({ entries }: { entries: { label: string; color: string }[] }) {
  if (entries.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
      {entries.map((e) => (
        <span key={e.label} className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: e.color }} />
          {e.label}
        </span>
      ))}
    </div>
  );
}
