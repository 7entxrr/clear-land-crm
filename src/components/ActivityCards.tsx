'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import { getCalls, type Call } from '@/lib/firestore/calls';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { getProperties, type Property } from '@/lib/firestore/properties';
import type { ActivityFilters } from '@/lib/analytics/types';
import { resolveDateRange, isInRange } from '@/lib/analytics/dateRange';
import { matchesActivityFilters } from '@/lib/analytics/filterActivity';
import { toDateSafe } from '@/lib/analytics/firestore-utils';
import { useDashboardDataOptional } from '@/context/DashboardDataContext';

const SITE_VISIT_STAGES = ['Site Visit Done', 'Re-visit Scheduled'];

/**
 * `calls/` is shared between the desktop CRM (which writes `kind`/`target`)
 * and the channel-partner mobile flow (which writes `partnerName`/`leadName`
 * and omits `kind`). This shim normalises both shapes so the activity cards
 * can count them together.
 */
type AnyCall = Call & {
  partnerName?: string;
  leadName?: string;
  timestamp?: Timestamp | null;
};

const normalisedCallKind = (c: AnyCall): 'offline' | 'ivr' => {
  if (c.kind === 'ivr') return 'ivr';
  return 'offline';
};

const normalisedCallTarget = (
  c: AnyCall,
): 'lead' | 'contact' | 'channel_partner' => {
  if (c.target) return c.target;
  if (c.partnerName) return 'channel_partner';
  if (c.leadName) return 'lead';
  return 'contact';
};

const callAtFor = (c: AnyCall): Timestamp | null =>
  c.callAt ?? c.timestamp ?? c.createdAt ?? null;

type ActivityCardsProps = {
  appliedFilters?: ActivityFilters | null;
  hideInlineFilters?: boolean;
};

