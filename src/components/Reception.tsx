'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  getReceptionists,
  createReceptionist,
  updateReceptionist,
  deleteReceptionist,
  type Receptionist,
} from '@/lib/firestore/receptionists';
import {
  onAllReceptions,
  updateReceptionStatus,
  type Reception,
} from '@/lib/firestore/receptions';
import { uploadImageToStorage, deleteStorageObject } from '@/lib/storage/uploadImage';

type ReceptionistForm = {
  name: string;
  email: string;
  phone: string;
  password: string;
  status: 'Active' | 'Inactive';
  avatarUrl: string;
  avatarPath: string;
};

const EMPTY_FORM: ReceptionistForm = {
  name: '',
  email: '',
  phone: '',
  password: '',
  status: 'Active',
  avatarUrl: '',
  avatarPath: '',
};

const STATUS_STYLES: Record<string, string> = {
  Pending:    'bg-yellow-100 text-yellow-700',
  Accepted:   'bg-blue-100 text-blue-700',
  'On Going': 'bg-blue-100 text-blue-700',
  Waiting:    'bg-orange-100 text-orange-700',
  Scheduled:  'bg-purple-100 text-purple-700',
  Rejected:   'bg-red-100 text-red-700',
  Completed:  'bg-green-100 text-green-700',
};

function statusLabel(status?: string): string {
  if (!status || status === 'Accepted') return 'On Going';
  return status;
}

