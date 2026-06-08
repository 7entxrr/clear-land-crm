'use client';

import React, { useMemo } from 'react';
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
import type { CpCall, CpLead } from '@/lib/firestore/cpPortal/types';

const STATUS_COLORS: Record<string, string> = {
  New: '#3b82f6',
  Contacted: '#f59e0b',
  Converted: '#10b981',
};

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(key: string) {
  const [y, m] = key.split('-');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[Number(m) - 1]} ${y?.slice(2)}`;
}

export default function CpPerformanceCharts({ leads, calls }: { leads: CpLead[]; calls: CpCall[] }) {
  const leadsByMonth = useMemo(() => {
    const map = new Map<string, number>();
    leads.forEach((l) => {
      if (!l.createdAt) return;
      const k = monthKey(l.createdAt.toDate());
      map.set(k, (map.get(k) ?? 0) + 1);
    });
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([k, count]) => ({ month: monthLabel(k), count }));
  }, [leads]);

  const convertedByMonth = useMemo(() => {
    const map = new Map<string, { total: number; converted: number }>();
    leads.forEach((l) => {
      if (!l.createdAt) return;
      const k = monthKey(l.createdAt.toDate());
      const row = map.get(k) ?? { total: 0, converted: 0 };
      row.total += 1;
      if (l.status === 'Converted') row.converted += 1;
      map.set(k, row);
    });
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([k, v]) => ({
        month: monthLabel(k),
        leads: v.total,
        converted: v.converted,
      }));
  }, [leads]);

  const statusPie = useMemo(() => {
    const counts: Record<string, number> = {};
    leads.forEach((l) => {
      const s = l.status || 'Other';
      counts[s] = (counts[s] ?? 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [leads]);

  const callsByMonth = useMemo(() => {
    const map = new Map<string, number>();
    calls.forEach((c) => {
      if (!c.timestamp) return;
      const k = monthKey(c.timestamp.toDate());
      map.set(k, (map.get(k) ?? 0) + 1);
    });
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([k, count]) => ({ month: monthLabel(k), count }));
  }, [calls]);

  const total = leads.length;
  const converted = leads.filter((l) => l.status === 'Converted').length;
  const conversionPct = total ? Math.round((converted / total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <p className="text-sm font-medium text-gray-700 mb-1">Conversion rate</p>
        <p className="text-3xl font-bold text-blue-600">{conversionPct}%</p>
        <p className="text-xs text-gray-500 mt-1">
          {converted} converted of {total} leads
        </p>
      </div>

      <ChartBlock title="Leads per month">
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={leadsByMonth}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Line type="monotone" dataKey="count" stroke="#3b82f6" strokeWidth={2} dot />
          </LineChart>
        </ResponsiveContainer>
      </ChartBlock>

      <ChartBlock title="Leads vs converted">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={convertedByMonth}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="leads" fill="#93c5fd" name="Leads" radius={[4, 4, 0, 0]} />
            <Bar dataKey="converted" fill="#10b981" name="Converted" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartBlock>

      <ChartBlock title="Lead status">
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie data={statusPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
              {statusPie.map((entry) => (
                <Cell key={entry.name} fill={STATUS_COLORS[entry.name] ?? '#9ca3af'} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </ChartBlock>

      <ChartBlock title="Calls per month">
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={callsByMonth}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartBlock>
    </div>
  );
}

function ChartBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <h4 className="text-sm font-semibold text-gray-800 mb-3">{title}</h4>
      {children}
    </section>
  );
}