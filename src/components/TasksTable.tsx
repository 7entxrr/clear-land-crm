'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  getTasks, createTask, updateTask, deleteTask,
  type Task, type TaskStatus, type TaskPriority,
} from '@/lib/firestore/tasks';
import { getProperties, type Property } from '@/lib/firestore/properties';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import { Timestamp, serverTimestamp } from 'firebase/firestore';
import TasksTopSummary from '@/components/TasksTopSummary';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';
import TaskDetailSheet from '@/components/TaskDetailSheet';

const EMPTY_ROWS = 10;
const COL_COUNT = 19;

function formatAmount(value: string | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  // If already contains a currency symbol, return as-is.
  if (/[₹$€£]/.test(raw)) return raw;
  // Try numeric formatting using Indian grouping.
  const cleaned = raw.replace(/[,\s]/g, '');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || Number.isNaN(num)) return raw;
  return `₹${num.toLocaleString('en-IN')}`;
}

const EMPTY_FORM = {
  title: '',
  description: '',
  phoneNumber: '',
  source: '',
  activityType: 'CALL',
  status: 'Todo' as TaskStatus,
  priority: 'Medium' as TaskPriority,
  assigneeName: '',
  assignedBy: 'Admin',
  relatedLeadId: '',
  relatedPropertyId: '',
  dueDate: '',
  stage: '',
  remark: '',
};

const formatDate = (ts: Timestamp | null | undefined) => {
  if (!ts) return '—';
  return ts.toDate().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

const getDaysDiff = (ts: Timestamp) => {
  const diff = Date.now() - ts.toDate().getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
};

const StatusBadge = ({ task }: { task: Task }) => {
  const isDone = task.status === 'Done' || !!task.siteVisitDone || !!task.completedAt;
  if (isDone) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-green-500 text-white whitespace-nowrap">
        ✓ Completed
      </span>
    );
  }
  if (task.dueDate && task.dueDate.toDate() < new Date()) {
    const days = getDaysDiff(task.dueDate);
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-red-500 text-white whitespace-nowrap">
        ⊗ Overdue {days} day/s!
      </span>
    );
  }
  return (
    <span className="px-2 py-1 rounded text-xs font-medium bg-blue-100 text-blue-700 whitespace-nowrap">
      {task.status}
    </span>
  );
};

type ActiveTab = 'Tasks' | 'Site Visit' | 'Calendar';

/** Site-visit work (from Bookings "Book Site Visit", property page, etc.). */
function isSiteVisitTask(task: Task): boolean {
  const type = (task.activityType || '').toLowerCase();
  return (
    type.includes('site visit') ||
    type.includes('office visit') ||
    !!task.siteVisitBy ||
    !!task.siteVisitStatus ||
    !!task.siteVisitDone ||
    !!task.relatedBookingId
  );
}

/**
 * Leads whose status is "Site Visit", "Office Visit", or "Booked" should
 * also appear in the Tasks tab, even when no explicit `tasks/` doc has been
 * created for them yet. We map the lead status to a task-shaped row so the
 * existing table renders it consistently. The synthesized id is prefixed
 * with `lead-` to avoid collisions with real task ids.
 */
type SyntheticTask = Task & {
  __synthetic: true;
  __sourceLeadId: string;
};

const STATUS_TO_TASK: Record<
  string,
  { activityType: string; titlePrefix: string; stage: string }
> = {
  'site visit': {
    activityType: 'SITE VISIT',
    titlePrefix: 'Site visit',
    stage: 'Site Visit',
  },
  'office visit': {
    activityType: 'OFFICE VISIT',
    titlePrefix: 'Office visit',
    stage: 'Office Visit',
  },
  booked: {
    activityType: 'BOOKING',
    titlePrefix: 'Booking',
    stage: 'Booked',
  },
};

