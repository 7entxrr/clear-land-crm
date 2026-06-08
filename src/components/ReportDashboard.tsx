'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
  Area, AreaChart, Line, LineChart,
} from 'recharts';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { getBookings, type Booking } from '@/lib/firestore/bookings';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { getAttendance, type AttendanceRecord } from '@/lib/firestore/attendance';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import { getChannelPartners, type ChannelPartner } from '@/lib/firestore/channelPartners';
import ChartCard from '@/components/charts/ChartCard';
import ChartTooltip from '@/components/charts/ChartTooltip';
import { formatInrCompact, formatInrFull } from '@/components/charts/chartUtils';
import type { AnalyticsSummaryResponse } from '@/lib/analytics/types';

// ── helpers ───────────────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const FUNNEL_STATUSES = ['Open', 'Called', 'Office Visit', 'Site Visit', 'Booked', 'Not Interested'];

const FUNNEL_COLORS: Record<string, string> = {
  'Open': '#3B82F6',
  'Called': '#8B5CF6',
  'Office Visit': '#06B6D4',
  'Site Visit': '#F59E0B',
  'Booked': '#10B981',
  'Not Interested': '#EF4444',
};

const TASK_STATUS_COLORS: Record<string, string> = {
  'Todo': '#94A3B8',
  'In Progress': '#3B82F6',
  'Done': '#10B981',
  'Cancelled': '#EF4444',
};

const PIE_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EF4444', '#06B6D4'];

// Parse Indian-formatted price string "1,20,00,000" → 12000000
const parsePlotPrice = (v: string | undefined): number => {
  if (!v) return 0;
  const n = Number(v.replace(/,/g, ''));
  return isNaN(n) ? 0 : n;
};

// ── summary card ─────────────────────────────────────────────────────────────

function SummaryCard({
  label, value, sub, color,
}: { label: string; value: string | number; sub?: string; color: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-5 py-4 flex items-center gap-4">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
        <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      </div>
      <div className="min-w-0">
        <p className="text-xs text-gray-500 mb-0.5">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <div key={i} className="h-24 bg-gray-100 rounded-xl" />)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[...Array(6)].map((_, i) => <div key={i} className="h-72 bg-gray-100 rounded-xl" />)}
      </div>
    </div>
  );
}

