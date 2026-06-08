import { Timestamp } from 'firebase/firestore';
import type { Lead } from '@/lib/firestore/leads';
import type { Task } from '@/lib/firestore/tasks';
import type { Call } from '@/lib/firestore/calls';
import type { Meeting } from '@/lib/firestore/meetings';
import type { Reception } from '@/lib/firestore/receptions';

/** Convert a Firestore Timestamp/Date/string/null into a JS Date (or null). */
export function toDate(value: Timestamp | Date | string | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof (value as Timestamp).toDate === 'function') {
    try {
      return (value as Timestamp).toDate();
    } catch {
      return null;
    }
  }
  return null;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

function inRange(d: Date | null, from: Date, to: Date): boolean {
  if (!d) return false;
  return d.getTime() >= from.getTime() && d.getTime() <= to.getTime();
}

export type LeadStats = {
  total: number;
  fresh: number;
  returning: number;
  untouched: number;
  unassigned: number;
};

export type TodayLeadStats = {
  total: number;
  fresh: number;
  returning: number;
  tasks: number;
  siteVisits: number;
};

export type TodayActivityStats = {
  tasks: number;
  meetings: number;
  siteVisitsScheduled: number;
  siteVisitsCompleted: number;
};

export type CallBreakdown = {
  total: number;
  lead: number;
  contact: number;
  channelPartner: number;
};

export type VisitorStats = {
  onGoing: number;
  pending: number;
  scheduled: number;
  completed: number;
  total: number;
};

export type DashboardSummary = {
  leads: LeadStats;
  today: TodayLeadStats;
  activity: TodayActivityStats;
  offlineCalls: CallBreakdown;
  ivrCalls: CallBreakdown;
  visitors: VisitorStats;
};

const FRESH_STAGES = new Set(['New', 'Open', 'Untouched']);
const UNTOUCHED_STAGES = new Set(['Untouched']);

function isUnassigned(lead: Lead): boolean {
  return !lead.assignedTo && !lead.assignedEmail && !lead.salesAgent && !lead.preSalesAgent;
}

function isFresh(lead: Lead): boolean {
  const stage = (lead.leadStage || '').trim();
  if (FRESH_STAGES.has(stage)) return true;
  const createdAt = toDate(lead.createdAt);
  const lastActivity = toDate(lead.lastActivity as Timestamp | Date | string | null | undefined);
  return !lastActivity || (createdAt !== null && lastActivity.getTime() <= createdAt.getTime() + 1000);
}

function isReturning(lead: Lead): boolean {
  if (isFresh(lead)) return false;
  return !!toDate(lead.lastActivity as Timestamp | Date | string | null | undefined);
}

function isUntouched(lead: Lead): boolean {
  const stage = (lead.leadStage || '').trim();
  if (UNTOUCHED_STAGES.has(stage)) return true;
  const status = (lead.status || '').trim().toLowerCase();
  return status === 'untouched';
}

export function computeLeadStats(leads: Lead[]): LeadStats {
  const stats: LeadStats = { total: 0, fresh: 0, returning: 0, untouched: 0, unassigned: 0 };
  for (const lead of leads) {
    stats.total += 1;
    if (isFresh(lead)) stats.fresh += 1;
    if (isReturning(lead)) stats.returning += 1;
    if (isUntouched(lead)) stats.untouched += 1;
    if (isUnassigned(lead)) stats.unassigned += 1;
  }
  return stats;
}

export function computeTodayLeadStats(
  leads: Lead[],
  tasks: Task[],
  reference: Date = new Date(),
): TodayLeadStats {
  const from = startOfDay(reference);
  const to = endOfDay(reference);

  let total = 0;
  let fresh = 0;
  let returning = 0;
  for (const lead of leads) {
    const created = toDate(lead.createdAt);
    if (inRange(created, from, to)) {
      total += 1;
      if (isFresh(lead)) fresh += 1;
      else if (isReturning(lead)) returning += 1;
    }
  }

  let todaysTasks = 0;
  let todaysSiteVisits = 0;
  for (const task of tasks) {
    const due = toDate(task.dueDate);
    const created = toDate(task.createdAt);
    if (inRange(due, from, to) || inRange(created, from, to)) {
      todaysTasks += 1;
      const type = (task.activityType || '').toLowerCase();
      if (type.includes('site visit') || task.siteVisitBy || task.siteVisitDone) {
        todaysSiteVisits += 1;
      }
    }
  }

  return { total, fresh, returning, tasks: todaysTasks, siteVisits: todaysSiteVisits };
}