function leadToSyntheticTask(lead: Lead): SyntheticTask | null {
  const key = (lead.status || '').trim().toLowerCase();
  const tpl = STATUS_TO_TASK[key];
  if (!tpl) return null;
  // Pick the most relevant date for "Schedule Date": the site-visit date
  // for visits, the booking date for bookings, else assignedAt / createdAt.
  const due: Timestamp | null =
    key === 'booked'
      ? lead.bookingDate ?? lead.siteVisitDate ?? lead.assignedAt ?? lead.createdAt ?? null
      : lead.siteVisitDate ?? lead.assignedAt ?? lead.createdAt ?? null;
  return {
    id: `lead-${lead.id}`,
    title: `${tpl.titlePrefix} — ${lead.name || 'Lead'}`,
    description: lead.remark || lead.requirement || '',
    phoneNumber: lead.primaryNo || '',
    source: lead.source || '',
    activityType: tpl.activityType,
    status: 'Todo',
    priority: 'High',
    assignedBy: 'Admin',
    assigneeName: lead.salesAgent || lead.assignedTo || '',
    assignedTo: lead.assignedEmail || '',
    preSalesAgent: lead.preSalesAgent || lead.assignedTo || '',
    siteVisitBy: lead.preSalesAgent || lead.assignedTo || '',
    siteVisitStatus: key === 'site visit' ? 'Scheduled' : undefined,
    relatedLeadId: lead.id,
    relatedPropertyId: lead.propertyId || '',
    stage: tpl.stage,
    dueDate: due,
    completedAt: null,
    createdAt: lead.createdAt ?? null,
    __synthetic: true,
    __sourceLeadId: lead.id,
  };
}

