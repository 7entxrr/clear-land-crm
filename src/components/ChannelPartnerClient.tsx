'use client';

import React, { useEffect, useState } from 'react';
import {
  getChannelPartners,
  createChannelPartner,
  updateChannelPartner,
  deleteChannelPartner,
  type ChannelPartner,
  type CPStatus,
  type CPExperience,
} from '@/lib/firestore/channelPartners';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';

const EXPERIENCE_OPTIONS: CPExperience[] = [
  'Less than 1 year',
  '1–3 years',
  '3–5 years',
  '5–10 years',
  '10+ years',
];

const STATUS_OPTIONS: CPStatus[] = ['Active', 'Inactive', 'Pending'];

const STATUS_COLORS: Record<CPStatus, string> = {
  Active: 'bg-green-100 text-green-700',
  Inactive: 'bg-gray-100 text-gray-600',
  Pending: 'bg-yellow-100 text-yellow-700',
};

const EMPTY_FORM = {
  name: '',
  phone: '',
  alternatePhone: '',
  email: '',
  companyName: '',
  reraNumber: '',
  city: '',
  area: '',
  experience: 'Less than 1 year' as CPExperience,
  projectsDealt: '',
  status: 'Pending' as CPStatus,
  notes: '',
};

type FormState = typeof EMPTY_FORM;

