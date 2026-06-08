'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { getLeads, updateLead, deleteLead, createLead, type Lead, type LeadStage } from '@/lib/firestore/leads';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { createTask, getTaskByLeadId, updateTask } from '@/lib/firestore/tasks';
import { ensureBookingForLead, getBookingByLeadId, updateBooking } from '@/lib/firestore/bookings';
import { getProperties, type Property } from '@/lib/firestore/properties';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';
import type { LogReportType } from '@/lib/firestore/logTypes';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableShell } from '@/components/ui/TableShell';
import DateTimePickerDialog from '@/components/DateTimePickerDialog';
import { Timestamp } from 'firebase/firestore';
import { toast } from 'sonner';
import ImportLeadsButton from '@/components/leads/ImportLeadsButton';

const EMPTY_ROW_COUNT = 10;
const COLUMN_COUNT = 24;

const LEAD_STATUSES = [
  'Open', 'Called', 'Office Visit', 'Site Visit',
  'Not Interested', 'Interested', 'Booked', 'Untouched',
  'Delay - 1 day', 'Delay - 3 days', 'Delay - 1 week',
];

const LEAD_STAGES: LeadStage[] = [
  'New', 'Open', 'Follow', 'Unfollow', 'Untouched',
  'On Followup', 'Ringing', 'Site Visit Done', 'Re-visit Scheduled',
];

const CALL_RESPONSES = [
  'Picked',
  'Scheduled',
  'Interested',
  'Not Interested',
  'Ringing',
  'Busy',
  'Switched Off',
  'New',
];

/**
 * Style each call-response chip uniquely so the column reads at a glance —
 * matches the design palette used elsewhere in the app.
 */
const getCallResponseStyle = (value: string | undefined | null): string => {
  const v = (value ?? '').trim().toLowerCase();
  switch (v) {
    case 'scheduled':
      return 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white border border-violet-500 shadow-sm';
    case 'picked':
      return 'bg-cyan-50 text-cyan-700 border border-cyan-300';
    case 'interested':
      return 'bg-emerald-50 text-emerald-700 border border-emerald-300';
    case 'not interested':
      return 'bg-rose-50 text-rose-700 border border-rose-300';
    case 'ringing':
      return 'bg-amber-50 text-amber-700 border border-amber-300';
    case 'busy':
      return 'bg-pink-50 text-pink-700 border border-pink-300';
    case 'switched off':
      return 'bg-slate-700 text-white border border-slate-700';
    case 'new':
      return 'bg-blue-50 text-blue-700 border border-blue-300';
    default:
      return 'bg-gray-50 text-gray-600 border border-gray-200';
  }
};

const SOURCES = [
  'Facebook',
  'Social Media',
  '99 Acre',
  'Housing',
  'Magic Brick',
  'Quikr',
  'OLX',
  'Other',
];
const STAGE_COLORS = ['#2563EB', '#06B6D4', '#10B981', '#8B5CF6', '#F59E0B', '#EF4444', '#14B8A6', '#F97316', '#EC4899'];
const SOURCE_BOX_STYLES = [
  'bg-blue-50 border-blue-200 text-blue-700',
  'bg-purple-50 border-purple-200 text-purple-700',
  'bg-emerald-50 border-emerald-200 text-emerald-700',
  'bg-amber-50 border-amber-200 text-amber-700',
  'bg-rose-50 border-rose-200 text-rose-700',
  'bg-cyan-50 border-cyan-200 text-cyan-700',
  'bg-orange-50 border-orange-200 text-orange-700',
  'bg-indigo-50 border-indigo-200 text-indigo-700',
];

const getStatusColor = (status: string) => {
  if (status.includes('Delay')) return 'bg-red-100 text-red-700';
  if (status === 'Untouched') return 'bg-orange-100 text-orange-700';
  if (status === 'Open') return 'bg-green-100 text-green-700';
  if (status === 'Called') return 'bg-blue-100 text-blue-700';
  if (status === 'Office Visit') return 'bg-teal-100 text-teal-700';
  if (status === 'Site Visit') return 'bg-indigo-100 text-indigo-700';
  if (status === 'Not Interested') return 'bg-red-100 text-red-700';
  if (status === 'Interested') return 'bg-emerald-100 text-emerald-700';
  if (status === 'Booked') return 'bg-purple-100 text-purple-700';
  return 'bg-gray-100 text-gray-700';
};

const formatDate = (ts: Lead['createdAt']) => {
  if (!ts) return '—';
  return ts.toDate().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatAnyDate = (value: Lead['lastActivity'] | Lead['assignedAt']) => {
  if (!value) return '—';
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toLocaleDateString('en-IN');
  if (typeof (value as any).toDate === 'function') {
    return (value as any).toDate().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return '—';
};

/** Like formatAnyDate but also shows the time, e.g. "21 May 2026, 6:38 PM". */
const formatAnyDateTime = (value: Lead['lastActivity'] | Lead['assignedAt']) => {
  if (!value) return '—';
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
    else return value;
  } else if (typeof (value as any).toDate === 'function') {
    date = (value as any).toDate();
  }
  if (!date) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

/**
 * Convert a Firestore Timestamp / Date / ISO string into the
 * `YYYY-MM-DDTHH:mm` shape required by `<input type="datetime-local">`.
 * Returns an empty string when nothing usable is provided.
 */
const toDateTimeLocal = (
  value: Lead['scheduledAt'] | Lead['callResponseAt'] | undefined,
): string => {
  if (!value) return '';
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) date = parsed;
  } else if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
  }
  if (!date) return '';
  // Build the string in local time so the picker shows the user's wall-clock.
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
};

/**
 * Pick the most recent activity-style timestamp for a lead: an explicit
 * `lastActivity` first, then any later booking / site-visit / assigned /
 * created stamp. Returns null when nothing usable is available.
 */
const resolveLastActivity = (
  lead: Lead,
): Lead['lastActivity'] | Lead['assignedAt'] | Lead['createdAt'] | null => {
  return (
    lead.lastActivity ??
    lead.bookingDate ??
    lead.siteVisitDate ??
    lead.assignedAt ??
    lead.createdAt ??
    null
  );
};