export function computeTodayActivityStats(
  tasks: Task[],
  meetings: Meeting[],
  reference: Date = new Date(),
): TodayActivityStats {
  const from = startOfDay(reference);
  const to = endOfDay(reference);

  let tasksToday = 0;
  let visitsScheduled = 0;
  let visitsCompleted = 0;
  for (const task of tasks) {
    const due = toDate(task.dueDate);
    const created = toDate(task.createdAt);
    const inToday = inRange(due, from, to) || inRange(created, from, to);
    if (!inToday) continue;
    tasksToday += 1;
    const type = (task.activityType || '').toLowerCase();
    const isSiteVisit = type.includes('site visit') || !!task.siteVisitBy;
    if (isSiteVisit) {
      if (task.siteVisitDone) visitsCompleted += 1;
      else visitsScheduled += 1;
    }
  }

  let meetingsToday = 0;
  for (const m of meetings) {
    const at = toDate(m.meetingAt);
    if (inRange(at, from, to)) meetingsToday += 1;
  }

  return {
    tasks: tasksToday,
    meetings: meetingsToday,
    siteVisitsScheduled: visitsScheduled,
    siteVisitsCompleted: visitsCompleted,
  };
}

export function computeCallBreakdown(
  calls: Call[],
  kind: 'offline' | 'ivr',
  reference: Date = new Date(),
): CallBreakdown {
  const from = startOfDay(reference);
  const to = endOfDay(reference);
  const result: CallBreakdown = { total: 0, lead: 0, contact: 0, channelPartner: 0 };
  for (const call of calls) {
    if (call.kind !== kind) continue;
    const at = toDate(call.callAt) ?? toDate(call.createdAt);
    if (!inRange(at, from, to)) continue;
    result.total += 1;
    if (call.target === 'lead') result.lead += 1;
    else if (call.target === 'contact') result.contact += 1;
    else if (call.target === 'channel_partner') result.channelPartner += 1;
  }
  return result;
}

export function computeVisitorStats(receptions: Reception[], reference: Date = new Date()): VisitorStats {
  const from = startOfDay(reference);
  const to = endOfDay(reference);
  const stats: VisitorStats = { onGoing: 0, pending: 0, scheduled: 0, completed: 0, total: 0 };
  for (const r of receptions) {
    const created = toDate(r.createdAt);
    const date = toDate(r.date);
    const inToday = inRange(created, from, to) || inRange(date, from, to);
    const status = (r.visitStatus || '').trim();

    if (status === 'On Going') {
      stats.onGoing += 1;
      stats.total += 1;
      continue;
    }
    if (!inToday) continue;
    if (status === 'Pending' || status === 'Accepted' || status === 'Waiting') stats.pending += 1;
    else if (status === 'Scheduled') stats.scheduled += 1;
    else if (status === 'Completed') stats.completed += 1;
    stats.total += 1;
  }
  return stats;
}

export function computeDashboardSummary(input: {
  leads: Lead[];
  tasks: Task[];
  meetings: Meeting[];
  calls: Call[];
  receptions?: Reception[];
  reference?: Date;
}): DashboardSummary {
  const reference = input.reference ?? new Date();
  return {
    leads: computeLeadStats(input.leads),
    today: computeTodayLeadStats(input.leads, input.tasks, reference),
    activity: computeTodayActivityStats(input.tasks, input.meetings, reference),
    offlineCalls: computeCallBreakdown(input.calls, 'offline', reference),
    ivrCalls: computeCallBreakdown(input.calls, 'ivr', reference),
    visitors: computeVisitorStats(input.receptions ?? [], reference),
  };
}
