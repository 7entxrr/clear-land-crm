'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  doc,
  getDoc,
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
import type { Employee } from '@/lib/firestore/employees';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import { getCalls, type Call } from '@/lib/firestore/calls';
import { getMeetings, type Meeting } from '@/lib/firestore/meetings';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { getBookings, isSiteVisitBookingStatus, type Booking } from '@/lib/firestore/bookings';
import EmployeeAttendanceCalendar from './EmployeeAttendanceCalendar';

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatDateTime(value: Timestamp | null | undefined): string {
  if (!value) return '—';
  try {
    return value.toDate().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(key: string) {
  const [y, m] = key.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m) - 1]} ${y?.slice(2)}`;
}

// Same stage palette as the channel partner overview so the two screens feel
// like siblings.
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

type ActivityItem = {
  id: string;
  type: 'lead' | 'call' | 'meeting' | 'task' | 'booking';
  title: string;
  subtitle?: string;
  at: Timestamp | null;
};

// ─── Component ──────────────────────────────────────────────────────────────

export default function EmployeeDetailClient() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [stageFilter, setStageFilter] = useState<StageFilter>('All');
  const [expandedLeads, setExpandedLeads] = useState<Set<string>>(new Set());
  const [apiStats, setApiStats] = useState<{
    leadsAssigned: number;
    leadsBooked: number;
    tasksOverdue: number;
    siteVisitsDone: number;
    bookingValue: number;
    attendanceDays: number;
  } | null>(null);

  // Load the employee + every collection we filter against. Each fetch is
  // wrapped in `.catch(() => [])` so a single missing collection doesn't
  // blank the whole overview.
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    (async () => {
      try {
        const snap = await getDoc(doc(db, 'employees', id));
        if (!snap.exists()) {
          if (!cancelled) {
            setNotFound(true);
            setLoading(false);
          }
          return;
        }
        const emp = { id: snap.id, ...(snap.data() as Omit<Employee, 'id'>) };
        if (cancelled) return;
        setEmployee(emp);

        const [allLeads, allCalls, allMeetings, allTasks, allBookings] = await Promise.all([
          getLeads().catch(() => [] as Lead[]),
          getCalls().catch(() => [] as Call[]),
          getMeetings().catch(() => [] as Meeting[]),
          getTasks().catch(() => [] as Task[]),
          getBookings().catch(() => [] as Booking[]),
        ]);
        if (cancelled) return;
        setLeads(allLeads);
        setCalls(allCalls);
        setMeetings(allMeetings);
        setTasks(allTasks);
        setBookings(allBookings);
      } catch (err) {
        console.error('Failed to load employee detail', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Mirror the table's API-driven KPI panel so the deep-dive shows the same
  // last-30-days numbers users were already comparing against.
  useEffect(() => {
    if (!employee) {
      setApiStats(null);
      return;
    }
    const params = new URLSearchParams({ name: employee.name, range: 'last-30' });
    if (employee.email) params.set('email', employee.email);
    fetch(`/api/analytics/agent?${params}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setApiStats({
          leadsAssigned: data.leadsAssigned,
          leadsBooked: data.leadsBooked,
          tasksOverdue: data.tasksOverdue,
          siteVisitsDone: data.siteVisitsDone,
          bookingValue: data.bookingValue,
          attendanceDays: data.attendanceDays,
        });
      })
      .catch(() => setApiStats(null));
  }, [employee]);

  // Match-by-name/email; employees show up across collections under several
  // different field names so we cast a wide net.
  const empLeads = useMemo(() => {
    if (!employee) return [];
    const name = employee.name;
    const email = employee.email;
    return leads.filter((l) =>
      [l.assignedTo, l.salesAgent, l.preSalesAgent]
        .filter(Boolean)
        .some((v) => v === name || v === email),
    );
  }, [leads, employee]);

  const empCalls = useMemo(() => {
    if (!employee) return [];
    return calls.filter((c) => c.agentId === employee.id || c.agentName === employee.name);
  }, [calls, employee]);

  const empMeetings = useMemo(() => {
    if (!employee) return [];
    return meetings.filter(
      (m) => m.agentId === employee.id || m.agentName === employee.name,
    );
  }, [meetings, employee]);

  const empTasks = useMemo(() => {
    if (!employee) return [];
    return tasks.filter(
      (t) =>
        t.assignedTo === employee.id ||
        t.assignedTo === employee.email ||
        t.assignedTo === employee.name ||
        t.assigneeName === employee.name,
    );
  }, [tasks, employee]);

  const empBookings = useMemo(() => {
    if (!employee) return [];
    return bookings.filter(
      (b) => b.agentId === employee.id || b.agentName === employee.name,
    );
  }, [bookings, employee]);

  const completedTasks = empTasks.filter((t) => t.status === 'Done' || Boolean(t.completedAt));
  const overdueTasks = empTasks.filter((t) => {
    if (t.status === 'Done' || t.completedAt) return false;
    const due = t.dueDate?.toDate?.();
    return !!due && due.getTime() < Date.now();
  });
  const completedVisits = empBookings.filter((b) => b.status === 'Completed');
  const offlineCalls = empCalls.filter((c) => c.kind === 'offline');
  const ivrCalls = empCalls.filter((c) => c.kind === 'ivr');
  const totalCallSeconds = empCalls.reduce((sum, c) => sum + (c.durationSec ?? 0), 0);

  const leadsByStage = useMemo(() => {
    const map = new Map<LeadStage, number>();
    empLeads.forEach((l) => {
      const stage = normalizeStage(l.leadStage ?? l.status);
      map.set(stage, (map.get(stage) ?? 0) + 1);
    });
    return LEAD_STAGES.filter((s) => (map.get(s) ?? 0) > 0).map((name) => ({
      name,
      value: map.get(name) ?? 0,
    }));
  }, [empLeads]);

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
    empLeads.forEach((l) => {
      const s = normalizeStage(l.leadStage ?? l.status);
      out[s] += 1;
    });
    return out;
  }, [empLeads]);

  const visibleLeadIds = useMemo(() => {
    const set = new Set<string>();
    empLeads.forEach((l) => {
      const s = normalizeStage(l.leadStage ?? l.status);
      if (stageFilter === 'All' || s === stageFilter) set.add(l.id);
    });
    return set;
  }, [empLeads, stageFilter]);

  const monthly = useMemo(() => {
    const map = new Map<string, { month: string; leads: number; calls: number; visits: number }>();
    const upsert = (k: string) => {
      if (!map.has(k)) map.set(k, { month: monthLabel(k), leads: 0, calls: 0, visits: 0 });
      return map.get(k)!;
    };
    empLeads.forEach((l) => {
      if (!l.createdAt) return;
      upsert(monthKey(l.createdAt.toDate())).leads += 1;
    });
    empCalls.forEach((c) => {
      const ts = c.callAt ?? c.createdAt;
      if (!ts) return;
      upsert(monthKey(ts.toDate())).calls += 1;
    });
    empBookings.forEach((b) => {
      const ts = b.visitDate ?? b.bookingDate ?? b.createdAt;
      if (!ts) return;
      upsert(monthKey(ts.toDate())).visits += 1;
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-6).map(([, v]) => v);
  }, [empLeads, empCalls, empBookings]);

  const conversionFunnel = useMemo(() => {
    const total = empLeads.length;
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
  }, [empLeads.length, stageCounts]);

  const toggleLead = (leadId: string) =>
    setExpandedLeads((prev) => {
      const next = new Set(prev);
      if (next.has(leadId)) next.delete(leadId);
      else next.add(leadId);
      return next;
    });

  // Build a unified activity feed, newest-first, capped to 30 entries.
  const activity = useMemo<ActivityItem[]>(() => {
    const items: ActivityItem[] = [];
    empLeads.forEach((l) =>
      items.push({
        id: `lead-${l.id}`,
        type: 'lead',
        title: `Lead assigned: ${l.name || 'Unknown'}`,
        subtitle: [l.primaryNo, l.project, l.leadStage].filter(Boolean).join(' · '),
        at: l.createdAt ?? null,
      }),
    );
    empCalls.forEach((c) =>
      items.push({
        id: `call-${c.id}`,
        type: 'call',
        title: `${c.kind === 'ivr' ? 'IVR' : 'Offline'} call${c.contactName ? ` with ${c.contactName}` : ''}`,
        subtitle: c.contactPhone || undefined,
        at: c.callAt ?? c.createdAt ?? null,
      }),
    );
    empMeetings.forEach((m) =>
      items.push({
        id: `meeting-${m.id}`,
        type: 'meeting',
        title: `Meeting: ${m.title || 'Untitled'}`,
        subtitle: m.status || undefined,
        at: m.meetingAt ?? m.createdAt ?? null,
      }),
    );
    empTasks.forEach((t) =>
      items.push({
        id: `task-${t.id}`,
        type: 'task',
        title: `Task: ${t.title || 'Untitled'}`,
        subtitle: t.status || undefined,
        at: t.completedAt ?? t.dueDate ?? t.createdAt ?? null,
      }),
    );
    empBookings.forEach((b) =>
      items.push({
        id: `booking-${b.id}`,
        type: 'booking',
        title: `Site visit: ${b.propertyTitle || b.clientName || 'Booking'}`,
        subtitle: b.status || undefined,
        at: b.visitDate ?? b.bookingDate ?? b.createdAt ?? null,
      }),
    );
    items.sort((a, b) => {
      const ta = a.at?.toMillis?.() ?? 0;
      const tb = b.at?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return items.slice(0, 30);
  }, [empLeads, empCalls, empMeetings, empTasks, empBookings]);

  // ─── Early outs ──────────────────────────────────────────────────────────

  if (!id || notFound) {
    return (
      <div className="p-6">
        <button
          type="button"
          onClick={() => router.push('/employees')}
          className="text-sm text-blue-600 hover:underline mb-3"
        >
          ← Back to employees
        </button>
        <p className="text-gray-500">Employee not found.</p>
      </div>
    );
  }

  if (loading || !employee) {
    return <div className="p-6 text-gray-400 text-sm">Loading employee…</div>;
  }

  const tel = employee.phone || '';
  const waPhone = tel.replace(/[^\d]/g, '');
  const initial = (employee.name || '?').trim().charAt(0).toUpperCase();
  const conversionRate = empLeads.length
    ? Math.round((conversionFunnel[2].value / empLeads.length) * 100)
    : 0;

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <nav className="text-sm text-gray-500">
        <Link href="/employees" className="text-blue-600 hover:underline">
          Employees
        </Link>
        <span className="mx-2">/</span>
        <span className="text-gray-700">{employee.name}</span>
      </nav>

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="h-16 w-16 shrink-0 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-semibold text-2xl overflow-hidden">
            {employee.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={employee.avatarUrl}
                alt={employee.name}
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              initial
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold text-gray-900 truncate">{employee.name}</h1>
            <p className="text-sm text-gray-500">
              {employee.department || 'No department'}
              {employee.role ? ` · ${employee.role}` : ''}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
              {employee.phone && <span>{employee.phone}</span>}
              {employee.email && <span>· {employee.email}</span>}
              {employee.aadhaarNumber && <span>· Aadhaar: {employee.aadhaarNumber}</span>}
              {employee.panNumber && <span>· PAN: {employee.panNumber}</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  employee.status === 'Active'
                    ? 'bg-emerald-100 text-emerald-700'
                    : employee.status === 'On Leave'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-gray-100 text-gray-700'
                }`}
              >
                {employee.status}
              </span>
              {employee.isSiteVisitor && (
                <span className="rounded-full bg-indigo-100 text-indigo-700 px-2 py-0.5">
                  Site Visitor
                </span>
              )}
              <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-0.5">
                Joined {formatDateTime(employee.joinedAt)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/employees"
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              ✏️ Edit on list
            </Link>
            {tel && (
              <a
                href={`tel:${tel}`}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                📞 Call
              </a>
            )}
            {waPhone && (
              <a
                href={`https://wa.me/${waPhone}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-green-200 px-3 py-1.5 text-sm font-medium text-green-700 hover:bg-green-50"
              >
                💬 WhatsApp
              </a>
            )}
            {employee.email && (
              <a
                href={`mailto:${employee.email}`}
                className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                ✉️ Email
              </a>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiTile label="Leads" value={empLeads.length} color="blue" />
          <KpiTile label="Calls" value={empCalls.length} color="indigo" />
          <KpiTile label="Meetings" value={empMeetings.length} color="amber" />
          <KpiTile label="Tasks" value={`${completedTasks.length}/${empTasks.length}`} color="emerald" />
          <KpiTile label="Site visits" value={completedVisits.length} color="purple" />
          <KpiTile label="Conversion" value={`${conversionRate}%`} color="rose" />
        </div>

        {apiStats && (
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 rounded-lg border border-blue-100 bg-blue-50/50 p-3 text-xs">
            <ApiStat label="Leads (30d)" value={apiStats.leadsAssigned} />
            <ApiStat label="Booked" value={apiStats.leadsBooked} />
            <ApiStat label="Overdue tasks" value={apiStats.tasksOverdue} />
            <ApiStat label="Site visits" value={apiStats.siteVisitsDone} />
            <ApiStat label="Booking value" value={`₹${apiStats.bookingValue.toLocaleString('en-IN')}`} />
            <ApiStat label="Attendance days" value={apiStats.attendanceDays} />
          </div>
        )}
      </section>

      {/* ── Charts ───────────────────────────────────────────────────────── */}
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
          {empLeads.length === 0 ? (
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

      {/* ── Call & task breakdown ───────────────────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
          <p className="text-sm font-semibold text-gray-800 mb-3">Call breakdown</p>
          <div className="grid grid-cols-3 gap-3 text-center">
            <BreakdownTile label="Offline" value={offlineCalls.length} color="text-purple-700" />
            <BreakdownTile label="IVR" value={ivrCalls.length} color="text-cyan-700" />
            <BreakdownTile label="Minutes" value={Math.round(totalCallSeconds / 60)} color="text-blue-700" />
          </div>
        </div>
        <div className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
          <p className="text-sm font-semibold text-gray-800 mb-3">Work summary</p>
          <div className="space-y-3 text-sm">
            <SummaryRow label="Completed tasks" value={`${completedTasks.length}/${empTasks.length}`} />
            <SummaryRow label="Overdue tasks" value={overdueTasks.length} />
            <SummaryRow label="Completed meetings" value={`${empMeetings.filter((m) => m.status === 'Completed').length}/${empMeetings.length}`} />
            <SummaryRow label="Scheduled site visits" value={empBookings.filter((b) => isSiteVisitBookingStatus(b.status)).length} />
            <SummaryRow label="Completed site visits" value={completedVisits.length} />
          </div>
        </div>
      </section>

      {/* ── Leads (stage tabs + accordion) ──────────────────────────────── */}
      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-gray-900">Leads</h2>
          <span className="text-xs text-gray-500">
            {empLeads.filter((l) => visibleLeadIds.has(l.id)).length} of {empLeads.length}
          </span>
        </div>

        <div className="-mx-5 mb-4 px-5 border-b border-gray-100 overflow-x-auto">
          <div className="flex gap-1 min-w-max">
            <StageTab
              label="All"
              count={empLeads.length}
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

        {empLeads.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-400">
            No leads assigned yet.
          </div>
        ) : empLeads.filter((l) => visibleLeadIds.has(l.id)).length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-400">
            No leads in stage <strong>{stageFilter}</strong>.
          </div>
        ) : (
          <div className="space-y-3">
            {empLeads
              .filter((l) => visibleLeadIds.has(l.id))
              .map((lead) => {
                const isOpen = expandedLeads.has(lead.id);
                const stage = normalizeStage(lead.leadStage ?? lead.status);
                const stageStyle = STAGE_STYLE[stage];
                const leadWaPhone = (lead.primaryNo || '').replace(/[^\d]/g, '');
                return (
                  <article key={lead.id} className="rounded-xl border border-gray-100">
                    <div className="w-full flex flex-wrap items-center gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleLead(lead.id)}
                        className="flex-1 min-w-[180px] text-left hover:opacity-90"
                      >
                        <p className="font-semibold text-gray-900">{lead.name || '—'}</p>
                        <p className="text-xs text-gray-500">
                          {lead.primaryNo || '—'}
                          {lead.project ? ` · ${lead.project}` : ''}
                        </p>
                        <p className="text-[11px] text-gray-400">
                          Created {formatDateTime(lead.createdAt)}
                        </p>
                      </button>

                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${stageStyle.bg} ${stageStyle.text}`}
                      >
                        {stage}
                      </span>

                      <button
                        type="button"
                        onClick={() => toggleLead(lead.id)}
                        className="text-gray-400 ml-auto"
                      >
                        {isOpen ? '▲' : '▼'}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="border-t border-gray-100 px-4 py-4 space-y-3">
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/leads/${lead.id}`}
                            className="rounded-lg bg-blue-600 text-white px-3 py-1.5 text-xs font-medium hover:bg-blue-700"
                          >
                            Open lead
                          </Link>
                          {lead.primaryNo && (
                            <>
                              <a
                                href={`tel:${lead.primaryNo}`}
                                className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                              >
                                📞 Call
                              </a>
                              <a
                                href={`https://wa.me/${leadWaPhone}`}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-green-200 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-50"
                              >
                                💬 WhatsApp
                              </a>
                            </>
                          )}
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                          <DetailField label="Source" value={lead.source || '—'} />
                          <DetailField label="Status" value={lead.status || '—'} />
                          <DetailField label="Assigned to" value={lead.assignedTo || lead.salesAgent || '—'} />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        )}
      </section>

      {/* ── Attendance ──────────────────────────────────────────────────── */}
      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Attendance</h2>
        <EmployeeAttendanceCalendar employee={employee} />
      </section>

      {/* ── Personal details ────────────────────────────────────────────── */}
      <section className="rounded-xl bg-white border border-gray-100 shadow-sm p-5">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Employee details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <DetailCard label="Employee ID" value={employee.id} />
          <DetailCard label="Phone" value={employee.phone || '—'} />
          <DetailCard label="Email" value={employee.email || '—'} />
          <DetailCard label="Department" value={employee.department || '—'} />
          <DetailCard label="Role" value={employee.role || '—'} />
          <DetailCard label="Status" value={employee.status || '—'} />
          <DetailCard label="Site visitor" value={employee.isSiteVisitor ? 'Yes' : 'No'} />
          <DetailCard label="Joined at" value={formatDateTime(employee.joinedAt)} />
          <DetailCard label="Aadhaar number" value={employee.aadhaarNumber || '—'} />
          <DetailCard label="PAN number" value={employee.panNumber || '—'} />
          <DetailCard label="Bank name" value={employee.bankName || '—'} />
          <DetailCard label="Bank account" value={employee.bankAccountNumber || '—'} />
          <DetailCard label="Bank IFSC" value={employee.bankIfsc || '—'} />
        </div>
      </section>

      {/* ── Activity log ────────────────────────────────────────────────── */}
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
                      : a.type === 'meeting'
                      ? 'bg-violet-500'
                      : a.type === 'task'
                      ? 'bg-indigo-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <p className="text-sm font-medium text-gray-900">{a.title}</p>
                {a.subtitle && <p className="text-xs text-gray-500 mt-0.5">{a.subtitle}</p>}
                <p className="text-[11px] text-gray-400 mt-0.5">{formatDateTime(a.at)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────────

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

function ApiStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <p className="text-gray-500">{label}</p>
      <p className="font-semibold text-gray-900 mt-0.5">{value}</p>
    </div>
  );
}

function BreakdownTile({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div>
      <p className={`text-xl font-semibold ${color}`}>{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-gray-600">{label}</span>
      <span className="font-semibold text-gray-900">{value}</span>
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

function DetailCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-gray-100 p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-sm font-medium text-gray-900 mt-0.5 break-all">{value}</p>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase text-gray-400 font-semibold tracking-wide">{label}</p>
      <p className="text-gray-800 mt-0.5">{value}</p>
    </div>
  );
}