export default function LeadsTable() {
  const { user } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeStageFilter, setActiveStageFilter] = useState<string>('All');
  const [activeResponseFilter, setActiveResponseFilter] = useState<string>('All');
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [assignId, setAssignId] = useState<string | null>(null);
  const [assignScope, setAssignScope] = useState<'selected' | 'all' | 'single'>('selected');
  const [savingAssign, setSavingAssign] = useState(false);
  /**
   * Emails of the employees to assign / distribute to. When exactly one
   * email is picked every target lead goes to that employee; when 2+ are
   * picked the leads are round-robin split across them in pick order.
   */
  const [assigneeEmails, setAssigneeEmails] = useState<string[]>([]);
  /**
   * When `assignScope === 'single'` ("Particular"), the user can pick
   * any subset of unassigned leads from a checklist inside the dialog.
   */
  const [particularLeadIds, setParticularLeadIds] = useState<string[]>([]);
  const [bulkConfirm, setBulkConfirm] = useState<null | 'unassign' | 'delete'>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [statusDropdown, setStatusDropdown] = useState<{ id: string; top: number; left: number } | null>(null);
  const [stageDropdown, setStageDropdown] = useState<{ id: string; top: number; left: number } | null>(null);
  const [siteVisitDialog, setSiteVisitDialog] = useState<{
    leadId: string;
    mode: 'status' | 'stage';
    targetValue: string;
  } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createFormData, setCreateFormData] = useState({
    name: '',
    primaryNo: '',
    source: '',
    otherSource: '',
  });
  const [savingCreate, setSavingCreate] = useState(false);
  const [editLeadId, setEditLeadId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    primaryNo: '',
    source: '',
    project: '',
    leadStage: 'New' as LeadStage,
    status: 'Open',
    callResponse: '',
    /** ISO "YYYY-MM-DDTHH:mm" used by the <input type="datetime-local">. */
    scheduledAt: '',
    preSalesAgent: '',
    salesAgent: '',
    channelPartner: '',
    requirement: '',
    subLocation: '',
    budget: '',
    remark: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [properties, setProperties] = useState<Property[]>([]);
  const [editPropertyId, setEditPropertyId] = useState('');

  /** email → employee name lookup (lowercased keys). */
  const employeeNameByEmail = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const e of employees) {
      const email = (e.email || '').trim().toLowerCase();
      const name = (e.name || '').trim();
      if (email && name) map.set(email, name);
    }
    return map;
  }, [employees]);

  /**
   * Show the friendliest possible sales-agent label:
   * `salesAgent` → `assignedTo` (already a name) → employee name resolved
   * from `assignedEmail` → email local-part as a last resort → "—".
   */
  const resolveAgentName = (lead: Lead): string => {
    const salesAgent = (lead.salesAgent || '').trim();
    if (salesAgent && !salesAgent.includes('@')) return salesAgent;

    const assignedTo = (lead.assignedTo || '').trim();
    if (assignedTo && !assignedTo.includes('@')) return assignedTo;

    const email = (lead.assignedEmail || '').trim().toLowerCase()
      || (salesAgent.includes('@') ? salesAgent.toLowerCase() : '')
      || (assignedTo.includes('@') ? assignedTo.toLowerCase() : '');

    if (email) {
      const name = employeeNameByEmail.get(email);
      if (name) return name;
      // Friendlier fallback: turn "raj.tiwari@example.com" into "Raj Tiwari".
      const local = email.split('@')[0] || '';
      if (local) {
        return local
          .replace(/[._-]+/g, ' ')
          .split(' ')
          .filter(Boolean)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }
    }

    return '—';
  };

  const load = () =>
    Promise.all([getLeads(), getEmployees()])
      .then(([rows, empRows]) => {
        const nonChannelPartner = rows.filter((l) => {
          const source = (l.source || '').trim().toLowerCase();
          return source !== 'channel partner' && source !== 'channelpartner';
        });
        setLeads(nonChannelPartner);
        setEmployees(empRows);
        setFetchError('');
      })
      .catch((err) => setFetchError(err.message ?? 'Failed to load leads'));

  useEffect(() => { load(); }, []);

  // Preload properties so the Project field in the Edit modal can suggest /
  // resolve project names from the Property tab.
  useEffect(() => {
    let cancelled = false;
    getProperties()
      .then((rows) => {
        if (!cancelled) setProperties(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  /** Sorted, deduped list of property options for the Project picker. */
  const propertyOptions = useMemo(
    () =>
      properties
        .map((p) => ({ id: p.id, title: (p.title || '').trim() }))
        .filter((p) => p.title)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [properties],
  );

  useEffect(() => {
    if (!statusDropdown && !stageDropdown) return;
    const closeAll = () => {
      setStatusDropdown(null);
      setStageDropdown(null);
    };
    document.addEventListener('click', closeAll);
    return () => document.removeEventListener('click', closeAll);
  }, [statusDropdown, stageDropdown]);

  const baseFiltered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return leads.filter((l) => {
      if (!q) return true;
      return [
        l.name, l.primaryNo, l.source, l.status, l.leadStage, l.project, l.stageReason,
        l.preSalesAgent, l.salesAgent, l.channelPartner, l.sourcingManager,
        l.requirement, l.subLocation, l.budget, l.remark, l.callResponse,
      ].some((v) =>
        (v ?? '').toLowerCase().includes(q)
      );
    });
  }, [searchTerm, leads]);

  const stageBreakdown = useMemo(() => {
    const stageSet = new Set<string>(LEAD_STAGES);
    baseFiltered.forEach((l) => {
      if (l.leadStage?.trim()) stageSet.add(l.leadStage.trim());
    });
    const stages = Array.from(stageSet);
    const rows = stages
      .map((stage, idx) => {
        const count = baseFiltered.filter((l) => (l.leadStage || 'New') === stage).length;
        return {
          stage,
          count,
          fill: STAGE_COLORS[idx % STAGE_COLORS.length],
          pct: baseFiltered.length > 0 ? (count / baseFiltered.length) * 100 : 0,
        };
      })
      .sort((a, b) => b.count - a.count);
    return rows;
  }, [baseFiltered]);

  const stageRail = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lead of baseFiltered) {
      const stage = (lead.leadStage || 'New').trim();
      counts.set(stage, (counts.get(stage) ?? 0) + 1);
    }

    const orderedKnown = LEAD_STAGES
      .map((stage) => ({
        stage,
        count: counts.get(stage) ?? 0,
      }));

    const knownSet = new Set(LEAD_STAGES);
    const extras = Array.from(counts.entries())
      .filter(([stage, count]) => count > 0 && !knownSet.has(stage as LeadStage))
      .map(([stage, count]) => ({ stage, count }));

    return [...orderedKnown, ...extras].map((row, idx) => ({
      ...row,
      pct: baseFiltered.length > 0 ? (row.count / baseFiltered.length) * 100 : 0,
      fill: STAGE_COLORS[idx % STAGE_COLORS.length],
    }));
  }, [baseFiltered]);

  const filtered = useMemo(() => {
    let rows = baseFiltered;
    if (activeStageFilter !== 'All') {
      rows = rows.filter((l) => (l.leadStage || 'New') === activeStageFilter);
    }
    if (activeResponseFilter !== 'All') {
      const target = activeResponseFilter.toLowerCase();
      rows = rows.filter((l) => {
        if (target === 'none') return !(l.callResponse && l.callResponse.trim());
        return (l.callResponse || '').trim().toLowerCase() === target;
      });
    }
    return rows;
  }, [baseFiltered, activeStageFilter, activeResponseFilter]);

  /** Counts per call-response value, computed before the response filter is applied. */
  const responseBreakdown = useMemo(() => {
    const filterByStage = (l: Lead) =>
      activeStageFilter === 'All' || (l.leadStage || 'New') === activeStageFilter;
    const stageFiltered = baseFiltered.filter(filterByStage);

    const counts = new Map<string, number>();
    let noneCount = 0;
    for (const l of stageFiltered) {
      const r = (l.callResponse || '').trim();
      if (!r) {
        noneCount += 1;
      } else {
        counts.set(r, (counts.get(r) ?? 0) + 1);
      }
    }
    const known = CALL_RESPONSES.map((r) => ({ label: r, count: counts.get(r) ?? 0 }));
    const knownSet = new Set(CALL_RESPONSES.map((r) => r.toLowerCase()));
    const extras = Array.from(counts.entries())
      .filter(([label]) => !knownSet.has(label.toLowerCase()))
      .map(([label, count]) => ({ label, count }));
    return {
      total: stageFiltered.length,
      none: noneCount,
      rows: [...known, ...extras],
    };
  }, [baseFiltered, activeStageFilter]);

  const sourceBreakdown = useMemo(() => {
    const counts = new Map<string, { count: number; booked: number }>();
    for (const lead of filtered) {
      const src = (lead.source || '').trim() || 'Other';
      const e = counts.get(src) ?? { count: 0, booked: 0 };
      e.count += 1;
      const stage = (lead.leadStage || '').toLowerCase();
      if (stage.includes('book') || (lead.status || '').toLowerCase().includes('book')) {
        e.booked += 1;
      }
      counts.set(src, e);
    }

    const knownSet = new Set(SOURCES);
    const orderedKnown = SOURCES.map((source) => {
      const row = counts.get(source) ?? { count: 0, booked: 0 };
      return {
        source,
        count: row.count,
        booked: row.booked,
        conversionPct: row.count > 0 ? Math.round((row.booked / row.count) * 100) : 0,
      };
    });

    const extraSources = Array.from(counts.entries())
      .filter(([source]) => !knownSet.has(source))
      .map(([source, row]) => ({
        source,
        count: row.count,
        booked: row.booked,
        conversionPct: row.count > 0 ? Math.round((row.booked / row.count) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return [...orderedKnown, ...extraSources];
  }, [filtered]);

  const agingUntouched = useMemo(() => {
    const cutoff = Date.now() - 3 * 86400000;
    return filtered.filter((l) => {
      if (l.status !== 'Untouched' && l.status !== 'Open') return false;
      const last = l.lastActivity
        ? (typeof (l.lastActivity as { toDate?: () => Date }).toDate === 'function'
            ? (l.lastActivity as { toDate: () => Date }).toDate()
            : new Date(l.lastActivity as string))
        : l.createdAt?.toDate?.() ?? null;
      return !last || last.getTime() < cutoff;
    }).length;
  }, [filtered]);

  const writeLeadLog = async (
    lead: Partial<Lead>,
    logsType: LogReportType,
    details: string,
    remark = '',
  ) => {
    await writeActivityLogSafe({
      logsType,
      details,
      executive: resolveExecutive(user, lead.assignedTo),
      remark,
      project: lead.project || '',
      stage: lead.leadStage || '',
      source: lead.source || '',
      entityType: 'Lead',
    });
  };

  const isSiteVisitStatus = (value: string) =>
    /site\s*visit/i.test(value) || /office\s*visit/i.test(value);

  const isSiteVisitStage = (value: string) =>
    /re-?visit\s*scheduled/i.test(value) || /site\s*visit\s*done/i.test(value);

  const persistSiteVisitDate = async (leadId: string, when: Date) => {
    const lead = leads.find((l) => l.id === leadId);
    if (!lead) return;
    const ts = Timestamp.fromDate(when);
    await updateLead(leadId, { siteVisitDate: ts });

    try {
      // Re-using an existing site-visit task keeps the Tasks tab from
      // accumulating one row per click. Falls back to create when none
      // exists yet for this lead.
      const existing = await getTaskByLeadId(leadId, 'site visit').catch(() => null);
      const payload = {
        title: `Site visit for ${lead.name}${lead.project ? ` — ${lead.project}` : ''}`,
        phoneNumber: lead.primaryNo,
        source: lead.source,
        activityType: 'SITE VISIT',
        status: 'Todo' as const,
        priority: 'High' as const,
        assignedTo: lead.assignedEmail,
        assigneeName: lead.assignedTo,
        preSalesAgent: lead.assignedTo,
        siteVisitBy: lead.assignedTo,
        siteVisitStatus: 'Scheduled',
        relatedLeadId: leadId,
        relatedPropertyId: lead.propertyId,
        dueDate: ts,
      };
      if (existing) {
        await updateTask(existing.id, payload);
      } else {
        await createTask(payload);
      }
    } catch (err) {
      console.error('Failed to upsert site visit task', err);
    }

    try {
      const booking = await getBookingByLeadId(leadId);
      if (booking) {
        await updateBooking(booking.id, { visitDate: ts });
      }
    } catch (err) {
      console.error('Failed to sync site visit date to booking', err);
    }

    await writeLeadLog(
      { ...lead, siteVisitDate: ts },
      'Site Visit',
      `Site visit scheduled for ${lead.name} on ${when.toLocaleString('en-IN')}`,
      lead.stageReason || '',
    );
  };

  const handleStatusChange = async (id: string, status: string) => {
    setStatusDropdown(null);
    const lead = leads.find((l) => l.id === id);
    const patch: Record<string, unknown> = { status };
    if (status === 'Booked') {
      patch.bookingDate = Timestamp.now();
    }
    await updateLead(id, patch);
    if (status === 'Interested') {
      if (lead) {
        await createTask({
          title: `Follow up with ${lead.name} — Interested`,
          phoneNumber: lead.primaryNo,
          source: lead.source,
          activityType: 'CALL',
          status: 'Todo',
          priority: 'High',
          relatedLeadId: id,
          assignedTo: lead.assignedEmail,
          assigneeName: lead.assignedTo,
          dueDate: null,
        });
      }
    }
    if (status === 'Booked' && lead) {
      try {
        const props = await getProperties().catch(() => []);
        const { created } = await ensureBookingForLead(
          {
            id: lead.id,
            name: lead.name,
            primaryNo: lead.primaryNo,
            project: lead.project,
            propertyId: lead.propertyId,
            propertyTitle: lead.propertyTitle,
            assignedTo: lead.assignedTo,
            assignedEmail: lead.assignedEmail,
            salesAgent: lead.salesAgent,
            source: lead.source,
          },
          props.map((p) => ({ id: p.id, title: p.title })),
        );
        if (created) {
          toast.success(`Booking created for ${lead.name}. Open Bookings to add amount and visit date.`);
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to create booking');
      }
    }
    if (lead) {
      await writeLeadLog(lead, 'Lead Stage Changed', `Lead status changed to ${status} for ${lead.name}`, lead.stageReason || '');
    }
    await load();

    if (isSiteVisitStatus(status)) {
      setSiteVisitDialog({ leadId: id, mode: 'status', targetValue: status });
    }
  };

  const openStatusDropdown = (e: React.MouseEvent<HTMLButtonElement>, id: string) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setStageDropdown(null);
    setStatusDropdown(statusDropdown?.id === id ? null : { id, top: rect.bottom + window.scrollY, left: rect.left + window.scrollX });
  };

  const handleLeadStageChange = async (id: string, leadStage: LeadStage) => {
    setStageDropdown(null);
    const lead = leads.find((l) => l.id === id);
    await updateLead(id, { leadStage });
    if (lead) {
      await writeLeadLog({ ...lead, leadStage }, 'Lead Stage Changed', `Lead stage updated to ${leadStage} for ${lead.name}`, lead.stageReason || '');
    }
    await load();

    if (isSiteVisitStage(leadStage)) {
      setSiteVisitDialog({ leadId: id, mode: 'stage', targetValue: leadStage });
    }
  };

  const openStageDropdown = (e: React.MouseEvent<HTMLButtonElement>, id: string) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setStatusDropdown(null);
    setStageDropdown(stageDropdown?.id === id ? null : { id, top: rect.bottom + window.scrollY, left: rect.left + window.scrollX });
  };

  const handleDelete = async (id: string) => {
    try {
      const lead = leads.find((l) => l.id === id);
      await deleteLead(id);
      if (lead) {
        await writeLeadLog(lead, 'Lead Returned', `Lead deleted: ${lead.name}`, lead.stageReason || '');
      }
      setDeleteId(null);
      await load();
      toast.success('Lead deleted');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete lead');
    }
  };

  const openAssign = () => {
    setAssignScope(selectedLeadIds.length > 0 ? 'selected' : 'single');
    setAssigneeEmails([]);
    setParticularLeadIds([]);
    setAssignId('open');
  };

  const handleAssign = async () => {
    setSavingAssign(true);
    try {
      if (assigneeEmails.length === 0) {
        toast.error('Pick at least one employee.');
        return;
      }
      const pickedEmployees = assigneeEmails
        .map((email) => employees.find((e) => e.email === email))
        .filter((e): e is typeof employees[number] => Boolean(e));
      if (pickedEmployees.length === 0) {
        toast.error('Selected employees not found.');
        return;
      }

      // Resolve the target leads for the chosen scope. Every scope
      // ultimately produces a `Lead[]` so the same round-robin loop
      // below handles single- and multi-employee assignment uniformly.
      let sourceLeads: Lead[] = [];
      if (assignScope === 'all') {
        sourceLeads = unassignedLeads;
        if (sourceLeads.length === 0) {
          toast.error('No unassigned leads to assign.');
          return;
        }
      } else if (assignScope === 'selected') {
        if (unassignedSelectedIds.length === 0) {
          toast.error('Selected leads are already assigned.');
          return;
        }
        sourceLeads = unassignedSelectedIds
          .map((id) => leads.find((l) => l.id === id))
          .filter((l): l is Lead => Boolean(l));
      } else if (assignScope === 'single') {
        if (particularLeadIds.length === 0) {
          toast.error('Pick at least one lead.');
          return;
        }
        sourceLeads = particularLeadIds
          .map((id) => leads.find((l) => l.id === id))
          .filter((l): l is Lead => Boolean(l));
      }

      // Round-robin: lead i goes to employee i % K. With one employee
      // picked this collapses to "everyone gets the same person", which
      // preserves the old single-assign behaviour.
      const assignments = sourceLeads.map((lead, i) => ({
        lead,
        employee: pickedEmployees[i % pickedEmployees.length]!,
      }));

      await Promise.all(
        assignments.map(({ lead, employee }) =>
          updateLead(lead.id, {
            assignedTo: employee.name,
            assignedEmail: employee.email,
          }),
        ),
      );
      await Promise.all(
        assignments.map(({ lead, employee }) =>
          writeLeadLog(
            lead,
            'Lead Transferred',
            `Lead assigned to ${employee.name}: ${lead.name}`,
            lead.stageReason || '',
          ),
        ),
      );

      if (pickedEmployees.length === 1) {
        const emp = pickedEmployees[0]!;
        toast.success(
          `Assigned ${assignments.length} lead${assignments.length === 1 ? '' : 's'} to ${emp.name}`,
        );
      } else {
        const perEmployee = new Map<string, number>();
        assignments.forEach(({ employee }) => {
          perEmployee.set(employee.email, (perEmployee.get(employee.email) ?? 0) + 1);
        });
        const summary = pickedEmployees
          .map((e) => `${e.name}: ${perEmployee.get(e.email) ?? 0}`)
          .join(' · ');
        toast.success(
          `Distributed ${assignments.length} lead${assignments.length === 1 ? '' : 's'} → ${summary}`,
        );
      }

      setAssignId(null);
      setAssigneeEmails([]);
      setParticularLeadIds([]);
      setSelectedLeadIds([]);
      await load();
    } finally {
      setSavingAssign(false);
    }
  };

  const toggleSelection = (id: string) =>
    setSelectedLeadIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const toggleAll = (checked: boolean) =>
    setSelectedLeadIds(checked ? filtered.map((l) => l.id) : []);

  const isUnassigned = (lead: Lead) => !lead.assignedEmail?.trim() && !lead.assignedTo?.trim();
  const unassignedLeads = useMemo(() => leads.filter(isUnassigned), [leads]);
  const unassignedSelectedIds = useMemo(
    () => selectedLeadIds.filter((id) => {
      const lead = leads.find((l) => l.id === id);
      return lead ? isUnassigned(lead) : false;
    }),
    [selectedLeadIds, leads],
  );

  const handleBulkUnassign = async () => {
    if (selectedLeadIds.length === 0) return;
    setBulkBusy(true);
    try {
      const payload = { assignedTo: '', assignedEmail: '' };
      await Promise.all(selectedLeadIds.map((id) => updateLead(id, payload)));
      await Promise.all(
        selectedLeadIds.map(async (id) => {
          const lead = leads.find((l) => l.id === id);
          if (!lead) return;
          await writeLeadLog(
            lead,
            'Lead Transferred',
            `Lead unassigned: ${lead.name}`,
            lead.stageReason || '',
          );
        }),
      );
      toast.success(`Unassigned ${selectedLeadIds.length} lead${selectedLeadIds.length === 1 ? '' : 's'}`);
      setSelectedLeadIds([]);
      setBulkConfirm(null);
      await load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to unassign leads');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedLeadIds.length === 0) return;
    setBulkBusy(true);
    try {
      const targets = selectedLeadIds
        .map((id) => leads.find((l) => l.id === id))
        .filter((l): l is Lead => Boolean(l));
      await Promise.all(selectedLeadIds.map((id) => deleteLead(id)));
      await Promise.all(
        targets.map((lead) =>
          writeLeadLog(lead, 'Lead Returned', `Lead deleted: ${lead.name}`, lead.stageReason || ''),
        ),
      );
      toast.success(`Deleted ${selectedLeadIds.length} lead${selectedLeadIds.length === 1 ? '' : 's'}`);
      setSelectedLeadIds([]);
      setBulkConfirm(null);
      await load();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete leads');
    } finally {
      setBulkBusy(false);
    }
  };

  const openEditLead = (lead: Lead) => {
    setEditLeadId(lead.id);
    // Best-effort match between the lead's existing project string and a
    // canonical property row. Lets the picker open on the right option.
    const existingTitle = (lead.project || lead.propertyTitle || '').trim();
    const matchedById = lead.propertyId
      ? propertyOptions.find((p) => p.id === lead.propertyId)
      : undefined;
    const matchedByTitle = matchedById
      ? matchedById
      : propertyOptions.find(
          (p) => p.title.toLowerCase() === existingTitle.toLowerCase(),
        );
    setEditPropertyId(matchedByTitle?.id ?? '');
    setEditForm({
      name: lead.name || '',
      primaryNo: lead.primaryNo || '',
      source: lead.source || '',
      project: matchedByTitle?.title || existingTitle,
      leadStage: (lead.leadStage as LeadStage) || 'New',
      status: lead.status || 'Open',
      callResponse: lead.callResponse || '',
      scheduledAt: toDateTimeLocal(lead.scheduledAt),
      preSalesAgent: lead.preSalesAgent || '',
      salesAgent: lead.salesAgent || '',
      channelPartner: lead.channelPartner || '',
      requirement: lead.requirement || '',
      subLocation: lead.subLocation || '',
      budget: lead.budget || '',
      remark: lead.remark || '',
    });
  };

  const handleSaveEditLead = async () => {
    if (!editLeadId) return;
    if (!editForm.name.trim()) {
      toast.error('Name is required.');
      return;
    }
    setSavingEdit(true);
    try {
      const previousLead = leads.find((l) => l.id === editLeadId);
      const newCallResponse = editForm.callResponse.trim();
      const callResponseChanged =
        (previousLead?.callResponse || '') !== newCallResponse;

      const matchedProperty = editPropertyId
        ? propertyOptions.find((p) => p.id === editPropertyId)
        : undefined;
      const projectValue = matchedProperty?.title || editForm.project.trim();
      const payload: Partial<Lead> = {
        name: editForm.name.trim(),
        primaryNo: editForm.primaryNo.trim(),
        source: editForm.source.trim(),
        project: projectValue,
        propertyId: matchedProperty?.id || (projectValue ? undefined : ''),
        propertyTitle: matchedProperty?.title || (projectValue ? undefined : ''),
        leadStage: editForm.leadStage,
        status: editForm.status,
        callResponse: newCallResponse,
        preSalesAgent: editForm.preSalesAgent.trim(),
        salesAgent: editForm.salesAgent.trim(),
        channelPartner: editForm.channelPartner.trim(),
        requirement: editForm.requirement.trim(),
        subLocation: editForm.subLocation.trim(),
        budget: editForm.budget.trim(),
        remark: editForm.remark.trim(),
      };
      if (callResponseChanged) {
        payload.callResponseAt = Timestamp.now();
        payload.callResponseBy = user?.email || user?.displayName || 'Admin';
      }
      // Sync scheduledAt with the picker — only persist it when the response
      // is "Scheduled". Clearing the field (or switching off "Scheduled")
      // wipes the previous timestamp so stale times don't linger.
      if (newCallResponse.toLowerCase() === 'scheduled') {
        if (editForm.scheduledAt) {
          const when = new Date(editForm.scheduledAt);
          if (!Number.isNaN(when.getTime())) {
            payload.scheduledAt = Timestamp.fromDate(when);
          }
        } else {
          payload.scheduledAt = null;
        }
      } else if (callResponseChanged) {
        payload.scheduledAt = null;
      }
      await updateLead(editLeadId, payload);
      if (previousLead) {
        await writeLeadLog(
          { ...previousLead, ...payload },
          'Lead Stage Changed',
          `Lead details updated: ${payload.name}`,
          payload.primaryNo || '',
        );
      }
      toast.success('Lead updated.');
      setEditLeadId(null);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update lead';
      toast.error(msg);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateLead = async () => {
    if (!createFormData.name || !createFormData.primaryNo) {
      alert('Please fill in name and phone number');
      return;
    }
    if (createFormData.source === 'Other' && !createFormData.otherSource.trim()) {
      alert('Please enter source name for Other');
      return;
    }
    setSavingCreate(true);
    try {
      const maxLeadId = leads.length > 0 ? Math.max(...leads.map(l => l.leadId || 0)) : 0;
      const sourceValue = createFormData.source === 'Other' ? createFormData.otherSource.trim() : createFormData.source;
      await createLead({
        leadId: maxLeadId + 1,
        name: createFormData.name,
        primaryNo: createFormData.primaryNo,
        source: sourceValue,
        project: '',
        leadStage: 'New',
        status: 'Open',
        stageReason: '',
        tags: [],
      });
      await writeLeadLog(
        {
          name: createFormData.name,
          source: sourceValue,
          leadStage: 'New',
          project: '',
          assignedTo: 'System',
        },
        'Lead Added',
        `New lead created: ${createFormData.name}`,
        createFormData.primaryNo
      );
      setShowCreateModal(false);
      setCreateFormData({
        name: '',
        primaryNo: '',
        source: '',
        otherSource: '',
      });
      await load();
    } catch (error) {
      console.error('Error creating lead:', error);
      alert('Failed to create lead. Please try again.');
    } finally {
      setSavingCreate(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100">
      {fetchError && (
        <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{fetchError}</div>
      )}

      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Leads</h2>
            <p className="text-xs text-gray-500">{filtered.length} of {baseFiltered.length} shown ({leads.length} total)</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setShowCreateModal(true)} className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700">
              + Create Lead
            </button>
            <ImportLeadsButton
              startingLeadId={leads.length > 0 ? Math.max(...leads.map((l) => l.leadId || 0)) : 0}
              onImported={load}
            />
            <button onClick={openAssign} disabled={leads.length === 0} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
              Assign{selectedLeadIds.length > 0 ? ` (${selectedLeadIds.length})` : ''}
            </button>
            <button
              onClick={() => setBulkConfirm('unassign')}
              disabled={selectedLeadIds.length === 0}
              className="px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-700 text-sm font-medium hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Unassign{selectedLeadIds.length > 0 ? ` (${selectedLeadIds.length})` : ''}
            </button>
            <button
              onClick={() => setBulkConfirm('delete')}
              disabled={selectedLeadIds.length === 0}
              className="px-4 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Delete{selectedLeadIds.length > 0 ? ` (${selectedLeadIds.length})` : ''}
            </button>
            <div className="relative">
              <input
                type="text"
                placeholder="Search name, phone, source..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-72"
              />
              <svg className="w-5 h-5 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 pt-4 pb-2 border-b border-gray-100 bg-gray-50/50">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Lead Stage Analysis</h3>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white border border-gray-100 rounded-lg p-3 flex items-center gap-4">
            <div className="w-32 h-32 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stageBreakdown.length > 0 ? stageBreakdown : [{ stage: 'No Data', count: 1, fill: '#e5e7eb', pct: 0 }]}
                    dataKey="count"
                    nameKey="stage"
                    innerRadius={38}
                    outerRadius={54}
                    paddingAngle={2}
                  >
                    {(stageBreakdown.length > 0 ? stageBreakdown : [{ fill: '#e5e7eb' }]).map((d, i) => (
                      <Cell key={`stage-cell-${i}`} fill={d.fill} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [`${value ?? 0}`, '']} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div>
              <p className="text-3xl font-bold text-gray-900">{baseFiltered.length.toLocaleString()}</p>
              <p className="text-xs text-gray-500">Total Leads</p>
            </div>
          </div>
          <div className="lg:col-span-2 bg-white border border-gray-100 rounded-lg p-3">
            <div className="overflow-x-auto pb-1">
              <div className="flex flex-nowrap items-end gap-3 min-w-max">
                <button
                  onClick={() => setActiveStageFilter('All')}
                  className={`text-left min-w-[110px] border-l-2 pl-2 pr-2 py-1 rounded-sm transition-colors shrink-0 ${
                    activeStageFilter === 'All' ? 'bg-blue-50 border-blue-600' : 'hover:bg-gray-50'
                  }`}
                  style={{ borderLeftColor: activeStageFilter === 'All' ? '#2563EB' : '#6B7280' }}
                  title="All"
                >
                  <p className="text-sm font-semibold text-gray-900 leading-tight">{baseFiltered.length.toLocaleString()}</p>
                  <p className="text-[10px] uppercase tracking-wide text-gray-500 truncate">All</p>
                  <p className="text-[11px] text-gray-400">100.00%</p>
                </button>
                {stageRail.map((row) => (
                  <button
                    key={`rail-top-${row.stage}`}
                    onClick={() => setActiveStageFilter(row.stage)}
                    className={`text-left min-w-[110px] border-l-2 pl-2 pr-2 py-1 rounded-sm transition-colors shrink-0 ${
                      activeStageFilter === row.stage ? 'bg-blue-50 border-blue-600' : 'hover:bg-gray-50'
                    }`}
                    style={{ borderLeftColor: activeStageFilter === row.stage ? '#2563EB' : row.fill }}
                    title={row.stage}
                  >
                    <p className="text-sm font-semibold text-gray-900 leading-tight">{row.count.toLocaleString()}</p>
                    <p className="text-[10px] uppercase tracking-wide text-gray-500 truncate">{row.stage}</p>
                    <p className="text-[11px] text-gray-400">{row.pct.toFixed(2)}%</p>
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-3 h-1 bg-gray-200 rounded-full overflow-hidden">
              <div className="h-full bg-gray-600 rounded-full" style={{ width: '100%' }} />
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/40">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700">Filter by Response</h3>
          {activeResponseFilter !== 'All' && (
            <button
              type="button"
              onClick={() => setActiveResponseFilter('All')}
              className="text-xs text-blue-600 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveResponseFilter('All')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition ${
              activeResponseFilter === 'All'
                ? 'bg-blue-600 text-white border border-blue-600 shadow-sm'
                : 'bg-white text-gray-700 border border-gray-200 hover:border-gray-300 hover:bg-gray-50'
            }`}
          >
            All
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                activeResponseFilter === 'All'
                  ? 'bg-white/20 text-white'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              {responseBreakdown.total}
            </span>
          </button>
          {responseBreakdown.rows.map((row) => {
            const active =
              activeResponseFilter.toLowerCase() === row.label.toLowerCase();
            const baseStyle = getCallResponseStyle(row.label);
            return (
              <button
                key={row.label}
                type="button"
                onClick={() => setActiveResponseFilter(active ? 'All' : row.label)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition ${
                  active
                    ? `${baseStyle} shadow-sm`
                    : 'bg-white text-gray-700 border border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                }`}
              >
                {row.label}
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    active ? 'bg-white/25' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {row.count}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() =>
              setActiveResponseFilter(
                activeResponseFilter.toLowerCase() === 'none' ? 'All' : 'None',
              )
            }
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition ${
              activeResponseFilter.toLowerCase() === 'none'
                ? 'bg-gray-700 text-white border border-gray-700 shadow-sm'
                : 'bg-white text-gray-700 border border-gray-200 hover:border-gray-300 hover:bg-gray-50'
            }`}
          >
            No Response
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                activeResponseFilter.toLowerCase() === 'none'
                  ? 'bg-white/25'
                  : 'bg-gray-100 text-gray-600'
              }`}
            >
              {responseBreakdown.none}
            </span>
          </button>
        </div>
      </div>

      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/40">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-700">Lead Source Boxes</h3>
          <span className="text-xs text-amber-700 bg-amber-50 border border-amber-100 px-2 py-1 rounded">
            {agingUntouched} stuck (no activity 3+ days)
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {sourceBreakdown.map((row, idx) => (
            <div
              key={`source-box-${row.source}`}
              className={`rounded-lg border px-3 py-2 ${SOURCE_BOX_STYLES[idx % SOURCE_BOX_STYLES.length]}`}
              title={row.source}
            >
              <p className="text-2xl font-bold leading-none">{row.count.toLocaleString()}</p>
              <p className="text-xs mt-1 truncate">{row.source}</p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {row.booked} booked · {row.conversionPct}%
              </p>
            </div>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No leads found" description="Adjust filters or add a new lead." />
      ) : (
      <TableShell>
        <table className="w-full min-w-[2600px] border-collapse border border-gray-200">
          <thead>
            <tr className="text-left text-sm text-gray-500 bg-gray-50">
              <th className="p-3 font-medium border border-gray-200">
                <input type="checkbox" checked={filtered.length > 0 && selectedLeadIds.length === filtered.length} onChange={(e) => toggleAll(e.target.checked)} className="w-4 h-4 rounded border-gray-300" />
              </th>
              <th className="p-3 font-medium border border-gray-200">#</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Lead ID</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Date</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Assigned Date</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Status</th>
              <th className="p-3 font-medium border border-gray-200">Name</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Primary No</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Lead Stage</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Source</th>
              <th className="p-3 font-medium border border-gray-200">Project</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Response</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Pre Sales Agent</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Sales Agent</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Channel Partner</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Requirement</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Sub Location</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Budget</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Remark</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Site Visit</th>
              <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">Last Activity</th>
              <th className="p-3 font-medium border border-gray-200">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((lead, index) => (
              <tr key={lead.id} className="text-sm hover:bg-blue-50/60 transition-colors">
                <td className="p-3 border border-gray-200">
                  <input type="checkbox" checked={selectedLeadIds.includes(lead.id)} onChange={() => toggleSelection(lead.id)} className="w-4 h-4 rounded border-gray-300" />
                </td>
                <td className="p-3 text-gray-600 border border-gray-200">{index + 1}</td>
                <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{lead.leadId || '—'}</td>
                <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{formatDate(lead.createdAt)}</td>
                <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{formatAnyDate(lead.assignedAt ?? lead.createdAt)}</td>
                <td className="p-3 border border-gray-200">
                  <button
                    onClick={(e) => openStatusDropdown(e, lead.id)}
                    className={`px-2 py-1 rounded-full text-xs font-medium cursor-pointer hover:opacity-80 flex items-center gap-1 ${getStatusColor(lead.status)}`}
                  >
                    {lead.status}
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </td>
                <td className="p-3 font-medium max-w-[160px] truncate border border-gray-200" title={lead.name}>
                  <Link
                    href={`/leads/${lead.id}`}
                    className="text-blue-600 hover:underline"
                  >
                    {lead.name}
                  </Link>
                </td>
                <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{lead.primaryNo || '—'}</td>
                <td className="p-3 border border-gray-200">
                  <button
                    onClick={(e) => openStageDropdown(e, lead.id)}
                    className="px-2 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 flex items-center gap-1"
                  >
                    {lead.leadStage || 'New'}
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </td>
                <td className="p-3 text-gray-700 border border-gray-200">{lead.source || '—'}</td>
                <td className="p-3 text-gray-700 max-w-[160px] truncate border border-gray-200" title={lead.project || ''}>{lead.project || '—'}</td>
                <td className="p-3 border border-gray-200 whitespace-nowrap">
                  {lead.callResponse ? (
                    <div className="flex flex-col items-start gap-1">
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${getCallResponseStyle(lead.callResponse)}`}
                        title={
                          lead.callResponseAt
                            ? `Set ${formatAnyDateTime(lead.callResponseAt)}`
                            : undefined
                        }
                      >
                        {lead.callResponse}
                      </span>
                      {lead.callResponse.trim().toLowerCase() === 'scheduled' &&
                        lead.scheduledAt && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700"
                            title="Scheduled call time"
                          >
                            <svg
                              className="w-3 h-3"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            {formatAnyDateTime(lead.scheduledAt)}
                          </span>
                        )}
                    </div>
                  ) : (
                    <span className="text-gray-400 text-xs">—</span>
                  )}
                </td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">{lead.preSalesAgent || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">{resolveAgentName(lead)}</td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">{lead.channelPartner || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">{lead.requirement || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">{lead.subLocation || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">{lead.budget || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200 max-w-[180px] truncate" title={lead.remark || ''}>{lead.remark || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">
                  {(() => {
                    const status = (lead.status || '').trim().toLowerCase();
                    const stage = (lead.leadStage || '').trim().toLowerCase();
                    const isSiteVisit =
                      status === 'site visit' ||
                      stage === 'site visit done' ||
                      lead.siteVisit === true ||
                      (typeof lead.siteVisit === 'number' && lead.siteVisit > 0) ||
                      (typeof lead.siteVisit === 'string' &&
                        ['yes', 'true', 'done'].includes(lead.siteVisit.trim().toLowerCase()));
                    if (isSiteVisit) {
                      return (
                        <span
                          className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-600"
                          title="Site visit"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                          </svg>
                        </span>
                      );
                    }
                    if (
                      lead.siteVisit === undefined ||
                      lead.siteVisit === null ||
                      lead.siteVisit === ''
                    ) {
                      return '—';
                    }
                    return String(lead.siteVisit);
                  })()}
                </td>
                <td className="p-3 text-gray-700 border border-gray-200 whitespace-nowrap">{formatAnyDateTime(resolveLastActivity(lead))}</td>
                <td className="p-3 border border-gray-200">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEditLead(lead)}
                      className="p-1 hover:bg-blue-50 rounded"
                      title="Edit lead"
                    >
                      <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => setDeleteId(lead.id)}
                      className="p-1 hover:bg-red-50 rounded"
                      title="Delete"
                    >
                      <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableShell>
      )}

      {/* Create Lead Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Create New Lead</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Name *</label>
                <input
                  type="text"
                  value={createFormData.name}
                  onChange={(e) => setCreateFormData({ ...createFormData, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Lead name"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Mobile Number *</label>
                <input
                  type="tel"
                  value={createFormData.primaryNo}
                  onChange={(e) => setCreateFormData({ ...createFormData, primaryNo: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Phone number"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Source</label>
                <select
                  value={createFormData.source}
                  onChange={(e) => setCreateFormData({
                    ...createFormData,
                    source: e.target.value,
                    otherSource: e.target.value === 'Other' ? createFormData.otherSource : '',
                  })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select source</option>
                  {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              {createFormData.source === 'Other' && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Other Source Name *</label>
                  <input
                    type="text"
                    value={createFormData.otherSource}
                    onChange={(e) => setCreateFormData({ ...createFormData, otherSource: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter source name"
                  />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowCreateModal(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleCreateLead} disabled={savingCreate} className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                {savingCreate ? 'Creating...' : 'Create Lead'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Modal */}
      {assignId && (() => {
        // Resolve the lead pool for the active scope. "Particular" is
        // driven by the per-dialog checklist; the other scopes are
        // driven by the row selection / global unassigned set.
        const targetLeadCount =
          assignScope === 'all'
            ? unassignedLeads.length
            : assignScope === 'selected'
              ? unassignedSelectedIds.length
              : particularLeadIds.length;

        const empCount = assigneeEmails.length;
        const evenShare = empCount > 0 ? Math.floor(targetLeadCount / empCount) : 0;
        const remainder = empCount > 0 ? targetLeadCount % empCount : 0;
        const isDistribute = empCount > 1;

        const toggleAssignee = (email: string) =>
          setAssigneeEmails((prev) =>
            prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email],
          );

        const selectAllEmployees = () =>
          setAssigneeEmails(employees.map((e) => e.email).filter(Boolean));

        const clearAssignees = () => setAssigneeEmails([]);

        const toggleParticularLead = (id: string) =>
          setParticularLeadIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
          );

        const selectAllParticularLeads = () =>
          setParticularLeadIds(unassignedLeads.map((l) => l.id));

        const clearParticularLeads = () => setParticularLeadIds([]);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Assign Lead</h3>

              {/* Scope toggle */}
              <div className="grid grid-cols-3 gap-2 mb-2">
                {(['selected', 'single', 'all'] as const).map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setAssignScope(scope)}
                    disabled={scope === 'selected' && selectedLeadIds.length === 0}
                    className={`px-3 py-2 rounded-lg border text-sm disabled:opacity-50 ${
                      assignScope === scope
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {scope === 'selected'
                      ? 'Selected'
                      : scope === 'single'
                        ? 'Particular'
                        : 'All Unassigned'}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500 mb-4">
                {assignScope === 'all' && (
                  <>{unassignedLeads.length} unassigned lead{unassignedLeads.length === 1 ? '' : 's'} available</>
                )}
                {assignScope === 'selected' && (
                  <>
                    {unassignedSelectedIds.length} of {selectedLeadIds.length} selected
                    {selectedLeadIds.length === 1 ? ' is' : ' are'} unassigned
                    {selectedLeadIds.length - unassignedSelectedIds.length > 0 && (
                      <> · {selectedLeadIds.length - unassignedSelectedIds.length} already assigned will be skipped</>
                    )}
                  </>
                )}
                {assignScope === 'single' && (
                  <>Pick one or more unassigned leads below.</>
                )}
              </p>

              {/* Particular: multi-lead checklist */}
              {assignScope === 'single' && (
                <>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-gray-600">
                      Leads ({particularLeadIds.length} selected)
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={selectAllParticularLeads}
                        className="text-blue-600 hover:underline"
                      >
                        Select all
                      </button>
                      {particularLeadIds.length > 0 && (
                        <button
                          type="button"
                          onClick={clearParticularLeads}
                          className="text-gray-500 hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="border border-gray-200 rounded-lg max-h-48 overflow-y-auto divide-y divide-gray-50 mb-4">
                    {unassignedLeads.length === 0 ? (
                      <p className="text-xs text-gray-400 text-center py-4">No unassigned leads.</p>
                    ) : (
                      unassignedLeads.map((l) => {
                        const checked = particularLeadIds.includes(l.id);
                        return (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => toggleParticularLead(l.id)}
                            className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
                              checked ? 'bg-blue-50' : 'hover:bg-gray-50'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center ${
                                checked ? 'bg-blue-600 border-blue-600' : 'bg-white border-gray-300'
                              }`}
                            >
                              {checked && (
                                <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{l.name || '—'}</p>
                              <p className="text-[11px] text-gray-400 truncate">
                                {[l.primaryNo, l.project].filter(Boolean).join(' · ') || l.source || ''}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {/* Assignee multi-select (always available) */}
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-gray-600">
                  Assign To ({empCount} selected)
                </label>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={selectAllEmployees}
                    className="text-blue-600 hover:underline"
                  >
                    Select all
                  </button>
                  {empCount > 0 && (
                    <button
                      type="button"
                      onClick={clearAssignees}
                      className="text-gray-500 hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="border border-gray-200 rounded-lg max-h-56 overflow-y-auto divide-y divide-gray-50">
                {employees.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-4">No employees available.</p>
                ) : (
                  employees.map((emp) => {
                    const checked = assigneeEmails.includes(emp.email);
                    const order = assigneeEmails.indexOf(emp.email);
                    const share = checked
                      ? evenShare + (order >= 0 && order < remainder ? 1 : 0)
                      : 0;
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => toggleAssignee(emp.email)}
                        className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
                          checked ? 'bg-blue-50' : 'hover:bg-gray-50'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center ${
                            checked ? 'bg-blue-600 border-blue-600' : 'bg-white border-gray-300'
                          }`}
                        >
                          {checked && (
                            <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{emp.name}</p>
                          <p className="text-[11px] text-gray-400 truncate">{emp.email}</p>
                        </div>
                        {checked && targetLeadCount > 0 && (
                          <span className="text-[11px] font-semibold text-blue-600">
                            {share} lead{share === 1 ? '' : 's'}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
              {isDistribute && targetLeadCount > 0 && (
                <p className="mt-2 text-[11px] text-gray-500">
                  {targetLeadCount} lead{targetLeadCount === 1 ? '' : 's'} ÷ {empCount} employee{empCount === 1 ? '' : 's'} ={' '}
                  {evenShare}
                  {remainder > 0 && <> – {evenShare + 1}</>} per employee
                  {remainder > 0 && <> (first {remainder} get one extra)</>}
                </p>
              )}

              <div className="flex justify-end gap-3 mt-6">
                <button
                  onClick={() => setAssignId(null)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAssign}
                  disabled={savingAssign || empCount === 0 || targetLeadCount === 0}
                  className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingAssign
                    ? 'Saving...'
                    : isDistribute
                      ? `Distribute (${targetLeadCount})`
                      : `Assign (${targetLeadCount})`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Bulk Unassign / Delete Modal */}
      <Dialog open={bulkConfirm !== null} onOpenChange={(open) => !open && !bulkBusy && setBulkConfirm(null)}>
        <DialogContent
          title={bulkConfirm === 'delete' ? 'Delete selected leads?' : 'Unassign selected leads?'}
          description={
            bulkConfirm === 'delete'
              ? `This will permanently delete ${selectedLeadIds.length} lead${selectedLeadIds.length === 1 ? '' : 's'}. This cannot be undone.`
              : `This will clear the assignee on ${selectedLeadIds.length} lead${selectedLeadIds.length === 1 ? '' : 's'}.`
          }
          className="max-w-sm"
        >
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="secondary" onClick={() => setBulkConfirm(null)} disabled={bulkBusy}>
              Cancel
            </Button>
            <Button
              variant={bulkConfirm === 'delete' ? 'danger' : 'primary'}
              onClick={bulkConfirm === 'delete' ? handleBulkDelete : handleBulkUnassign}
              loading={bulkBusy}
            >
              {bulkConfirm === 'delete' ? 'Delete' : 'Unassign'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Modal */}
      <Dialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent title="Delete lead?" description="This action cannot be undone." className="max-w-sm">
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => deleteId && handleDelete(deleteId)}>Delete</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Lead Modal */}
      {editLeadId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-800">Edit Lead</h3>
              <button
                onClick={() => setEditLeadId(null)}
                className="p-1 rounded hover:bg-gray-100 text-gray-500"
                aria-label="Close"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Name *</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Lead name"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Primary No</label>
                <input
                  type="tel"
                  value={editForm.primaryNo}
                  onChange={(e) => setEditForm((f) => ({ ...f, primaryNo: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="+91-"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Source</label>
                <select
                  value={SOURCES.includes(editForm.source) ? editForm.source : (editForm.source ? 'Other' : '')}
                  onChange={(e) => {
                    const v = e.target.value;
                    setEditForm((f) => ({ ...f, source: v === 'Other' ? f.source : v }));
                  }}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select source</option>
                  {SOURCES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {!SOURCES.includes(editForm.source) && editForm.source !== '' && (
                  <input
                    type="text"
                    value={editForm.source}
                    onChange={(e) => setEditForm((f) => ({ ...f, source: e.target.value }))}
                    className="mt-2 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Custom source name"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Project</label>
                {propertyOptions.length > 0 ? (
                  <select
                    value={editPropertyId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setEditPropertyId(id);
                      const match = propertyOptions.find((p) => p.id === id);
                      setEditForm((f) => ({
                        ...f,
                        project: match?.title || '',
                      }));
                    }}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">— No project —</option>
                    {propertyOptions.map((p) => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                    {/* Preserve a legacy project name that isn't in the property list. */}
                    {editForm.project &&
                      !propertyOptions.some(
                        (p) => p.title.toLowerCase() === editForm.project.trim().toLowerCase(),
                      ) && (
                        <option value="" disabled>
                          (legacy: {editForm.project})
                        </option>
                      )}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={editForm.project}
                    onChange={(e) => setEditForm((f) => ({ ...f, project: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="No properties found — add one in the Property tab"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Lead Stage</label>
                <select
                  value={editForm.leadStage}
                  onChange={(e) => setEditForm((f) => ({ ...f, leadStage: e.target.value as LeadStage }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {LEAD_STAGES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Call Response</label>
                <div className="flex flex-wrap gap-2">
                  {CALL_RESPONSES.map((r) => {
                    const active = editForm.callResponse === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() =>
                          setEditForm((f) => ({
                            ...f,
                            callResponse: f.callResponse === r ? '' : r,
                          }))
                        }
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium transition ${
                          active
                            ? getCallResponseStyle(r)
                            : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                  Tap a chip to set the call response (tap again to clear).
                </p>
                {editForm.callResponse.trim().toLowerCase() === 'scheduled' && (
                  <div className="mt-3 rounded-lg border border-violet-200 bg-violet-50/60 p-3">
                    <label
                      htmlFor="lead-scheduled-at"
                      className="block text-xs font-medium text-violet-800 mb-1"
                    >
                      Scheduled date &amp; time
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="lead-scheduled-at"
                        type="datetime-local"
                        value={editForm.scheduledAt}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, scheduledAt: e.target.value }))
                        }
                        className="border border-violet-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                      {editForm.scheduledAt && (
                        <button
                          type="button"
                          onClick={() => setEditForm((f) => ({ ...f, scheduledAt: '' }))}
                          className="text-xs text-violet-700 hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-violet-700/80">
                      When the call is scheduled — shown next to the
                      <span className="mx-1 font-semibold">Scheduled</span>
                      chip in the leads table.
                    </p>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Pre Sales Agent</label>
                <input
                  type="text"
                  value={editForm.preSalesAgent}
                  onChange={(e) => setEditForm((f) => ({ ...f, preSalesAgent: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Sales Agent</label>
                <input
                  type="text"
                  value={editForm.salesAgent}
                  onChange={(e) => setEditForm((f) => ({ ...f, salesAgent: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Channel Partner</label>
                <input
                  type="text"
                  value={editForm.channelPartner}
                  onChange={(e) => setEditForm((f) => ({ ...f, channelPartner: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Requirement</label>
                <input
                  type="text"
                  value={editForm.requirement}
                  onChange={(e) => setEditForm((f) => ({ ...f, requirement: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Sub Location</label>
                <input
                  type="text"
                  value={editForm.subLocation}
                  onChange={(e) => setEditForm((f) => ({ ...f, subLocation: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Budget</label>
                <input
                  type="text"
                  value={editForm.budget}
                  onChange={(e) => setEditForm((f) => ({ ...f, budget: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Remark</label>
                <textarea
                  value={editForm.remark}
                  onChange={(e) => setEditForm((f) => ({ ...f, remark: e.target.value }))}
                  rows={3}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Notes about this lead"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setEditLeadId(null)}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
                disabled={savingEdit}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEditLead}
                disabled={savingEdit || !editForm.name.trim()}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {savingEdit ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status Dropdown Portal */}
      {statusDropdown && typeof window !== 'undefined' && createPortal(
        <div
          style={{ position: 'absolute', top: statusDropdown.top + 4, left: statusDropdown.left, zIndex: 9999 }}
          className="bg-white border border-gray-200 rounded-lg shadow-xl py-1 min-w-[160px]"
          onClick={(e) => e.stopPropagation()}
        >
          {LEAD_STATUSES.map((s) => {
            const lead = leads.find((l) => l.id === statusDropdown.id);
            return (
              <button
                key={s}
                onClick={() => handleStatusChange(statusDropdown.id, s)}
                className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 flex items-center gap-2 ${lead?.status === s ? 'font-semibold bg-gray-50' : ''}`}
              >
                <span className={`w-2 h-2 rounded-full flex-shrink-0 ${getStatusColor(s).split(' ')[0].replace('-100', '-500')}`} />
                {s}
              </button>
            );
          })}
        </div>,
        document.body
      )}

      {/* Lead Stage Dropdown Portal */}
      {stageDropdown && typeof window !== 'undefined' && createPortal(
        <div
          style={{ position: 'absolute', top: stageDropdown.top + 4, left: stageDropdown.left, zIndex: 9999 }}
          className="bg-white border border-gray-200 rounded-lg shadow-xl py-1 min-w-[180px]"
          onClick={(e) => e.stopPropagation()}
        >
          {LEAD_STAGES.map((s) => {
            const lead = leads.find((l) => l.id === stageDropdown.id);
            return (
              <button
                key={s}
                onClick={() => handleLeadStageChange(stageDropdown.id, s)}
                className={`w-full text-left px-3 py-1.5 text-xs hover:bg-gray-50 ${lead?.leadStage === s ? 'font-semibold bg-gray-50' : ''}`}
              >
                {s}
              </button>
            );
          })}
        </div>,
        document.body
      )}

      <DateTimePickerDialog
        open={!!siteVisitDialog}
        title="Schedule site visit"
        description={
          siteVisitDialog
            ? `Pick the date and time for the ${siteVisitDialog.targetValue.toLowerCase()}.`
            : ''
        }
        confirmLabel="Save site visit"
        onCancel={() => setSiteVisitDialog(null)}
        onConfirm={async (when) => {
          if (!siteVisitDialog) return;
          const dialog = siteVisitDialog;
          setSiteVisitDialog(null);
          try {
            await persistSiteVisitDate(dialog.leadId, when);
            toast.success(`Site visit scheduled for ${when.toLocaleString('en-IN')}`);
            await load();
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : 'Failed to schedule site visit',
            );
          }
        }}
      />
    </div>
  );
}
