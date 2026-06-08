/**
 * Metrics vocabulary (canonical definitions):
 * - Pipeline lead: `leads` collection — CRM pipeline, source analysis, contact analysis
 * - Work item: `tasks` collection — execution, site visits, assignee workload
 * - Booked (conversion): `bookings` collection is primary; leads with booked stage are secondary
 */

import type {
  AnalyticsSummaryResponse,
  PipelineSummary,
  ExecutionSummary,
  RevenueSummary,
} from './types';
import { isInRange, type ResolvedDateRange } from './dateRange';
import { isLeadBooked, isTaskBooked, parsePlotPrice, toDateSafe } from './firestore-utils';

type LeadRow = {
  source?: string;
  project?: string;
  leadStage?: string;
  status?: string;
  assignedTo?: string;
  channelPartner?: string;
  salesAgent?: string;
  preSalesAgent?: string;
  createdAt?: unknown;
  lastActivity?: unknown;
  tags?: string[];
};

type TaskRow = {
  status?: string;
  source?: string;
  project?: string;
  assigneeName?: string;
  plotPrice?: string;
  siteVisitDone?: boolean;
  createdAt?: unknown;
  dueDate?: unknown;
  completedAt?: unknown;
};

type BookingRow = {
  amount?: number;
  createdAt?: unknown;
  agentName?: string;
};

const FUNNEL_STATUSES = ['Open', 'Called', 'Office Visit', 'Site Visit', 'Booked', 'Not Interested'];
const TASK_STATUSES = ['Todo', 'In Progress', 'Done', 'Cancelled'] as const;

function filterByDate<T extends { createdAt?: unknown }>(
  rows: T[],
  range: ResolvedDateRange,
  getDate: (row: T) => Date | null = (r) => toDateSafe(r.createdAt)
): T[] {
  if (!range.from && !range.to) return rows;
  return rows.filter((r) => isInRange(getDate(r), range));
}

function filterByProject<T extends { project?: string }>(rows: T[], project?: string): T[] {
  if (!project?.trim()) return rows;
  const p = project.trim().toLowerCase();
  return rows.filter((r) => (r.project || '').toLowerCase().includes(p));
}

function filterLeadsByPeople(
  leads: LeadRow[],
  employees: string[],
  channelPartners: string[]
): LeadRow[] {
  const emp = new Set(employees.map((e) => e.trim()).filter(Boolean));
  const cp = new Set(channelPartners.map((c) => c.trim()).filter(Boolean));
  if (emp.size === 0 && cp.size === 0) return leads;
  return leads.filter((l) => {
    const assignees = [l.assignedTo, l.salesAgent, l.preSalesAgent].map((v) => v?.trim()).filter(Boolean);
    const partners = [l.channelPartner].map((v) => v?.trim()).filter(Boolean);
    if (emp.size > 0 && assignees.some((a) => emp.has(a!))) return true;
    if (cp.size > 0 && partners.some((p) => cp.has(p!))) return true;
    return false;
  });
}

