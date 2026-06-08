'use client';

import React, { useMemo } from 'react';
import { type Task } from '@/lib/firestore/tasks';

type SummaryCard = {
  title: string;
  count: number;
};

const SummaryTile = ({ title, count }: SummaryCard) => (
  <div className="flex items-center justify-between bg-white rounded-lg shadow-sm border border-gray-100 px-4 py-4">
    <div className="flex items-center gap-3">
      <div className="w-1 self-stretch rounded-full bg-blue-600" />
      <div>
        <p className="text-xs text-gray-500">{title}</p>
        <p className="text-lg font-semibold text-gray-800">{count}</p>
      </div>
    </div>
    <div className="w-10 h-10 rounded-lg bg-blue-50 flex items-center justify-center">
      <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    </div>
  </div>
);

interface TasksTopSummaryProps {
  tasks: Task[];
}

export default function TasksTopSummary({ tasks }: TasksTopSummaryProps) {
  const cards: SummaryCard[] = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const dueToday = tasks.filter((t) => {
      if (t.status === 'Done' || t.status === 'Cancelled') return false;
      if (!t.dueDate) return false;
      const dueDate = t.dueDate.toDate();
      return dueDate >= today && dueDate < tomorrow;
    }).length;

    const overdue = tasks.filter((t) => {
      if (t.status === 'Done' || t.status === 'Cancelled') return false;
      if (!t.dueDate) return false;
      return t.dueDate.toDate() < today;
    }).length;

    const pendingSiteVisits = tasks.filter((t) => {
      const type = (t.activityType || '').toLowerCase();
      const isSiteVisit =
        type.includes('site visit') || !!t.siteVisitBy || !!t.siteVisitStatus || !!t.relatedBookingId;
      if (!isSiteVisit) return false;
      return !t.siteVisitDone && t.status !== 'Done' && t.status !== 'Cancelled';
    }).length;

    const completedTasks = tasks.filter((t) => t.status === 'Done' || !!t.siteVisitDone).length;

    return [
      { title: 'Overdue', count: overdue },
      { title: 'Due today', count: dueToday },
      { title: 'Site visits pending', count: pendingSiteVisits },
      { title: 'Completed', count: completedTasks },
    ];
  }, [tasks]);

  return (
    <div className="mb-4">
      <div className="bg-gray-50/40 border border-gray-200 rounded-lg p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map((c) => (
            <SummaryTile key={c.title} {...c} />
          ))}
        </div>
      </div>
    </div>
  );
}
