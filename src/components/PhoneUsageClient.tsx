'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  IoPhonePortrait,
  IoPeople,
  IoTimeOutline,
  IoTrendingUp,
  IoFlame,
  IoSearch,
  IoCalendarOutline,
  IoFilter,
  IoRefresh,
  IoSyncOutline,
} from 'react-icons/io5';
import { FilterPanel } from '@/components/ui/FilterPanel';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import {
  formatDuration,
  getAppUsageForDateRange,
  todayKey,
  type AppUsageDoc,
  type AppUsageEntry,
} from '@/lib/firestore/appUsage';

type RangePreset =
  | 'today'
  | 'yesterday'
  | 'last-7'
  | 'last-30'
  | 'this-month'
  | 'custom';

type SortKey = 'total-desc' | 'total-asc' | 'name-asc' | 'name-desc';

const TOP_APPS_COUNT = 6;

/** Distinct gradients we cycle through so each employee avatar / app bar gets
 *  its own colour without us having to hand-pick. */
const AVATAR_GRADIENTS = [
  'from-blue-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-violet-500 to-purple-600',
  'from-cyan-500 to-sky-600',
  'from-fuchsia-500 to-pink-600',
  'from-lime-500 to-emerald-600',
] as const;

const APP_BAR_GRADIENTS = [
  'from-blue-400 to-indigo-500',
  'from-emerald-400 to-teal-500',
  'from-amber-400 to-orange-500',
  'from-rose-400 to-pink-500',
  'from-violet-400 to-purple-500',
  'from-cyan-400 to-sky-500',
] as const;

function hashIndex(key: string, mod: number): number {
  let h = 0;
  for (let i = 0; i < key.length; i += 1) {
    h = (h * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % mod;
}

// ─── Date helpers (local time so they line up with the doc-id format) ────────

function toKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  dt.setDate(dt.getDate() + delta);
  return toKey(dt);
}

function rangeFromPreset(preset: RangePreset): { from: string; to: string } {
  const today = todayKey();
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case 'last-7':
      return { from: addDays(today, -6), to: today };
    case 'last-30':
      return { from: addDays(today, -29), to: today };
    case 'this-month': {
      const d = new Date();
      return {
        from: toKey(new Date(d.getFullYear(), d.getMonth(), 1)),
        to: today,
      };
    }
    case 'custom':
    default:
      return { from: today, to: today };
  }
}

function prettyDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

function prettyDateLong(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  });
}

// ─── Aggregation ─────────────────────────────────────────────────────────────

type EmployeeAggregate = {
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  department: string;
  avatarUrl?: string;
  totalMs: number;
  perDay: { date: string; totalMs: number }[];
  apps: AppUsageEntry[];
  lastSyncMs: number;
};

