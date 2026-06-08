'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import {
  IoArrowBack,
  IoDocumentText,
  IoCloudUpload,
  IoOpenOutline,
  IoTrashOutline,
  IoMail,
  IoCall,
  IoLocation,
  IoCalendar,
  IoBusiness,
  IoPersonOutline,
  IoPricetag,
  IoClose,
  IoCreateOutline,
  IoCheckmark,
  IoImage,
  IoDocument,
  IoFilm,
  IoStatsChart,
} from 'react-icons/io5';
import { getLead, type Lead } from '@/lib/firestore/leads';
import {
  getLeadDocuments,
  addLeadDocument,
  updateLeadDocument,
  deleteLeadDocument,
  type LeadDocument,
} from '@/lib/firestore/leadDocuments';
import { uploadFileToStorage } from '@/lib/storage/uploadFile';
import { deleteStorageObject } from '@/lib/storage/uploadImage';
import { useAuth } from '@/context/AuthContext';

const formatDate = (ts: Lead['createdAt']) => {
  if (!ts) return '—';
  return ts.toDate().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatDateTime = (ts: LeadDocument['createdAt']) => {
  if (!ts) return '—';
  return ts.toDate().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

/** Format any Firestore timestamp / Date / ISO string into "DD MMM YYYY, h:mm AM/PM". */
const formatTimestampDateTime = (
  value: Lead['scheduledAt'] | Lead['callResponseAt'] | undefined,
): string => {
  if (!value) return '—';
  let date: Date | null = null;
  if (value instanceof Date) date = value;
  else if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    date = (value as { toDate: () => Date }).toDate();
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

const formatSize = (bytes: number) => {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const fileIconFor = (contentType: string, originalName: string) => {
  const ct = (contentType || '').toLowerCase();
  const ext = (originalName.split('.').pop() || '').toLowerCase();
  if (ct.startsWith('image/')) {
    return { Icon: IoImage, tone: 'bg-violet-50 text-violet-600' };
  }
  if (ct.startsWith('video/')) {
    return { Icon: IoFilm, tone: 'bg-rose-50 text-rose-600' };
  }
  if (ct === 'application/pdf' || ext === 'pdf') {
    return { Icon: IoDocumentText, tone: 'bg-red-50 text-red-600' };
  }
  if (
    ct.includes('sheet') ||
    ct.includes('excel') ||
    ['xls', 'xlsx', 'csv'].includes(ext)
  ) {
    return { Icon: IoStatsChart, tone: 'bg-emerald-50 text-emerald-600' };
  }
  return { Icon: IoDocument, tone: 'bg-blue-50 text-blue-600' };
};

interface Props {
  leadId: string;
}

export default function LeadDetailClient({ leadId }: Props) {
  const { user } = useAuth();
  const [lead, setLead] = useState<Lead | null>(null);
  const [docs, setDocs] = useState<LeadDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [docName, setDocName] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<LeadDocument | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [l, d] = await Promise.all([
        getLead(leadId),
        getLeadDocuments(leadId).catch(() => [] as LeadDocument[]),
      ]);
      setLead(l);
      setDocs(d);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lead');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (leadId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadId]);

  const onPickFile = (file: File | null) => {
    // Clean up any previous object URL preview to avoid memory leaks.
    if (pendingPreview) {
      try {
        URL.revokeObjectURL(pendingPreview);
      } catch {}
    }
    setPendingFile(file);
    setPendingPreview(
      file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
    );
    if (file && !docName.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '');
      setDocName(base);
    }
  };

  const clearPending = () => {
    onPickFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!dragActive) setDragActive(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) onPickFile(file);
  };

  const startRename = (d: LeadDocument) => {
    setRenameId(d.id);
    setRenameValue(d.name);
  };
  const cancelRename = () => {
    setRenameId(null);
    setRenameValue('');
  };
  const saveRename = async () => {
    if (!renameId) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast.error('Name cannot be empty.');
      return;
    }
    setSavingRename(true);
    try {
      await updateLeadDocument(leadId, renameId, { name: trimmed });
      toast.success('Renamed.');
      cancelRename();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Rename failed');
    } finally {
      setSavingRename(false);
    }
  };

  const handleUpload = async () => {
    if (!pendingFile) {
      toast.error('Choose a file first.');
      return;
    }
    if (!docName.trim()) {
      toast.error('Give this document a name.');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadFileToStorage(
        pendingFile,
        `leads/${leadId}/documents`,
      );
      await addLeadDocument(leadId, {
        name: docName.trim(),
        originalName: uploaded.originalName,
        storagePath: uploaded.path,
        url: uploaded.url,
        contentType: uploaded.contentType,
        size: uploaded.size,
        uploadedBy: user?.email || user?.displayName || 'Admin',
      });
      toast.success('Document uploaded.');
      setDocName('');
      clearPending();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (d: LeadDocument) => {
    setDeletingId(d.id);
    try {
      await deleteLeadDocument(leadId, d.id);
      await deleteStorageObject(d.storagePath);
      toast.success('Document deleted.');
      setConfirmDelete(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  const sections = useMemo(() => {
    if (!lead) return [];
    const dash = (v: unknown) =>
      v === undefined || v === null || v === '' ? '—' : String(v);
    return [
      {
        title: 'Contact',
        icon: <IoPersonOutline className="w-4 h-4 text-blue-600" />,
        rows: [
          { label: 'Name', value: lead.name },
          { label: 'Primary No', value: lead.primaryNo },
          { label: 'Lead ID', value: lead.leadId },
        ],
      },
      {
        title: 'Pipeline',
        icon: <IoPricetag className="w-4 h-4 text-violet-600" />,
        rows: [
          { label: 'Status', value: lead.status },
          { label: 'Lead Stage', value: lead.leadStage },
          { label: 'Call Response', value: dash(lead.callResponse) },
          ...((lead.callResponse || '').trim().toLowerCase() === 'scheduled'
            ? [
                {
                  label: 'Scheduled At',
                  value: formatTimestampDateTime(lead.scheduledAt),
                },
              ]
            : []),
          { label: 'Source', value: dash(lead.source) },
        ],
      },
      {
        title: 'Property',
        icon: <IoBusiness className="w-4 h-4 text-emerald-600" />,
        rows: [
          { label: 'Project', value: dash(lead.project || lead.propertyTitle) },
          { label: 'Property ID', value: dash(lead.propertyId) },
          { label: 'Requirement', value: dash(lead.requirement) },
          { label: 'Sub Location', value: dash(lead.subLocation) },
          { label: 'Budget', value: dash(lead.budget) },
        ],
      },
      {
        title: 'Agents',
        icon: <IoPersonOutline className="w-4 h-4 text-amber-600" />,
        rows: [
          { label: 'Pre Sales Agent', value: dash(lead.preSalesAgent) },
          { label: 'Sales Agent', value: dash(lead.salesAgent || lead.assignedTo) },
          { label: 'Assigned Email', value: dash(lead.assignedEmail) },
          { label: 'Channel Partner', value: dash(lead.channelPartner) },
          { label: 'Sourcing Manager', value: dash(lead.sourcingManager) },
        ],
      },
      {
        title: 'Timeline',
        icon: <IoCalendar className="w-4 h-4 text-rose-600" />,
        rows: [
          { label: 'Created', value: formatDate(lead.createdAt) },
          { label: 'Assigned', value: formatDate(lead.assignedAt) },
          { label: 'Site Visit Date', value: formatDate(lead.siteVisitDate ?? null) },
          { label: 'Booking Date', value: formatDate(lead.bookingDate ?? null) },
        ],
      },
    ];
  }, [lead]);

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-100 rounded w-64" />
          <div className="h-32 bg-gray-100 rounded" />
          <div className="h-48 bg-gray-100 rounded" />
        </div>
      </div>
    );
  }

  if (error || !lead) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error || 'Lead not found.'}
        </div>
        <Link
          href="/leads"
          className="mt-4 inline-flex items-center gap-2 text-sm text-blue-600 hover:underline"
        >
          <IoArrowBack className="w-4 h-4" /> Back to leads
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/leads"
            className="inline-flex items-center gap-2 text-xs text-blue-600 hover:underline mb-2"
          >
            <IoArrowBack className="w-4 h-4" /> Back to leads
          </Link>
          <h1 className="text-2xl font-semibold text-gray-900">{lead.name || 'Lead'}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Lead ID #{lead.leadId} · Created {formatDate(lead.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {lead.primaryNo && (
            <a
              href={`tel:${lead.primaryNo}`}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50"
            >
              <IoCall className="w-4 h-4 text-emerald-600" /> {lead.primaryNo}
            </a>
          )}
          {lead.assignedEmail && (
            <a
              href={`mailto:${lead.assignedEmail}`}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50"
            >
              <IoMail className="w-4 h-4 text-blue-600" /> {lead.assignedEmail}
            </a>
          )}
        </div>
      </div>

      {/* Overview cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sections.map((sec) => (
          <div
            key={sec.title}
            className="rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
              {sec.icon}
              <h2 className="text-sm font-semibold text-gray-800">{sec.title}</h2>
            </div>
            <dl className="divide-y divide-gray-100 text-sm">
              {sec.rows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-start justify-between gap-4 px-4 py-2.5"
                >
                  <dt className="text-gray-500 min-w-[120px]">{row.label}</dt>
                  <dd className="text-gray-900 font-medium text-right break-words">
                    {row.value || '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}

        {/* Remark */}
        {lead.remark && (
          <div className="rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden md:col-span-2 xl:col-span-1">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
              <IoLocation className="w-4 h-4 text-rose-600" />
              <h2 className="text-sm font-semibold text-gray-800">Remark</h2>
            </div>
            <p className="px-4 py-3 text-sm text-gray-700 whitespace-pre-wrap">
              {lead.remark}
            </p>
          </div>
        )}
      </div>

      {/* Documents */}
      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <IoDocumentText className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-sm font-semibold text-gray-800">Documents</h2>
              <p className="text-xs text-gray-500">
                Upload ID proofs, agreements, or any client document.
              </p>
            </div>
          </div>
          <span className="text-xs text-gray-500">
            {docs.length} file{docs.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Uploader */}
        <div className="px-4 py-4 border-b border-gray-100 bg-gradient-to-br from-blue-50/40 via-white to-white">
          <input
            ref={fileInputRef}
            type="file"
            onChange={(e) => onPickFile(e.target.files?.[0] || null)}
            className="hidden"
          />

          {pendingFile ? (
            // Selected file card with editable name
            <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
              <div className="flex items-start gap-4">
                {pendingPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pendingPreview}
                    alt={pendingFile.name}
                    className="w-16 h-16 rounded-lg object-cover ring-1 ring-gray-200 shrink-0"
                  />
                ) : (
                  (() => {
                    const { Icon, tone } = fileIconFor(pendingFile.type, pendingFile.name);
                    return (
                      <div
                        className={`w-16 h-16 rounded-lg flex items-center justify-center shrink-0 ${tone}`}
                      >
                        <Icon className="w-7 h-7" />
                      </div>
                    );
                  })()
                )}

                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-gray-500 mb-1">
                    Document name
                  </label>
                  <input
                    type="text"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    placeholder="e.g. PAN Card, Aadhar, Booking Form"
                    autoFocus
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="mt-2 text-xs text-gray-500 truncate" title={pendingFile.name}>
                    {pendingFile.name} · {formatSize(pendingFile.size)}
                    {pendingFile.type && (
                      <span className="ml-1 text-gray-400">· {pendingFile.type}</span>
                    )}
                  </p>
                </div>

                <button
                  onClick={clearPending}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 shrink-0"
                  title="Remove"
                  aria-label="Remove selected file"
                >
                  <IoClose className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="px-3 py-2 rounded-lg text-sm border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Change file
                </button>
                <button
                  onClick={handleUpload}
                  disabled={uploading || !docName.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium shadow-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  <IoCloudUpload className="w-4 h-4" />
                  {uploading ? 'Uploading…' : 'Upload document'}
                </button>
              </div>
            </div>
          ) : (
            // Empty drop-zone
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              className={`w-full rounded-2xl border-2 border-dashed transition-colors text-center p-6 sm:p-8 ${
                dragActive
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 bg-white hover:border-blue-300 hover:bg-blue-50/40'
              }`}
            >
              <div className="mx-auto w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mb-3">
                <IoCloudUpload className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-gray-800">
                <span className="text-blue-600">Click to upload</span> or drag &amp; drop
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Any file type — PDF, image, doc, sheet (max 25MB)
              </p>
            </button>
          )}
        </div>

        {/* Documents list */}
        <div className="p-4">
          {docs.length === 0 ? (
            <div className="text-center py-10 text-sm text-gray-400">
              No documents uploaded yet.
            </div>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {docs.map((d) => {
                const { Icon, tone } = fileIconFor(d.contentType, d.originalName);
                const isImage = (d.contentType || '').startsWith('image/');
                const isRenaming = renameId === d.id;
                return (
                  <li
                    key={d.id}
                    className="group rounded-xl border border-gray-100 bg-white hover:border-blue-200 hover:shadow-sm transition-all p-3"
                  >
                    <div className="flex items-start gap-3">
                      {isImage ? (
                        <a
                          href={d.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={d.url}
                            alt={d.name}
                            className="w-14 h-14 rounded-lg object-cover ring-1 ring-gray-200"
                          />
                        </a>
                      ) : (
                        <div
                          className={`w-14 h-14 rounded-lg flex items-center justify-center shrink-0 ${tone}`}
                        >
                          <Icon className="w-6 h-6" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        {isRenaming ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveRename();
                                if (e.key === 'Escape') cancelRename();
                              }}
                              autoFocus
                              className="flex-1 min-w-0 border border-blue-300 rounded-md px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <button
                              onClick={saveRename}
                              disabled={savingRename || !renameValue.trim()}
                              className="p-1.5 rounded text-emerald-600 hover:bg-emerald-50 disabled:opacity-50"
                              title="Save"
                            >
                              <IoCheckmark className="w-4 h-4" />
                            </button>
                            <button
                              onClick={cancelRename}
                              className="p-1.5 rounded text-gray-500 hover:bg-gray-100"
                              title="Cancel"
                            >
                              <IoClose className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <p
                              className="font-semibold text-sm text-gray-900 truncate"
                              title={d.name}
                            >
                              {d.name}
                            </p>
                            <button
                              onClick={() => startRename(d)}
                              className="p-1 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-50 opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Rename"
                            >
                              <IoCreateOutline className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <p
                          className="text-xs text-gray-500 truncate mt-0.5"
                          title={d.originalName}
                        >
                          {d.originalName}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500">
                          <span>{formatSize(d.size)}</span>
                          <span>·</span>
                          <span>{formatDateTime(d.createdAt)}</span>
                          {d.uploadedBy && (
                            <>
                              <span>·</span>
                              <span className="truncate max-w-[120px]" title={d.uploadedBy}>
                                {d.uploadedBy}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-center gap-1 shrink-0">
                        <a
                          href={d.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded text-blue-600 hover:bg-blue-50"
                          title="Open"
                        >
                          <IoOpenOutline className="w-4 h-4" />
                        </a>
                        <button
                          onClick={() => setConfirmDelete(d)}
                          disabled={deletingId === d.id}
                          className="p-1.5 rounded text-rose-500 hover:bg-rose-50 disabled:opacity-50"
                          title="Delete"
                        >
                          <IoTrashOutline className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Delete confirmation */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => deletingId !== confirmDelete.id && setConfirmDelete(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 pt-5 pb-3 flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <IoTrashOutline className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-gray-900">Delete document?</h3>
                <p className="text-sm text-gray-500 mt-1">
                  <span className="font-medium text-gray-700">{confirmDelete.name}</span> will be
                  permanently removed. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="px-5 pb-5 pt-2 flex justify-end gap-2">
              <button
                onClick={() => setConfirmDelete(null)}
                disabled={deletingId === confirmDelete.id}
                className="px-4 py-2 text-sm rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(confirmDelete)}
                disabled={deletingId === confirmDelete.id}
                className="px-4 py-2 text-sm rounded-lg bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingId === confirmDelete.id ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
