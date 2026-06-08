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
import ShareFormButton from './ShareFormButton';

const EMPTY_FORM = {
  name: '',
  phone: '',
  alternatePhone: '',
  email: '',
  password: '',
  companyName: '',
  reraNumber: '',
  aadhaarNumber: '',
  panNumber: '',
  profileImageUrl: '',
  city: '',
  area: '',
  experience: '1–3 years' as CPExperience,
  projectsDealt: '',
  status: 'Inactive' as CPStatus,
  notes: '',
};

type CpOverviewLead = {
  id: string;
  name: string;
  phone: string;
  status: string;
  referredBy: string;
  project: string;
  source: string;
};

type PartnerCounts = {
  name: string;
  leads: number;
  new: number;
  contacted: number;
  converted: number;
  calls: number;
};

const formatDate = (ts: any) => {
  if (!ts) return '—';
  return ts.toDate().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const statusColor = (status: CPStatus) => {
  if (status === 'Active') return 'bg-green-100 text-green-700';
  if (status === 'Inactive') return 'bg-red-100 text-red-700';
  return 'bg-yellow-100 text-yellow-700';
};

export default function ChannelPartners() {
  const { user } = useAuth();
  const [partners, setPartners] = useState<ChannelPartner[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [selectedPartner, setSelectedPartner] = useState<ChannelPartner | null>(null);
  const [partnerStats, setPartnerStats] = useState<{
    leadsReferred: number;
    leadsBooked: number;
    bookingsCount: number;
    bookingValue: number;
    projects: { name: string; count: number }[];
  } | null>(null);
  const [view, setView] = useState<'partners' | 'leads'>('partners');
  const [cpLeads, setCpLeads] = useState<CpOverviewLead[]>([]);
  const [countsByPartner, setCountsByPartner] = useState<Map<string, PartnerCounts>>(new Map());
  const [overviewTotals, setOverviewTotals] = useState({ cpLeads: 0, calls: 0, followups: 0 });
  const [overviewLoading, setOverviewLoading] = useState(true);

  const loadOverview = async () => {
    setOverviewLoading(true);
    try {
      const res = await fetch('/api/channel-partners/overview');
      if (!res.ok) throw new Error('Failed to load Firebase CP data');
      const data = await res.json();
      setCpLeads(data.leads ?? []);
      setOverviewTotals(data.totals ?? { cpLeads: 0, calls: 0, followups: 0 });
      const map = new Map<string, PartnerCounts>();
      for (const row of (data.byPartner ?? []) as PartnerCounts[]) {
        map.set(row.name, row);
      }
      setCountsByPartner(map);
    } catch {
      setCpLeads([]);
      setCountsByPartner(new Map());
    } finally {
      setOverviewLoading(false);
    }
  };

  const load = async () => {
    try {
      const data = await getChannelPartners();
      setPartners(data);
      setFetchError('');
    } catch (err: any) {
      setFetchError(err.message ?? 'Failed to load channel partners');
    }
  };

  useEffect(() => {
    load();
    loadOverview();
  }, []);

  const getPartnerCounts = (name: string) =>
    countsByPartner.get(name.trim()) ?? { name, leads: 0, new: 0, contacted: 0, converted: 0, calls: 0 };

  useEffect(() => {
    if (!selectedPartner?.name) {
      setPartnerStats(null);
      return;
    }
    fetch(`/api/analytics/partner?name=${encodeURIComponent(selectedPartner.name)}&range=last-90`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setPartnerStats(data))
      .catch(() => setPartnerStats(null));
  }, [selectedPartner]);

  const filtered = partners.filter((p) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.phone, p.email ?? '', p.companyName ?? '', p.city, p.aadhaarNumber ?? '', p.panNumber ?? ''].some((v) =>
      v.toLowerCase().includes(q)
    );
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setShowModal(true);
  };

  const openEdit = (p: ChannelPartner) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      phone: p.phone,
      alternatePhone: p.alternatePhone ?? '',
      email: p.email ?? '',
      password: p.password ?? '',
      companyName: p.companyName ?? '',
      reraNumber: p.reraNumber ?? '',
      aadhaarNumber: p.aadhaarNumber ?? '',
      panNumber: p.panNumber ?? '',
      profileImageUrl: p.profileImageUrl ?? '',
      city: p.city,
      area: p.area ?? '',
      experience: p.experience,
      projectsDealt: p.projectsDealt ?? '',
      status: p.status,
      notes: p.notes ?? '',
    });
    setShowModal(true);
  };

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('files', file);
      const response = await fetch('/api/upload', { method: 'POST', body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'Failed to upload image');
      const imageUrl = data?.files?.[0]?.url;
      if (!imageUrl) throw new Error('No image URL returned');
      setForm((f) => ({ ...f, profileImageUrl: imageUrl }));
    } catch (err) {
      alert((err as Error).message || 'Failed to upload image');
    } finally {
      setUploadingImage(false);
    }
  };

  const writeCpLog = async (
    partner: Partial<ChannelPartner>,
    logsType: string,
    details: string,
    remark = '',
  ) => {
    await writeActivityLogSafe({
      logsType,
      details,
      executive: resolveExecutive(user),
      remark,
      project: partner.projectsDealt || partner.companyName || '',
      stage: partner.status || '',
      source: partner.city || '',
      entityType: 'Channel Partner',
    });
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.phone.trim() || !form.city.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        alternatePhone: form.alternatePhone.trim() || undefined,
        email: form.email.trim() || undefined,
        password: form.password.trim() || undefined,
        companyName: form.companyName.trim() || undefined,
        reraNumber: form.reraNumber.trim() || undefined,
        aadhaarNumber: form.aadhaarNumber.trim() || undefined,
        panNumber: form.panNumber.trim() || undefined,
        profileImageUrl: form.profileImageUrl.trim() || undefined,
        city: form.city.trim(),
        area: form.area.trim() || undefined,
        experience: form.experience,
        projectsDealt: form.projectsDealt.trim() || undefined,
        status: form.status,
        notes: form.notes.trim() || undefined,
      };
      if (editingId) {
        const existing = partners.find((p) => p.id === editingId);
        await updateChannelPartner(editingId, payload);
        await writeCpLog(
          { ...existing, ...payload },
          'CP Merged',
          `Channel partner updated: ${payload.name}`,
          payload.notes || '',
        );
      } else {
        await createChannelPartner(payload);
        await writeCpLog(
          payload,
          'CP Transferred',
          `New channel partner added: ${payload.name}`,
          payload.city,
        );
      }
      await load();
      await loadOverview();
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const partner = partners.find((p) => p.id === id);
    await deleteChannelPartner(id);
    if (partner) {
      await writeCpLog(
        partner,
        'CP Transferred',
        `Channel partner removed: ${partner.name}`,
        partner.city,
      );
    }
    setDeleteId(null);
    await load();
    await loadOverview();
  };

  const handleToggleStatus = async (id: string, currentStatus: CPStatus) => {
    const newStatus: CPStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
    const partner = partners.find((p) => p.id === id);
    try {
      await updateChannelPartner(id, { status: newStatus });
      if (partner) {
        await writeCpLog(
          { ...partner, status: newStatus },
          'CP Transferred',
          `Partner status changed to ${newStatus}: ${partner.name}`,
          partner.city,
        );
      }
      await load();
      await loadOverview();
    } catch (err) {
      console.error('Failed to update status:', err);
    }
  };

  const filteredCpLeads = cpLeads.filter((l) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return [l.name, l.phone, l.referredBy, l.status, l.project].some((v) => v.toLowerCase().includes(q));
  });

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100">
      {fetchError && (
        <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{fetchError}</div>
      )}

      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h2 className="text-lg font-semibold text-gray-800">Channel Partners</h2>
            <p className="text-xs text-gray-500">{filtered.length} of {partners.length} partners</p>
          </div>
          <div className="flex items-center gap-3">
            <a
              href="/channel-partners/login"
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Partner portal
            </a>
            <ShareFormButton formId="channel-partner-form" />
            <button onClick={openAdd} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700">
              Add Partner
            </button>
            <div className="relative">
              <input
                type="text"
                placeholder="Search name, phone, city..."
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

        <div className="mt-4 flex flex-wrap gap-2 px-4 pb-3">
          <button type="button" onClick={() => setView('partners')} className={`rounded-lg px-4 py-2 text-sm font-medium ${view === 'partners' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>Manage partners</button>
          <button type="button" onClick={() => setView('leads')} className={`rounded-lg px-4 py-2 text-sm font-medium ${view === 'leads' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>Referred leads ({overviewLoading ? '…' : overviewTotals.cpLeads})</button>
        </div>
        <div className="px-4 pb-4 grid grid-cols-2 md:grid-cols-4 gap-3">
          {[{ label: 'Partners', value: partners.length }, { label: 'CP leads', value: overviewLoading ? '…' : overviewTotals.cpLeads }, { label: 'Calls', value: overviewLoading ? '…' : overviewTotals.calls }, { label: 'Follow-ups', value: overviewLoading ? '…' : overviewTotals.followups }].map((c) => (
            <div key={c.label} className="rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2"><p className="text-xs text-gray-500">{c.label}</p><p className="text-lg font-bold">{c.value}</p></div>
          ))}
        </div>
        <p className="px-4 pb-3 text-xs text-gray-500">
          Firebase: referredBy must match partner name exactly.
        </p>
      {view === 'leads' && (
        <div className="overflow-x-auto px-4 pb-4">
          <table className="w-full border-collapse border border-gray-200 text-sm">
            <thead><tr className="bg-gray-50 text-gray-500"><th className="p-3 border">Lead</th><th className="p-3 border">Phone</th><th className="p-3 border">Status</th><th className="p-3 border">Referred by</th><th className="p-3 border">Project</th></tr></thead>
            <tbody>
              {filteredCpLeads.map((l) => (<tr key={l.id}><td className="p-3 border font-medium">{l.name}</td><td className="p-3 border">{l.phone || '—'}</td><td className="p-3 border">{l.status}</td><td className="p-3 border">{l.referredBy || '—'}</td><td className="p-3 border">{l.project || '—'}</td></tr>))}
              {!overviewLoading && filteredCpLeads.length === 0 && (<tr><td colSpan={5} className="p-8 text-center text-gray-500">No CP leads — referredBy must match partner name exactly.</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
      {view === 'partners' && (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse border border-gray-200">
          <thead>
            <tr className="text-left text-sm text-gray-500 bg-gray-50">
              <th className="p-3 font-medium border border-gray-200">#</th>
              <th className="p-3 font-medium border border-gray-200">Image</th>
              <th className="p-3 font-medium border border-gray-200">Name</th>
              <th className="p-3 font-medium border border-gray-200">Leads</th>
              <th className="p-3 font-medium border border-gray-200">Converted</th>
              <th className="p-3 font-medium border border-gray-200">Phone</th>
              <th className="p-3 font-medium border border-gray-200">Alternate Phone</th>
              <th className="p-3 font-medium border border-gray-200">Email</th>
              <th className="p-3 font-medium border border-gray-200">Company</th>
              <th className="p-3 font-medium border border-gray-200">RERA Number</th>
              <th className="p-3 font-medium border border-gray-200">Aadhaar Number</th>
              <th className="p-3 font-medium border border-gray-200">PAN Number</th>
              <th className="p-3 font-medium border border-gray-200">City</th>
              <th className="p-3 font-medium border border-gray-200">Area</th>
              <th className="p-3 font-medium border border-gray-200">Experience</th>
              <th className="p-3 font-medium border border-gray-200">Status</th>
              <th className="p-3 font-medium border border-gray-200">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((partner, index) => (
              <tr key={partner.id} className="text-sm hover:bg-blue-50/60 transition-colors">
                <td className="p-3 text-gray-600 border border-gray-200">{index + 1}</td>
                <td className="p-3 border border-gray-200">
                  {partner.profileImageUrl ? (
                    <img src={partner.profileImageUrl} alt={partner.name} className="w-10 h-10 rounded-full object-cover border border-gray-200" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 text-xs font-semibold">
                      {partner.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                </td>
                <td className="p-3 font-medium border border-gray-200">
                  <button
                    type="button"
                    onClick={() => setSelectedPartner(partner)}
                    className="text-blue-600 hover:underline"
                    title="View partner analysis"
                  >
                    {partner.name}
                  </button>
                </td>
                <td className="p-3 text-gray-700 border border-gray-200 text-center">{getPartnerCounts(partner.name).leads}</td>
                <td className="p-3 text-gray-700 border border-gray-200 text-center">{getPartnerCounts(partner.name).converted}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.phone}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.alternatePhone || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.email || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.companyName || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.reraNumber || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.aadhaarNumber || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.panNumber || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.city}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.area || '—'}</td>
                <td className="p-3 text-gray-700 border border-gray-200">{partner.experience}</td>
                <td className="p-3 border border-gray-200">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleStatus(partner.id, partner.status)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        partner.status === 'Active' ? 'bg-green-500' : 'bg-gray-300'
                      }`}
                      title={`Click to ${partner.status === 'Active' ? 'deactivate' : 'activate'}`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                          partner.status === 'Active' ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                    <span className={`text-xs font-medium ${partner.status === 'Active' ? 'text-green-600' : 'text-gray-600'}`}>
                      {partner.status === 'Active' ? 'Activate' : 'Deactivate'}
                    </span>
                  </div>
                </td>
                <td className="p-3 border border-gray-200">
                  <div className="flex items-center gap-1">
                    <button onClick={() => openEdit(partner)} className="p-1 hover:bg-gray-100 rounded" title="Edit">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button onClick={() => setDeleteId(partner.id)} className="p-1 hover:bg-red-50 rounded" title="Delete">
                      <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={17} className="p-8 text-center text-gray-500">
                  No channel partners found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{editingId ? 'Edit Channel Partner' : 'Add Channel Partner'}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Profile Image</label>
                <div className="flex items-center gap-3">
                  {form.profileImageUrl ? (
                    <img src={form.profileImageUrl} alt="Preview" className="w-14 h-14 rounded-full object-cover border border-gray-200" />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-xs">
                      No Image
                    </div>
                  )}
                  <label className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer">
                    {uploadingImage ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageUpload(file);
                      }}
                    />
                  </label>
                  {form.profileImageUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, profileImageUrl: '' }))}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Name *</label>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Full name" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Phone *</label>
                  <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Mobile number" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Alternate Phone</label>
                  <input value={form.alternatePhone} onChange={(e) => setForm((f) => ({ ...f, alternatePhone: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Alternate number" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
                <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Email address" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Portal password</label>
                <input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Partner portal login" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Company Name</label>
                  <input value={form.companyName} onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Company name" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">RERA Number</label>
                  <input value={form.reraNumber} onChange={(e) => setForm((f) => ({ ...f, reraNumber: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="RERA registration" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Aadhaar Number</label>
                  <input value={form.aadhaarNumber} onChange={(e) => setForm((f) => ({ ...f, aadhaarNumber: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="12-digit Aadhaar number" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">PAN Number</label>
                  <input value={form.panNumber} onChange={(e) => setForm((f) => ({ ...f, panNumber: e.target.value.toUpperCase() }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase" placeholder="ABCDE1234F" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">City *</label>
                  <input value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="City" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Area</label>
                  <input value={form.area} onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Area/Location" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Experience</label>
                  <select value={form.experience} onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value as CPExperience }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {['Less than 1 year', '1–3 years', '3–5 years', '5–10 years', '10+ years'].map((exp) => <option key={exp}>{exp}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as CPStatus }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                    {['Active', 'Inactive', 'Pending'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Projects Dealt</label>
                <input value={form.projectsDealt} onChange={(e) => setForm((f) => ({ ...f, projectsDealt: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Projects they have worked with" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
                <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={2} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Additional notes..." />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={handleSave} disabled={saving || !form.name.trim() || !form.phone.trim() || !form.city.trim()} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Saving…' : editingId ? 'Update' : 'Add Partner'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Delete Channel Partner?</h3>
            <p className="text-sm text-gray-500 mb-6">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleDelete(deleteId)} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Partner Analysis Modal */}
      {selectedPartner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-800">Channel Partner Analysis</h3>
              <button onClick={() => setSelectedPartner(null)} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex items-center gap-4">
                {selectedPartner.profileImageUrl ? (
                  <img src={selectedPartner.profileImageUrl} alt={selectedPartner.name} className="w-20 h-20 rounded-full object-cover border border-gray-200" />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 text-2xl font-semibold">
                    {selectedPartner.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xl font-semibold text-gray-900">{selectedPartner.name}</p>
                  <p className="text-sm text-gray-500">{selectedPartner.companyName || 'No company added'}</p>
                  <span className={`inline-flex mt-2 px-2 py-1 rounded-full text-xs font-medium ${statusColor(selectedPartner.status)}`}>
                    {selectedPartner.status}
                  </span>
                </div>
              </div>

              {partnerStats && (
                <div className="rounded-lg border border-blue-100 bg-blue-50/40 p-4 space-y-3">
                  <h4 className="text-sm font-semibold text-gray-800">Partner scorecard (last 90 days)</h4>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    <div><p className="text-gray-500">Leads referred</p><p className="text-lg font-semibold">{partnerStats.leadsReferred}</p></div>
                    <div><p className="text-gray-500">Leads booked</p><p className="text-lg font-semibold">{partnerStats.leadsBooked}</p></div>
                    <div><p className="text-gray-500">Bookings</p><p className="text-lg font-semibold">{partnerStats.bookingsCount}</p></div>
                    <div><p className="text-gray-500">Booking value</p><p className="text-lg font-semibold">₹{partnerStats.bookingValue.toLocaleString('en-IN')}</p></div>
                  </div>
                  {partnerStats.projects.length > 0 && (
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Projects from referred leads</p>
                      <div className="flex flex-wrap gap-2">
                        {partnerStats.projects.slice(0, 6).map((p) => (
                          <span key={p.name} className="text-xs bg-white border border-gray-200 rounded px-2 py-1">
                            {p.name} ({p.count})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Phone</p><p className="font-medium text-gray-900">{selectedPartner.phone || '—'}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Alternate Phone</p><p className="font-medium text-gray-900">{selectedPartner.alternatePhone || '—'}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Email</p><p className="font-medium text-gray-900 break-all">{selectedPartner.email || '—'}</p></div>

                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">RERA Number</p><p className="font-medium text-gray-900">{selectedPartner.reraNumber || '—'}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Aadhaar Number</p><p className="font-medium text-gray-900">{selectedPartner.aadhaarNumber || '—'}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">PAN Number</p><p className="font-medium text-gray-900">{selectedPartner.panNumber || '—'}</p></div>

                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">City</p><p className="font-medium text-gray-900">{selectedPartner.city || '—'}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Area</p><p className="font-medium text-gray-900">{selectedPartner.area || '—'}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Experience</p><p className="font-medium text-gray-900">{selectedPartner.experience || '—'}</p></div>

                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Projects Dealt</p><p className="font-medium text-gray-900">{selectedPartner.projectsDealt || '—'}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Created On</p><p className="font-medium text-gray-900">{formatDate(selectedPartner.createdAt)}</p></div>
                <div className="rounded-lg border border-gray-100 p-3"><p className="text-gray-500">Partner ID</p><p className="font-medium text-gray-900 break-all">{selectedPartner.id}</p></div>
              </div>

              <div className="rounded-lg border border-gray-100 p-4">
                <p className="text-sm text-gray-500 mb-1">Notes / Remarks</p>
                <p className="text-sm text-gray-800 whitespace-pre-wrap">{selectedPartner.notes || '—'}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
