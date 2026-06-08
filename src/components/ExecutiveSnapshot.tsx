'use client';

import React, { useEffect, useState } from 'react';
import type { AnalyticsSummaryResponse } from '@/lib/analytics/types';
import { formatInrCompact } from '@/components/charts/chartUtils';

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div className="bg-white rounded-lg border border-gray-100 shadow-sm px-4 py-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-xl font-bold text-gray-900 mt-0.5">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

export default function ExecutiveSnapshot() {
  const [data, setData] = useState<AnalyticsSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/analytics/summary?range=last-30')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setData(json))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 animate-pulse">
        {[...Array(7)].map((_, i) => (
          <div key={i} className="h-20 bg-gray-100 rounded-lg" />
        ))}
      </div>
    );
  }

  if (!data) return null;

  const { pipeline, execution, revenue, period } = data;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-700">Executive snapshot</h2>
        <span className="text-xs text-gray-500">{period.label}</span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <StatCard label="Pipeline leads" value={pipeline.totalPipelineLeads} sub="New in period" />
        <StatCard label="Open" value={pipeline.openLeads} />
        <StatCard label="Site visit done" value={pipeline.siteVisitDone} />
        <StatCard label="Booked (pipeline)" value={pipeline.bookedLeads} sub={`${pipeline.pipelineConversionRate}% conv.`} />
        <StatCard label="Overdue tasks" value={execution.overdueTasks} sub="Work items" />
        <StatCard label="Due today" value={execution.dueTodayTasks} />
        <StatCard
          label="Bookings"
          value={revenue.totalBookings}
          sub={formatInrCompact(revenue.bookingValue)}
        />
      </div>
    </div>
  );
}
