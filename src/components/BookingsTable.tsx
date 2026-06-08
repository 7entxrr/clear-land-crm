'use client';

import React, { useEffect, useMemo, useState } from 'react';
import BookingsFilterBar, { type BookingsDateRange } from '@/components/BookingsFilterBar';
import {
  getBookings,
  createBooking,
  updateBooking,
  deleteBooking,
  ensureBookingForLead,
  ensureSiteVisitTaskForBooking,
  formatBookingStatus,
  isSiteVisitBookingStatus,
  type Booking,
  type BookingStatus,
} from '@/lib/firestore/bookings';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import { getProperties, type Property } from '@/lib/firestore/properties';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { getChannelPartners, type ChannelPartner } from '@/lib/firestore/channelPartners';
import { isLeadBooked } from '@/lib/analytics/firestore-utils';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';
import { Timestamp } from 'firebase/firestore';
import { toast } from 'sonner';

const EMPTY_FORM = {
  clientName: '',
  clientPhone: '',
  propertyId: '',
  propertyTitle: '',
  agentName: '',
  status: 'Book Site Visit' as BookingStatus,
  bookingDate: '',
  visitDate: '',
  bookingAmount: 0,
  amount: 0,
  notes: '',
};

function parseAmountValue(value: string | undefined): number {
  if (!value) return 0;
  const cleaned = value.replace(/[^0-9.]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

/** Indian-grouped digits (e.g. 1,00,000). Empty string for zero/empty. */
function formatIndianNumber(value: number | string | undefined | null): string {
  if (value === '' || value === null || value === undefined) return '';
  const num = typeof value === 'number' ? value : parseAmountValue(value);
  if (!Number.isFinite(num) || num === 0) return '';
  return num.toLocaleString('en-IN');
}

/** Booking amount on record, else from the linked lead task's plot price. */
function resolveBookingAmount(
  booking: Booking | undefined,
  leadTask: Task | undefined,
  formBookingAmount = 0,
): number {
  if (formBookingAmount > 0) return formBookingAmount;
  if (booking?.bookingAmount && booking.bookingAmount > 0) return booking.bookingAmount;
  return parseAmountValue(leadTask?.plotPrice);
}

const BookingsTable = () => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [channelPartners, setChannelPartners] = useState<ChannelPartner[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Pending filter values (driven by the filter bar).
  const [filterDateRange, setFilterDateRange] = useState<BookingsDateRange>('');
  const [filterCustomFrom, setFilterCustomFrom] = useState('');
  const [filterCustomTo, setFilterCustomTo] = useState('');
  const [filterPreSalesAgent, setFilterPreSalesAgent] = useState('');
  const [filterSalesAgent, setFilterSalesAgent] = useState('');
  const [filterProject, setFilterProject] = useState('');
  const [filterSource, setFilterSource] = useState('');
  const [filterChannelPartner, setFilterChannelPartner] = useState('');

  // Applied filters — only updated when the user clicks "Apply".
  const [appliedFilters, setAppliedFilters] = useState<{
    dateRange: BookingsDateRange;
    customFrom: string;
    customTo: string;
    preSalesAgent: string;
    salesAgent: string;
    project: string;
    source: string;
    channelPartner: string;
  }>({
    dateRange: '',
    customFrom: '',
    customTo: '',
    preSalesAgent: '',
    salesAgent: '',
    project: '',
    source: '',
    channelPartner: '',
  });

  const load = async () => {
    try {
      const [currentBookings, leadRows, props, taskRows, empRows, cpRows] = await Promise.all([
        getBookings(),
        getLeads().catch(() => [] as Lead[]),
        getProperties().catch(() => [] as Property[]),
        getTasks().catch(() => [] as Task[]),
        getEmployees().catch(() => [] as Employee[]),
        getChannelPartners().catch(() => [] as ChannelPartner[]),
      ]);
      setProperties(props);
      setTasks(taskRows);
      setEmployees(empRows);
      setChannelPartners(cpRows);
      setLeads(leadRows);

      // Backfill: any lead that has been flagged Booked but has no booking row yet
      // gets a placeholder booking created so the two tabs stay in sync. We pass
      // the loaded properties so the helper can resolve propertyId by title.
      const existingLeadIds = new Set(
        currentBookings.map((b) => b.leadId).filter((v): v is string => Boolean(v)),
      );
      const orphanBookedLeads = leadRows.filter(
        (l) => isLeadBooked(l) && !existingLeadIds.has(l.id),
      );

      let rows = currentBookings;
      if (orphanBookedLeads.length > 0) {
        await Promise.all(
          orphanBookedLeads.map((l) =>
            ensureBookingForLead(
              {
                id: l.id,
                name: l.name,
                primaryNo: l.primaryNo,
                project: l.project,
                propertyId: l.propertyId,
                propertyTitle: l.propertyTitle,
                assignedTo: l.assignedTo,
                assignedEmail: l.assignedEmail,
                salesAgent: l.salesAgent,
                source: l.source,
              },
              props.map((p) => ({ id: p.id, title: p.title })),
            ).catch(() => null),
          ),
        );
        rows = await getBookings();
      }

      // Backfill site-visit tasks for any booking already in "Book Site Visit" status.
      const assignedBy = user?.displayName || user?.email || 'Admin';
      const siteVisitBookings = rows.filter((b) => isSiteVisitBookingStatus(b.status));
      if (siteVisitBookings.length > 0) {
        await Promise.all(
          siteVisitBookings.map((b) =>
            ensureSiteVisitTaskForBooking(b, assignedBy).catch(() => null),
          ),
        );
      }

      setBookings(rows);
      setFetchError('');
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Failed to load bookings');
    }
  };

  useEffect(() => { load(); }, []);

  const propertyOptions = useMemo(
    () =>
      properties
        .map((p) => ({ id: p.id, title: p.title }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [properties],
  );
  const propertyTitles = useMemo(() => propertyOptions.map((p) => p.title), [propertyOptions]);
  const propertyByTitle = useMemo(
    () => new Map(propertyOptions.map((p) => [p.title, p.id])),
    [propertyOptions],
  );

  /**
   * Names of employees + channel partners that can populate the agent
   * dropdowns. We seed the list with names already seen on existing
   * bookings/leads so legacy values are still selectable.
   */
  const agentNameOptions = useMemo(() => {
    const names = new Set<string>();
    employees.forEach((e) => e.name && names.add(e.name));
    channelPartners.forEach((cp) => cp.name && names.add(cp.name));
    bookings.forEach((b) => b.agentName && names.add(b.agentName));
    leads.forEach((l) => {
      if (l.salesAgent) names.add(l.salesAgent);
      if (l.assignedTo) names.add(l.assignedTo);
      if (l.preSalesAgent) names.add(l.preSalesAgent);
    });
    return [...names].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [employees, channelPartners, bookings, leads]);

  const preSalesAgentOptions = useMemo(() => {
    const names = new Set<string>();
    leads.forEach((l) => l.preSalesAgent && names.add(l.preSalesAgent));
    // Also include all employees so an admin can pick someone who hasn't
    // yet been assigned to a lead.
    employees.forEach((e) => e.name && names.add(e.name));
    return [...names].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [leads, employees]);

  const channelPartnerOptions = useMemo(() => {
    const names = new Set<string>();
    channelPartners.forEach((cp) => cp.name && names.add(cp.name));
    leads.forEach((l) => l.channelPartner && names.add(l.channelPartner));
    bookings.forEach((b) => {
      if ((b.source || '').toLowerCase() === 'channel partner' && b.agentName) {
        names.add(b.agentName);
      }
    });
    return [...names].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [channelPartners, leads, bookings]);

  const sourceOptions = useMemo(() => {
    const set = new Set<string>();
    bookings.forEach((b) => b.source && set.add(b.source));
    leads.forEach((l) => l.source && set.add(l.source));
    return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [bookings, leads]);

  /** Quick lookup so we can pull source/channelPartner from the linked lead. */
  const leadById = useMemo(() => new Map(leads.map((l) => [l.id, l])), [leads]);

  /**
   * Resolve the active date-range filter into concrete `[from, to]` dates
   * for filtering. Returns `null` when nothing is selected (= all time).
   */
  const dateBounds = useMemo<{ from: Date | null; to: Date | null }>(() => {
    const range = appliedFilters.dateRange;
    if (!range) return { from: null, to: null };
    const now = new Date();
    const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
    const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
    switch (range) {
      case 'Today':
        return { from: startOfDay(now), to: endOfDay(now) };
      case 'This Week': {
        const day = now.getDay();
        const monOffset = day === 0 ? 6 : day - 1;
        const from = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - monOffset));
        return { from, to: endOfDay(now) };
      }
      case 'This Month':
        return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: endOfDay(now) };
      case 'This Quarter': {
        const q = Math.floor(now.getMonth() / 3);
        return { from: new Date(now.getFullYear(), q * 3, 1), to: endOfDay(now) };
      }
      case 'This Year':
        return { from: new Date(now.getFullYear(), 0, 1), to: endOfDay(now) };
      case 'Custom': {
        const from = appliedFilters.customFrom
          ? new Date(`${appliedFilters.customFrom}T00:00:00`)
          : null;
        const to = appliedFilters.customTo
          ? new Date(`${appliedFilters.customTo}T23:59:59.999`)
          : null;
        return { from, to };
      }
      default:
        return { from: null, to: null };
    }
  }, [appliedFilters]);

  const getStatusColor = (status: string) => {
    const map: Record<string, string> = {
      Cancelled: 'bg-red-100 text-red-700',
      Completed: 'bg-blue-100 text-blue-700',
      'Book Site Visit': 'bg-purple-100 text-purple-700',
    };
    return map[status] ?? 'bg-gray-100 text-gray-700';
  };

  const formatDate = (ts: Booking['bookingDate']) => {
    if (!ts) return '—';
    return ts.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const projectQ = appliedFilters.project.trim().toLowerCase();
    const sourceQ = appliedFilters.source.trim().toLowerCase();
    const cpQ = appliedFilters.channelPartner.trim().toLowerCase();
    const salesAgentQ = appliedFilters.salesAgent.trim().toLowerCase();
    const preSalesAgentQ = appliedFilters.preSalesAgent.trim().toLowerCase();

    const within = (b: Booking) => {
      if (!dateBounds.from && !dateBounds.to) return true;
      const ref =
        b.bookingDate?.toDate?.() ??
        b.visitDate?.toDate?.() ??
        b.createdAt?.toDate?.() ??
        null;
      if (!ref) return false;
      if (dateBounds.from && ref < dateBounds.from) return false;
      if (dateBounds.to && ref > dateBounds.to) return false;
      return true;
    };

    return bookings
      // Completed bookings are managed under Accounts → Sales.
      .filter((b) => b.status !== 'Completed')
      .filter((b) => {
        if (!q) return true;
        return [b.clientName, b.clientPhone, b.propertyTitle, b.agentName ?? '', b.status].some((v) =>
          v.toLowerCase().includes(q),
        );
      })
      .filter(within)
      .filter((b) => {
        if (!salesAgentQ) return true;
        return (b.agentName || '').toLowerCase() === salesAgentQ;
      })
      .filter((b) => {
        if (!preSalesAgentQ) return true;
        const lead = b.leadId ? leadById.get(b.leadId) : undefined;
        const preSales = (lead?.preSalesAgent || '').toLowerCase();
        return preSales === preSalesAgentQ;
      })
      .filter((b) => {
        if (!projectQ) return true;
        return (b.propertyTitle || '').toLowerCase().includes(projectQ);
      })
      .filter((b) => {
        if (!sourceQ) return true;
        const lead = b.leadId ? leadById.get(b.leadId) : undefined;
        const src = (b.source || lead?.source || '').toLowerCase();
        return src === sourceQ || src.includes(sourceQ);
      })
      .filter((b) => {
        if (!cpQ) return true;
        const lead = b.leadId ? leadById.get(b.leadId) : undefined;
        const cpFromLead = (lead?.channelPartner || '').toLowerCase();
        const cpFromBooking =
          (b.source || lead?.source || '').toLowerCase() === 'channel partner'
            ? (b.agentName || '').toLowerCase()
            : '';
        return cpFromLead === cpQ || cpFromBooking === cpQ;
      });
  }, [
    bookings,
    searchTerm,
    appliedFilters,
    dateBounds,
    leadById,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const startIndex = (currentPage - 1) * rowsPerPage;
  const current = filtered.slice(startIndex, startIndex + rowsPerPage);

  /** Most recent task with plotArea/plotPrice set, keyed by lead id. */
  const taskByLeadId = useMemo(() => {
    const map = new Map<string, Task>();
    const sorted = [...tasks].sort((a, b) => {
      const at = a.createdAt?.toMillis?.() ?? 0;
      const bt = b.createdAt?.toMillis?.() ?? 0;
      return bt - at;
    });
    for (const t of sorted) {
      const leadId = t.relatedLeadId;
      if (!leadId) continue;
      const hasArea = (t.plotArea ?? '').trim();
      const hasPrice = (t.plotPrice ?? '').trim();
      if (!hasArea && !hasPrice) continue;
      if (!map.has(leadId)) map.set(leadId, t);
    }
    return map;
  }, [tasks]);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setShowModal(true);
  };

  const handleFilterApply = () => {
    setAppliedFilters({
      dateRange: filterDateRange,
      customFrom: filterCustomFrom,
      customTo: filterCustomTo,
      preSalesAgent: filterPreSalesAgent,
      salesAgent: filterSalesAgent,
      project: filterProject,
      source: filterSource,
      channelPartner: filterChannelPartner,
    });
    setCurrentPage(1);
  };

  const handleFilterClear = () => {
    setFilterDateRange('');
    setFilterCustomFrom('');
    setFilterCustomTo('');
    setFilterPreSalesAgent('');
    setFilterSalesAgent('');
    setFilterProject('');
    setFilterSource('');
    setFilterChannelPartner('');
    setAppliedFilters({
      dateRange: '',
      customFrom: '',
      customTo: '',
      preSalesAgent: '',
      salesAgent: '',
      project: '',
      source: '',
      channelPartner: '',
    });
    setCurrentPage(1);
  };

  const openEdit = (b: Booking) => {
    const leadTask = b.leadId ? taskByLeadId.get(b.leadId) : undefined;
    setEditingId(b.id);
    setForm({
      clientName: b.clientName,
      clientPhone: b.clientPhone,
      propertyId: b.propertyId,
      propertyTitle: b.propertyTitle,
      agentName: b.agentName ?? '',
      status: b.status,
      bookingDate: b.bookingDate ? b.bookingDate.toDate().toISOString().slice(0, 10) : '',
      visitDate: b.visitDate ? b.visitDate.toDate().toISOString().slice(0, 10) : '',
      bookingAmount: resolveBookingAmount(b, leadTask),
      amount: b.amount,
      notes: b.notes ?? '',
    });
    setShowModal(true);
  };

  const writeBookingLog = async (
    form: typeof EMPTY_FORM,
    logsType: 'Property Transferred' | 'Property Stage Changed',
    details: string,
  ) => {
    await writeActivityLogSafe({
      logsType,
      details,
      executive: resolveExecutive(user, form.agentName),
      project: form.propertyTitle,
      source: form.clientName,
      stage: form.status,
      entityType: 'Property',
      remark: form.clientPhone,
    });
  };

  const handleSave = async () => {
    if (!form.clientName.trim() || !form.propertyTitle.trim()) return;
    const existing = editingId ? bookings.find((b) => b.id === editingId) : undefined;
    const leadTask = existing?.leadId ? taskByLeadId.get(existing.leadId) : undefined;
    const effectiveBookingAmount = resolveBookingAmount(existing, leadTask, form.bookingAmount);

    if (form.status === 'Completed' && (!form.amount || form.amount <= 0)) {
      toast.error('Enter the final amount before marking this booking as Completed.');
      return;
    }
    if (
      form.status === 'Completed' &&
      effectiveBookingAmount > 0 &&
      form.amount < effectiveBookingAmount
    ) {
      toast.error('Completed amount must be at least the booking amount.');
      return;
    }
    setSaving(true);
    const assignedBy = user?.displayName || user?.email || 'Admin';
    try {
      const { bookingDate, visitDate, ...rest } = form;
      const payload = {
        ...rest,
        bookingAmount: effectiveBookingAmount,
        bookingDate: bookingDate ? Timestamp.fromDate(new Date(bookingDate)) : null,
        visitDate: visitDate ? Timestamp.fromDate(new Date(visitDate)) : null,
      };
      let savedId = editingId ?? '';

      if (editingId) {
        await updateBooking(editingId, payload);
        savedId = editingId;
      } else {
        const ref = await createBooking(payload);
        savedId = ref.id;
      }

      if (isSiteVisitBookingStatus(form.status) && savedId) {
        try {
          const bookingForTask: Booking = {
            id: savedId,
            clientName: form.clientName,
            clientPhone: form.clientPhone,
            propertyId: form.propertyId,
            propertyTitle: form.propertyTitle,
            agentName: form.agentName,
            status: form.status,
            bookingDate: payload.bookingDate,
            visitDate: payload.visitDate,
            bookingAmount: effectiveBookingAmount,
            amount: form.amount,
            notes: form.notes,
            leadId: existing?.leadId,
            source: existing?.source,
            createdAt: existing?.createdAt ?? null,
          };
          const { created } = await ensureSiteVisitTaskForBooking(bookingForTask, assignedBy);
          if (created) {
            toast.success('Site visit task created. Check the Tasks page.');
          }
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Failed to create site visit task');
        }
      }

      try {
        await writeBookingLog(
          form,
          existing?.status !== form.status ? 'Property Stage Changed' : 'Property Transferred',
          existing?.status !== form.status
            ? `Booking status changed to ${formatBookingStatus(form.status)}: ${form.clientName} — ${form.propertyTitle}`
            : editingId
              ? `Booking updated: ${form.clientName} — ${form.propertyTitle}`
              : `Booking created: ${form.clientName} — ${form.propertyTitle}`,
        );
      } catch {
        /* activity log must not block booking/task save */
      }

      await load();
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const booking = bookings.find((b) => b.id === id);
    await deleteBooking(id);
    if (booking) {
      await writeActivityLogSafe({
        logsType: 'Property Stage Changed',
        details: `Booking cancelled: ${booking.clientName} — ${booking.propertyTitle}`,
        executive: resolveExecutive(user, booking.agentName),
        project: booking.propertyTitle,
        source: booking.clientName,
        stage: 'Cancelled',
        entityType: 'Property',
        remark: booking.clientPhone,
      });
    }
    setDeleteId(null);
    await load();
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) =>
    setSelectedRows(e.target.checked ? filtered.map((b) => b.id) : []);

  const toggleRow = (id: string) =>
    setSelectedRows((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));

  return (
    <div>
      <BookingsFilterBar
        dateRange={filterDateRange}
        onDateRangeChange={setFilterDateRange}
        customFrom={filterCustomFrom}
        onCustomFromChange={setFilterCustomFrom}
        customTo={filterCustomTo}
        onCustomToChange={setFilterCustomTo}
        preSalesAgent={filterPreSalesAgent}
        onPreSalesAgentChange={setFilterPreSalesAgent}
        preSalesAgentOptions={preSalesAgentOptions}
        salesAgent={filterSalesAgent}
        onSalesAgentChange={setFilterSalesAgent}
        salesAgentOptions={agentNameOptions}
        project={filterProject}
        onProjectChange={setFilterProject}
        projectOptions={propertyTitles}
        source={filterSource}
        onSourceChange={setFilterSource}
        sourceOptions={sourceOptions}
        channelPartner={filterChannelPartner}
        onChannelPartnerChange={setFilterChannelPartner}
        channelPartnerOptions={channelPartnerOptions}
        onApply={handleFilterApply}
        onClear={handleFilterClear}
      />

      <div className="bg-white rounded-lg shadow-sm border border-gray-100 mt-4">
        {fetchError && (
          <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {fetchError}
          </div>
        )}

        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center space-x-2">
              <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
              <div>
                <h2 className="text-lg font-semibold text-gray-800">Bookings</h2>
                <p className="text-xs text-gray-500">
                  {filtered.length} of {bookings.length} bookings
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search client, property, agent..."
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                  className="border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-72"
                />
                <svg className="w-5 h-5 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <button
                onClick={openAdd}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Booking
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-sm text-gray-500 border-b border-gray-200 bg-gray-50">
                <th className="p-3 font-medium">
                  <input type="checkbox" onChange={handleSelectAll} checked={selectedRows.length === filtered.length && filtered.length > 0} className="w-4 h-4 rounded border-gray-300" />
                </th>
                <th className="p-3 font-medium">#</th>
                <th className="p-3 font-medium">Client</th>
                <th className="p-3 font-medium">Phone</th>
                <th className="p-3 font-medium">Property</th>
                <th className="p-3 font-medium">Booking Date</th>
                <th className="p-3 font-medium">Visit Date</th>
                <th className="p-3 font-medium">Area</th>
                <th className="p-3 font-medium">Amount</th>
                <th className="p-3 font-medium">Status</th>
                <th className="p-3 font-medium">Agent</th>
                <th className="p-3 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {current.map((b, idx) => {
                const leadTask = b.leadId ? taskByLeadId.get(b.leadId) : undefined;
                const areaValue = leadTask?.plotArea?.trim() || '';
                const bookingAmt = resolveBookingAmount(b, leadTask);
                const bookingAmtFromTask =
                  bookingAmt > 0 &&
                  !(b.bookingAmount && b.bookingAmount > 0) &&
                  parseAmountValue(leadTask?.plotPrice) === bookingAmt;
                const completedAmt = b.amount && b.amount > 0 ? b.amount : 0;
                return (
                <tr key={b.id} className="border-b border-gray-100 text-sm hover:bg-blue-50/60 transition-colors">
                  <td className="p-3">
                    <input type="checkbox" checked={selectedRows.includes(b.id)} onChange={() => toggleRow(b.id)} className="w-4 h-4 rounded border-gray-300" />
                  </td>
                  <td className="p-3 text-gray-600">{startIndex + idx + 1}</td>
                  <td className="p-3 font-medium text-gray-900">{b.clientName}</td>
                  <td className="p-3 text-gray-700 font-mono text-xs">{b.clientPhone}</td>
                  <td className="p-3 text-gray-700">{b.propertyTitle}</td>
                  <td className="p-3 text-gray-700">{formatDate(b.bookingDate)}</td>
                  <td className="p-3 text-gray-700">{formatDate(b.visitDate)}</td>
                  <td className="p-3 text-gray-700">
                    {areaValue ? (
                      <span className="inline-block px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-xs font-medium">
                        {areaValue}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="p-3 font-medium text-gray-900">
                    {b.status === 'Completed' ? (
                      completedAmt > 0 ? (
                        <span>₹{completedAmt.toLocaleString('en-IN')}</span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )
                    ) : bookingAmt > 0 ? (
                      <>
                        <span>₹{bookingAmt.toLocaleString('en-IN')}</span>
                        {bookingAmtFromTask && (
                          <span className="ml-1 text-[10px] text-blue-600 align-middle" title="From linked task">
                            ·task
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(b.status)}`}>{formatBookingStatus(b.status)}</span>
                  </td>
                  <td className="p-3 text-gray-700">{b.agentName ?? '—'}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => openEdit(b)} className="p-1 hover:bg-gray-100 rounded" title="Edit">
                        <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      <button onClick={() => setDeleteId(b.id)} className="p-1 hover:bg-red-50 rounded" title="Delete">
                        <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
              {current.length === 0 && (
                <tr>
                  <td colSpan={12} className="p-8 text-center text-sm text-gray-400">
                    {bookings.length === 0 ? 'No bookings yet. Add your first booking to get started.' : 'No bookings match the search.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">Show</span>
            <select value={rowsPerPage} onChange={(e) => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1); }} className="border border-gray-300 rounded px-2 py-1 text-sm">
              {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <span className="text-sm text-gray-600">entries</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setCurrentPage(Math.max(1, currentPage - 1))} disabled={currentPage === 1} className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50">Previous</button>
            {[...Array(Math.min(totalPages, 5))].map((_, i) => (
              <button key={i + 1} onClick={() => setCurrentPage(i + 1)} className={`px-3 py-1 rounded text-sm ${currentPage === i + 1 ? 'bg-blue-600 text-white' : 'border border-gray-300 hover:bg-gray-50'}`}>{i + 1}</button>
            ))}
            <button onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))} disabled={currentPage === totalPages} className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50">Next</button>
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (() => {
        const editingBooking = editingId ? bookings.find((b) => b.id === editingId) : undefined;
        const modalLeadTask = editingBooking?.leadId
          ? taskByLeadId.get(editingBooking.leadId)
          : undefined;
        const modalBookingAmount = resolveBookingAmount(
          editingBooking,
          modalLeadTask,
          form.bookingAmount,
        );
        const bookingAmountFromTask =
          modalBookingAmount > 0 &&
          !(editingBooking?.bookingAmount && editingBooking.bookingAmount > 0) &&
          parseAmountValue(modalLeadTask?.plotPrice) === modalBookingAmount;

        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{editingId ? 'Edit Booking' : 'Add Booking'}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Client Name *</label>
                <input value={form.clientName} onChange={(e) => setForm((f) => ({ ...f, clientName: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Client name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
                <input value={form.clientPhone} onChange={(e) => setForm((f) => ({ ...f, clientPhone: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="+91-" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Property *</label>
                {propertyOptions.length > 0 ? (
                  <select
                    value={form.propertyTitle}
                    onChange={(e) => {
                      const title = e.target.value;
                      setForm((f) => ({
                        ...f,
                        propertyTitle: title,
                        propertyId: propertyByTitle.get(title) ?? '',
                      }));
                    }}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select property</option>
                    {propertyOptions.map((p) => (
                      <option key={p.id} value={p.title}>{p.title}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={form.propertyTitle}
                    onChange={(e) => setForm((f) => ({ ...f, propertyTitle: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="No properties found — add one in the Property page"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Agent Name</label>
                <input value={form.agentName} onChange={(e) => setForm((f) => ({ ...f, agentName: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Employee / Channel Partner" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as BookingStatus }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {(['Book Site Visit', 'Completed', 'Cancelled'] as BookingStatus[]).map((s) => (
                    <option key={s} value={s}>{formatBookingStatus(s)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Booking Date</label>
                <input type="date" value={form.bookingDate} onChange={(e) => setForm((f) => ({ ...f, bookingDate: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Visit Date</label>
                <input type="date" value={form.visitDate} onChange={(e) => setForm((f) => ({ ...f, visitDate: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Booking Amount (₹)</label>
                {modalBookingAmount > 0 ? (
                  <div className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-800 font-medium">
                    ₹{formatIndianNumber(modalBookingAmount)}
                    {bookingAmountFromTask && (
                      <span className="ml-1.5 text-[11px] font-normal text-blue-600">· from task</span>
                    )}
                  </div>
                ) : (
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatIndianNumber(form.bookingAmount)}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, bookingAmount: parseAmountValue(e.target.value) }))
                    }
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="e.g. 50,000"
                  />
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Completed Amount (₹){form.status === 'Completed' && <span className="text-red-500"> *</span>}
                </label>
                {(() => {
                  const completedRequired =
                    form.status === 'Completed' && (!form.amount || form.amount <= 0);
                  const belowBooking =
                    form.status === 'Completed' &&
                    modalBookingAmount > 0 &&
                    form.amount > 0 &&
                    form.amount < modalBookingAmount;
                  const hasError = completedRequired || belowBooking;
                  return (
                    <>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatIndianNumber(form.amount)}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, amount: parseAmountValue(e.target.value) }))
                        }
                        className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ${
                          hasError
                            ? 'border-red-300 focus:ring-red-500 bg-red-50'
                            : 'border-gray-300 focus:ring-blue-500'
                        }`}
                        placeholder={
                          form.status === 'Completed'
                            ? 'Enter final completed amount'
                            : 'e.g. 2,50,000'
                        }
                      />
                      {completedRequired && (
                        <p className="text-[11px] text-red-600 mt-1">
                          Final amount is required when marking the booking as Completed.
                        </p>
                      )}
                      {!completedRequired && belowBooking && (
                        <p className="text-[11px] text-red-600 mt-1">
                          Completed amount must be at least the booking amount
                          (₹{formatIndianNumber(modalBookingAmount)}).
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                <input value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Optional notes" />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button
                onClick={handleSave}
                disabled={
                  saving ||
                  !form.clientName.trim() ||
                  !form.propertyTitle.trim() ||
                  (form.status === 'Completed' && (!form.amount || form.amount <= 0)) ||
                  (form.status === 'Completed' &&
                    modalBookingAmount > 0 &&
                    form.amount < modalBookingAmount)
                }
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving…' : editingId ? 'Update' : 'Add Booking'}
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Delete Confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Delete Booking?</h3>
            <p className="text-sm text-gray-500 mb-6">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleDelete(deleteId)} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookingsTable;
