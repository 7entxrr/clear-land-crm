import type { ActivityFilters } from './types';
import { resolveDateRange, isInRange } from './dateRange';
import { toDateSafe } from './firestore-utils';

type LeadLike = {
  name?: string;
  primaryNo?: string;
  project?: string;
  propertyTitle?: string;
  source?: string;
  status?: string;
  leadStage?: string;
  assignedTo?: string;
  preSalesAgent?: string;
  assignedBy?: string;
  createdAt?: unknown;
};

export function matchesActivityFilters(lead: LeadLike, filters: ActivityFilters): boolean {
  const range = resolveDateRange(filters.dateRange, filters.customFrom, filters.customTo);
  const created = toDateSafe(lead.createdAt);
  if (!isInRange(created, range)) return false;

  if (filters.project?.trim()) {
    const selected = filters.project.trim().toLowerCase();
    const project = (lead.project || '').trim().toLowerCase();
    const propertyTitle = (lead.propertyTitle || '').trim().toLowerCase();
    const matches =
      project === selected ||
      propertyTitle === selected ||
      project.includes(selected) ||
      propertyTitle.includes(selected);
    if (!matches) return false;
  }

  if (filters.assignedTo?.trim() && lead.assignedTo?.trim() !== filters.assignedTo.trim()) {
    return false;
  }

  if (filters.preSalesAgent?.trim() && lead.preSalesAgent?.trim() !== filters.preSalesAgent.trim()) {
    return false;
  }

  if (filters.assignedBy?.trim() && lead.assignedBy?.trim() !== filters.assignedBy.trim()) {
    return false;
  }

  if (filters.status?.trim() && filters.status !== 'All Status') {
    const statusMap: Record<string, string[]> = {
      Pending: ['Untouched', 'Open'],
      'In Progress': ['On Followup', 'Ringing', 'Open'],
      Completed: ['Site Visit Done'],
      Scheduled: ['Re-visit Scheduled'],
      Cancelled: [],
    };
    const allowed = statusMap[filters.status];
    if (allowed && !allowed.includes(lead.leadStage || '') && lead.status !== filters.status) {
      return false;
    }
  }

  if (filters.searchQuery?.trim()) {
    const q = filters.searchQuery.trim().toLowerCase();
    const hay = [lead.name, lead.primaryNo, lead.project, lead.source, lead.assignedTo]
      .map((v) => (v || '').toLowerCase())
      .join(' ');
    if (!hay.includes(q)) return false;
  }

  return true;
}