export function computePipelineSummary(
  leads: LeadRow[],
  range: ResolvedDateRange,
  project?: string,
  source?: string,
  employees?: string[],
  channelPartners?: string[]
): PipelineSummary {
  let rows = filterByDate(leads, range);
  rows = filterByProject(rows, project);
  if (source?.trim()) {
    const s = source.trim().toLowerCase();
    rows = rows.filter((l) => (l.source || '').toLowerCase() === s);
  }
  rows = filterLeadsByPeople(rows, employees ?? [], channelPartners ?? []);

  const totalPipelineLeads = rows.length;
  const openLeads = rows.filter((l) => l.status === 'Open').length;
  const siteVisitDone = rows.filter((l) =>
    (l.leadStage || '').includes('Site Visit')
  ).length;
  const bookedLeads = rows.filter(isLeadBooked).length;
  const untouchedLeads = rows.filter((l) => l.status === 'Untouched').length;
  const pipelineConversionRate =
    totalPipelineLeads > 0 ? Math.round((bookedLeads / totalPipelineLeads) * 100) : 0;

  const sourceMap = new Map<string, { count: number; booked: number }>();
  for (const l of rows) {
    const name = (l.source?.trim() || 'Unknown');
    const e = sourceMap.get(name) ?? { count: 0, booked: 0 };
    e.count += 1;
    if (isLeadBooked(l)) e.booked += 1;
    sourceMap.set(name, e);
  }

  const stageMap = new Map<string, number>();
  for (const l of rows) {
    const stage = l.leadStage?.trim() || 'Unknown';
    stageMap.set(stage, (stageMap.get(stage) ?? 0) + 1);
  }

  return {
    totalPipelineLeads,
    openLeads,
    siteVisitDone,
    bookedLeads,
    untouchedLeads,
    pipelineConversionRate,
    bySource: [...sourceMap.entries()]
      .map(([name, v]) => ({ name, count: v.count, booked: v.booked }))
      .sort((a, b) => b.count - a.count),
    byStage: [...stageMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
  };
}

export function computeExecutionSummary(
  tasks: TaskRow[],
  range: ResolvedDateRange,
  project?: string
): ExecutionSummary {
  let rows = filterByDate(tasks, range);
  rows = filterByProject(rows, project);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  const totalWorkItems = rows.length;
  const siteVisits = rows.filter(
    (t) => t.status === 'Site Visit' || t.siteVisitDone
  ).length;
  const bookedWorkItems = rows.filter(isTaskBooked).length;
  const workItemConversionRate =
    totalWorkItems > 0 ? Math.round((bookedWorkItems / totalWorkItems) * 100) : 0;

  const overdueTasks = rows.filter((t) => {
    if (t.status === 'Done' || t.status === 'Cancelled') return false;
    const due = toDateSafe(t.dueDate);
    return due && due < startOfToday;
  }).length;

  const dueTodayTasks = rows.filter((t) => {
    if (t.status === 'Done' || t.status === 'Cancelled') return false;
    const due = toDateSafe(t.dueDate);
    return due && due >= startOfToday && due <= endOfToday;
  }).length;

  const taskBreakdown = TASK_STATUSES.map((s) => ({
    name: s,
    value: rows.filter((t) => t.status === s).length,
  })).filter((d) => d.value > 0);

  const funnel = FUNNEL_STATUSES.map((status) => ({
    status,
    count: rows.filter((t) => t.status === status).length,
  })).filter((d) => d.count > 0);

  return {
    totalWorkItems,
    siteVisits,
    bookedWorkItems,
    workItemConversionRate,
    overdueTasks,
    dueTodayTasks,
    taskBreakdown,
    funnel,
  };
}

export function computeRevenueSummary(
  bookings: BookingRow[],
  tasks: TaskRow[],
  range: ResolvedDateRange
): RevenueSummary {
  const filteredBookings = filterByDate(bookings, range);
  const filteredTasks = filterByDate(tasks, range);

  const totalBookings = filteredBookings.length;
  const bookingValue = filteredBookings.reduce((s, b) => s + (b.amount ?? 0), 0);
  const totalPlotValue = filteredTasks.reduce((s, t) => s + parsePlotPrice(t.plotPrice), 0);
  const leadsWithPrice = filteredTasks.filter((t) => parsePlotPrice(t.plotPrice) > 0).length;

  return { totalBookings, bookingValue, totalPlotValue, leadsWithPrice };
}

export function buildAnalyticsSummary(
  leads: LeadRow[],
  tasks: TaskRow[],
  bookings: BookingRow[],
  range: ResolvedDateRange,
  opts?: {
    project?: string;
    source?: string;
    employees?: string[];
    channelPartners?: string[];
  }
): AnalyticsSummaryResponse {
  const pipeline = computePipelineSummary(
    leads,
    range,
    opts?.project,
    opts?.source,
    opts?.employees,
    opts?.channelPartners
  );
  const execution = computeExecutionSummary(tasks, range, opts?.project);
  const revenue = computeRevenueSummary(bookings, tasks, range);

  return {
    pipeline,
    execution,
    revenue,
    period: {
      from: range.from?.toISOString().slice(0, 10) ?? null,
      to: range.to?.toISOString().slice(0, 10) ?? null,
      label: range.label,
    },
  };
}

export function countAgingLeads(leads: LeadRow[], days: number): number {
  const cutoff = Date.now() - days * 86400000;
  return leads.filter((l) => {
    if (l.status !== 'Untouched' && l.status !== 'Open') return false;
    const last = toDateSafe(l.lastActivity) ?? toDateSafe(l.createdAt);
    return last ? last.getTime() < cutoff : true;
  }).length;
}

export type { PipelineSummary, ExecutionSummary, RevenueSummary };