function aggregate(
  docs: AppUsageDoc[],
  employees: Employee[],
): EmployeeAggregate[] {
  const byEmployee = new Map<string, AppUsageDoc[]>();
  for (const d of docs) {
    const list = byEmployee.get(d.employeeId) ?? [];
    list.push(d);
    byEmployee.set(d.employeeId, list);
  }

  const empMap = new Map(employees.map((e) => [e.id, e] as const));
  const out: EmployeeAggregate[] = [];

  for (const [empId, rows] of byEmployee) {
    const profile = empMap.get(empId);
    const firstWithName = rows.find((r) => r.employeeName);
    const name = profile?.name || firstWithName?.employeeName || 'Unknown';
    const email = profile?.email || firstWithName?.employeeEmail || '';

    let totalMs = 0;
    let lastSyncMs = 0;
    const perDay = new Map<string, number>();
    const apps = new Map<string, AppUsageEntry>();

    for (const r of rows) {
      totalMs += r.totalTimeMs;
      perDay.set(r.date, (perDay.get(r.date) ?? 0) + r.totalTimeMs);
      const ts = r.updatedAt?.toMillis?.() ?? 0;
      if (ts > lastSyncMs) lastSyncMs = ts;
      for (const a of r.apps) {
        const key = a.packageName ?? a.appName;
        const existing = apps.get(key);
        if (existing) {
          existing.totalTimeMs += a.totalTimeMs;
          if (
            typeof a.lastTimeUsed === 'number' &&
            (existing.lastTimeUsed ?? 0) < a.lastTimeUsed
          ) {
            existing.lastTimeUsed = a.lastTimeUsed;
          }
          if (!existing.iconUrl && a.iconUrl) existing.iconUrl = a.iconUrl;
        } else {
          apps.set(key, { ...a });
        }
      }
    }

    out.push({
      employeeId: empId,
      employeeName: name,
      employeeEmail: email,
      department: profile?.department ?? '',
      avatarUrl: profile?.avatarUrl,
      totalMs,
      perDay: [...perDay.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, total]) => ({ date, totalMs: total })),
      apps: [...apps.values()].sort((a, b) => b.totalTimeMs - a.totalTimeMs),
      lastSyncMs,
    });
  }

  return out;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function PhoneUsageClient() {
  const [preset, setPreset] = useState<RangePreset>('today');
  const initial = rangeFromPreset('today');
  const [fromDate, setFromDate] = useState<string>(initial.from);
  const [toDate, setToDate] = useState<string>(initial.to);
  const [employeeFilter, setEmployeeFilter] = useState<string>('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [sortKey, setSortKey] = useState<SortKey>('total-desc');

  const [docs, setDocs] = useState<AppUsageDoc[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    getEmployees()
      .then(setEmployees)
      .catch(() => setEmployees([]));
  }, []);

  useEffect(() => {
    if (!fromDate || !toDate || fromDate > toDate) {
      setDocs([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    getAppUsageForDateRange(fromDate, toDate)
      .then((rows) => {
        if (cancelled) return;
        setDocs(rows);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('Failed to load phone usage', err);
        setError(
          err instanceof Error ? err.message : 'Failed to load phone usage.',
        );
        setDocs([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fromDate, toDate, refreshTick]);

  const onPresetChange = (next: RangePreset) => {
    setPreset(next);
    if (next !== 'custom') {
      const r = rangeFromPreset(next);
      setFromDate(r.from);
      setToDate(r.to);
    }
  };

  const applyFilters = () => setRefreshTick((n) => n + 1);

  const clearFilters = () => {
    const r = rangeFromPreset('today');
    setPreset('today');
    setFromDate(r.from);
    setToDate(r.to);
    setEmployeeFilter('');
    setDepartmentFilter('');
    setSearch('');
    setSortKey('total-desc');
  };

  const departments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.department) set.add(e.department);
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [employees]);

  const aggregates = useMemo(() => aggregate(docs, employees), [docs, employees]);

  const filteredAggregates = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = aggregates;
    if (employeeFilter)
      list = list.filter((a) => a.employeeId === employeeFilter);
    if (departmentFilter)
      list = list.filter((a) => a.department === departmentFilter);
    if (q) {
      list = list.filter((a) =>
        [a.employeeName, a.employeeEmail, a.employeeId]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q)),
      );
    }
    const sorted = [...list];
    switch (sortKey) {
      case 'total-desc':
        sorted.sort((a, b) => b.totalMs - a.totalMs);
        break;
      case 'total-asc':
        sorted.sort((a, b) => a.totalMs - b.totalMs);
        break;
      case 'name-asc':
        sorted.sort((a, b) => a.employeeName.localeCompare(b.employeeName));
        break;
      case 'name-desc':
        sorted.sort((a, b) => b.employeeName.localeCompare(a.employeeName));
        break;
    }
    return sorted;
  }, [aggregates, search, employeeFilter, departmentFilter, sortKey]);

  const stats = useMemo(() => {
    const totalMs = filteredAggregates.reduce((s, a) => s + a.totalMs, 0);
    const avg = filteredAggregates.length
      ? Math.round(totalMs / filteredAggregates.length)
      : 0;
    const top = filteredAggregates.reduce<EmployeeAggregate | null>(
      (best, a) => (!best || a.totalMs > best.totalMs ? a : best),
      null,
    );
    return {
      employees: filteredAggregates.length,
      totalMs,
      avgMs: avg,
      heaviestName: top?.employeeName ?? '—',
      heaviestMs: top?.totalMs ?? 0,
    };
  }, [filteredAggregates]);

  // Team-wide daily totals for the chart.
  const teamDaily = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of filteredAggregates) {
      for (const p of a.perDay) {
        map.set(p.date, (map.get(p.date) ?? 0) + p.totalMs);
      }
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, totalMs]) => ({
        date,
        label: prettyDate(date),
        minutes: Math.round(totalMs / 60000),
      }));
  }, [filteredAggregates]);

  // Top apps across the whole filtered team.
  const teamTopApps = useMemo(() => {
    const map = new Map<string, AppUsageEntry>();
    for (const a of filteredAggregates) {
      for (const app of a.apps) {
        const key = app.packageName ?? app.appName;
        const existing = map.get(key);
        if (existing) {
          existing.totalTimeMs += app.totalTimeMs;
          if (!existing.iconUrl && app.iconUrl) existing.iconUrl = app.iconUrl;
        } else {
          map.set(key, { ...app });
        }
      }
    }
    return [...map.values()]
      .sort((a, b) => b.totalTimeMs - a.totalTimeMs)
      .slice(0, 5);
  }, [filteredAggregates]);

  const isSingleDay = fromDate === toDate;

  return (
    <div className="space-y-6">
      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white shadow-lg">
        <div
          className="absolute inset-0 opacity-20"
          aria-hidden
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 10%, rgba(255,255,255,0.6), transparent 40%), radial-gradient(circle at 80% 90%, rgba(255,255,255,0.3), transparent 50%)',
          }}
        />
        <div className="relative p-6 sm:p-8 flex flex-wrap items-start gap-6 justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <div className="h-14 w-14 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0 ring-1 ring-white/30">
              <IoPhonePortrait className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Phone Usage
              </h1>
              <p className="text-sm sm:text-base text-white/80 mt-1 max-w-xl">
                Daily app-usage snapshots reported by employee devices. Filter
                by date range, employee, or department to drill into each
                person&apos;s breakdown.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur ring-1 ring-white/20">
                  <IoCalendarOutline className="w-3.5 h-3.5" />
                  {isSingleDay
                    ? prettyDateLong(fromDate)
                    : `${prettyDateLong(fromDate)} → ${prettyDateLong(toDate)}`}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur ring-1 ring-white/20">
                  <IoPeople className="w-3.5 h-3.5" />
                  {stats.employees} employee{stats.employees === 1 ? '' : 's'}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 backdrop-blur ring-1 ring-white/20">
                  <IoTimeOutline className="w-3.5 h-3.5" />
                  {formatDuration(stats.totalMs)} total
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={applyFilters}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors px-4 py-2 text-sm font-medium backdrop-blur ring-1 ring-white/30"
          >
            <IoRefresh className={loading ? 'w-4 h-4 animate-spin' : 'w-4 h-4'} />
            Refresh
          </button>
        </div>
      </section>

      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <FilterPanel
        title="Phone usage filters"
        onApply={applyFilters}
        applyLabel="Refresh"
        onClear={clearFilters}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <FilterField label="Date Range" icon={<IoFilter className="w-3.5 h-3.5" />}>
              <select
                value={preset}
                onChange={(e) => onPresetChange(e.target.value as RangePreset)}
                className={inputClass}
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="last-7">Last 7 days</option>
                <option value="last-30">Last 30 days</option>
                <option value="this-month">This month</option>
                <option value="custom">Custom</option>
              </select>
            </FilterField>
            <FilterField label="From" icon={<IoCalendarOutline className="w-3.5 h-3.5" />}>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPreset('custom');
                }}
                className={inputClass}
              />
            </FilterField>
            <FilterField label="To" icon={<IoCalendarOutline className="w-3.5 h-3.5" />}>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPreset('custom');
                }}
                className={inputClass}
              />
            </FilterField>
            <FilterField label="Sort By" icon={<IoTrendingUp className="w-3.5 h-3.5" />}>
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className={inputClass}
              >
                <option value="total-desc">Most usage first</option>
                <option value="total-asc">Least usage first</option>
                <option value="name-asc">Name A → Z</option>
                <option value="name-desc">Name Z → A</option>
              </select>
            </FilterField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FilterField label="Employee" icon={<IoPeople className="w-3.5 h-3.5" />}>
              <select
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className={inputClass}
              >
                <option value="">All employees</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Department" icon={<IoFilter className="w-3.5 h-3.5" />}>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className={inputClass}
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </FilterField>
            <FilterField label="Search" icon={<IoSearch className="w-3.5 h-3.5" />}>
              <input
                type="text"
                placeholder="Name, email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={inputClass}
              />
            </FilterField>
          </div>
        </div>
      </FilterPanel>

      {/* ── KPIs ─────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Employees reporting"
          value={String(stats.employees)}
          subtitle={`${docs.length} day snapshot${docs.length === 1 ? '' : 's'}`}
          icon={<IoPeople className="w-5 h-5" />}
          gradient="from-blue-500 to-indigo-600"
        />
        <KpiCard
          label="Total screen time"
          value={formatDuration(stats.totalMs)}
          subtitle="Across the selected range"
          icon={<IoTimeOutline className="w-5 h-5" />}
          gradient="from-indigo-500 to-violet-600"
        />
        <KpiCard
          label="Average per employee"
          value={formatDuration(stats.avgMs)}
          subtitle={stats.employees ? 'Per person' : 'No data'}
          icon={<IoTrendingUp className="w-5 h-5" />}
          gradient="from-emerald-500 to-teal-600"
        />
        <KpiCard
          label="Heaviest user"
          value={stats.heaviestMs ? formatDuration(stats.heaviestMs) : '—'}
          subtitle={stats.heaviestMs ? stats.heaviestName : 'No data'}
          icon={<IoFlame className="w-5 h-5" />}
          gradient="from-rose-500 to-pink-600"
        />
      </div>

      {/* ── Team chart + team top apps ──────────────────────────────────── */}
      {!loading && filteredAggregates.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <section className="lg:col-span-2 rounded-2xl bg-white border border-gray-100 shadow-sm p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  Team screen time
                </p>
                <p className="text-xs text-gray-500">
                  Minutes per day across all visible employees
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-indigo-600 bg-indigo-50 rounded-full px-2.5 py-1">
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                Minutes
              </span>
            </div>
            {teamDaily.length === 0 ? (
              <div className="h-[220px] flex items-center justify-center text-xs text-gray-400">
                No data
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={teamDaily} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="usageBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity={0.55} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(99,102,241,0.08)' }}
                    contentStyle={{
                      border: '1px solid #e5e7eb',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                    formatter={(value: number) => [`${value} min`, 'Screen time']}
                  />
                  <Bar dataKey="minutes" fill="url(#usageBar)" radius={[8, 8, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </section>

          <section className="rounded-2xl bg-white border border-gray-100 shadow-sm p-5">
            <p className="text-sm font-semibold text-gray-900">Top apps team-wide</p>
            <p className="text-xs text-gray-500 mb-4">
              Aggregated across {stats.employees} employee{stats.employees === 1 ? '' : 's'}
            </p>
            {teamTopApps.length === 0 ? (
              <div className="h-[180px] flex items-center justify-center text-xs text-gray-400">
                No apps yet
              </div>
            ) : (
              <ol className="space-y-3">
                {teamTopApps.map((app, idx) => {
                  const max = teamTopApps[0].totalTimeMs;
                  const pct = max > 0 ? Math.max(4, Math.round((app.totalTimeMs / max) * 100)) : 0;
                  const grad = APP_BAR_GRADIENTS[idx % APP_BAR_GRADIENTS.length];
                  return (
                    <li key={app.packageName ?? app.appName}>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="w-5 text-[11px] font-bold text-gray-400 tabular-nums">
                          #{idx + 1}
                        </span>
                        {app.iconUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={app.iconUrl}
                            alt=""
                            className="h-7 w-7 rounded-lg shrink-0 object-cover ring-1 ring-gray-100"
                          />
                        ) : (
                          <div className="h-7 w-7 rounded-lg bg-gray-100 shrink-0" />
                        )}
                        <span className="flex-1 truncate text-gray-800 font-medium">
                          {app.appName}
                        </span>
                        <span className="text-xs text-gray-500 tabular-nums">
                          {formatDuration(app.totalTimeMs)}
                        </span>
                      </div>
                      <div className="mt-1.5 ml-7 h-1.5 w-[calc(100%-1.75rem)] rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${grad}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      )}

      {/* ── Error / loading / empty ─────────────────────────────────────── */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-dashed border-gray-200 px-4 py-16 text-center text-sm text-gray-400 bg-white">
          <div className="inline-flex items-center gap-2">
            <IoSyncOutline className="w-4 h-4 animate-spin" />
            Loading phone usage for {fromDate}
            {!isSingleDay && ` → ${toDate}`}…
          </div>
        </div>
      ) : filteredAggregates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 px-4 py-16 text-center bg-white">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mb-3">
            <IoPhonePortrait className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-gray-700">No phone-usage data</p>
          <p className="text-xs text-gray-500 mt-1">
            Nothing reported for the selected filters. Try a different date
            range or clear the employee/department filters.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">
              Employees ({filteredAggregates.length})
            </h2>
            <p className="text-xs text-gray-500">
              Sorted by{' '}
              {sortKey === 'total-desc'
                ? 'most usage'
                : sortKey === 'total-asc'
                ? 'least usage'
                : sortKey === 'name-asc'
                ? 'name A → Z'
                : 'name Z → A'}
            </p>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredAggregates.map((agg, idx) => (
              <EmployeeUsageCard
                key={agg.employeeId}
                agg={agg}
                rank={sortKey === 'total-desc' ? idx + 1 : undefined}
                rangeFrom={fromDate}
                rangeTo={toDate}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Subcomponents ───────────────────────────────────────────────────────────

const inputClass =
  'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-shadow';

function FilterField({
  label,
  icon,
  children,
}: {
  label: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
        {icon}
        {label}
      </label>
      {children}
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtitle,
  icon,
  gradient,
}: {
  label: string;
  value: string;
  subtitle?: string;
  icon: React.ReactNode;
  gradient: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-white border border-gray-100 shadow-sm p-4 hover:shadow-md transition-shadow">
      <div
        className={`absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${gradient} opacity-10`}
        aria-hidden
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            {label}
          </p>
          <p className="mt-1 text-2xl font-bold text-gray-900 truncate" title={value}>
            {value}
          </p>
          {subtitle && (
            <p className="mt-1 text-xs text-gray-500 truncate" title={subtitle}>
              {subtitle}
            </p>
          )}
        </div>
        <div
          className={`h-10 w-10 rounded-xl bg-gradient-to-br ${gradient} text-white flex items-center justify-center shrink-0 shadow-sm`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

function EmployeeUsageCard({
  agg,
  rank,
  rangeFrom,
  rangeTo,
}: {
  agg: EmployeeAggregate;
  rank?: number;
  rangeFrom: string;
  rangeTo: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const apps = expanded ? agg.apps : agg.apps.slice(0, TOP_APPS_COUNT);
  const initial = (agg.employeeName || agg.employeeEmail || '?')
    .trim()
    .charAt(0)
    .toUpperCase();
  const maxAppMs = agg.apps[0]?.totalTimeMs ?? 0;
  const maxDayMs = agg.perDay.reduce((m, p) => Math.max(m, p.totalMs), 0);
  const showPerDay = rangeFrom !== rangeTo && agg.perDay.length > 0;
  const avatarGrad = AVATAR_GRADIENTS[hashIndex(agg.employeeId || agg.employeeName, AVATAR_GRADIENTS.length)];
  const recentlySynced = agg.lastSyncMs > 0 && Date.now() - agg.lastSyncMs < 1000 * 60 * 60 * 24;

  const rankStyle =
    rank === 1
      ? 'bg-amber-100 text-amber-700 ring-amber-200'
      : rank === 2
      ? 'bg-slate-200 text-slate-700 ring-slate-300'
      : rank === 3
      ? 'bg-orange-100 text-orange-700 ring-orange-200'
      : 'bg-gray-100 text-gray-600 ring-gray-200';

  return (
    <article className="group relative overflow-hidden rounded-2xl bg-white border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
      <div
        className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${avatarGrad}`}
        aria-hidden
      />
      <div className="p-5">
        <header className="flex items-start gap-3 mb-4">
          <div className="relative shrink-0">
            {agg.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={agg.avatarUrl}
                alt=""
                className="h-12 w-12 rounded-2xl object-cover ring-2 ring-white shadow"
              />
            ) : (
              <div
                className={`h-12 w-12 rounded-2xl bg-gradient-to-br ${avatarGrad} text-white font-semibold text-lg flex items-center justify-center ring-2 ring-white shadow`}
              >
                {initial}
              </div>
            )}
            {recentlySynced && (
              <span
                className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white"
                title="Synced in last 24h"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              {rank && (
                <span
                  className={`inline-flex items-center justify-center text-[10px] font-bold rounded-full h-5 px-1.5 ring-1 tabular-nums ${rankStyle}`}
                  title={`Rank #${rank}`}
                >
                  #{rank}
                </span>
              )}
              <p className="font-semibold text-gray-900 truncate">
                <Link
                  href={`/employees/${agg.employeeId}`}
                  className="hover:underline"
                >
                  {agg.employeeName}
                </Link>
              </p>
            </div>
            {agg.employeeEmail && (
              <p className="text-xs text-gray-500 truncate">
                {agg.employeeEmail}
              </p>
            )}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
              {agg.department && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 text-indigo-700 px-2 py-0.5 font-medium ring-1 ring-indigo-100">
                  {agg.department}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-50 text-gray-600 px-2 py-0.5 font-medium ring-1 ring-gray-100">
                {agg.perDay.length} day{agg.perDay.length === 1 ? '' : 's'}
              </span>
              {agg.lastSyncMs > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gray-50 text-gray-500 px-2 py-0.5 font-medium ring-1 ring-gray-100">
                  <IoSyncOutline className="w-2.5 h-2.5" />
                  {new Date(agg.lastSyncMs).toLocaleString('en-IN', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                    day: '2-digit',
                    month: 'short',
                  })}
                </span>
              )}
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[10px] uppercase font-semibold tracking-wide text-gray-400">
              Total
            </p>
            <p className="text-xl font-bold bg-gradient-to-br from-indigo-600 to-blue-600 bg-clip-text text-transparent">
              {formatDuration(agg.totalMs)}
            </p>
          </div>
        </header>

        {showPerDay && (
          <div className="mb-4 rounded-xl bg-gradient-to-br from-indigo-50/60 to-blue-50/60 ring-1 ring-indigo-100/60 p-3">
            <p className="text-[10px] uppercase font-semibold tracking-wide text-indigo-700/80 mb-2 flex items-center gap-1.5">
              <IoCalendarOutline className="w-3 h-3" />
              Per-day breakdown
            </p>
            <ul className="space-y-1.5">
              {agg.perDay.map((p) => {
                const pct =
                  maxDayMs > 0
                    ? Math.max(3, Math.round((p.totalMs / maxDayMs) * 100))
                    : 0;
                return (
                  <li key={p.date} className="text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-14 text-gray-600 tabular-nums">
                        {prettyDate(p.date)}
                      </span>
                      <div className="flex-1 h-2 bg-white rounded-full overflow-hidden ring-1 ring-indigo-100">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-16 text-right text-gray-800 font-medium tabular-nums">
                        {formatDuration(p.totalMs)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] uppercase font-semibold tracking-wide text-gray-500">
              Top apps
            </p>
            <span className="text-[10px] text-gray-400">
              {agg.apps.length} total
            </span>
          </div>
          {agg.apps.length === 0 ? (
            <p className="text-xs text-gray-400 italic">No apps recorded.</p>
          ) : (
            <ul className="space-y-2.5">
              {apps.map((app, idx) => (
                <AppRow
                  key={app.packageName ?? app.appName}
                  app={app}
                  maxMs={maxAppMs}
                  totalMs={agg.totalMs}
                  gradient={
                    APP_BAR_GRADIENTS[idx % APP_BAR_GRADIENTS.length]
                  }
                />
              ))}
            </ul>
          )}

          {agg.apps.length > TOP_APPS_COUNT && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="mt-3 text-xs font-medium text-indigo-600 hover:text-indigo-700 inline-flex items-center gap-1"
            >
              {expanded
                ? `Show top ${TOP_APPS_COUNT}`
                : `Show all ${agg.apps.length} apps`}
              <span aria-hidden>{expanded ? '↑' : '↓'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function AppRow({
  app,
  maxMs,
  totalMs,
  gradient,
}: {
  app: AppUsageEntry;
  maxMs: number;
  totalMs: number;
  gradient: string;
}) {
  const pct =
    maxMs > 0 ? Math.max(3, Math.round((app.totalTimeMs / maxMs) * 100)) : 0;
  const share =
    totalMs > 0 ? Math.round((app.totalTimeMs / totalMs) * 100) : 0;
  return (
    <li>
      <div className="flex items-center gap-2.5 text-sm">
        {app.iconUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={app.iconUrl}
            alt=""
            className="h-7 w-7 rounded-lg shrink-0 object-cover ring-1 ring-gray-100"
          />
        ) : (
          <div className="h-7 w-7 rounded-lg bg-gray-100 shrink-0" />
        )}
        <span className="flex-1 truncate text-gray-800 font-medium">
          {app.appName}
        </span>
        <span className="text-[10px] text-gray-400 tabular-nums">
          {share}%
        </span>
        <span className="text-xs text-gray-600 tabular-nums font-medium">
          {formatDuration(app.totalTimeMs)}
        </span>
      </div>
      <div className="mt-1 ml-[2.375rem] h-1.5 w-[calc(100%-2.375rem)] rounded-full bg-gray-100 overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${gradient}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </li>
  );
}