function MultiSelectDropdown({
  label,
  options,
  selected,
  onChange,
  placeholder,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
}) {
  const toggleOption = (value: string) => {
    if (selected.includes(value)) {
      onChange(selected.filter((v) => v !== value));
      return;
    }
    onChange([...selected, value]);
  };

  return (
    <div className="min-w-[230px] relative">
      <p className="text-xs font-medium text-gray-600 mb-1">{label}</p>
      <details className="group">
        <summary className="list-none border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white cursor-pointer flex items-center justify-between">
          <span className="text-gray-700 truncate">
            {selected.length > 0 ? `${selected.length} selected` : placeholder}
          </span>
          <span className="text-gray-400 group-open:rotate-180 transition-transform">▾</span>
        </summary>
        <div className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg p-2 max-h-56 overflow-y-auto">
          {options.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-gray-400">No options</p>
          ) : (
            <div className="space-y-1">
              {options.map((value) => (
                <label key={value} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 cursor-pointer text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(value)}
                    onChange={() => toggleOption(value)}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-gray-700 truncate">{value}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

type ReportTab = 'contact-analysis' | 'analytics';

const SOURCE_COLORS = ['#F97316', '#3B82F6', '#10B981', '#8B5CF6', '#EF4444', '#06B6D4', '#F59E0B', '#EC4899'];

export default function ReportDashboard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [channelPartners, setChannelPartners] = useState<ChannelPartner[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ReportTab>('contact-analysis');
  const [filterEmployees, setFilterEmployees] = useState<string[]>([]);
  const [filterChannelPartners, setFilterChannelPartners] = useState<string[]>([]);
  const [appliedEmployees, setAppliedEmployees] = useState<string[]>([]);
  const [appliedChannelPartners, setAppliedChannelPartners] = useState<string[]>([]);
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummaryResponse | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState('all-time');

  useEffect(() => {
    Promise.all([getTasks(), getBookings(), getEmployees(), getChannelPartners(), getAttendance(), getLeads()])
      .then(([t, b, e, cp, a, l]) => {
        setTasks(t);
        setBookings(b);
        setEmployees(e);
        setChannelPartners(cp);
        setAttendance(a);
        setLeads(l);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ range: analyticsRange });
    fetch(`/api/analytics/summary?${params}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setAnalyticsSummary(data))
      .catch(() => setAnalyticsSummary(null));
  }, [analyticsRange]);

  // ── summary stats ──────────────────────────────────────────────────────────
  const summary = useMemo(() => {
    const totalLeads = tasks.length;
    const siteVisits = tasks.filter(t => t.status === 'Site Visit' || t.siteVisitDone).length;
    const totalBookings = bookings.length;
    const bookingValue = bookings.reduce((s, b) => s + (b.amount ?? 0), 0);
    const booked = tasks.filter(t => t.status === 'Booked').length;
    const conversionRate = totalLeads > 0 ? Math.round((booked / totalLeads) * 100) : 0;
    const totalPlotValue = tasks.reduce((s, t) => s + parsePlotPrice(t.plotPrice), 0);
    const leadsWithPrice = tasks.filter(t => t.plotPrice).length;
    return { totalLeads, siteVisits, totalBookings, bookingValue, conversionRate, totalPlotValue, leadsWithPrice };
  }, [tasks, bookings]);

  /** email → display name lookup for the loaded employees. */
  const nameByEmployeeEmail = useMemo(() => {
    const map = new Map<string, string>();
    for (const emp of employees) {
      const email = emp.email?.trim().toLowerCase();
      const name = emp.name?.trim();
      if (email && name) map.set(email, name);
    }
    return map;
  }, [employees]);

  const resolveAssigneeName = (t: { assigneeName?: string; assignedTo?: string; preSalesAgent?: string; siteVisitBy?: string }) => {
    const fromName = t.assigneeName?.trim();
    if (fromName) return fromName;
    const candidates = [t.assignedTo, t.preSalesAgent, t.siteVisitBy];
    for (const raw of candidates) {
      const value = raw?.trim();
      if (!value) continue;
      // If it looks like an email, map to a display name when available.
      if (value.includes('@')) {
        const mapped = nameByEmployeeEmail.get(value.toLowerCase());
        if (mapped) return mapped;
        return value.split('@')[0] ?? value;
      }
      return value;
    }
    return 'Unassigned';
  };

  // ── plot price per agent ───────────────────────────────────────────────────
  const plotValueByAgent = useMemo(() => {
    const map = new Map<string, { name: string; value: number; count: number }>();
    for (const t of tasks) {
      const price = parsePlotPrice(t.plotPrice);
      if (!price) continue;
      const name = resolveAssigneeName(t);
      const e = map.get(name) ?? { name, value: 0, count: 0 };
      e.value += price;
      e.count += 1;
      map.set(name, e);
    }
    return [...map.values()].sort((a, b) => b.value - a.value).slice(0, 8);
  }, [tasks, nameByEmployeeEmail]);

  // ── plot price range distribution ─────────────────────────────────────────
  const plotPriceRanges = useMemo(() => {
    const ranges = [
      { label: 'Under 10L', min: 0, max: 1_000_000 },
      { label: '10L–25L', min: 1_000_000, max: 2_500_000 },
      { label: '25L–50L', min: 2_500_000, max: 5_000_000 },
      { label: '50L–1Cr', min: 5_000_000, max: 10_000_000 },
      { label: 'Above 1Cr', min: 10_000_000, max: Infinity },
    ];
    return ranges.map(r => ({
      label: r.label,
      count: tasks.filter(t => {
        const p = parsePlotPrice(t.plotPrice);
        return p > 0 && p >= r.min && p < r.max;
      }).length,
    })).filter(r => r.count > 0);
  }, [tasks]);

  // ── monthly booking value (last 6 months) ─────────────────────────────────
  const monthlyBookings = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const monthKey = `${d.getFullYear()}-${d.getMonth()}`;
      const monthBookings = bookings.filter(b => {
        const bd = b.createdAt?.toDate();
        return bd && `${bd.getFullYear()}-${bd.getMonth()}` === monthKey;
      });
      const value = monthBookings.reduce((s, b) => s + (b.amount ?? 0), 0);
      const count = monthBookings.length;
      return { month: MONTHS[d.getMonth()], value, count };
    });
  }, [bookings]);

  // ── lead funnel (status distribution) ─────────────────────────────────────
  const leadFunnel = useMemo(() => {
    return FUNNEL_STATUSES.map(status => ({
      status,
      count: tasks.filter(t => t.status === status).length,
      fill: FUNNEL_COLORS[status],
    })).filter(d => d.count > 0);
  }, [tasks]);

  // ── lead conversion trend (weeks of current month) ───────────────────────
  const leadConversionTrend = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    return [1, 2, 3, 4].map(w => {
      const start = new Date(year, month, (w - 1) * 7 + 1);
      const end = new Date(year, month, w * 7 + 1);
      const weekTasks = tasks.filter(t => {
        const d = t.createdAt?.toDate();
        return d && d >= start && d < end;
      });
      const converted = weekTasks.filter(t => t.status === 'Booked' || t.siteVisitDone).length;
      const total = weekTasks.length;
      return {
        week: `Week ${w}`,
        leads: total,
        converted,
        rate: total > 0 ? Math.round((converted / total) * 100) : 0,
      };
    });
  }, [tasks]);

  // ── task status breakdown (donut) ─────────────────────────────────────────
  const taskBreakdown = useMemo(() => {
    const statuses = ['Todo', 'In Progress', 'Done', 'Cancelled'] as const;
    return statuses.map(s => ({
      name: s,
      value: tasks.filter(t => t.status === s).length,
      fill: TASK_STATUS_COLORS[s],
    })).filter(d => d.value > 0);
  }, [tasks]);

  // ── agent performance (tasks + bookings per agent) ─────────────────────────
  const agentPerformance = useMemo(() => {
    const agentMap = new Map<string, { name: string; tasks: number; bookings: number; siteVisits: number }>();
    for (const t of tasks) {
      const name = t.assigneeName?.trim();
      if (!name) continue;
      const existing = agentMap.get(name) ?? { name, tasks: 0, bookings: 0, siteVisits: 0 };
      existing.tasks += 1;
      if (t.status === 'Booked') existing.bookings += 1;
      if (t.status === 'Site Visit' || t.siteVisitDone) existing.siteVisits += 1;
      agentMap.set(name, existing);
    }
    return [...agentMap.values()].sort((a, b) => b.tasks - a.tasks).slice(0, 6);
  }, [tasks]);

  // ── site visit → booking conversion ───────────────────────────────────────
  const siteVisitData = useMemo(() => {
    const totalLeads = tasks.length;
    const siteVisitReached = tasks.filter(t => t.status === 'Site Visit' || t.siteVisitDone).length;
    const booked = tasks.filter(t => t.status === 'Booked').length;
    const notInterested = tasks.filter(t => t.status === 'Not Interested').length;
    const svToBooking = siteVisitReached > 0 ? Math.round((booked / siteVisitReached) * 100) : 0;
    return [
      { name: 'Total Leads', value: totalLeads, fill: '#3B82F6' },
      { name: 'Reached Site Visit', value: siteVisitReached, fill: '#F59E0B' },
      { name: 'Booked', value: booked, fill: '#10B981' },
      { name: 'Not Interested', value: notInterested, fill: '#EF4444' },
    ].filter(d => d.value > 0).map(d => ({ ...d, rate: svToBooking }));
  }, [tasks]);

  // ── attendance this month ──────────────────────────────────────────────────
  const attendanceData = useMemo(() => {
    // Handle Firestore Timestamp, plain {seconds,nanoseconds} object, or Date
    const toDate = (v: unknown): Date | null => {
      if (!v) return null;
      if (v instanceof Date) return v;
      if (typeof (v as any).toDate === 'function') return (v as any).toDate();
      if (typeof (v as any).seconds === 'number') return new Date((v as any).seconds * 1000);
      return null;
    };

    // Find most recent record month to avoid showing empty when data is from a past month
    let latestDate: Date | null = null;
    for (const a of attendance) {
      const d = toDate(a.date) ?? toDate(a.timestamp);
      if (d && (!latestDate || d > latestDate)) latestDate = d;
    }
    const ref = latestDate ?? new Date();
    const refMonth = ref.getMonth();
    const refYear = ref.getFullYear();

    const byName = new Map<string, Set<string>>();
    for (const r of attendance) {
      const d = toDate(r.date) ?? toDate(r.timestamp);
      if (!d || d.getMonth() !== refMonth || d.getFullYear() !== refYear) continue;
      const dayKey = d.toDateString();
      if (!byName.has(r.name)) byName.set(r.name, new Set());
      byName.get(r.name)!.add(dayKey);
    }
    return {
      month: ref.toLocaleString('en-IN', { month: 'long', year: 'numeric' }),
      rows: [...byName.entries()]
        .map(([name, days]) => ({ name: name.split(' ')[0], days: days.size }))
        .sort((a, b) => b.days - a.days)
        .slice(0, 8),
    };
  }, [attendance]);

  // ── lead source distribution ───────────────────────────────────────────────
  const sourceDistribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      const src = t.source?.trim() || 'Unknown';
      map.set(src, (map.get(src) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [tasks]);

  const employeeNames = useMemo(
    () => [...new Set(employees.map((e) => e.name?.trim()).filter(Boolean) as string[])].sort(),
    [employees]
  );

  const channelPartnerNames = useMemo(
    () => [...new Set(channelPartners.map((cp) => cp.name?.trim()).filter(Boolean) as string[])].sort(),
    [channelPartners]
  );

  const appliedAssignees = useMemo(
    () => new Set([...appliedEmployees, ...appliedChannelPartners].map((v) => v.trim()).filter(Boolean)),
    [appliedEmployees, appliedChannelPartners]
  );

  // ── contact analysis: filtered leads ──────────────────────────────────────
  const filteredLeads = useMemo(() => {
    if (appliedAssignees.size === 0) return leads;
    return leads.filter((l) => {
      const assignee = l.assignedTo?.trim();
      return !!assignee && appliedAssignees.has(assignee);
    });
  }, [leads, appliedAssignees]);

  // ── contact analysis: top-level donut (assigned / lead / unqualified) ─────
  const contactSummaryDonut = useMemo(() => {
    const total = filteredLeads.length;
    const assigned = filteredLeads.filter(l => l.assignedTo?.trim()).length;
    const lead = filteredLeads.filter(l => l.status === 'Open').length;
    const unqualified = filteredLeads.filter(l => l.status === 'Untouched' || !l.assignedTo?.trim()).length;
    return {
      total,
      slices: [
        { name: 'Total Assigned', value: assigned, fill: '#F97316' },
        { name: 'Lead', value: lead, fill: '#3B82F6' },
        { name: 'Unqualified', value: unqualified, fill: '#EF4444' },
      ].filter(s => s.value > 0),
    };
  }, [filteredLeads]);

  // ── contact analysis: source/project donut ────────────────────────────────
  const contactSourceDonut = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of filteredLeads) {
      const src = (l.source?.trim() || l.project?.trim() || 'Unknown').toUpperCase();
      map.set(src, (map.get(src) ?? 0) + 1);
    }
    const total = filteredLeads.length;
    return {
      total,
      slices: [...map.entries()]
        .map(([name, value], i) => ({ name, value, fill: SOURCE_COLORS[i % SOURCE_COLORS.length] }))
        .sort((a, b) => b.value - a.value),
    };
  }, [filteredLeads]);

  // ── contact analysis: per-agent line chart data ────────────────────────────
  const agentLineData = useMemo(() => {
    const map = new Map<string, { name: string; total: number; lead: number; unqualified: number }>();
    for (const l of filteredLeads) {
      const name = l.assignedTo?.trim() || 'Unassigned';
      const e = map.get(name) ?? { name, total: 0, lead: 0, unqualified: 0 };
      e.total += 1;
      if (l.status === 'Open') e.lead += 1;
      if (l.status === 'Untouched' || !l.assignedTo?.trim()) e.unqualified += 1;
      map.set(name, e);
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 12);
  }, [filteredLeads]);

  // ── contact analysis: agent activity table ────────────────────────────────
  const agentActivityTable = useMemo(() => {
    return agentLineData.map((row, i) => ({ ...row, rank: i + 1 }));
  }, [agentLineData]);

  if (loading) return <Skeleton />;

  return (
    <div className="space-y-6">

      {/* ── Tab Bar ────────────────────────────────────────────────────────── */}
      <div className="flex border-b border-gray-200 gap-1">
        <button
          onClick={() => setActiveTab('contact-analysis')}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors ${
            activeTab === 'contact-analysis'
              ? 'bg-blue-600 text-white border border-blue-600'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
          }`}
        >
          Contact Analysis
        </button>
        <button
          onClick={() => setActiveTab('analytics')}
          className={`px-5 py-2.5 text-sm font-medium rounded-t-lg transition-colors ${
            activeTab === 'analytics'
              ? 'bg-blue-600 text-white border border-blue-600'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
          }`}
        >
          Detailed Analytics
        </button>
      </div>

      {/* ── Contact Analysis Tab ───────────────────────────────────────────── */}
      {activeTab === 'contact-analysis' && (
        <div className="space-y-6">

          {/* Filters */}
          <div className="flex flex-wrap items-end gap-3">
            <MultiSelectDropdown
              label="Employees"
              options={employeeNames}
              selected={filterEmployees}
              onChange={setFilterEmployees}
              placeholder="Select employees"
            />
            <MultiSelectDropdown
              label="Channel Partners"
              options={channelPartnerNames}
              selected={filterChannelPartners}
              onChange={setFilterChannelPartners}
              placeholder="Select channel partners"
            />
            <button
              onClick={() => {
                setAppliedEmployees(filterEmployees);
                setAppliedChannelPartners(filterChannelPartners);
              }}
              className="px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
            >
              Apply
            </button>
            <button
              onClick={() => {
                setFilterEmployees([]);
                setFilterChannelPartners([]);
                setAppliedEmployees([]);
                setAppliedChannelPartners([]);
              }}
              className="px-5 py-2 border border-gray-300 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-50"
            >
              Clear
            </button>
          </div>

          {/* Data Analysis header */}
          <h3 className="text-base font-semibold text-gray-700">Data Analysis</h3>

          {/* Two Donut Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Contact Status Donut */}
            <ChartCard title="Total Contacts" subtitle="Assigned · Lead · Unqualified">
              <div className="flex items-center gap-6">
                <div className="w-40 h-40 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={contactSummaryDonut.slices.length > 0 ? contactSummaryDonut.slices : [{ name: 'No data', value: 1, fill: '#e5e7eb' }]}
                        cx="50%" cy="50%"
                        innerRadius={44} outerRadius={68}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {contactSummaryDonut.slices.map((s, i) => <Cell key={i} fill={s.fill} />)}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-3xl font-bold text-gray-900">{contactSummaryDonut.total.toLocaleString()}</p>
                  <p className="text-xs text-gray-500 mb-3">Total</p>
                  <div className="space-y-1.5">
                    {contactSummaryDonut.slices.map(s => (
                      <div key={s.name} className="flex items-center gap-2 text-xs">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: s.fill }} />
                        <span className="text-gray-500 truncate">{s.name}</span>
                        <span className="ml-auto font-semibold text-gray-800">{s.value}</span>
                        <span className="text-gray-400 w-10 text-right">
                          {contactSummaryDonut.total > 0 ? `${((s.value / contactSummaryDonut.total) * 100).toFixed(1)}%` : '0%'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </ChartCard>

            {/* Source/Project Donut */}
            <ChartCard title="Contacts by Source" subtitle="Lead source / project distribution">
              <div className="flex items-center gap-6">
                <div className="w-40 h-40 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={contactSourceDonut.slices.length > 0 ? contactSourceDonut.slices : [{ name: 'No data', value: 1, fill: '#e5e7eb' }]}
                        cx="50%" cy="50%"
                        innerRadius={44} outerRadius={68}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {contactSourceDonut.slices.map((s, i) => <Cell key={i} fill={s.fill} />)}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex-1 min-w-0 overflow-y-auto max-h-36">
                  <p className="text-3xl font-bold text-gray-900">{contactSourceDonut.total.toLocaleString()}</p>
                  <p className="text-xs text-gray-500 mb-3">Total</p>
                  <div className="space-y-1.5">
                    {contactSourceDonut.slices.slice(0, 6).map(s => (
                      <div key={s.name} className="flex items-center gap-2 text-xs">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: s.fill }} />
                        <span className="text-gray-500 truncate max-w-[110px]">{s.name}</span>
                        <span className="ml-auto font-semibold text-gray-800">{s.value}</span>
                        <span className="text-gray-400 w-10 text-right">
                          {contactSourceDonut.total > 0 ? `${((s.value / contactSourceDonut.total) * 100).toFixed(1)}%` : '0%'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </ChartCard>
          </div>

          {/* Per-Agent Line Chart */}
          <ChartCard title="Contact Activity by Assignee" subtitle="Total · Lead · Unqualified counts per employee/channel partner">
            {agentLineData.length === 0 ? (
              <div className="flex items-center justify-center h-64 text-gray-400 text-sm">No agent data found</div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={agentLineData} margin={{ left: 4, right: 16, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="4 6" stroke="#e5e7eb" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: '#6b7280', fontSize: 11 }}
                    angle={-35}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ paddingTop: 8 }} iconType="circle" />
                  <Line type="monotone" dataKey="total" name="Total" stroke="#EF4444" strokeWidth={2.5} dot={{ r: 4, fill: '#EF4444' }} activeDot={{ r: 5 }} />
                  <Line type="monotone" dataKey="lead" name="Lead" stroke="#3B82F6" strokeWidth={2.5} dot={{ r: 4, fill: '#3B82F6' }} activeDot={{ r: 5 }} />
                  <Line type="monotone" dataKey="unqualified" name="Unqualified" stroke="#10B981" strokeWidth={2.5} dot={{ r: 4, fill: '#10B981' }} activeDot={{ r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          {/* Employee/Channel Partner Activity Table */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-100">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">Employee / Channel Partner Activity</h3>
              <button
                onClick={() => {
                  const rows = [['#', 'Employee / Channel Partner', 'Total Contacts', 'Lead', 'Unqualified']];
                  agentActivityTable.forEach(r => rows.push([String(r.rank), r.name, String(r.total), String(r.lead), String(r.unqualified)]));
                  const csv = rows.map(r => r.join(',')).join('\n');
                  const a = document.createElement('a');
                  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
                  a.download = 'agent_activity.csv';
                  a.click();
                }}
                className="px-4 py-1.5 bg-teal-500 text-white text-sm rounded-lg hover:bg-teal-600"
              >
                Export
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50 text-gray-500 text-xs uppercase">
                    <th className="px-5 py-3 text-left font-medium">#</th>
                    <th className="px-5 py-3 text-left font-medium">Employee / Channel Partner</th>
                    <th className="px-5 py-3 text-left font-medium">Total Contacts</th>
                    <th className="px-5 py-3 text-left font-medium">Lead</th>
                    <th className="px-5 py-3 text-left font-medium">Unqualified</th>
                  </tr>
                </thead>
                <tbody>
                  {agentActivityTable.length === 0 ? (
                    <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">No data available</td></tr>
                  ) : agentActivityTable.map(row => (
                    <tr key={row.name} className="border-b border-gray-50 hover:bg-blue-50 transition-colors">
                      <td className="px-5 py-3 text-gray-500">{row.rank}</td>
                      <td className="px-5 py-3 font-medium text-gray-900">{row.name}</td>
                      <td className="px-5 py-3 text-gray-700">{row.total}</td>
                      <td className="px-5 py-3 text-blue-600 font-medium">{row.lead}</td>
                      <td className="px-5 py-3 text-red-500 font-medium">{row.unqualified}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── Detailed Analytics Tab ─────────────────────────────────────────── */}
      {activeTab === 'analytics' && (
      <div className="space-y-6">

      {/* ── Summary Cards ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <p className="text-xs font-medium text-gray-600 mb-1">Period</p>
          <select
            value={analyticsRange}
            onChange={(e) => setAnalyticsRange(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="all-time">All time</option>
            <option value="this-month">This month</option>
            <option value="last-30">Last 30 days</option>
            <option value="last-90">Last 90 days</option>
          </select>
        </div>
        {analyticsSummary && (
          <p className="text-xs text-gray-500 pb-2">{analyticsSummary.period.label}</p>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <SummaryCard
          label="Pipeline Leads"
          value={analyticsSummary?.pipeline.totalPipelineLeads ?? leads.length}
          sub="From leads collection (CRM pipeline)"
          color="bg-blue-500"
        />
        <SummaryCard
          label="Work Items"
          value={analyticsSummary?.execution.totalWorkItems ?? summary.totalLeads}
          sub={`Site visits: ${analyticsSummary?.execution.siteVisits ?? summary.siteVisits} (tasks)`}
          color="bg-amber-500"
        />
        <SummaryCard
          label="Bookings"
          value={analyticsSummary?.revenue.totalBookings ?? summary.totalBookings}
          sub={formatInrFull(analyticsSummary?.revenue.bookingValue ?? summary.bookingValue)}
          color="bg-emerald-500"
        />
        <SummaryCard
          label="Pipeline Conversion"
          value={`${analyticsSummary?.pipeline.pipelineConversionRate ?? 0}%`}
          sub="Booked leads ÷ pipeline leads"
          color="bg-purple-500"
        />
        <SummaryCard
          label="Plot Value"
          value={formatInrCompact(analyticsSummary?.revenue.totalPlotValue ?? summary.totalPlotValue)}
          sub={`${analyticsSummary?.revenue.leadsWithPrice ?? summary.leadsWithPrice} work items with price`}
          color="bg-rose-500"
        />
      </div>

      {/* ── Row 1: Monthly Bookings + Lead Funnel ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Monthly Booking Value */}
        <ChartCard title="Monthly Booking Value" subtitle="Booking amount (₹) — last 6 months">
          {monthlyBookings.every(d => d.value === 0) ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
              <svg className="w-10 h-10 text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
              <p className="text-sm">No bookings yet</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={monthlyBookings} barCategoryGap={18}>
                <defs>
                  <linearGradient id="bookGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#059669" stopOpacity={0.75} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} tickFormatter={v => formatInrCompact(Number(v))} />
                <Tooltip content={<ChartTooltip valueFormatter={v => formatInrFull(Number(v))} />} />
                <Bar dataKey="value" fill="url(#bookGrad)" name="Booking Value" radius={[10, 10, 6, 6]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Lead Funnel */}
        <ChartCard title="Lead Pipeline Funnel" subtitle="Lead count by stage">
          {leadFunnel.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
              <p className="text-sm">No leads found</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={leadFunnel} layout="vertical" barCategoryGap={8} margin={{ left: 8, right: 24 }}>
                <CartesianGrid strokeDasharray="4 6" stroke="#e5e7eb" horizontal={false} />
                <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
                <YAxis type="category" dataKey="status" tickLine={false} axisLine={false} tick={{ fill: '#374151', fontSize: 12 }} width={100} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="count" name="Leads" radius={[0, 8, 8, 0]}>
                  {leadFunnel.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* ── Row 2: Lead Conversion Trend + Task Breakdown ─────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Lead Conversion Trend (current month by week) */}
        <ChartCard title="Lead Conversion Trend" subtitle={`This month — leads created vs converted`}>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={leadConversionTrend} margin={{ left: 4, right: 4 }}>
              <defs>
                <linearGradient id="leadsArea2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="convArea2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="4 6" stroke="#e5e7eb" vertical={false} />
              <XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
              <YAxis yAxisId="n" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
              <YAxis yAxisId="r" orientation="right" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} tickFormatter={v => `${v}%`} />
              <Tooltip content={<ChartTooltip valueFormatter={(v, k) => k === 'rate' ? `${v}%` : String(v)} />} />
              <Legend wrapperStyle={{ paddingTop: 6 }} iconType="circle" />
              <Area yAxisId="n" type="monotone" dataKey="leads" name="Total Leads" stroke="#3B82F6" strokeWidth={2.5} fill="url(#leadsArea2)" dot={false} activeDot={{ r: 4 }} />
              <Area yAxisId="n" type="monotone" dataKey="converted" name="Converted" stroke="#10B981" strokeWidth={2.5} fill="url(#convArea2)" dot={false} activeDot={{ r: 4 }} />
              <Area yAxisId="r" type="monotone" dataKey="rate" name="Conversion %" stroke="#F59E0B" strokeWidth={2} fillOpacity={0} dot={false} activeDot={{ r: 4 }} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Task Status Breakdown */}
        <ChartCard title="Task Status Breakdown" subtitle="All tasks by current status">
          {taskBreakdown.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
              <p className="text-sm">No tasks found</p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-6 h-64">
              <ResponsiveContainer width="55%" height={240}>
                <PieChart>
                  <Pie data={taskBreakdown} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value">
                    {taskBreakdown.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2.5">
                {taskBreakdown.map(d => (
                  <div key={d.name} className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: d.fill }} />
                    <span className="text-sm text-gray-600">{d.name}</span>
                    <span className="text-sm font-semibold text-gray-900 ml-auto pl-4">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      {/* ── Row 3: Agent Performance + Lead Source ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Agent Performance */}
        <ChartCard title="Agent Performance" subtitle="Tasks assigned · Site visits · Bookings">
          {agentPerformance.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
              <p className="text-sm">No agent data found</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={agentPerformance} barCategoryGap={16}>
                <defs>
                  <linearGradient id="taskGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3B82F6" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#1D4ED8" stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="svGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F59E0B" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#D97706" stopOpacity={0.75} />
                  </linearGradient>
                  <linearGradient id="bkGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#059669" stopOpacity={0.75} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ paddingTop: 6 }} iconType="circle" />
                <Bar dataKey="tasks" name="Tasks" fill="url(#taskGrad)" radius={[6, 6, 4, 4]} />
                <Bar dataKey="siteVisits" name="Site Visits" fill="url(#svGrad)" radius={[6, 6, 4, 4]} />
                <Bar dataKey="bookings" name="Bookings" fill="url(#bkGrad)" radius={[6, 6, 4, 4]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* Lead Source Distribution */}
        <ChartCard title="Lead Source Distribution" subtitle="Where your leads are coming from">
          {sourceDistribution.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
              <p className="text-sm">No lead source data</p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-6 h-64">
              <ResponsiveContainer width="55%" height={240}>
                <PieChart>
                  <Pie data={sourceDistribution} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value">
                    {sourceDistribution.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2.5 overflow-y-auto max-h-52">
                {sourceDistribution.map((d, i) => (
                  <div key={d.name} className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="text-sm text-gray-600 truncate">{d.name}</span>
                    <span className="text-sm font-semibold text-gray-900 ml-auto pl-3">{d.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      {/* ── Row 4: Site Visit Tracker + Attendance ────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Site Visit → Booking Tracker */}
        <ChartCard title="Site Visit → Booking Tracker" subtitle="Lead funnel conversion stages">
          {siteVisitData.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
              <p className="text-sm">No data</p>
            </div>
          ) : (
            <div className="space-y-4 py-4">
              {siteVisitData.map(d => (
                <div key={d.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-700 font-medium">{d.name}</span>
                    <span className="font-semibold text-gray-900">{d.value}</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-3">
                    <div
                      className="h-3 rounded-full transition-all"
                      style={{
                        width: `${siteVisitData[0].value > 0 ? Math.round((d.value / siteVisitData[0].value) * 100) : 0}%`,
                        background: d.fill,
                      }}
                    />
                  </div>
                  <p className="text-xs text-gray-400">
                    {siteVisitData[0].value > 0 ? Math.round((d.value / siteVisitData[0].value) * 100) : 0}% of total leads
                  </p>
                </div>
              ))}
              {siteVisitData.find(d => d.name === 'Reached Site Visit') && siteVisitData.find(d => d.name === 'Booked') && (
                <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between bg-emerald-50 rounded-lg px-4 py-3">
                  <span className="text-sm text-emerald-700 font-medium">Site Visit → Booking Rate</span>
                  <span className="text-lg font-bold text-emerald-700">
                    {(() => {
                      const sv = siteVisitData.find(d => d.name === 'Reached Site Visit')?.value ?? 0;
                      const bk = siteVisitData.find(d => d.name === 'Booked')?.value ?? 0;
                      return sv > 0 ? `${Math.round(bk / sv * 100)}%` : '0%';
                    })()}
                  </span>
                </div>
              )}
            </div>
          )}
        </ChartCard>

        {/* Attendance This Month */}
        <ChartCard title="Attendance This Month" subtitle={`Days present — ${attendanceData.month}`}>
          {attendanceData.rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
              <svg className="w-10 h-10 text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              <p className="text-sm">No attendance records found</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={attendanceData.rows} barCategoryGap={18}>
                <defs>
                  <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#7C3AED" stopOpacity={0.75} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} tickFormatter={v => `${v}d`} />
                <Tooltip content={<ChartTooltip valueFormatter={v => `${v} days`} />} />
                <Bar dataKey="days" name="Days Present" fill="url(#attGrad)" radius={[10, 10, 6, 6]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>

      {/* ── Row 5: Plot Value by Agent + Plot Price Range ─────────────────── */}
      {(plotValueByAgent.length > 0 || plotPriceRanges.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Plot Value by Agent */}
          <ChartCard title="Plot Value by Agent" subtitle="Total plot value assigned per agent (₹)">
            {plotValueByAgent.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
                <p className="text-sm">No plot price data yet</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={plotValueByAgent} layout="vertical" barCategoryGap={8} margin={{ left: 8, right: 32 }}>
                  <defs>
                    <linearGradient id="plotGrad" x1="1" y1="0" x2="0" y2="0">
                      <stop offset="0%" stopColor="#F43F5E" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#FB7185" stopOpacity={0.7} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 6" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: '#6b7280', fontSize: 11 }} tickFormatter={v => formatInrCompact(Number(v))} />
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#374151', fontSize: 12 }} width={90} />
                  <Tooltip content={<ChartTooltip valueFormatter={v => formatInrFull(Number(v))} />} />
                  <Bar dataKey="value" name="Plot Value" fill="url(#plotGrad)" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          {/* Plot Price Range Distribution */}
          <ChartCard title="Plot Price Range Distribution" subtitle="How many leads fall in each price bracket">
            {plotPriceRanges.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-gray-400 gap-2">
                <p className="text-sm">No plot price data yet</p>
              </div>
            ) : (
              <div className="space-y-4 py-4">
                {plotPriceRanges.map((r, i) => {
                  const max = Math.max(...plotPriceRanges.map(x => x.count));
                  const pct = max > 0 ? Math.round((r.count / max) * 100) : 0;
                  return (
                    <div key={r.label} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-gray-700 font-medium">{r.label}</span>
                        <span className="font-semibold text-gray-900">{r.count} lead{r.count !== 1 ? 's' : ''}</span>
                      </div>
                      <div className="w-full bg-gray-100 rounded-full h-3">
                        <div
                          className="h-3 rounded-full transition-all"
                          style={{ width: `${pct}%`, background: PIE_COLORS[i % PIE_COLORS.length] }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ChartCard>

        </div>
      )}

      </div>
      )}

    </div>
  );
}
