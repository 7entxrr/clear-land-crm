'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { getLeads, createLead, deleteLead, updateLead, type Lead, type LeadStage } from '@/lib/firestore/leads';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { toast } from 'sonner';

const LEAD_FORM_DEFAULT = {
  name: '',
  primaryNo: '',
  status: 'Open',
  leadStage: 'New' as LeadStage,
  stageReason: '',
  source: '',
  project: '',
  tags: [] as string[],
};

const CRMTable = () => {
  const { user } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [activeStage, setActiveStage] = useState<string>('All');
  const [activeStatus, setActiveStatus] = useState<'All' | 'Delay' | 'Untouched' | 'Booked' | 'Open'>('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({ ...LEAD_FORM_DEFAULT });
  const [addTag, setAddTag] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [assignLeadId, setAssignLeadId] = useState<string | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<string>('');
  const [assigning, setAssigning] = useState(false);
  const [statusDropdown, setStatusDropdown] = useState<{ id: string; top: number; left: number } | null>(null);

  const load = () =>
    getLeads()
      .then(setLeads)
      .catch((err) => setFetchError(err.message ?? 'Failed to load leads'));

  useEffect(() => { load(); }, []);

  // Preload employees so we can resolve assignedEmail → name in the table.
  useEffect(() => {
    let cancelled = false;
    getEmployees()
      .then((rows) => {
        if (!cancelled) setEmployees(rows);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const employeeNameByEmail = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of employees) {
      const email = (e.email || '').trim().toLowerCase();
      const name = (e.name || '').trim();
      if (email && name) map.set(email, name);
    }
    return map;
  }, [employees]);

  const resolveAgentName = (lead: Lead): string | null => {
    const name = (lead.assignedTo || '').trim();
    if (name && !name.includes('@')) return name;
    const email = (lead.assignedEmail || '').trim().toLowerCase()
      || (name.includes('@') ? name.toLowerCase() : '');
    if (!email) return null;
    const fromEmployee = employeeNameByEmail.get(email);
    if (fromEmployee) return fromEmployee;
    const local = email.split('@')[0] || '';
    if (!local) return null;
    return local
      .replace(/[._-]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  };

  useEffect(() => {
    const openAdd = () => setShowAddModal(true);
    window.addEventListener('crm:open-add', openAdd);
    return () => window.removeEventListener('crm:open-add', openAdd);
  }, []);

  useEffect(() => {
    if (!statusDropdown) return;
    const close = () => setStatusDropdown(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [statusDropdown]);

  const writeContactLog = async (
    lead: Partial<Lead>,
    logsType: string,
    details: string,
    remark = '',
  ) => {
    await writeActivityLogSafe({
      logsType,
      details,
      executive: resolveExecutive(user, lead.assignedTo),
      remark,
      project: lead.project || '',
      stage: lead.leadStage || lead.status || '',
      source: lead.source || '',
      entityType: 'Contact',
    });
  };

  const handleStatusChange = async (id: string, status: string) => {
    setStatusDropdown(null);
    const lead = leads.find((l) => l.id === id);
    await updateLead(id, { status });
    if (lead) {
      await writeContactLog(
        { ...lead, status },
        'Contact Stage Changed',
        `Contact status changed to ${status} for ${lead.name}`,
        lead.stageReason || '',
      );
    }
    await load();
  };

  const openStatusDropdown = (e: React.MouseEvent<HTMLButtonElement>, id: string) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setStatusDropdown(statusDropdown?.id === id ? null : { id, top: rect.bottom + window.scrollY, left: rect.left + window.scrollX });
  };

  const handleAddLead = async () => {
    if (!addForm.name.trim() || !addForm.primaryNo.trim()) return;
    setSaving(true);
    try {
      await createLead({ ...addForm, leadId: Date.now() });
      await writeContactLog(
        { ...addForm, assignedTo: 'System', leadStage: addForm.leadStage },
        'Contact Stage Changed',
        `New contact added: ${addForm.name}`,
        addForm.primaryNo,
      );
      await load();
      setShowAddModal(false);
      setAddForm({ ...LEAD_FORM_DEFAULT });
      toast.success('Lead added');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to add lead');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLead = async (id: string) => {
    try {
      const lead = leads.find((l) => l.id === id);
      await deleteLead(id);
      if (lead) {
        await writeContactLog(
          lead,
          'Contact Stage Changed',
          `Contact removed: ${lead.name}`,
          lead.stageReason || '',
        );
      }
      setDeleteId(null);
      await load();
      toast.success('Lead deleted');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete lead');
    }
  };

  const openAssign = (leadId: string) => {
    setAssignLeadId(leadId);
    setSelectedEmployee('');
    // Employees are preloaded on mount; re-fetch here only as a safety net.
    if (employees.length === 0) {
      getEmployees().then(setEmployees).catch(() => {});
    }
  };

  const handleAssign = async () => {
    if (!assignLeadId || !selectedEmployee) return;
    const emp = employees.find((e) => e.id === selectedEmployee);
    if (!emp) return;
    setAssigning(true);
    try {
      await updateLead(assignLeadId, {
        assignedTo: emp.name,
        assignedEmail: emp.email,
      });
      const lead = leads.find((l) => l.id === assignLeadId);
      if (lead) {
        await writeContactLog(
          { ...lead, assignedTo: emp.name },
          'Contact Transferred',
          `Contact assigned to ${emp.name}: ${lead.name}`,
          lead.stageReason || '',
        );
      }
      await load();
      setAssignLeadId(null);
    } finally {
      setAssigning(false);
    }
  };

  const addTagToForm = () => {
    const t = addTag.trim();
    if (t && !addForm.tags.includes(t)) setAddForm((f) => ({ ...f, tags: [...f.tags, t] }));
    setAddTag('');
  };

  const LEAD_STATUSES = [
    'Open', 'Called', 'Office Visit', 'Site Visit',
    'Not Interested', 'Booked', 'Untouched',
    'Delay - 1 day', 'Delay - 3 days', 'Delay - 1 week',
  ];

  const normalizeStatus = (status: string | undefined | null): string =>
    (status ?? '').trim();

  const getStatusColor = (status: string | undefined | null) => {
    const s = normalizeStatus(status);
    if (!s) return 'bg-gray-100 text-gray-700';
    if (s.includes('Delay')) return 'bg-red-100 text-red-700';
    if (s === 'Untouched') return 'bg-orange-100 text-orange-700';
    if (s === 'Open') return 'bg-green-100 text-green-700';
    if (s === 'Called') return 'bg-blue-100 text-blue-700';
    if (s === 'Office Visit') return 'bg-teal-100 text-teal-700';
    if (s === 'Site Visit') return 'bg-indigo-100 text-indigo-700';
    if (s === 'Not Interested') return 'bg-red-100 text-red-700';
    if (s === 'Booked') return 'bg-purple-100 text-purple-700';
    return 'bg-gray-100 text-gray-700';
  };

  const getStatusBucket = (
    status: string | undefined | null,
  ): 'Delay' | 'Untouched' | 'Booked' | 'Open' => {
    const s = normalizeStatus(status);
    if (!s) return 'Open';
    if (s.includes('Delay')) return 'Delay';
    if (s === 'Untouched') return 'Untouched';
    if (s === 'Booked') return 'Booked';
    return 'Open';
  };

  const getLeadStageColor = (stage: string) => {
    const colors: { [key: string]: string } = {
      'On Followup': 'bg-blue-100 text-blue-700',
      'Open': 'bg-green-100 text-green-700',
      'Ringing': 'bg-yellow-100 text-yellow-700',
      'New': 'bg-purple-100 text-purple-700',
      'Site Visit Done': 'bg-teal-100 text-teal-700',
      'Re-visit Scheduled': 'bg-pink-100 text-pink-700',
    };
    return colors[stage] || 'bg-gray-100 text-gray-700';
  };

  const stageTabs = useMemo(() => {
    const dataStages = Array.from(
      new Set(
        leads
          .map((l) => l.leadStage?.trim())
          .filter((s): s is string => Boolean(s) && s !== 'All'),
      ),
    );
    const ordered = ['New', 'Open', 'On Followup', 'Ringing', 'Site Visit Done', 'Re-visit Scheduled'];
    const rest = dataStages.filter((s) => !ordered.includes(s)).sort();
    return ['All', ...ordered.filter((s) => dataStages.includes(s)), ...rest];
  }, [leads]);

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = { All: leads.length };
    for (const l of leads) {
      const stage = l.leadStage?.trim();
      if (stage) counts[stage] = (counts[stage] ?? 0) + 1;
    }
    return counts;
  }, [leads]);

  const statusCounts = useMemo(() => {
    const counts: Record<'All' | 'Delay' | 'Untouched' | 'Booked' | 'Open', number> = {
      All: leads.length,
      Delay: 0,
      Untouched: 0,
      Booked: 0,
      Open: 0,
    };
    for (const l of leads) counts[getStatusBucket(l.status)] += 1;
    return counts;
  }, [leads]);

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedRows(leads.map((lead) => lead.id));
    } else {
      setSelectedRows([]);
    }
  };

  const handleSelectRow = (id: string) => {
    if (selectedRows.includes(id)) {
      setSelectedRows(selectedRows.filter((rowId) => rowId !== id));
    } else {
      setSelectedRows([...selectedRows, id]);
    }
  };

  const formatDate = (ts: Lead['createdAt']) => {
    if (!ts) return '—';
    return ts.toDate().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  };

  const filteredLeads = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return leads
      .filter((lead) => (activeStage === 'All' ? true : lead.leadStage === activeStage))
      .filter((lead) => (activeStatus === 'All' ? true : getStatusBucket(lead.status) === activeStatus))
      .filter((lead) => {
        if (!q) return true;
        return (
          (lead.name ?? '').toLowerCase().includes(q) ||
          String(lead.leadId ?? '').includes(q) ||
          (lead.primaryNo ?? '').includes(q) ||
          (lead.project ?? '').toLowerCase().includes(q) ||
          (lead.source ?? '').toLowerCase().includes(q)
        );
      });
  }, [activeStage, activeStatus, leads, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / rowsPerPage));
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = startIndex + rowsPerPage;
  const currentLeads = filteredLeads.slice(startIndex, endIndex);

  const clearFilters = () => {
    setActiveStage('All');
    setActiveStatus('All');
    setSearchTerm('');
    setCurrentPage(1);
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100">
      {fetchError && (
        <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {fetchError}
        </div>
      )}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center space-x-2">
            <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            <div>
              <h2 className="text-lg font-semibold text-gray-800">Leads</h2>
              <p className="text-xs text-gray-500">
                Showing <span className="font-medium text-gray-700">{currentLeads.length}</span> of{' '}
                <span className="font-medium text-gray-700">{filteredLeads.length}</span> (total {leads.length})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <input
                type="text"
                placeholder="Search lead, phone, project, source..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-80"
              />
              <svg className="w-5 h-5 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <button
              type="button"
              onClick={clearFilters}
              className="px-3 py-2 rounded-lg text-sm border border-gray-300 hover:bg-gray-50 text-gray-700"
            >
              Clear
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setAddForm({ ...LEAD_FORM_DEFAULT }); setShowAddModal(true); }}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add Lead
              </button>
            </div>
          </div>
        </div>

        {/* Categories */}
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {stageTabs.map((stage, index) => {
                const active = activeStage === stage;
                return (
                  <button
                    key={`stage-tab-${index}-${stage}`}
                    type="button"
                    onClick={() => {
                      setActiveStage(stage);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-full text-sm border whitespace-nowrap ${
                      active ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <span className="font-medium">{stage}</span>
                    <span className={`ml-2 text-xs ${active ? 'text-blue-100' : 'text-gray-500'}`}>
                      {stageCounts[stage] ?? 0}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-2">
              {(['All', 'Delay', 'Untouched', 'Booked', 'Open'] as const).map((s) => {
                const active = activeStatus === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setActiveStatus(s);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-full text-sm border ${
                      active ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <span className="font-medium">{s}</span>
                    <span className={`ml-2 text-xs ${active ? 'text-gray-200' : 'text-gray-500'}`}>
                      {statusCounts[s]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-red-500" /> Delay
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-orange-500" /> Untouched
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-purple-500" /> Booked
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-gray-500" /> Open
              </span>
            </div>
            <div className="text-xs text-gray-500">
              Tip: use tabs to quickly focus by stage.
            </div>
          </div>
        </div>
      </div>

      {filteredLeads.length === 0 && !fetchError ? (
        <EmptyState
          title="No leads found"
          description={searchTerm ? 'Try adjusting your search or filters.' : 'Add your first lead to get started.'}
          action={<Button onClick={() => setShowAddModal(true)}>Add lead</Button>}
        />
      ) : (
      <div className="overflow-x-auto max-h-[calc(100vh-320px)]">
        <table className="w-full min-w-[1200px]">
          <thead className="sticky top-0 z-10 bg-white shadow-sm">
            {/* Group header */}
            <tr className="text-left text-xs text-gray-500 border-b border-gray-200 bg-gray-50 sticky top-0 z-[1]">
              <th className="p-3 font-semibold" colSpan={2}>Select</th>
              <th className="p-3 font-semibold" colSpan={1}>Lead</th>
              <th className="p-3 font-semibold" colSpan={2}>Dates</th>
              <th className="p-3 font-semibold" colSpan={1}>Status</th>
              <th className="p-3 font-semibold" colSpan={2}>Contact</th>
              <th className="p-3 font-semibold" colSpan={1}>Stage</th>
              <th className="p-3 font-semibold" colSpan={1}>Source</th>
              <th className="p-3 font-semibold" colSpan={1}>Project</th>
              <th className="p-3 font-semibold" colSpan={1}>Tags</th>
              <th className="p-3 font-semibold" colSpan={1}>Action</th>
            </tr>
            {/* Column header */}
            <tr className="text-left text-sm text-gray-500 border-b border-gray-200 bg-white sticky top-8 z-[1]">
              <th className="p-3 font-medium">
                <input
                  type="checkbox"
                  checked={selectedRows.length === leads.length}
                  onChange={handleSelectAll}
                  className="w-4 h-4 rounded border-gray-300"
                />
              </th>
              <th className="p-3 font-medium">#</th>
              <th className="p-3 font-medium">Lead ID</th>
              <th className="p-3 font-medium">Created</th>
              <th className="p-3 font-medium">Assigned To</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Name</th>
              <th className="p-3 font-medium">Phone</th>
              <th className="p-3 font-medium">Lead Stage</th>
              <th className="p-3 font-medium">Source</th>
              <th className="p-3 font-medium">Project</th>
              <th className="p-3 font-medium">Tags</th>
              <th className="p-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {currentLeads.map((lead, index) => (
              <tr key={lead.id} className="border-b border-gray-100 text-sm hover:bg-blue-50/60 transition-colors">
                <td className="p-3">
                  <input
                    type="checkbox"
                    checked={selectedRows.includes(lead.id)}
                    onChange={() => handleSelectRow(lead.id)}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                </td>
                <td className="p-3 text-gray-600">{startIndex + index + 1}</td>
                <td className="p-3 font-medium text-gray-900">{lead.leadId}</td>
                <td className="p-3 text-gray-700 whitespace-nowrap">{formatDate(lead.createdAt)}</td>
                <td className="p-3 text-gray-700 whitespace-nowrap">
                  {(() => {
                    const displayName = resolveAgentName(lead);
                    if (!displayName) {
                      return (
                        <button
                          onClick={() => openAssign(lead.id)}
                          className="text-xs text-blue-500 hover:text-blue-700 italic flex items-center gap-1"
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                          </svg>
                          Assign
                        </button>
                      );
                    }
                    return (
                      <div className="flex flex-col gap-0.5 min-w-[160px]">
                        <span className="text-xs font-semibold text-gray-900">{displayName}</span>
                        {lead.assignedEmail && (
                          <a
                            href={`mailto:${lead.assignedEmail}`}
                            className="text-[11px] text-blue-600 hover:text-blue-800 hover:underline truncate max-w-[180px] flex items-center gap-1"
                            title={lead.assignedEmail}
                          >
                            <svg className="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            {lead.assignedEmail}
                          </a>
                        )}
                        <span className="text-[10px] text-gray-400">{formatDate(lead.assignedAt ?? lead.createdAt)}</span>
                      </div>
                    );
                  })()}
                </td>
                <td className="p-3">
                  <button
                    onClick={(e) => openStatusDropdown(e, lead.id)}
                    className={`px-2 py-1 rounded-full text-xs font-medium cursor-pointer hover:opacity-80 transition-opacity flex items-center gap-1 ${getStatusColor(lead.status)}`}
                  >
                    {normalizeStatus(lead.status) || 'Open'}
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </td>
                <td className="p-3 font-medium text-gray-900">{lead.name}</td>
                <td className="p-3">
                  <span className="font-mono text-xs text-gray-700">{lead.primaryNo}</span>
                </td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs ${getLeadStageColor(lead.leadStage)}`}>
                    {lead.leadStage}
                  </span>
                </td>
                <td className="p-3">{lead.source}</td>
                <td className="p-3 max-w-[220px] truncate" title={lead.project}>
                  {lead.project}
                </td>
                <td className="p-3">
                  <div className="flex space-x-1">
                    {(lead.tags ?? []).map((tag, tagIndex) => (
                      <span
                        key={tagIndex}
                        className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="p-3">
                  <div className="flex items-center space-x-2">
                    <button className="p-1 hover:bg-gray-100 rounded" title="View">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </button>
                    <button className="p-1 hover:bg-gray-100 rounded" title="Call">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                      </svg>
                    </button>
                    <button onClick={() => setDeleteId(lead.id)} className="p-1 hover:bg-red-50 rounded" title="Delete">
                      <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                    <button onClick={() => openAssign(lead.id)} className="p-1 hover:bg-blue-50 rounded" title="Assign">
                      <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {currentLeads.length === 0 && (
              <tr>
                <td colSpan={14} className="p-8 text-center text-sm text-gray-400">
                  {leads.length === 0 ? 'No leads yet. Add your first lead to get started.' : 'No leads match the current filters.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {filteredLeads.length > 0 && (
      <div className="p-4 border-t border-gray-200 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="text-sm text-gray-600">Show</span>
          <select
            value={rowsPerPage}
            onChange={(e) => {
              setRowsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span className="text-sm text-gray-600">entries</span>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Previous
          </button>
          {[...Array(totalPages)].slice(0, 5).map((_, idx) => {
            const page = idx + 1;
            const active = page === currentPage;
            return (
              <button
                key={page}
                onClick={() => setCurrentPage(page)}
                className={`px-3 py-1 rounded text-sm ${
                  active ? 'bg-blue-600 text-white' : 'border border-gray-300 hover:bg-gray-50'
                }`}
              >
                {page}
              </button>
            );
          })}
          <button
            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
      )}

      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent title="Add Lead" className="max-w-lg">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Full Name *</label>
                <input value={addForm.name} onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Lead name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Phone *</label>
                <input value={addForm.primaryNo} onChange={(e) => setAddForm((f) => ({ ...f, primaryNo: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="+91-" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Lead Stage</label>
                <select value={addForm.leadStage} onChange={(e) => setAddForm((f) => ({ ...f, leadStage: e.target.value as LeadStage }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {['New', 'Open', 'On Followup', 'Ringing', 'Site Visit Done', 'Re-visit Scheduled'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Source</label>
                <input value={addForm.source} onChange={(e) => setAddForm((f) => ({ ...f, source: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="WhatsApp, Facebook, etc." />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Project</label>
                <input value={addForm.project} onChange={(e) => setAddForm((f) => ({ ...f, project: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Project name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                <select value={addForm.status} onChange={(e) => setAddForm((f) => ({ ...f, status: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {LEAD_STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Tags</label>
                <div className="flex gap-2 mb-2 flex-wrap">
                  {addForm.tags.map((t) => (
                    <span key={t} className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs flex items-center gap-1">
                      {t}
                      <button type="button" onClick={() => setAddForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== t) }))} className="ml-1 text-blue-500 hover:text-blue-700">×</button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={addTag} onChange={(e) => setAddTag(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTagToForm())} className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Add tag and press Enter" />
                  <button type="button" onClick={addTagToForm} className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm">Add</button>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <Button variant="secondary" onClick={() => setShowAddModal(false)}>Cancel</Button>
              <Button onClick={handleAddLead} loading={saving} disabled={!addForm.name.trim() || !addForm.primaryNo.trim()}>
                Add lead
              </Button>
            </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent title="Delete lead?" description="This action cannot be undone." className="max-w-sm">
            <div className="flex justify-end gap-3 mt-4">
              <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
              <Button variant="danger" onClick={() => deleteId && handleDeleteLead(deleteId)}>Delete</Button>
            </div>
        </DialogContent>
      </Dialog>

      {/* Assign Lead Modal */}
      {assignLeadId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-gray-800">Assign Lead</h3>
                <p className="text-xs text-gray-500">Select an employee to assign this lead to</p>
              </div>
            </div>

            {employees.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Loading employees…</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {employees.map((emp) => (
                  <label
                    key={emp.id}
                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      selectedEmployee === emp.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="assignEmployee"
                      value={emp.id}
                      checked={selectedEmployee === emp.id}
                      onChange={() => setSelectedEmployee(emp.id)}
                      className="w-4 h-4 text-blue-600"
                    />
                    <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden flex-shrink-0">
                      {emp.avatarUrl ? (
                        <img src={emp.avatarUrl} alt={emp.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs font-semibold text-gray-600">
                          {emp.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{emp.name}</p>
                      <p className="text-xs text-blue-600 truncate">{emp.email}</p>
                      <p className="text-[11px] text-gray-400">{emp.role} · {emp.department}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-3 mt-5">
              <button
                onClick={() => setAssignLeadId(null)}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleAssign}
                disabled={assigning || !selectedEmployee}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
              >
                {assigning ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                    </svg>
                    Assigning…
                  </>
                ) : (
                  'Assign'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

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
    </div>
  );
};

export default CRMTable;