function PartnerForm({
  initial,
  onSave,
  onCancel,
  saving,
}: {
  initial: FormState;
  onSave: (data: FormState) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  const set = (key: keyof FormState, value: string) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const validate = () => {
    const e: Partial<Record<keyof FormState, string>> = {};
    if (!form.name.trim()) e.name = 'Name is required';
    if (!form.phone.trim()) e.phone = 'Phone number is required';
    else if (!/^[6-9]\d{9}$/.test(form.phone.replace(/\s/g, ''))) e.phone = 'Enter a valid 10-digit mobile number';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = 'Invalid email address';
    if (!form.city.trim()) e.city = 'City is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) onSave(form);
  };

  const field = (
    id: keyof FormState,
    label: string,
    type = 'text',
    required = false,
    placeholder = ''
  ) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <input
        id={id}
        type={type}
        value={form[id] as string}
        onChange={e => set(id, e.target.value)}
        placeholder={placeholder}
        className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          errors[id] ? 'border-red-400' : 'border-gray-300'
        }`}
      />
      {errors[id] && <p className="text-xs text-red-500 mt-1">{errors[id]}</p>}
    </div>
  );

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        {/* ── Personal Info ─────────────────────────────────────── */}
        <div className="md:col-span-2">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Personal Information</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {field('name', 'Full Name', 'text', true, 'e.g. Ramesh Sharma')}
            {field('phone', 'Phone Number', 'tel', true, '9XXXXXXXXX')}
            {field('alternatePhone', 'Alternate Phone', 'tel', false, 'Optional')}
            {field('email', 'Email Address', 'email', false, 'partner@example.com')}
          </div>
        </div>

        {/* ── Company Info ──────────────────────────────────────── */}
        <div className="md:col-span-2">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Company Details</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {field('companyName', 'Company / Agency Name', 'text', false, 'e.g. ABC Realty')}
            {field('reraNumber', 'RERA Number', 'text', false, 'e.g. A51800012345')}
          </div>
        </div>

        {/* ── Location ──────────────────────────────────────────── */}
        <div className="md:col-span-2">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Location</h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {field('city', 'City', 'text', true, 'e.g. Pune')}
            {field('area', 'Area / Locality', 'text', false, 'e.g. Wakad')}
          </div>
        </div>

        {/* ── Professional Info ─────────────────────────────────── */}
        <div className="md:col-span-2">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Professional Details</h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Experience <span className="text-red-500">*</span>
              </label>
              <select
                value={form.experience}
                onChange={e => set('experience', e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {EXPERIENCE_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={e => set('status', e.target.value as CPStatus)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {STATUS_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            {field('projectsDealt', 'Projects Dealt In', 'text', false, 'e.g. Residential, Plots')}
          </div>
        </div>

        {/* ── Notes ─────────────────────────────────────────────── */}
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Notes / Remarks</label>
          <textarea
            value={form.notes}
            onChange={e => set('notes', e.target.value)}
            rows={3}
            placeholder="Any additional information about this channel partner…"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
          />
        </div>
      </div>

      <div className="flex justify-end gap-3 mt-6 pt-5 border-t border-gray-100">
        <button
          type="button"
          onClick={onCancel}
          className="px-5 py-2 text-sm border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 font-medium"
        >
          {saving ? 'Saving…' : 'Save Partner'}
        </button>
      </div>
    </form>
  );
}

export default function ChannelPartnerClient() {
  const { user } = useAuth();
  const [partners, setPartners] = useState<ChannelPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<ChannelPartner | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<CPStatus | ''>('');
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    getChannelPartners()
      .then(setPartners)
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const writeCpLog = async (
    partner: Partial<ChannelPartner>,
    logsType: 'CP Merged' | 'CP Transferred',
    details: string,
  ) => {
    await writeActivityLogSafe({
      logsType,
      details,
      executive: resolveExecutive(user),
      project: partner.projectsDealt || partner.companyName || '',
      stage: partner.status || '',
      source: partner.city || '',
      entityType: 'Channel Partner',
    });
  };

  const handleSave = async (data: FormState) => {
    setSaving(true);
    try {
      if (editTarget) {
        await updateChannelPartner(editTarget.id, data);
        await writeCpLog(
          { ...editTarget, ...data },
          'CP Merged',
          `Channel partner updated: ${data.name}`,
        );
      } else {
        await createChannelPartner(data);
        await writeCpLog(data, 'CP Transferred', `New channel partner added: ${data.name}`);
      }
      setShowForm(false);
      setEditTarget(null);
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const partner = partners.find((p) => p.id === id);
    await deleteChannelPartner(id);
    if (partner) {
      await writeCpLog(partner, 'CP Transferred', `Channel partner removed: ${partner.name}`);
    }
    setDeleteId(null);
    load();
  };

  const filtered = partners.filter(p => {
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.phone.includes(q) ||
      (p.companyName?.toLowerCase().includes(q) ?? false) ||
      p.city.toLowerCase().includes(q);
    const matchStatus = !filterStatus || p.status === filterStatus;
    return matchSearch && matchStatus;
  });

  const formInitial: FormState = editTarget
    ? {
        name: editTarget.name,
        phone: editTarget.phone,
        alternatePhone: editTarget.alternatePhone ?? '',
        email: editTarget.email ?? '',
        companyName: editTarget.companyName ?? '',
        reraNumber: editTarget.reraNumber ?? '',
        city: editTarget.city,
        area: editTarget.area ?? '',
        experience: editTarget.experience,
        projectsDealt: editTarget.projectsDealt ?? '',
        status: editTarget.status,
        notes: editTarget.notes ?? '',
      }
    : EMPTY_FORM;

  return (
    <div className="space-y-5">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Channel Partners</h2>
          <p className="text-sm text-gray-500 mt-0.5">{partners.length} registered partners</p>
        </div>
        <button
          onClick={() => { setEditTarget(null); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Channel Partner
        </button>
      </div>

      {/* ── Filters ────────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <svg className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            placeholder="Search by name, phone, company, city…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <select
          value={filterStatus}
          onChange={e => setFilterStatus(e.target.value as CPStatus | '')}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* ── Add / Edit Form Panel ──────────────────────────────────────────── */}
      {showForm && (
        <div className="bg-white rounded-xl border border-blue-100 shadow-md p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-base font-semibold text-gray-900">
              {editTarget ? 'Edit Channel Partner' : 'Register New Channel Partner'}
            </h3>
            <button
              onClick={() => { setShowForm(false); setEditTarget(null); }}
              className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <PartnerForm
            initial={formInitial}
            onSave={handleSave}
            onCancel={() => { setShowForm(false); setEditTarget(null); }}
            saving={saving}
          />
        </div>
      )}

      {/* ── Partner Cards / Table ──────────────────────────────────────────── */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="animate-pulse h-44 bg-gray-100 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400 gap-3">
          <svg className="w-12 h-12 text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a4 4 0 00-4-4h-1m-4 6H2v-2a4 4 0 014-4h5m3-4a4 4 0 10-8 0 4 4 0 008 0zm6 4a3 3 0 10-6 0 3 3 0 006 0z" />
          </svg>
          <p className="text-sm font-medium">No channel partners found</p>
          {search || filterStatus ? (
            <button onClick={() => { setSearch(''); setFilterStatus(''); }} className="text-xs text-blue-600 hover:underline">
              Clear filters
            </button>
          ) : (
            <button
              onClick={() => setShowForm(true)}
              className="text-xs text-blue-600 hover:underline"
            >
              Register your first channel partner
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(p => (
            <div key={p.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5 hover:shadow-md transition-shadow">
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center shrink-0">
                    <span className="text-white font-bold text-sm">{p.name.charAt(0).toUpperCase()}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{p.name}</p>
                    {p.companyName && (
                      <p className="text-xs text-gray-500 truncate">{p.companyName}</p>
                    )}
                  </div>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full shrink-0 font-medium ${STATUS_COLORS[p.status]}`}>
                  {p.status}
                </span>
              </div>

              {/* Details */}
              <div className="space-y-1.5 text-sm text-gray-600">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                  <span>{p.phone}{p.alternatePhone ? ` / ${p.alternatePhone}` : ''}</span>
                </div>
                {p.email && (
                  <div className="flex items-center gap-2">
                    <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8m-18 8h18a2 2 0 002-2V8a2 2 0 00-2-2H3a2 2 0 00-2 2v6a2 2 0 002 2z" />
                    </svg>
                    <span className="truncate">{p.email}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span>{p.area ? `${p.area}, ` : ''}{p.city}</span>
                </div>
              </div>

              {/* Tags row */}
              <div className="flex flex-wrap gap-1.5 mt-3">
                <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full">{p.experience}</span>
                {p.reraNumber && (
                  <span className="text-xs px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full">RERA ✓</span>
                )}
                {p.projectsDealt && (
                  <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full truncate max-w-[120px]">{p.projectsDealt}</span>
                )}
              </div>

              {/* Actions */}
              <div className="flex gap-2 mt-4 pt-3 border-t border-gray-50">
                <button
                  onClick={() => { setEditTarget(p); setShowForm(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                  className="flex-1 py-1.5 text-xs font-medium text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50"
                >
                  Edit
                </button>
                <button
                  onClick={() => setDeleteId(p.id)}
                  className="flex-1 py-1.5 text-xs font-medium text-red-500 border border-red-200 rounded-lg hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Delete Confirm Modal ───────────────────────────────────────────── */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-sm mx-4">
            <h3 className="text-base font-semibold text-gray-900 mb-2">Delete Channel Partner?</h3>
            <p className="text-sm text-gray-500 mb-5">This action cannot be undone.</p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteId(null)}
                className="flex-1 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteId)}
                className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