const ActivityCards = ({ appliedFilters, hideInlineFilters }: ActivityCardsProps) => {
  const dashboardData = useDashboardDataOptional();
  const todayISO = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [startDate, setStartDate] = useState<string>(todayISO);
  const [endDate, setEndDate] = useState<string>(todayISO);
  const [selectedAgent, setSelectedAgent] = useState<string>('');

  const [leads, setLeads] = useState<Lead[]>([]);
  const [calls, setCalls] = useState<AnyCall[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const employeePromise = dashboardData?.employees?.length
      ? Promise.resolve(dashboardData.employees)
      : getEmployees();
    Promise.all([
      getLeads().catch(() => [] as Lead[]),
      getCalls().catch(() => [] as Call[]),
      getTasks().catch(() => [] as Task[]),
      getProperties().catch(() => [] as Property[]),
      employeePromise.catch(() => [] as Employee[]),
    ])
      .then(([l, c, t, p, e]) => {
        setLeads(l);
        setCalls(c as AnyCall[]);
        setTasks(t);
        setProperties(p);
        setEmployees(e);
      })
      .catch((err) => setError(err?.message ?? 'Failed to load activity data'));
  }, [dashboardData?.employees]);

  const propertyTitleById = useMemo(
    () => new Map(properties.map((p) => [p.id, (p.title || '').trim()])),
    [properties],
  );

  const agentNames = useMemo(() => employees.map((e) => e.name).filter(Boolean).sort(), [employees]);

  const effectiveRange = useMemo(() => {
    if (appliedFilters) {
      return resolveDateRange(
        appliedFilters.dateRange,
        appliedFilters.customFrom,
        appliedFilters.customTo
      );
    }
    return null;
  }, [appliedFilters]);

  const rangeLabel = appliedFilters
    ? `Activities Report — ${effectiveRange?.label ?? 'Filtered'}`
    : 'Activities Report';

  /**
   * Whether the inline (per-card) date pickers are active. They default to
   * "today" which would otherwise hide every activity on the Activity page
   * (where these pickers are hidden) — so we only consult them when they
   * are actually visible.
   */
  const useInlineDates = !hideInlineFilters && !appliedFilters;

  const inRange = (ts: Timestamp | Date | null | undefined) => {
    if (appliedFilters && effectiveRange) {
      return isInRange(toDateSafe(ts), effectiveRange);
    }
    if (!useInlineDates) return true; // all-time when the inline pickers are off
    if (!ts) return false;
    const d = ts instanceof Date ? ts : ts.toDate?.();
    if (!d) return false;
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (startDate && day < startDate) return false;
    if (endDate && day > endDate) return false;
    return true;
  };

  const matchesAgent = (...agentNames: Array<string | undefined>) => {
    const agent = appliedFilters?.assignedTo || appliedFilters?.preSalesAgent || selectedAgent;
    if (!agent) return true;
    return agentNames.some((name) => (name || '').trim() === agent.trim());
  };

  const filteredLeads = useMemo(() => {
    if (!appliedFilters) return leads;
    return leads.filter((l) => matchesActivityFilters(l, appliedFilters));
  }, [leads, appliedFilters]);

  const leadById = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);

  const matchesPropertyFilter = (task: Task): boolean => {
    const selected = (appliedFilters?.project || '').trim().toLowerCase();
    if (!selected) return true;
    const propTitle = task.relatedPropertyId
      ? (propertyTitleById.get(task.relatedPropertyId) || '').toLowerCase()
      : '';
    if (propTitle === selected || propTitle.includes(selected)) return true;
    const lead = task.relatedLeadId ? leadById.get(task.relatedLeadId) : undefined;
    if (!lead) return false;
    const project = (lead.project || '').trim().toLowerCase();
    const propertyTitle = (lead.propertyTitle || '').trim().toLowerCase();
    return (
      project === selected ||
      propertyTitle === selected ||
      project.includes(selected) ||
      propertyTitle.includes(selected)
    );
  };

  const counts = useMemo(() => {
    // ----- Tasks: real `tasks/` docs, deduped per lead+bucket to avoid the
    // historic duplicates introduced by older "set status to Site Visit"
    // flows that created a fresh task on every click.
    type Bucket = 'site' | 'office' | 'booked' | 'other';
    const bucketFor = (activityType?: string): Bucket => {
      const at = (activityType || '').toLowerCase();
      if (at.includes('site')) return 'site';
      if (at.includes('office')) return 'office';
      if (at.includes('book')) return 'booked';
      return 'other';
    };
    const dedupTaskKey = (t: Task) =>
      t.relatedLeadId ? `${t.relatedLeadId}:${bucketFor(t.activityType)}` : `__id__:${t.id}`;
    const dedupTasks: Task[] = [];
    const seenTaskKeys = new Set<string>();
    [...tasks]
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      .forEach((t) => {
        const key = dedupTaskKey(t);
        if (seenTaskKeys.has(key)) return;
        seenTaskKeys.add(key);
        dedupTasks.push(t);
      });

    const tasksInRange = dedupTasks.filter(
      (t) =>
        inRange(t.createdAt) &&
        matchesAgent(t.assigneeName, t.assignedTo, t.preSalesAgent, t.siteVisitBy) &&
        matchesPropertyFilter(t),
    );

    // Combine with leads in site-visit / office-visit / booked stages that
    // don't yet have a real task — same approach as the Tasks tab.
    const leadRows = appliedFilters ? filteredLeads : leads;
    const realKeys = new Set(
      dedupTasks
        .filter((t) => !!t.relatedLeadId && bucketFor(t.activityType) !== 'other')
        .map((t) => `${t.relatedLeadId}:${bucketFor(t.activityType)}`),
    );
    const STATUS_TO_BUCKET: Record<string, Bucket> = {
      'site visit': 'site',
      'office visit': 'office',
      booked: 'booked',
    };
    const syntheticLeadTasks = leadRows.filter((l) => {
      const status = (l.status || '').trim().toLowerCase();
      const bucket = STATUS_TO_BUCKET[status];
      if (!bucket) return false;
      return !realKeys.has(`${l.id}:${bucket}`);
    });
    const syntheticInRange = syntheticLeadTasks.filter(
      (l) => inRange(l.createdAt) && matchesAgent(l.assignedTo, l.preSalesAgent, l.salesAgent),
    );

    const taskCount = tasksInRange.length + syntheticInRange.length;

    // ----- Site visits: scheduled = future / pending; completed = done.
    const isCompletedTask = (t: Task) =>
      bucketFor(t.activityType) === 'site' && (!!t.siteVisitDone || t.status === 'Done' || !!t.completedAt);
    const isScheduledTask = (t: Task) =>
      bucketFor(t.activityType) === 'site' && !isCompletedTask(t);

    const siteVisitScheduled =
      dedupTasks.filter((t) => isScheduledTask(t) && inRange(t.createdAt) && matchesAgent(t.assigneeName, t.assignedTo, t.preSalesAgent, t.siteVisitBy)).length +
      leadRows.filter(
        (l) =>
          inRange(l.createdAt) &&
          matchesAgent(l.assignedTo, l.preSalesAgent, l.salesAgent) &&
          (
            (l.status || '').toLowerCase() === 'site visit' ||
            l.leadStage === 'Re-visit Scheduled'
          ) &&
          !realKeys.has(`${l.id}:site`),
      ).length;

    const siteVisitCompleted =
      dedupTasks.filter((t) => isCompletedTask(t) && inRange(t.createdAt) && matchesAgent(t.assigneeName, t.assignedTo, t.preSalesAgent, t.siteVisitBy)).length +
      leadRows.filter(
        (l) =>
          inRange(l.createdAt) &&
          matchesAgent(l.assignedTo, l.preSalesAgent, l.salesAgent) &&
          l.leadStage === 'Site Visit Done',
      ).length;

    // ----- Calls
    const filteredCalls = calls.filter(
      (c) => inRange(callAtFor(c)) && matchesAgent(c.agentName, (c as AnyCall).partnerName),
    );

    const callBy = (kind: 'offline' | 'ivr', target?: 'lead' | 'contact' | 'channel_partner') =>
      filteredCalls.filter(
        (c) => normalisedCallKind(c) === kind && (!target || normalisedCallTarget(c) === target),
      ).length;

    return {
      tasks: taskCount,
      siteVisitScheduled,
      siteVisitCompleted,
      offlineTotal: callBy('offline'),
      offlineLead: callBy('offline', 'lead'),
      offlineContact: callBy('offline', 'contact'),
      offlinePartner: callBy('offline', 'channel_partner'),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, filteredLeads, appliedFilters, calls, tasks, startDate, endDate, selectedAgent, effectiveRange, useInlineDates]);

  const leftColumn = [
    { title: 'Tasks', count: counts.tasks, icon: <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg> },
    { title: 'Site Visit Scheduled', count: counts.siteVisitScheduled, icon: <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg> },
    { title: 'Site Visit Completed', count: counts.siteVisitCompleted, icon: <svg className="w-6 h-6 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> },
  ];

  const middleColumn = [
    { title: 'Total Offline Calls', count: counts.offlineTotal, icon: <svg className="w-6 h-6 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg> },
    { title: 'Calls To Lead', count: counts.offlineLead, icon: <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg> },
    { title: 'Calls To Contact', count: counts.offlineContact, icon: <svg className="w-6 h-6 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" /></svg> },
    { title: 'Calls To Channel Partner', count: counts.offlinePartner, icon: <svg className="w-6 h-6 text-pink-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg> },
  ];

  const Card = ({ title, count, icon }: { title: string; count: number; icon: React.ReactNode }) => (
    <div className="bg-white rounded-lg p-4 shadow-sm border border-gray-100 flex items-center space-x-4">
      <div>{icon}</div>
      <div>
        <p className="text-sm text-gray-500">{title}</p>
        <p className="text-2xl font-semibold text-gray-800">{count}</p>
      </div>
    </div>
  );

  const allCards = [...leftColumn, ...middleColumn];

  return (
    <div className="mb-6">
      {error && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-gray-800">{rangeLabel}</h2>
        {!hideInlineFilters && (
        <div className="flex flex-wrap gap-3 items-center justify-end">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600" htmlFor="activityStartDate">
              Start
            </label>
            <input
              id="activityStartDate"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => {
                const next = e.target.value;
                setStartDate(next);
                if (endDate && next && next > endDate) setEndDate(next);
              }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600" htmlFor="activityEndDate">
              End
            </label>
            <input
              id="activityEndDate"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                const next = e.target.value;
                setEndDate(next);
                if (startDate && next && next < startDate) setStartDate(next);
              }}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select
            value={selectedAgent}
            onChange={(e) => setSelectedAgent(e.target.value)}
            className="border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select Employee / Channel Partner</option>
            {agentNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setStartDate(todayISO);
              setEndDate(todayISO);
              setSelectedAgent('');
            }}
            className="border border-gray-300 rounded-lg px-4 py-2 text-sm bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Today
          </button>
        </div>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {allCards.map((item, index) => (
          <Card key={index} title={item.title} count={item.count} icon={item.icon} />
        ))}
      </div>
    </div>
  );
};

export default ActivityCards;
