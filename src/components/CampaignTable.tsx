'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  getCampaigns,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  type Campaign,
  type CampaignStatus,
  type CampaignType,
} from '@/lib/firestore/campaigns';

const EMPTY_FORM = {
  campaignName: '',
  type: 'Email' as CampaignType,
  startDate: '',
  endDate: '',
  targetAudience: '',
  status: 'Draft' as CampaignStatus,
  budget: 0,
  spent: 0,
  leadsGenerated: 0,
  description: '',
};

const STATUS_TABS: { label: string; value: CampaignStatus | 'All' }[] = [
  { label: 'All', value: 'All' },
  { label: 'Active', value: 'Active' },
  { label: 'Draft', value: 'Draft' },
  { label: 'Scheduled', value: 'Scheduled' },
  { label: 'Paused', value: 'Paused' },
  { label: 'Completed', value: 'Completed' },
];

const STATUS_META: Record<string, { bg: string; text: string; dot: string }> = {
  Active:    { bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  Completed: { bg: 'bg-blue-50',    text: 'text-blue-700',    dot: 'bg-blue-500' },
  Scheduled: { bg: 'bg-amber-50',   text: 'text-amber-700',   dot: 'bg-amber-400' },
  Paused:    { bg: 'bg-red-50',     text: 'text-red-600',     dot: 'bg-red-400' },
  Draft:     { bg: 'bg-gray-100',   text: 'text-gray-600',    dot: 'bg-gray-400' },
};

const TYPE_META: Record<string, { bg: string; text: string }> = {
  Email:          { bg: 'bg-indigo-50',  text: 'text-indigo-700' },
  'Social Media': { bg: 'bg-pink-50',    text: 'text-pink-700' },
  PPC:            { bg: 'bg-orange-50',  text: 'text-orange-700' },
  Messaging:      { bg: 'bg-teal-50',    text: 'text-teal-700' },
  SMS:            { bg: 'bg-purple-50',  text: 'text-purple-700' },
  WhatsApp:       { bg: 'bg-green-50',   text: 'text-green-700' },
};


const CampaignTable = () => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<CampaignStatus | 'All'>('All');
  const [selectedRows, setSelectedRows] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = () =>
    getCampaigns()
      .then(setCampaigns)
      .catch((err) => setFetchError(err.message ?? 'Failed to load campaigns'));

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    let list = campaigns;
    if (activeTab !== 'All') list = list.filter((c) => c.status === activeTab);
    const q = searchTerm.trim().toLowerCase();
    if (q) list = list.filter((c) =>
      [c.campaignName, c.type, c.targetAudience, c.status].some((v) => v.toLowerCase().includes(q))
    );
    return list;
  }, [campaigns, searchTerm, activeTab]);

  const tabCount = (tab: CampaignStatus | 'All') =>
    tab === 'All' ? campaigns.length : campaigns.filter((c) => c.status === tab).length;

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const startIndex = (currentPage - 1) * rowsPerPage;
  const current = filtered.slice(startIndex, startIndex + rowsPerPage);

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, startDate: new Date().toISOString().slice(0, 10) });
    setShowModal(true);
  };

  const openEdit = (c: Campaign) => {
    setEditingId(c.id);
    setForm({ campaignName: c.campaignName, type: c.type, startDate: c.startDate, endDate: c.endDate, targetAudience: c.targetAudience, status: c.status, budget: c.budget, spent: c.spent, leadsGenerated: c.leadsGenerated, description: c.description ?? '' });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.campaignName.trim()) return;
    setSaving(true);
    try {
      if (editingId) await updateCampaign(editingId, form);
      else await createCampaign(form);
      await load();
      setShowModal(false);
    } finally { setSaving(false); }
  };

  const handleDelete = async (id: string) => {
    await deleteCampaign(id);
    setDeleteId(null);
    await load();
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) =>
    setSelectedRows(e.target.checked ? filtered.map((c) => c.id) : []);

  const toggleRow = (id: string) =>
    setSelectedRows((prev) => prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]);

  const spendPct = (c: Campaign) =>
    c.budget > 0 ? Math.min(100, Math.round((c.spent / c.budget) * 100)) : 0;

  const spendBarColor = (pct: number) =>
    pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-400' : 'bg-blue-500';

  const pageNumbers = () => {
    const pages = [];
    const start = Math.max(1, currentPage - 2);
    const end   = Math.min(totalPages, currentPage + 2);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  };

  const Field = ({ label, children, span2 = false }: { label: string; children: React.ReactNode; span2?: boolean }) => (
    <div className={span2 ? 'col-span-2' : ''}>
      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">{label}</label>
      {children}
    </div>
  );

  const inputCls = "w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-gray-50 focus:bg-white transition-colors";

  return (
    <div className="space-y-5">
      {fetchError && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex items-center gap-2">
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          {fetchError}
        </div>
      )}



      {/* Table card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">

        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
                </svg>
              </div>
              <div>
                <h2 className="text-base font-semibold text-gray-900">Campaigns</h2>
                <p className="text-xs text-gray-400">{filtered.length} result{filtered.length !== 1 ? 's' : ''}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search campaigns…"
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
                  className="border border-gray-200 rounded-xl pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-60 bg-gray-50 focus:bg-white"
                />
                <svg className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <button
                onClick={openAdd}
                className="bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 shadow-sm"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" /></svg>
                New Campaign
              </button>
            </div>
          </div>

          {/* Filter tabs */}
          <div className="flex items-center gap-1 mt-4 overflow-x-auto">
            {STATUS_TABS.map((tab) => {
              const isActive = activeTab === tab.value;
              const count = tabCount(tab.value);
              return (
                <button
                  key={tab.value}
                  onClick={() => { setActiveTab(tab.value); setCurrentPage(1); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${isActive ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-600'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs text-gray-400 font-semibold uppercase tracking-wide border-b border-gray-100 bg-gray-50/60">
                <th className="px-4 py-3 w-10">
                  <input type="checkbox" onChange={handleSelectAll} checked={selectedRows.length === filtered.length && filtered.length > 0} className="w-4 h-4 rounded border-gray-300 accent-blue-600" />
                </th>
                <th className="px-4 py-3">Campaign</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Audience</th>
                <th className="px-4 py-3 text-right">Budget</th>
                <th className="px-4 py-3">Spend</th>
                <th className="px-4 py-3 text-center">Leads</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {current.map((c) => {
                const pct  = spendPct(c);
                const sm   = STATUS_META[c.status] ?? STATUS_META.Draft;
                const tm   = TYPE_META[c.type]     ?? { bg: 'bg-gray-100', text: 'text-gray-600' };
                return (
                  <tr key={c.id} className="group hover:bg-blue-50/40 transition-colors">
                    <td className="px-4 py-3.5">
                      <input type="checkbox" checked={selectedRows.includes(c.id)} onChange={() => toggleRow(c.id)} className="w-4 h-4 rounded border-gray-300 accent-blue-600" />
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-medium text-gray-900 text-sm block max-w-[200px] truncate" title={c.campaignName}>{c.campaignName}</span>
                      {c.description && <span className="text-xs text-gray-400 block truncate max-w-[200px]">{c.description}</span>}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium ${tm.bg} ${tm.text}`}>{c.type}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="text-xs text-gray-700 font-medium">{c.startDate}</div>
                      <div className="text-xs text-gray-400">→ {c.endDate || '—'}</div>
                    </td>
                    <td className="px-4 py-3.5 text-sm text-gray-600">{c.targetAudience || '—'}</td>
                    <td className="px-4 py-3.5 text-right">
                      <span className="text-sm font-semibold text-gray-900">₹{c.budget.toLocaleString('en-IN')}</span>
                      <div className="text-xs text-gray-400">₹{c.spent.toLocaleString('en-IN')} spent</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 min-w-[80px]">
                        <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${spendBarColor(pct)}`} style={{ width: `${pct}%` }} />
                        </div>
                        <span className={`text-xs font-medium w-8 text-right ${pct >= 90 ? 'text-red-500' : pct >= 70 ? 'text-amber-500' : 'text-gray-600'}`}>{pct}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <span className="text-sm font-bold text-gray-900">{c.leadsGenerated}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${sm.bg} ${sm.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${sm.dot}`} />
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => openEdit(c)}
                          className="p-1.5 hover:bg-blue-100 rounded-lg transition-colors"
                          title="Edit"
                        >
                          <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => setDeleteId(c.id)}
                          className="p-1.5 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete"
                        >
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
                  <td colSpan={10} className="py-16 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center">
                        <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-600">{campaigns.length === 0 ? 'No campaigns yet' : 'No results found'}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{campaigns.length === 0 ? 'Create your first campaign to get started' : 'Try adjusting your search or filter'}</p>
                      </div>
                      {campaigns.length === 0 && (
                        <button onClick={openAdd} className="mt-1 px-4 py-2 bg-blue-600 text-white text-sm rounded-xl hover:bg-blue-700">
                          Create Campaign
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer / Pagination */}
        <div className="px-6 py-3.5 border-t border-gray-100 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span>Show</span>
            <select
              value={rowsPerPage}
              onChange={(e) => { setRowsPerPage(Number(e.target.value)); setCurrentPage(1); }}
              className="border border-gray-200 rounded-lg px-2 py-1 text-sm bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <span>per page · {filtered.length} total</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
              disabled={currentPage === 1}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            </button>
            {pageNumbers().map((p) => (
              <button
                key={p}
                onClick={() => setCurrentPage(p)}
                className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                  currentPage === p ? 'bg-blue-600 text-white shadow-sm' : 'border border-gray-200 hover:bg-gray-50 text-gray-600'
                }`}
              >
                {p}
              </button>
            ))}
            <button
              onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
              disabled={currentPage === totalPages}
              className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden">
            {/* Modal header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center">
                  <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    {editingId
                      ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />}
                  </svg>
                </div>
                <h3 className="text-base font-semibold text-gray-900">{editingId ? 'Edit Campaign' : 'New Campaign'}</h3>
              </div>
              <button onClick={() => setShowModal(false)} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="px-6 py-5 space-y-4 max-h-[70vh] overflow-y-auto">
              {/* Section: Basic */}
              <div>
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">Basic Info</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Campaign Name *" span2>
                    <input value={form.campaignName} onChange={(e) => setForm((f) => ({ ...f, campaignName: e.target.value }))} className={inputCls} placeholder="e.g. Summer Sale 2025" />
                  </Field>
                  <Field label="Type">
                    <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value as CampaignType }))} className={inputCls}>
                      {['Email', 'Social Media', 'PPC', 'Messaging', 'SMS', 'WhatsApp', 'Other'].map((t) => <option key={t}>{t}</option>)}
                    </select>
                  </Field>
                  <Field label="Status">
                    <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as CampaignStatus }))} className={inputCls}>
                      {['Draft', 'Scheduled', 'Active', 'Paused', 'Completed'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </Field>
                  <Field label="Target Audience" span2>
                    <input value={form.targetAudience} onChange={(e) => setForm((f) => ({ ...f, targetAudience: e.target.value }))} className={inputCls} placeholder="e.g. First-time buyers, Investors" />
                  </Field>
                </div>
              </div>

              <div className="border-t border-gray-100" />

              {/* Section: Dates */}
              <div>
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">Schedule</p>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Start Date">
                    <input type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} className={inputCls} />
                  </Field>
                  <Field label="End Date">
                    <input type="date" value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} className={inputCls} />
                  </Field>
                </div>
              </div>

              <div className="border-t border-gray-100" />

              {/* Section: Numbers */}
              <div>
                <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest mb-3">Performance</p>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Budget (₹)">
                    <input type="number" value={form.budget} onChange={(e) => setForm((f) => ({ ...f, budget: Number(e.target.value) }))} className={inputCls} min={0} />
                  </Field>
                  <Field label="Spent (₹)">
                    <input type="number" value={form.spent} onChange={(e) => setForm((f) => ({ ...f, spent: Number(e.target.value) }))} className={inputCls} min={0} />
                  </Field>
                  <Field label="Leads">
                    <input type="number" value={form.leadsGenerated} onChange={(e) => setForm((f) => ({ ...f, leadsGenerated: Number(e.target.value) }))} className={inputCls} min={0} />
                  </Field>
                </div>
              </div>

              <div className="border-t border-gray-100" />

              <Field label="Description">
                <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className={`${inputCls} h-20 resize-none`} placeholder="Optional notes about this campaign…" />
              </Field>
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm font-medium border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-700">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.campaignName.trim()}
                className="px-5 py-2 text-sm font-medium bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 shadow-sm"
              >
                {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Campaign'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <div className="w-12 h-12 rounded-2xl bg-red-100 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-gray-900 text-center mb-1">Delete Campaign?</h3>
            <p className="text-sm text-gray-500 text-center mb-6">This action is permanent and cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 px-4 py-2 text-sm border border-gray-200 rounded-xl hover:bg-gray-50 font-medium text-gray-700">
                Cancel
              </button>
              <button onClick={() => handleDelete(deleteId)} className="flex-1 px-4 py-2 text-sm bg-red-600 text-white rounded-xl hover:bg-red-700 font-medium">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CampaignTable;