function fmt(ts: { seconds: number } | null | undefined): string {
  if (!ts) return '—';
  return new Date(ts.seconds * 1000).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

export default function Reception() {
  // ── Receptionist accounts ──────────────────────────────────────────────
  const [receptionists, setReceptionists] = useState<Receptionist[]>([]);
  const [showModal, setShowModal]         = useState(false);
  const [editingId, setEditingId]         = useState<string | null>(null);
  const [form, setForm]                   = useState<ReceptionistForm>({ ...EMPTY_FORM });
  const [saving, setSaving]               = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleteId, setDeleteId]           = useState<string | null>(null);
  const [loadErr, setLoadErr]             = useState('');

  const loadRecs = () =>
    getReceptionists().then(setReceptionists).catch((e) => setLoadErr(e.message));

  useEffect(() => { loadRecs(); }, []);

  const openCreate = () => { setEditingId(null); setForm({ ...EMPTY_FORM }); setShowModal(true); };
  const openEdit   = (r: Receptionist) => {
    setEditingId(r.id);
    setForm({
      name: r.name,
      email: r.email,
      phone: r.phone,
      password: r.password,
      status: r.status,
      avatarUrl: r.avatarUrl ?? '',
      avatarPath: r.avatarPath ?? '',
    });
    setShowModal(true);
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    try {
      const { url, path } = await uploadImageToStorage(file, 'receptionists/avatars');
      const previousPath = form.avatarPath;
      setForm((f) => ({ ...f, avatarUrl: url, avatarPath: path }));
      if (previousPath && previousPath !== path) {
        void deleteStorageObject(previousPath);
      }
    } catch (e) {
      alert((e as Error).message || 'Failed to upload image');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    if (!form.name || !form.email || !form.password) { alert('Name, email and password are required.'); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        status: form.status,
        avatarUrl: form.avatarUrl.trim() || undefined,
        avatarPath: form.avatarPath.trim() || undefined,
      };
      if (editingId) {
        await updateReceptionist(editingId, payload);
      } else {
        await createReceptionist(payload);
      }
      await loadRecs();
      setShowModal(false);
    } catch (e: unknown) { alert((e as Error).message); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: string) => {
    setDeleteId(null);
    try {
      await deleteReceptionist(id);
      setReceptionists((p) => p.filter((r) => r.id !== id));
    } catch (e: unknown) { alert((e as Error).message); }
  };

  // ── Receptions data ────────────────────────────────────────────────────
  const [receptions, setReceptions] = useState<Reception[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  // Filters
  const [fromDate, setFromDate]           = useState('');
  const [toDate, setToDate]               = useState('');
  const [selectedProject, setSelectedProject] = useState('All');
  const [selectedStatus, setSelectedStatus]   = useState('All');
  const [searchTerm, setSearchTerm]           = useState('');
  const [rowsPerPage, setRowsPerPage]         = useState(50);
  const [page, setPage]                       = useState(1);

  // Visitor detail dialog
  const [selectedVisitor, setSelectedVisitor] = useState<Reception | null>(null);

  // Status action state (inline wait form)
  const [waitModalId, setWaitModalId]   = useState<string | null>(null);
  const [waitMinutes, setWaitMinutes]   = useState('');
  const [waitNote, setWaitNote]         = useState('');
  const [actionBusy, setActionBusy]     = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAllReceptions((data) => { setReceptions(data); setDataLoading(false); });
    return unsub;
  }, []);

  // Derived stats
  const stats = useMemo(() => ({
    ongoing:   receptions.filter((r) => r.visitStatus === 'Accepted' || r.visitStatus === 'On Going').length,
    pending:   receptions.filter((r) => r.visitStatus === 'Pending' || r.visitStatus === 'Waiting').length,
    scheduled: receptions.filter((r) => r.visitStatus === 'Scheduled').length,
    completed: receptions.filter((r) => r.visitStatus === 'Completed').length,
  }), [receptions]);

  // Unique projects for filter dropdown
  const projects = useMemo(() => {
    const set = new Set(receptions.map((r) => r.project).filter(Boolean));
    return ['All', ...Array.from(set)];
  }, [receptions]);

  // Filtered list
  const filtered = useMemo(() => {
    return receptions.filter((r) => {
      if (fromDate && r.createdAt) {
        if (new Date(r.createdAt.seconds * 1000) < new Date(fromDate)) return false;
      }
      if (toDate && r.createdAt) {
        const end = new Date(toDate); end.setHours(23, 59, 59, 999);
        if (new Date(r.createdAt.seconds * 1000) > end) return false;
      }
      if (selectedProject !== 'All' && r.project !== selectedProject) return false;
      if (selectedStatus === 'On Going' && r.visitStatus !== 'Accepted' && r.visitStatus !== 'On Going') return false;
      if (selectedStatus !== 'All' && selectedStatus !== 'On Going' && r.visitStatus !== selectedStatus) return false;
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        return (
          (r.visitorName  ?? '').toLowerCase().includes(q) ||
          (r.visitorPhone ?? '').toLowerCase().includes(q) ||
          (r.source       ?? '').toLowerCase().includes(q) ||
          (r.createdBy    ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [receptions, fromDate, toDate, selectedProject, selectedStatus, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage));
  const paginated  = filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const doStatus = async (
    id: string,
    status: 'Accepted' | 'Rejected' | 'Waiting' | 'Scheduled' | 'Completed',
    extra?: { waitUntil?: string; waitNote?: string; scheduledDate?: string },
  ) => {
    setActionBusy(id);
    try { await updateReceptionStatus(id, status, extra); }
    finally { setActionBusy(null); }
  };

  const confirmWait = async () => {
    if (!waitModalId) return;
    const extra: { waitUntil?: string; waitNote?: string } = {};
    if (waitMinutes.trim()) extra.waitUntil = new Date(Date.now() + Number(waitMinutes) * 60_000).toISOString();
    if (waitNote.trim())    extra.waitNote  = waitNote.trim();
    await doStatus(waitModalId, 'Waiting', Object.keys(extra).length ? extra : undefined);
    setWaitModalId(null); setWaitMinutes(''); setWaitNote('');
  };

  const clearFilters = () => {
    setFromDate(''); setToDate(''); setSelectedProject('All');
    setSelectedStatus('All'); setSearchTerm(''); setPage(1);
  };

  return (
    <div className="space-y-4">

      {/* ── Receptionist Accounts ─────────────────────────────────────── */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-800">Receptionist Accounts</h2>
            <p className="text-xs text-gray-500 mt-0.5">Manage login accounts for reception staff</p>
          </div>
          <button
            onClick={openCreate}
            className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create Receptionist Account
          </button>
        </div>
        <div className="p-4">
          {loadErr && <p className="text-sm text-red-600 mb-3">{loadErr}</p>}
          {receptionists.length === 0 ? (
            <p className="text-center py-6 text-gray-500 text-sm">No receptionist accounts yet.</p>
          ) : (
            <div className="space-y-3">
              {receptionists.map((r) => (
                <div key={r.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div>
                    <p className="font-medium text-gray-800">{r.name}</p>
                    <p className="text-sm text-gray-500">{r.email}</p>
                    {r.phone && <p className="text-xs text-gray-400 mt-0.5">{r.phone}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${r.status === 'Active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                      {r.status}
                    </span>
                    <button onClick={() => openEdit(r)} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs hover:bg-blue-700">Edit</button>
                    <button onClick={() => setDeleteId(r.id)} className="px-3 py-1.5 bg-red-100 text-red-600 rounded-lg text-xs hover:bg-red-200">Remove</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Main Reception Panel ──────────────────────────────────────── */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-100">

        {/* Filters */}
        <div className="p-4 border-b border-gray-200">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700 whitespace-nowrap">From:</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700 whitespace-nowrap">To:</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700">Project:</label>
              <select
                value={selectedProject}
                onChange={(e) => { setSelectedProject(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[140px]"
              >
                {projects.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700">Status:</label>
              <select
                value={selectedStatus}
                onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {['All', 'Pending', 'On Going', 'Accepted', 'Waiting', 'Scheduled', 'Rejected', 'Completed'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <button
              onClick={clearFilters}
              className="ml-auto px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="p-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="On Going Office Visit" value={stats.ongoing}   color="blue"   icon="location" />
          <StatCard label="Pending Office Visit"  value={stats.pending}   color="yellow" icon="clock" />
          <StatCard label="Scheduled Visits"      value={stats.scheduled} color="purple" icon="calendar" />
          <StatCard label="Completed Office Visit" value={stats.completed} color="green"  icon="check" />
        </div>

        {/* Table */}
        <div className="p-4">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <h2 className="text-base font-semibold text-gray-800">
              Receptions ({filtered.length})
            </h2>
            <div className="flex items-center gap-3">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search by name, phone, source…"
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                  className="border border-gray-300 rounded-lg pl-9 pr-9 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-60"
                />
                <svg className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {searchTerm && (
                  <button onClick={() => setSearchTerm('')} className="absolute right-3 top-2.5">
                    <svg className="w-4 h-4 text-gray-400 hover:text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
              <select
                value={rowsPerPage}
                onChange={(e) => { setRowsPerPage(Number(e.target.value)); setPage(1); }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="w-full min-w-[1600px] text-sm border-collapse">
              <thead>
                <tr className="bg-gray-50 text-left text-xs text-gray-500 uppercase tracking-wider">
                  {['#','Visitor','Date','Pre Sales','Sourcing Mgr','Channel Partner','Closing Mgr',
                    'Project','Budget','Unit Types','Lead Stage','Source','Status','CP','Visitors','Remark','Actions']
                    .map((h) => (
                    <th key={h} className="px-3 py-3 font-semibold border-b border-gray-200 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {dataLoading ? (
                  <tr><td colSpan={17} className="px-4 py-10 text-center text-gray-400">Loading…</td></tr>
                ) : paginated.length === 0 ? (
                  <tr><td colSpan={17} className="px-4 py-10 text-center text-gray-400">No records found</td></tr>
                ) : paginated.map((r, i) => (
                  <tr key={r.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-3 py-3 text-gray-500">{(page - 1) * rowsPerPage + i + 1}</td>
                    <td className="px-3 py-3">
                      <button
                        onClick={() => setSelectedVisitor(r)}
                        className="text-left hover:underline focus:outline-none"
                      >
                        <p className="font-semibold text-blue-700 hover:text-blue-900">{r.visitorName || '—'}</p>
                      </button>
                      {r.visitorPhone && <p className="text-xs text-gray-500">{r.visitorPhone}</p>}
                      {r.visitorEmail && <p className="text-xs text-gray-400">{r.visitorEmail}</p>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-gray-600">{fmt(r.createdAt)}</td>
                    <td className="px-3 py-3 text-gray-600">{r.preSalesAgent  || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.sourcingManager || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.channelPartner  || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.closingManager  || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.project  || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.budget   || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.unitTypes || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.leadStage || '—'}</td>
                    <td className="px-3 py-3 text-gray-600">{r.source   || '—'}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLES[r.visitStatus] ?? 'bg-gray-100 text-gray-600'}`}>
                        {statusLabel(r.visitStatus)}
                      </span>
                      {r.waitNote && (
                        <p className="text-[10px] text-orange-500 mt-0.5 max-w-[100px] truncate">{r.waitNote}</p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center text-gray-600">{r.cpPresent ? '✓' : '—'}</td>
                    <td className="px-3 py-3 text-center text-gray-600">{r.noOfVisitors || 1}</td>
                    <td className="px-3 py-3 text-gray-500 max-w-[120px] truncate">{r.remark || '—'}</td>
                    <td className="px-3 py-3">
                      <ActionButtons
                        reception={r}
                        busy={actionBusy === r.id}
                        onAccept={() => doStatus(r.id, 'Accepted')}
                        onReject={() => doStatus(r.id, 'Rejected')}
                        onSchedule={() => { setWaitModalId(r.id); setWaitMinutes(''); setWaitNote(''); }}
                        onComplete={() => doStatus(r.id, 'Completed')}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between mt-4">
            <p className="text-sm text-gray-500">
              Showing {filtered.length === 0 ? 0 : (page - 1) * rowsPerPage + 1}–{Math.min(page * rowsPerPage, filtered.length)} of {filtered.length}
            </p>
            <div className="flex items-center gap-1">
              <PagBtn label="‹" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
              {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                const n = page <= 3 ? i + 1 : page - 2 + i;
                if (n < 1 || n > totalPages) return null;
                return (
                  <PagBtn
                    key={n}
                    label={String(n)}
                    active={n === page}
                    onClick={() => setPage(n)}
                  />
                );
              })}
              <PagBtn label="›" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Receptionist create/edit modal ────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">
                {editingId ? 'Edit Receptionist' : 'Create Receptionist Account'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Profile Photo</label>
                <div className="flex items-center gap-3">
                  {form.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={form.avatarUrl}
                      alt="Preview"
                      className="w-14 h-14 rounded-full object-cover border border-gray-200"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-xs">
                      No Photo
                    </div>
                  )}
                  <label className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer">
                    {uploadingAvatar ? 'Uploading…' : form.avatarUrl ? 'Replace' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleAvatarUpload(file);
                      }}
                    />
                  </label>
                  {form.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const prev = form.avatarPath;
                        setForm((f) => ({ ...f, avatarUrl: '', avatarPath: '' }));
                        if (prev) void deleteStorageObject(prev);
                      }}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {([['Full Name *', 'text', 'name'], ['Email *', 'email', 'email'], ['Phone', 'tel', 'phone'], ['Password *', 'password', 'password']] as const).map(([label, type, field]) => (
                <div key={field}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                  <input
                    type={type}
                    value={form[field]}
                    onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option>Active</option>
                  <option>Inactive</option>
                </select>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-60">
                {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete confirm ────────────────────────────────────────────── */}
      {deleteId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-base font-semibold text-gray-900 mb-2">Remove Receptionist</h3>
            <p className="text-sm text-gray-600 mb-6">This cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleDelete(deleteId)} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700">Remove</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Visitor detail dialog ─────────────────────────────────────── */}
      {selectedVisitor && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h3 className="text-base font-semibold text-gray-900">{selectedVisitor.visitorName}</h3>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold mt-1 ${STATUS_STYLES[selectedVisitor.visitStatus] ?? 'bg-gray-100 text-gray-600'}`}>
                  {statusLabel(selectedVisitor.visitStatus)}
                </span>
              </div>
              <button onClick={() => setSelectedVisitor(null)} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-6 py-4 space-y-5">

              {/* Contact */}
              <Section title="Contact Information">
                <Row label="Name"   value={selectedVisitor.visitorName} />
                <Row label="Phone"  value={selectedVisitor.visitorPhone} />
                <Row label="Email"  value={selectedVisitor.visitorEmail} />
                <Row label="No. of Visitors" value={String(selectedVisitor.noOfVisitors || 1)} />
                <Row label="Purpose of Visit" value={selectedVisitor.purposeOfVisit} />
              </Section>

              {/* Visit */}
              <Section title="Visit Details">
                <Row label="Project"    value={selectedVisitor.project} />
                <Row label="Budget"     value={selectedVisitor.budget} />
                <Row label="Unit Types" value={selectedVisitor.unitTypes} />
                <Row label="Lead Stage" value={selectedVisitor.leadStage} />
                <Row label="Source"     value={selectedVisitor.source} />
                <Row label="Date"       value={fmt(selectedVisitor.createdAt)} />
              </Section>

              {/* Team */}
              <Section title="Team Assignment">
                <Row label="Pre Sales Agent"  value={selectedVisitor.preSalesAgent} />
                <Row label="Sourcing Manager" value={selectedVisitor.sourcingManager} />
                <Row label="Channel Partner"  value={selectedVisitor.channelPartner} />
                <Row label="CP Present"       value={selectedVisitor.cpPresent ? 'Yes' : 'No'} />
                <Row label="Closing Manager"  value={selectedVisitor.closingManager} />
                <Row label="Created By"       value={selectedVisitor.createdBy} />
              </Section>

              {/* Remarks */}
              {(selectedVisitor.remark || selectedVisitor.waitNote) && (
                <Section title="Notes">
                  {selectedVisitor.remark   && <Row label="Remark"    value={selectedVisitor.remark} />}
                  {selectedVisitor.waitNote && <Row label="Wait Note" value={selectedVisitor.waitNote} />}
                </Section>
              )}
            </div>
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
              <button
                onClick={() => setSelectedVisitor(null)}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Wait dialog ───────────────────────────────────────────────── */}
      {waitModalId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-base font-semibold text-gray-900 mb-4">Set Wait Details</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Wait time (minutes) — optional</label>
                <input
                  type="number" min="1" value={waitMinutes}
                  onChange={(e) => setWaitMinutes(e.target.value)}
                  placeholder="e.g. 15"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Note — optional</label>
                <input
                  type="text" value={waitNote}
                  onChange={(e) => setWaitNote(e.target.value)}
                  placeholder="e.g. In a meeting, back shortly"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setWaitModalId(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
              <button onClick={confirmWait} className="px-4 py-2 bg-yellow-500 text-white rounded-lg text-sm hover:bg-yellow-600">Confirm Wait</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────────────────────────────────

function StatCard({ label, value, color, icon }: {
  label: string; value: number;
  color: 'blue' | 'yellow' | 'green' | 'purple';
  icon: 'location' | 'clock' | 'check' | 'group' | 'calendar';
}) {
  const bg  = { blue: 'from-blue-50 to-blue-100 border-blue-200',   yellow: 'from-yellow-50 to-yellow-100 border-yellow-200',
                 green: 'from-green-50 to-green-100 border-green-200', purple: 'from-purple-50 to-purple-100 border-purple-200' }[color];
  const ic  = { blue: 'bg-blue-500', yellow: 'bg-yellow-500', green: 'bg-green-500', purple: 'bg-purple-500' }[color];
  const txt = { blue: 'text-blue-800', yellow: 'text-yellow-800', green: 'text-green-800', purple: 'text-purple-800' }[color];
  const num = { blue: 'text-blue-900', yellow: 'text-yellow-900', green: 'text-green-900', purple: 'text-purple-900' }[color];

  const iconPaths: Record<string, React.ReactNode> = {
    location: <><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></>,
    clock:    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>,
    check:    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>,
    group:    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>,
    calendar: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/>,
  };

  return (
    <div className={`bg-gradient-to-br ${bg} rounded-xl p-4 border`}>
      <div className="flex items-center justify-between">
        <div>
          <p className={`text-sm font-medium ${txt}`}>{label}</p>
          <p className={`text-3xl font-bold ${num} mt-1`}>{value}</p>
        </div>
        <div className={`w-11 h-11 ${ic} rounded-full flex items-center justify-center`}>
          <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            {iconPaths[icon]}
          </svg>
        </div>
      </div>
    </div>
  );
}

function ActionButtons({
  reception, busy, onAccept, onReject, onSchedule, onComplete,
}: {
  reception: Reception; busy: boolean;
  onAccept: () => void; onReject: () => void;
  onSchedule: () => void; onComplete: () => void;
}) {
  const s = reception.visitStatus;

  if (busy) {
    return <span className="text-xs text-gray-400 italic">Saving…</span>;
  }

  if (s === 'Pending' || s === 'Waiting') {
    return (
      <div className="flex gap-1.5 flex-wrap">
        <Btn label="Accept"    cls="bg-green-600 hover:bg-green-700 text-white" onClick={onAccept} />
        <Btn label="Schedule"  cls="bg-purple-600 hover:bg-purple-700 text-white" onClick={onSchedule} />
        <Btn label="Reject"    cls="bg-red-100 hover:bg-red-200 text-red-700"   onClick={onReject} />
      </div>
    );
  }

  if (s === 'Scheduled') {
    return (
      <div className="flex gap-1.5">
        <Btn label="Accept"   cls="bg-green-600 hover:bg-green-700 text-white" onClick={onAccept} />
        <Btn label="Reject"   cls="bg-red-100 hover:bg-red-200 text-red-700" onClick={onReject} />
      </div>
    );
  }

  if (s === 'Accepted' || s === 'On Going') {
    return (
      <div className="flex gap-1.5">
        <Btn label="Complete" cls="bg-blue-600 hover:bg-blue-700 text-white" onClick={onComplete} />
        <Btn label="Reject"   cls="bg-red-100 hover:bg-red-200 text-red-700" onClick={onReject} />
      </div>
    );
  }

  return <span className="text-xs text-gray-400">—</span>;
}

function Btn({ label, cls, onClick }: { label: string; cls: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${cls}`}
    >
      {label}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{title}</h4>
      <div className="bg-gray-50 rounded-lg divide-y divide-gray-100">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-start px-4 py-2.5 gap-4">
      <span className="text-sm text-gray-500 w-40 shrink-0">{label}</span>
      <span className="text-sm font-medium text-gray-800 break-all">{value || '—'}</span>
    </div>
  );
}

function PagBtn({ label, active, disabled, onClick }: {
  label: string; active?: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
        active    ? 'bg-blue-600 text-white' :
        disabled  ? 'text-gray-300 cursor-not-allowed' :
                    'text-gray-600 hover:bg-gray-100'
      }`}
    >
      {label}
    </button>
  );
}