const TasksTable = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('Tasks');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [fetchError, setFetchError] = useState('');

  // Filters
  const [filterProject, setFilterProject] = useState('');
  const [filterActivityType, setFilterActivityType] = useState('');
  const [filterDateRange, setFilterDateRange] = useState('');
  const [customDateFrom, setCustomDateFrom] = useState('');
  const [customDateTo, setCustomDateTo] = useState('');
  const [filterPreSalesAgent, setFilterPreSalesAgent] = useState('');
  const [filterAssignedTo, setFilterAssignedTo] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterAssignedBy, setFilterAssignedBy] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Table state
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // Modals
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const load = async () => {
    try {
      const [t, p, e, l] = await Promise.all([
        getTasks().catch(() => [] as Task[]),
        getProperties().catch(() => [] as Property[]),
        getEmployees().catch(() => [] as Employee[]),
        getLeads().catch(() => [] as Lead[]),
      ]);
      setTasks(t);
      setProperties(p);
      setEmployees(e);
      setLeads(l);
      setFetchError('');
    } catch (err: any) {
      setFetchError(err.message ?? 'Failed to load tasks');
    }
  };

  useEffect(() => { load(); }, []);

  const propertyById = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]);
  const nameByEmail = useMemo(() => new Map(employees.map((e) => [e.email, e.name])), [employees]);
  const displayAssignee = (t: Task) => {
    if (t.assigneeName) return t.assigneeName;
    if (t.assignedTo) return nameByEmail.get(t.assignedTo) ?? t.assignedTo;
    return '—';
  };

  const displayPreSalesAgent = (t: Task) => {
    const key = t.siteVisitBy || t.preSalesAgent;
    if (!key) return displayAssignee(t) !== '—' ? displayAssignee(t) : '—';
    return nameByEmail.get(key) ?? key;
  };

  const handleTaskUpdated = (updated: Task) => {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)));
    setSelectedTask((prev) => (prev?.id === updated.id ? { ...prev, ...updated } : prev));
  };
  const leadById = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);

  const projectOptions = useMemo(() => properties.map((p) => ({ id: p.id, title: p.title })).sort((a, b) => a.title.localeCompare(b.title)), [properties]);
  const preSalesAgentOptions = useMemo(() => [...new Set(tasks.map((t) => t.siteVisitBy || t.preSalesAgent).filter(Boolean) as string[])], [tasks]);
  const assignedToOptions = useMemo(() => [...new Set(tasks.map((t) => t.assigneeName).filter(Boolean) as string[])].sort(), [tasks]);
  const assignedByOptions = useMemo(() => [...new Set(tasks.map((t) => t.assignedBy).filter(Boolean) as string[])].sort(), [tasks]);
  const activityTypeOptions = useMemo(() => [...new Set(tasks.map((t) => t.activityType).filter(Boolean) as string[])].sort(), [tasks]);

  /**
   * Real tasks + synthetic rows for leads in Site Visit / Office Visit /
   * Booked status. A real task wins over its synthetic counterpart when
   * both target the same lead with the same activity bucket, so we never
   * show the lead twice. Older duplicates created by previous status-
   * toggles are also collapsed — only the newest row per (lead, bucket)
   * survives.
   */
  const combinedTasks = useMemo<Task[]>(() => {
    const bucketFor = (activityType?: string): 'site' | 'office' | 'booked' | 'other' => {
      const at = (activityType || '').toLowerCase();
      if (at.includes('site')) return 'site';
      if (at.includes('office')) return 'office';
      if (at.includes('book')) return 'booked';
      return 'other';
    };

    // Collapse duplicate real tasks for the same lead + bucket — keep the
    // most recently created one. Tasks without a linked lead, or in the
    // "other" bucket, are always passed through untouched (these are
    // hand-created and shouldn't be dedup'd by status alone).
    const byKey = new Map<string, Task>();
    const passthrough: Task[] = [];
    for (const t of tasks) {
      const bucket = bucketFor(t.activityType);
      if (!t.relatedLeadId || bucket === 'other') {
        passthrough.push(t);
        continue;
      }
      const key = `${t.relatedLeadId}:${bucket}`;
      const prev = byKey.get(key);
      const prevTs = prev?.createdAt?.toMillis?.() ?? 0;
      const curTs = t.createdAt?.toMillis?.() ?? 0;
      if (!prev || curTs >= prevTs) byKey.set(key, t);
    }
    const dedupedReal: Task[] = [...passthrough, ...byKey.values()];
    const realKeys = new Set(byKey.keys());

    const synthesized = leads
      .map(leadToSyntheticTask)
      .filter((t): t is SyntheticTask => t !== null);

    const dedupedSynthetic = synthesized.filter((s) => {
      const bucket = bucketFor(s.activityType);
      return !realKeys.has(`${s.__sourceLeadId}:${bucket}`);
    });

    return [...dedupedReal, ...dedupedSynthetic];
  }, [tasks, leads]);

  const tabFiltered = useMemo(() => {
    if (activeTab === 'Site Visit') return combinedTasks.filter(isSiteVisitTask);
    // Tasks tab shows all work items (including site visits from bookings).
    return combinedTasks;
  }, [combinedTasks, activeTab]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const now = new Date();
    return tabFiltered
      .filter((t) => !filterProject || t.relatedPropertyId === filterProject)
      .filter((t) => !filterActivityType || t.activityType === filterActivityType)
      .filter((t) => !filterAssignedTo || t.assigneeName === filterAssignedTo)
      .filter((t) => !filterAssignedBy || t.assignedBy === filterAssignedBy)
      .filter((t) => {
        if (!filterStatus) return true;
        if (filterStatus === 'Done') return t.status === 'Done' || !!t.completedAt;
        if (filterStatus === 'Overdue') return !t.completedAt && t.status !== 'Done' && !!t.dueDate && t.dueDate.toDate() < now;
        return t.status === filterStatus;
      })
      .filter((t) => !filterPreSalesAgent || t.siteVisitBy === filterPreSalesAgent || t.preSalesAgent === filterPreSalesAgent)
      .filter((t) => {
        if (!filterDateRange || !t.createdAt) return true;
        const d = t.createdAt.toDate();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        if (filterDateRange === 'Today') return d >= startOfDay;
        if (filterDateRange === 'This Week') { const s = new Date(startOfDay); s.setDate(s.getDate() - s.getDay()); return d >= s; }
        if (filterDateRange === 'This Month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        if (filterDateRange === 'Current Month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        if (filterDateRange === 'This Quarter') { const q2 = Math.floor(now.getMonth() / 3); return Math.floor(d.getMonth() / 3) === q2 && d.getFullYear() === now.getFullYear(); }
        if (filterDateRange === 'This Year') return d.getFullYear() === now.getFullYear();
        if (filterDateRange === 'Custom Range') {
          if (!customDateFrom && !customDateTo) return true;
          const from = customDateFrom ? new Date(`${customDateFrom}T00:00:00`) : null;
          const to = customDateTo ? new Date(`${customDateTo}T23:59:59.999`) : null;
          if (from && Number.isNaN(from.getTime())) return true;
          if (to && Number.isNaN(to.getTime())) return true;
          if (from && to && from > to) return d >= to && d <= from;
          if (from && d < from) return false;
          if (to && d > to) return false;
          return true;
        }
        return true;
      })
      .filter((t) => {
        if (!q) return true;
        const lead = (t.relatedLeadId && t.relatedLeadId !== '') ? leadById.get(t.relatedLeadId) : null;
        return [
          t.title, t.description ?? '', t.phoneNumber ?? '',
          t.source ?? '', t.assigneeName ?? '', t.assignedBy ?? '',
          t.stage ?? '', t.activityType ?? '',
          lead?.name ?? '', lead?.primaryNo ?? '',
        ].some((v) => v.toLowerCase().includes(q));
      });
  }, [tabFiltered, filterProject, filterActivityType, filterAssignedTo, filterAssignedBy, filterStatus, filterPreSalesAgent, filterDateRange, customDateFrom, customDateTo, searchTerm, leadById]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const startIndex = (currentPage - 1) * rowsPerPage;
  const current = filtered.slice(startIndex, startIndex + rowsPerPage);

  const clearFilters = () => {
    setFilterProject(''); setFilterActivityType(''); setFilterDateRange('');
    setCustomDateFrom(''); setCustomDateTo('');
    setFilterPreSalesAgent(''); setFilterAssignedTo(''); setFilterStatus('');
    setFilterAssignedBy(''); setSearchTerm(''); setCurrentPage(1);
  };

  const openAdd = () => { setEditingId(null); setForm({ ...EMPTY_FORM }); setShowModal(true); };

  const openEdit = (t: Task) => {
    setEditingId(t.id);
    setForm({
      title: t.title,
      description: t.description ?? '',
      phoneNumber: t.phoneNumber ?? '',
      source: t.source ?? '',
      activityType: t.activityType ?? 'CALL',
      status: (t.status as TaskStatus) || 'Todo',
      priority: t.priority,
      assigneeName: t.assigneeName ?? '',
      assignedBy: t.assignedBy ?? 'Admin',
      relatedLeadId: t.relatedLeadId ?? '',
      relatedPropertyId: t.relatedPropertyId ?? '',
      dueDate: t.dueDate ? t.dueDate.toDate().toISOString().slice(0, 16) : '',
      stage: t.stage ?? '',
      remark: t.remark ?? '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const existing = editingId ? tasks.find((t) => t.id === editingId) : null;
      const isDone = form.status === 'Done';
      const wasCompleted = existing?.status === 'Done';
      const payload: Partial<Omit<Task, 'id'>> = {
        title: form.title,
        description: form.description || undefined,
        phoneNumber: form.phoneNumber || undefined,
        source: form.source || undefined,
        activityType: form.activityType || undefined,
        status: form.status,
        priority: form.priority,
        assignedBy: form.assignedBy,
        assigneeName: form.assigneeName || undefined,
        relatedLeadId: form.relatedLeadId || undefined,
        relatedPropertyId: form.relatedPropertyId || undefined,
        stage: form.stage || undefined,
        remark: form.remark || undefined,
        dueDate: form.dueDate ? Timestamp.fromDate(new Date(form.dueDate)) : null,
        completedAt: isDone && !wasCompleted ? (serverTimestamp() as unknown as Timestamp) : (isDone ? (existing?.completedAt ?? null) : null),
      };
      if (editingId) {
        await updateTask(editingId, payload);
        await writeActivityLogSafe({
          logsType: 'Lead Stage Changed',
          details: `Task updated: ${form.title}`,
          executive: resolveExecutive(user, form.assigneeName || form.assignedBy),
          project: form.relatedPropertyId || '',
          source: form.source || '',
          entityType: 'Lead',
          stage: String(form.status),
        });
      } else {
        await createTask(payload as Omit<Task, 'id' | 'createdAt' | 'completedAt'>);
        await writeActivityLogSafe({
          logsType: 'Lead Stage Changed',
          details: `Task created: ${form.title}`,
          executive: resolveExecutive(user, form.assigneeName || form.assignedBy),
          project: form.relatedPropertyId || '',
          source: form.source || '',
          entityType: 'Lead',
          stage: String(form.status),
        });
      }
      await load();
      setShowModal(false);
      toast.success(editingId ? 'Task updated' : 'Task created');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const task = tasks.find((t) => t.id === id);
      await deleteTask(id);
      if (task) {
        await writeActivityLogSafe({
          logsType: 'Lead Stage Changed',
          details: `Task deleted: ${task.title}`,
          executive: resolveExecutive(user, task.assigneeName),
          project: task.relatedPropertyId || '',
          source: task.source || '',
          entityType: 'Lead',
          stage: 'Deleted',
        });
      }
      setDeleteId(null);
      await load();
      toast.success('Task deleted');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete task');
    }
  };

  return (
    <div>
      {/* Page tabs */}
      <div className="flex border-b border-gray-200 bg-white mb-4 rounded-t-lg">
        {(['Tasks', 'Site Visit', 'Calendar'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => { if (tab !== 'Calendar') { setActiveTab(tab); setCurrentPage(1); } else { window.location.href = '/calendar'; } }}
            className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Summary cards */}
      <TasksTopSummary tasks={tasks} />

      {/* Filter bar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Project</p>
            <select value={filterProject} onChange={(e) => setFilterProject(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Search & Select Project</option>
              {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Activity Type</p>
            <select value={filterActivityType} onChange={(e) => setFilterActivityType(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select Activity Types</option>
              {activityTypeOptions.map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Date Range</p>
            <select
              value={filterDateRange}
              onChange={(e) => {
                const next = e.target.value;
                setFilterDateRange(next);
                if (next !== 'Custom Range') {
                  setCustomDateFrom('');
                  setCustomDateTo('');
                }
              }}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Time</option>
              {['Today', 'This Week', 'Current Month', 'This Quarter', 'This Year', 'Custom Range'].map((v) => <option key={v}>{v}</option>)}
            </select>
            {filterDateRange === 'Custom Range' && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={customDateFrom}
                  onChange={(e) => setCustomDateFrom(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-2 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label="Custom date from"
                />
                <input
                  type="date"
                  value={customDateTo}
                  onChange={(e) => setCustomDateTo(e.target.value)}
                  className="w-full border border-gray-300 rounded-md px-2 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  aria-label="Custom date to"
                />
              </div>
            )}
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Pre Sales Agent</p>
            <select value={filterPreSalesAgent} onChange={(e) => setFilterPreSalesAgent(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select Employee / Channel Partner</option>
              {preSalesAgentOptions.map((v) => <option key={v} value={v}>{nameByEmail.get(v) ?? v}</option>)}
            </select>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Assigned To</p>
            <select value={filterAssignedTo} onChange={(e) => setFilterAssignedTo(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select Employee / Channel Partner</option>
              {assignedToOptions.map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Status</p>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select Status</option>
              {['Todo', 'In Progress', 'Done', 'Overdue', 'Cancelled'].map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Assigned By</p>
            <select value={filterAssignedBy} onChange={(e) => setFilterAssignedBy(e.target.value)} className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
              <option value="">Select Admin / Manager</option>
              {assignedByOptions.map((v) => <option key={v}>{v}</option>)}
            </select>
          </div>
          <div className="lg:col-span-5 flex items-end justify-end gap-2">
            <div className="relative flex-1 max-w-xs">
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                className="w-full border border-gray-300 rounded-md pl-3 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {searchTerm && (
                <button onClick={() => setSearchTerm('')} className="absolute right-2 top-2.5 text-gray-400 hover:text-gray-600">✕</button>
              )}
            </div>
            <button onClick={() => setCurrentPage(1)} className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">Search</button>
            <button onClick={clearFilters} className="px-4 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium hover:bg-gray-50">Clear</button>
            <button onClick={openAdd} className="px-4 py-2 rounded-md bg-slate-800 text-white text-sm font-medium hover:bg-slate-900">Add</button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100">
        {fetchError && (
          <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{fetchError}</div>
        )}

        {/* Pagination top + search */}
        <div className="p-3 border-b border-gray-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <button onClick={() => setCurrentPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1} className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50">Previous</button>
            {[...Array(Math.min(totalPages, 5))].map((_, i) => (
              <button key={i + 1} onClick={() => setCurrentPage(i + 1)} className={`px-3 py-1 rounded text-sm ${currentPage === i + 1 ? 'bg-blue-600 text-white' : 'border border-gray-300 hover:bg-gray-50'}`}>{i + 1}</button>
            ))}
            <button onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages} className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50">Next</button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <select value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1); }} className="border border-gray-300 rounded px-2 py-1 text-sm">
              {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1800px] border-collapse border border-gray-200 text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 bg-gray-50">
                <th className="p-3 border border-gray-200">
                  <input type="checkbox" onChange={(e) => setSelectedRows(e.target.checked ? filtered.map((t) => t.id) : [])} checked={selectedRows.length === filtered.length && filtered.length > 0} className="w-4 h-4 rounded border-gray-300" />
                </th>
                <th className="p-3 font-medium border border-gray-200">#</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">CREATED DATE</th>
                <th className="p-3 font-medium border border-gray-200">LEAD</th>
                <th className="p-3 font-medium border border-gray-200">MOBILE</th>
                <th className="p-3 font-medium border border-gray-200">TYPE</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">ASSIGNED BY</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">ASSIGNED TO</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">PRE SALES AGENT</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">SCHEDULE DATE</th>
                <th className="p-3 font-medium border border-gray-200">TITLE</th>
                <th className="p-3 font-medium border border-gray-200">REMARK</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">ACTIVITY TYPE</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">AREA</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">AMOUNT</th>
                <th className="p-3 font-medium border border-gray-200">STAGE</th>
                <th className="p-3 font-medium border border-gray-200">STATUS</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">COMPLETED ON</th>
                <th className="p-3 font-medium border border-gray-200 whitespace-nowrap">COMPLETED BY</th>
                <th className="p-3 font-medium border border-gray-200">ACT</th>
              </tr>
            </thead>
            <tbody>
              {current.map((t, idx) => {
                // Prefer linked lead, fall back to task's own data
                const lead = (t.relatedLeadId && t.relatedLeadId !== '')
                  ? leadById.get(t.relatedLeadId) ?? null
                  : null;
                const displayName = lead?.name || t.title || '—';
                const displayPhone = t.phoneNumber || lead?.primaryNo || '—';
                const isLead = !!(t.phoneNumber || t.relatedLeadId || lead);
                const preSalesAgent = t.siteVisitBy || t.preSalesAgent;
                const isSynthetic = (t as Partial<SyntheticTask>).__synthetic === true;
                return (
                  <tr key={t.id} className="hover:bg-blue-50/40 transition-colors border-b border-gray-100">
                    <td className="p-3 border border-gray-200">
                      <input type="checkbox" checked={selectedRows.includes(t.id)} onChange={() => setSelectedRows((prev) => prev.includes(t.id) ? prev.filter((r) => r !== t.id) : [...prev, t.id])} className="w-4 h-4 rounded border-gray-300" />
                    </td>
                    <td className="p-3 text-gray-500 border border-gray-200">{startIndex + idx + 1}</td>
                    <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{formatDate(t.createdAt)}</td>
                    <td className="p-3 border border-gray-200 max-w-[180px]">
                      <div className="flex items-center gap-1.5">
                        {isSynthetic ? (
                          <a
                            href={`/leads/${t.relatedLeadId}`}
                            className="text-blue-600 underline hover:text-blue-800 truncate"
                            title={`Open ${displayName}`}
                          >
                            {displayName}
                          </a>
                        ) : (
                          <span
                            className="text-blue-600 underline cursor-pointer hover:text-blue-800 truncate"
                            onClick={() => setSelectedTask(t)}
                            title={displayName}
                          >
                            {displayName}
                          </span>
                        )}
                        {isLead && (
                          <span className="px-1.5 py-0.5 bg-blue-600 text-white text-[10px] rounded font-medium shrink-0">LEAD</span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{displayPhone}</td>
                    <td className="p-3 border border-gray-200">
                      {isLead && <span className="px-1.5 py-0.5 bg-blue-600 text-white text-[10px] rounded font-medium">LEAD</span>}
                    </td>
                    <td className="p-3 text-gray-700 border border-gray-200">{t.assignedBy || '—'}</td>
                    <td className="p-3 border border-gray-200">
                      <span className="text-blue-600">{displayAssignee(t)}</span>
                    </td>
                    <td className="p-3 border border-gray-200">
                      <span className="text-blue-600">{displayPreSalesAgent(t)}</span>
                    </td>
                    <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{formatDate(t.dueDate)}</td>
                    <td className="p-3 text-gray-700 border border-gray-200 max-w-[200px] truncate" title={t.description || t.title}>
                      {t.description || t.title || '—'}
                    </td>
                    <td className="p-3 text-gray-700 border border-gray-200 max-w-[200px] truncate" title={t.remarks?.length ? t.remarks[t.remarks.length - 1].text : (t.remark ?? '')}>
                      {t.remarks?.length ? t.remarks[t.remarks.length - 1].text : (t.remark || '—')}
                    </td>
                    <td className="p-3 border border-gray-200">
                      <span className="px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded font-medium">
                        {t.activityType || t.source || '—'}
                      </span>
                    </td>
                    <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">
                      {t.plotArea?.trim() ? (
                        <span className="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-medium">
                          {t.plotArea}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">
                      {t.plotPrice?.trim() ? (
                        <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          {formatAmount(t.plotPrice)}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="p-3 text-gray-700 border border-gray-200">
                      <div className="flex items-center gap-1.5">
                        <span>{t.stage || '—'}</span>
                        {isSynthetic && (
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-violet-50 text-violet-700 border border-violet-200"
                            title="Auto-generated from lead status — manage in the Leads tab"
                          >
                            From lead
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 border border-gray-200"><StatusBadge task={t} /></td>
                    <td className="p-3 text-gray-700 whitespace-nowrap border border-gray-200">{formatDate(t.completedAt)}</td>
                    <td className="p-3 text-gray-700 border border-gray-200">{t.completedBy ? (nameByEmail.get(t.completedBy) ?? t.completedBy) : '—'}</td>
                    <td className="p-3 border border-gray-200">
                      <div className="flex items-center gap-1">
                        {isSynthetic ? (
                          <a
                            href={`/leads/${t.relatedLeadId}`}
                            className="px-2 py-1 rounded text-[11px] font-medium bg-blue-50 text-blue-700 hover:bg-blue-100"
                            title="Open lead — manage status from the Leads tab"
                          >
                            Open lead
                          </a>
                        ) : (
                          <>
                            <button onClick={() => openEdit(t)} className="p-1 hover:bg-gray-100 rounded" title="Edit">
                              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                            </button>
                            <button onClick={() => setDeleteId(t.id)} className="p-1 hover:bg-red-50 rounded" title="Delete">
                              <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {current.length === 0 && Array.from({ length: EMPTY_ROWS }).map((_, r) => (
                <tr key={r} className="h-10">
                  {Array.from({ length: COL_COUNT }).map((__, c) => (
                    <td key={c} className="border border-gray-200 px-3 py-2">&nbsp;</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-3 border-t border-gray-200 flex items-center justify-between text-sm text-gray-500">
          <span>Showing {startIndex + 1}–{Math.min(startIndex + rowsPerPage, filtered.length)} of {filtered.length}</span>
          <div className="flex items-center gap-2">
            <button onClick={() => setCurrentPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1} className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50">Previous</button>
            {[...Array(Math.min(totalPages, 5))].map((_, i) => (
              <button key={i + 1} onClick={() => setCurrentPage(i + 1)} className={`px-3 py-1 rounded ${currentPage === i + 1 ? 'bg-blue-600 text-white' : 'border border-gray-300 hover:bg-gray-50'}`}>{i + 1}</button>
            ))}
            <button onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages} className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50">Next</button>
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{editingId ? 'Edit Task' : 'Add Task'}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Title *</label>
                <input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Task title" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Activity Type</label>
                  <select value={form.activityType} onChange={(e) => setForm((f) => ({ ...f, activityType: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {['CALL', 'MEETING', 'SITE VISIT', 'OTHER'].map((v) => <option key={v}>{v}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as TaskStatus }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {['Todo', 'In Progress', 'Done', 'Cancelled'].map((v) => <option key={v}>{v}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Assigned To</label>
                  <select value={form.assigneeName} onChange={(e) => setForm((f) => ({ ...f, assigneeName: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">Select Employee / Channel Partner</option>
                    {employees.map((e) => <option key={e.id} value={e.name}>{e.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Related Lead</label>
                  <select value={form.relatedLeadId} onChange={(e) => setForm((f) => ({ ...f, relatedLeadId: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    <option value="">Select lead</option>
                    {leads.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.primaryNo})</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Schedule Date</label>
                <input type="datetime-local" value={form.dueDate} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Remark</label>
                <textarea value={form.remark} onChange={(e) => setForm((f) => ({ ...f, remark: e.target.value }))} rows={2} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Remark..." />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleSave} disabled={saving || !form.title.trim()} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Saving…' : editingId ? 'Update' : 'Add Task'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Delete Task?</h3>
            <p className="text-sm text-gray-500 mb-6">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleDelete(deleteId)} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Task Detail Sheet */}
      <TaskDetailSheet
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onTaskUpdated={handleTaskUpdated}
        nameByEmail={nameByEmail}
        propertyById={propertyById}
        employees={employees}
      />
    </div>
  );
};

export default TasksTable;
