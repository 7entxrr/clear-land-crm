'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { getEmployees, getAdmins, type Employee, type Admin } from '@/lib/firestore/employees';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import {
  subscribeToMessages,
  sendMessage,
  getConversationId,
  subscribeToGroups,
  subscribeToGroupMessages,
  sendGroupMessage,
  createGroup,
  uploadChatFile,
  type ChatMessage,
  type ChatGroup,
  type ChatFile,
  type ChatLeadRef,
} from '@/lib/firestore/chats';

type ChatUser = Employee | Admin;

// ─── Helpers ─────────────────────────────────────────────────────────────────

const initials = (name: string) =>
  name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]!).join('').toUpperCase();

const formatTime = (ts: ChatMessage['createdAt']) => {
  if (!ts) return '';
  return ts.toDate().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const COLORS = ['bg-blue-500', 'bg-purple-500', 'bg-pink-500', 'bg-emerald-500', 'bg-orange-500', 'bg-teal-500', 'bg-rose-500', 'bg-indigo-500'];
const avatarColor = (str: string) => COLORS[str.charCodeAt(0) % COLORS.length]!;

const isImage = (type: string) => type.startsWith('image/');
const isPdf = (type: string) => type === 'application/pdf';
const isExcel = (type: string) => type.includes('spreadsheet') || type.includes('excel') || type.endsWith('.xlsx') || type.endsWith('.xls');
const isWord = (type: string) => type.includes('word') || type.includes('document');
const isVideo = (type: string) => type.startsWith('video/');

type Tab = 'dm' | 'groups';

// ─── File icon ───────────────────────────────────────────────────────────────

function FileIcon({ type, className = 'w-8 h-8' }: { type: string; className?: string }) {
  if (isImage(type)) return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  );
  if (isPdf(type)) return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
    </svg>
  );
  if (isExcel(type)) return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414A1 1 0 0121 9.414V19a2 2 0 01-2 2z" />
    </svg>
  );
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
    </svg>
  );
}

function fileAccentColor(type: string) {
  if (isPdf(type)) return 'bg-red-50 border-red-200 text-red-600';
  if (isExcel(type)) return 'bg-green-50 border-green-200 text-green-600';
  if (isWord(type)) return 'bg-blue-50 border-blue-200 text-blue-600';
  if (isImage(type)) return 'bg-purple-50 border-purple-200 text-purple-600';
  if (isVideo(type)) return 'bg-orange-50 border-orange-200 text-orange-600';
  return 'bg-gray-50 border-gray-200 text-gray-600';
}

// ─── File preview bubble ──────────────────────────────────────────────────────

function FileBubble({ file, isMe }: { file: ChatFile; isMe: boolean }) {
  const [lightbox, setLightbox] = useState(false);

  if (isImage(file.type)) {
    return (
      <>
        <div
          className="mt-1 rounded-xl overflow-hidden cursor-pointer max-w-[240px] border border-white/20 shadow-sm"
          onClick={() => setLightbox(true)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={file.url} alt={file.name} className="w-full object-cover max-h-48" />
          <div className={`px-2 py-1 flex items-center justify-between text-[10px] ${isMe ? 'bg-blue-700 text-blue-100' : 'bg-gray-100 text-gray-500'}`}>
            <span className="truncate">{file.name}</span>
            <a href={file.url} download={file.name} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
              className={`ml-2 shrink-0 ${isMe ? 'text-blue-200 hover:text-white' : 'text-gray-400 hover:text-gray-700'}`}>
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
            </a>
          </div>
        </div>

        {lightbox && (
          <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setLightbox(false)}>
            <div className="relative max-w-4xl w-full" onClick={(e) => e.stopPropagation()}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={file.url} alt={file.name} className="w-full max-h-[85vh] object-contain rounded-xl" />
              <div className="flex items-center justify-between mt-3">
                <span className="text-white text-sm truncate">{file.name}</span>
                <div className="flex gap-2">
                  <a href={file.url} download={file.name} target="_blank" rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-white text-gray-800 text-sm font-medium hover:bg-gray-100 flex items-center gap-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Download
                  </a>
                  <button onClick={() => setLightbox(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/10 text-white text-sm hover:bg-white/20">Close</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Non-image file card
  const accent = fileAccentColor(file.type);
  return (
    <div className={`mt-1 rounded-xl border p-3 flex items-center gap-3 max-w-[260px] ${isMe ? 'bg-blue-700 border-blue-500' : `${accent}`}`}>
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${isMe ? 'bg-white/15 text-white' : accent}`}>
        <FileIcon type={file.type} className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-medium truncate ${isMe ? 'text-white' : 'text-gray-800'}`}>{file.name}</p>
        <p className={`text-[10px] mt-0.5 ${isMe ? 'text-blue-200' : 'text-gray-400'}`}>{formatSize(file.size)}</p>
      </div>
      <div className="flex flex-col gap-1.5 flex-shrink-0">
        {isPdf(file.type) && (
          <a href={file.url} target="_blank" rel="noopener noreferrer" title="View"
            className={`w-7 h-7 rounded-lg flex items-center justify-center ${isMe ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-200'}`}>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.065 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
          </a>
        )}
        <a href={file.url} download={file.name} target="_blank" rel="noopener noreferrer" title="Download"
          className={`w-7 h-7 rounded-lg flex items-center justify-center ${isMe ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-200'}`}>
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
        </a>
      </div>
    </div>
  );
}

// ─── Shared lead card ─────────────────────────────────────────────────────────

function LeadBubble({ lead, isMe }: { lead: ChatLeadRef; isMe: boolean }) {
  return (
    <Link
      href={`/leads/${lead.id}`}
      className={`mt-1 block rounded-xl border p-3 max-w-[280px] transition-colors ${
        isMe
          ? 'bg-blue-700 border-blue-500 text-white hover:bg-blue-800'
          : 'bg-white border-blue-200 text-gray-800 hover:border-blue-300 hover:bg-blue-50/40'
      }`}
    >
      <div className="flex items-center gap-2 mb-2">
        <span
          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ${
            isMe ? 'bg-white/15 text-white' : 'bg-blue-50 text-blue-600'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
            />
          </svg>
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={`text-[10px] uppercase tracking-wide font-semibold ${
              isMe ? 'text-blue-100' : 'text-blue-600'
            }`}
          >
            Shared lead
          </p>
          <p className={`text-sm font-semibold truncate ${isMe ? 'text-white' : 'text-gray-900'}`}>
            {lead.name || 'Lead'}
          </p>
        </div>
      </div>
      <div className={`space-y-0.5 text-xs ${isMe ? 'text-blue-100' : 'text-gray-600'}`}>
        {lead.primaryNo && <p>📞 {lead.primaryNo}</p>}
        {lead.project && <p className="truncate">🏠 {lead.project}</p>}
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {lead.status && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                isMe ? 'bg-white/15 text-white' : 'bg-blue-50 text-blue-700'
              }`}
            >
              {lead.status}
            </span>
          )}
          {lead.leadStage && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                isMe ? 'bg-white/15 text-white' : 'bg-violet-50 text-violet-700'
              }`}
            >
              {lead.leadStage}
            </span>
          )}
          {lead.source && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                isMe ? 'bg-white/15 text-white' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {lead.source}
            </span>
          )}
        </div>
      </div>
      <p
        className={`mt-2 text-[11px] font-medium inline-flex items-center gap-1 ${
          isMe ? 'text-blue-100' : 'text-blue-600'
        }`}
      >
        Open lead
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
        </svg>
      </p>
    </Link>
  );
}

// ─── Message bubble ───────────────────────────────────────────────────────────

function MessageBubble({ m, isMe }: { m: ChatMessage; isMe: boolean }) {
  return (
    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} items-end gap-2`}>
      {!isMe && (
        <div className={`w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0 ${avatarColor(m.senderId)}`}>
          {initials(m.senderName)}
        </div>
      )}
      <div className="max-w-[68%]">
        {!isMe && <p className="text-[11px] text-gray-400 mb-1 ml-1">{m.senderName}</p>}
        {m.text && (
          <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-sm ${isMe ? 'bg-blue-600 text-white rounded-br-sm' : 'bg-white text-gray-800 border border-gray-100 rounded-bl-sm'}`}>
            {m.text}
          </div>
        )}
        {m.file && <FileBubble file={m.file} isMe={isMe} />}
        {m.lead && <LeadBubble lead={m.lead} isMe={isMe} />}
        <p className={`text-[10px] mt-1 text-gray-400 ${isMe ? 'text-right mr-1' : 'ml-1'}`}>{formatTime(m.createdAt)}</p>
      </div>
    </div>
  );
}

// ─── Upload progress bar ──────────────────────────────────────────────────────

function UploadBar({ file, progress }: { file: File; progress: number }) {
  return (
    <div className="mx-4 mb-2 bg-gray-50 border border-gray-200 rounded-xl p-3 flex items-center gap-3">
      <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${fileAccentColor(file.type)}`}>
        <FileIcon type={file.type} className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-gray-800 truncate">{file.name}</p>
        <div className="mt-1.5 h-1.5 bg-gray-200 rounded-full overflow-hidden">
          <div className="h-full bg-blue-500 rounded-full transition-all duration-200" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-[10px] text-gray-400 mt-0.5">{progress < 100 ? `Uploading… ${progress}%` : 'Processing…'}</p>
      </div>
    </div>
  );
}

// ─── Create Group Modal ───────────────────────────────────────────────────────

function CreateGroupModal({ employees, currentEmail, onClose, onCreate }: {
  employees: ChatUser[];
  currentEmail: string;
  onClose: () => void;
  onCreate: (name: string, members: string[]) => Promise<void>;
}) {
  const [groupName, setGroupName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const toggle = (email: string) =>
    setSelected((prev) => prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]);

  const handleCreate = async () => {
    if (!groupName.trim() || selected.length === 0) return;
    setSaving(true);
    try { await onCreate(groupName.trim(), [...selected, currentEmail]); onClose(); }
    finally { setSaving(false); }
  };

  const visible = employees.filter(
    (e) => e.email !== currentEmail &&
      (e.name.toLowerCase().includes(search.toLowerCase()) || e.email.toLowerCase().includes(search.toLowerCase())),
  );

  const getRole = (e: ChatUser) => 'role' in e ? e.role : 'Admin';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="text-base font-semibold text-gray-900">Create Group</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-500">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Group Name *</label>
            <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. Sales Team"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">Add Members *</label>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employees…"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-2" />
            {selected.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {selected.map((email) => {
                  const emp = employees.find((e) => e.email === email);
                  return (
                    <span key={email} className="inline-flex items-center gap-1 bg-blue-100 text-blue-700 text-xs px-2 py-1 rounded-full">
                      {emp?.name ?? email}
                      <button onClick={() => toggle(email)} className="hover:text-blue-900">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
            <div className="border border-gray-200 rounded-lg max-h-48 overflow-y-auto divide-y divide-gray-50">
              {visible.length === 0 && <p className="text-xs text-gray-400 text-center py-4">No employees found</p>}
              {visible.map((emp) => {
                const isSel = selected.includes(emp.email);
                return (
                  <button key={emp.id} type="button" onClick={() => toggle(emp.email)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors ${isSel ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold flex-shrink-0 ${avatarColor(emp.email)}`}>{initials(emp.name)}</div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">{emp.name}</p>
                      <p className="text-xs text-gray-400 truncate">{getRole(emp)}</p>
                    </div>
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${isSel ? 'bg-blue-600 border-blue-600' : 'border-gray-300'}`}>
                      {isSel && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        <div className="flex gap-2 px-5 pb-5">
          <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
          <button onClick={handleCreate} disabled={!groupName.trim() || selected.length === 0 || saving}
            className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed">
            {saving ? 'Creating…' : `Create Group (${selected.length} member${selected.length !== 1 ? 's' : ''})`}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Share Lead Picker Modal ──────────────────────────────────────────────────

function ShareLeadModal({
  leads,
  onClose,
  onShare,
  loading,
}: {
  leads: Lead[];
  onClose: () => void;
  onShare: (lead: Lead, note: string) => Promise<void>;
  loading: boolean;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Lead | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads.slice(0, 100);
    return leads
      .filter((l) =>
        [l.name, l.primaryNo, l.project, l.source, l.assignedTo, l.salesAgent]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(q)),
      )
      .slice(0, 100);
  }, [leads, search]);

  const handleShare = async () => {
    if (!selected) return;
    setSending(true);
    try {
      await onShare(selected, note.trim());
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h3 className="text-base font-semibold text-gray-900">Share a lead</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Pick a lead — the recipient can open it from the chat.
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-500"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-5 space-y-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, project…"
            autoFocus
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />

          <div className="border border-gray-200 rounded-lg max-h-56 overflow-y-auto divide-y divide-gray-50">
            {loading && (
              <p className="text-xs text-gray-400 text-center py-6">Loading leads…</p>
            )}
            {!loading && filtered.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-6">No leads match.</p>
            )}
            {!loading &&
              filtered.map((lead) => {
                const isSel = selected?.id === lead.id;
                return (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => setSelected(lead)}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors ${
                      isSel ? 'bg-blue-50' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-semibold flex-shrink-0 ${avatarColor(
                        lead.id,
                      )}`}
                    >
                      {initials(lead.name || 'L')}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 truncate">
                        {lead.name || 'Unnamed lead'}
                      </p>
                      <p className="text-xs text-gray-400 truncate">
                        {[lead.primaryNo, lead.project].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </div>
                    {isSel && (
                      <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      </span>
                    )}
                  </button>
                );
              })}
          </div>

          <div>
            <label className="text-xs font-medium text-gray-600 mb-1 block">
              Note (optional)
            </label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Say something about this lead…"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex gap-2 px-5 pb-5">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            onClick={handleShare}
            disabled={!selected || sending}
            className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {sending ? 'Sharing…' : 'Share lead'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ChatClient() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('dm');
  const [employees, setEmployees] = useState<ChatUser[]>([]);
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingFile, setUploadingFile] = useState<File | null>(null);
  const [activeDM, setActiveDM] = useState<ChatUser | null>(null);
  const [activeGroup, setActiveGroup] = useState<ChatGroup | null>(null);

  // Lead-sharing
  const [leads, setLeads] = useState<Lead[]>([]);
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [showShareLead, setShowShareLead] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadUsers = async () => {
      const emps = await getEmployees();
      const admins = await getAdmins();
      const currentEmail = user?.email;
      const allUsers = [...emps, ...admins].filter((u) => u.email !== currentEmail) as ChatUser[];
      setEmployees(allUsers);
      if (allUsers.length > 0) setActiveDM(allUsers[0]!);
    };
    loadUsers();
  }, [user?.email]);

  useEffect(() => {
    if (!user?.email) return;
    return subscribeToGroups(user.email, setGroups);
  }, [user?.email]);

  /**
   * Load leads lazily the first time the picker is opened. Keeping this
   * out of the initial mount avoids paying for a full leads fetch when
   * the user just wants to chat.
   */
  const ensureLeadsLoaded = async () => {
    if (leads.length > 0 || leadsLoading) return;
    setLeadsLoading(true);
    try {
      const rows = await getLeads();
      setLeads(rows);
    } catch (err) {
      console.error('Failed to load leads for chat', err);
    } finally {
      setLeadsLoading(false);
    }
  };

  const openShareLead = () => {
    const convId = getConvId();
    if (!convId) {
      setSendError('Select a conversation first.');
      return;
    }
    ensureLeadsLoaded();
    setShowShareLead(true);
  };

  const handleShareLead = async (lead: Lead, note: string) => {
    const email = user?.email;
    const senderName = user?.displayName || email?.split('@')[0] || 'Me';
    if (!email) {
      setSendError('Not logged in. Please refresh.');
      return;
    }
    const convId = getConvId();
    if (!convId) {
      setSendError('Select a conversation first.');
      return;
    }
    const leadRef: ChatLeadRef = {
      id: lead.id,
      name: lead.name || 'Lead',
      primaryNo: lead.primaryNo || '',
      project: lead.project || lead.propertyTitle || '',
      source: lead.source || '',
      status: lead.status || '',
      leadStage: lead.leadStage || '',
      assignedTo: lead.assignedTo || lead.salesAgent || '',
    };
    try {
      if (tab === 'dm' && activeDM?.email) {
        await sendMessage(convId, email, senderName, note, undefined, leadRef);
      } else if (tab === 'groups' && activeGroup?.id) {
        await sendGroupMessage(activeGroup.id, email, senderName, note, undefined, leadRef);
      }
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Failed to share lead.');
    }
  };

  useEffect(() => {
    if (tab !== 'dm' || !user?.email || !activeDM?.email) return;
    setMessages([]);
    return subscribeToMessages(getConversationId(user.email, activeDM.email), setMessages);
  }, [tab, user?.email, activeDM?.email]);

  useEffect(() => {
    if (tab !== 'groups' || !activeGroup?.id) return;
    setMessages([]);
    return subscribeToGroupMessages(activeGroup.id, setMessages);
  }, [tab, activeGroup?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const getConvId = () => {
    if (tab === 'dm' && user?.email && activeDM?.email)
      return getConversationId(user.email, activeDM.email);
    return activeGroup?.id ?? null;
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.email) return;
    const convId = getConvId();
    if (!convId) { setSendError('Select a conversation first.'); return; }

    const senderName = user.displayName || user.email.split('@')[0] || 'Me';
    setSendError('');
    setUploadingFile(file);
    setUploadProgress(0);

    try {
      const chatFile = await uploadChatFile(convId, file, setUploadProgress);
      if (tab === 'dm' && activeDM?.email) {
        await sendMessage(convId, user.email, senderName, '', chatFile);
      } else if (tab === 'groups' && activeGroup?.id) {
        await sendGroupMessage(activeGroup.id, user.email, senderName, '', chatFile);
      }
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploadingFile(null);
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || sending) return;

    const email = user?.email;
    const senderName = user?.displayName || email?.split('@')[0] || 'Me';

    if (!email) { setSendError('Not logged in. Please refresh.'); return; }
    if (tab === 'dm' && !activeDM) { setSendError('Select an employee to message.'); return; }
    if (tab === 'groups' && !activeGroup) { setSendError('Select a group to message.'); return; }

    setSending(true);
    setSendError('');
    setDraft('');

    try {
      if (tab === 'dm' && activeDM?.email) {
        await sendMessage(getConversationId(email, activeDM.email), email, senderName, text);
      } else if (tab === 'groups' && activeGroup?.id) {
        await sendGroupMessage(activeGroup.id, email, senderName, text);
      }
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : 'Failed to send. Check Firestore rules.');
      setDraft(text);
    } finally {
      setSending(false);
    }
  };

  const handleCreateGroup = async (name: string, members: string[]) => {
    if (!user?.email) return;
    const id = await createGroup(name, members, user.email);
    setTab('groups');
    setActiveGroup({ id, name, members, createdBy: user.email, createdAt: null });
  };

  const nameByEmail = new Map(employees.map((e) => [e.email, e.name]));
  const filteredEmployees = employees.filter((e) =>
    e.name.toLowerCase().includes(search.toLowerCase()) || e.email.toLowerCase().includes(search.toLowerCase()));
  const filteredGroups = groups.filter((g) => g.name.toLowerCase().includes(search.toLowerCase()));
  const activeTitle = tab === 'dm' ? activeDM?.name : activeGroup?.name;
  const activePlaceholder = tab === 'dm'
    ? (activeDM ? `Message ${activeDM.name}…` : 'Select someone to chat')
    : (activeGroup ? `Message ${activeGroup.name}…` : 'Select a group to chat');

  const groupMembersLabel = (g: ChatGroup) =>
    g.members.slice(0, 3).map((e) => nameByEmail.get(e) ?? e.split('@')[0]).join(', ') +
    (g.members.length > 3 ? ` +${g.members.length - 3}` : '');

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
      {/* Hidden file input */}
      <input ref={fileInputRef} type="file" className="hidden"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar"
        onChange={handleFileSelect} />

      <div className="flex h-[calc(100vh-8.5rem)] min-h-[620px]">

        {/* ── Sidebar ── */}
        <aside className="w-[280px] border-r border-gray-200 flex flex-col bg-gray-50/40 flex-shrink-0">
          <div className="flex border-b border-gray-200 bg-white">
            {(['dm', 'groups'] as Tab[]).map((t) => (
              <button key={t} onClick={() => { setTab(t); setSearch(''); }}
                className={`flex-1 py-3 text-sm font-medium transition-colors border-b-2 ${tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
                {t === 'dm' ? 'Direct Messages' : 'Groups'}
              </button>
            ))}
          </div>

          <div className="p-3 border-b border-gray-100 bg-white flex items-center gap-2">
            <div className="relative flex-1">
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder={tab === 'dm' ? 'Search employees…' : 'Search groups…'}
                className="w-full border border-gray-200 rounded-lg pl-8 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50" />
              <svg className="w-4 h-4 text-gray-400 absolute left-2.5 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            {tab === 'groups' && (
              <button onClick={() => setShowCreateGroup(true)}
                className="w-9 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center flex-shrink-0" title="Create group">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {tab === 'dm' && (
              <>
                {filteredEmployees.length === 0 && <p className="text-xs text-gray-400 text-center mt-10">No employees found</p>}
                {filteredEmployees.map((emp) => {
                  const isActive = activeDM?.id === emp.id;
                  const role = 'role' in emp ? emp.role : 'Admin';
                  return (
                    <button key={emp.id} type="button" onClick={() => { setActiveDM(emp); setMessages([]); }}
                      className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${isActive ? 'bg-blue-600' : 'hover:bg-white'}`}>
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-white text-xs flex-shrink-0 ${isActive ? 'bg-white/20' : avatarColor(emp.email)}`}>
                        {initials(emp.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-semibold truncate ${isActive ? 'text-white' : 'text-gray-900'}`}>{emp.name}</p>
                        <p className={`text-xs truncate mt-0.5 ${isActive ? 'text-blue-100' : 'text-gray-400'}`}>{role}</p>
                      </div>
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${('status' in emp && emp.status === 'Active') ? 'bg-emerald-400' : 'bg-gray-300'}`} />
                    </button>
                  );
                })}
              </>
            )}

            {tab === 'groups' && (
              <>
                {filteredGroups.length === 0 && (
                  <div className="flex flex-col items-center mt-12 px-4 text-center">
                    <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                      <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a4 4 0 00-4-4h-1M9 20H4v-2a4 4 0 014-4h1m4-4a4 4 0 10-8 0 4 4 0 008 0zm6 0a3 3 0 10-6 0 3 3 0 006 0z" />
                      </svg>
                    </div>
                    <p className="text-sm text-gray-500 font-medium">No groups yet</p>
                    <p className="text-xs text-gray-400 mt-1">Click + to create a group</p>
                  </div>
                )}
                {filteredGroups.map((grp) => {
                  const isActive = activeGroup?.id === grp.id;
                  return (
                    <button key={grp.id} type="button" onClick={() => { setActiveGroup(grp); setMessages([]); }}
                      className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${isActive ? 'bg-blue-600' : 'hover:bg-white'}`}>
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-white text-xs flex-shrink-0 ${isActive ? 'bg-white/20' : 'bg-violet-500'}`}>
                        {initials(grp.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-semibold truncate ${isActive ? 'text-white' : 'text-gray-900'}`}>{grp.name}</p>
                        <p className={`text-xs truncate mt-0.5 ${isActive ? 'text-blue-100' : 'text-gray-400'}`}>
                          {grp.lastMessage || groupMembersLabel(grp)}
                        </p>
                      </div>
                      <span className={`text-[10px] font-medium flex-shrink-0 ${isActive ? 'text-blue-100' : 'text-gray-400'}`}>{grp.members.length}m</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>
        </aside>

        {/* ── Conversation ── */}
        <section className="flex-1 flex flex-col bg-white min-w-0">

          {/* Header */}
          <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between bg-white flex-shrink-0">
            {activeTitle ? (
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold text-white text-xs flex-shrink-0 ${tab === 'groups' ? 'bg-violet-500' : (activeDM ? avatarColor(activeDM.email) : 'bg-gray-300')}`}>
                  {initials(activeTitle)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{activeTitle}</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {tab === 'dm' ? `${activeDM ? ('role' in activeDM ? activeDM.role : 'Admin') : ''} · ${activeDM && 'status' in activeDM ? activeDM.status : 'Active'}` : `${activeGroup?.members.length} members`}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-400">{tab === 'dm' ? 'Select an employee to chat' : 'Select or create a group'}</p>
            )}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-6 py-5 bg-[#f8f9fb] space-y-3">
            {messages.length === 0 && activeTitle && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className={`w-14 h-14 rounded-full flex items-center justify-center text-white font-bold text-lg mb-3 ${tab === 'groups' ? 'bg-violet-500' : (activeDM ? avatarColor(activeDM.email) : 'bg-gray-300')}`}>
                  {initials(activeTitle)}
                </div>
                <p className="text-sm font-medium text-gray-700">{activeTitle}</p>
                <p className="text-xs text-gray-400 mt-1">No messages yet. Say hello!</p>
              </div>
            )}
            {messages.map((m) => <MessageBubble key={m.id} m={m} isMe={m.senderId === user?.email} />)}
            <div ref={bottomRef} />
          </div>

          {/* Upload progress */}
          {uploadingFile && uploadProgress !== null && (
            <UploadBar file={uploadingFile} progress={uploadProgress} />
          )}

          {/* Input */}
          <div className="border-t border-gray-200 bg-white px-4 py-3 flex-shrink-0">
            {sendError && (
              <div className="mb-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600 flex items-center justify-between">
                <span>{sendError}</span>
                <button onClick={() => setSendError('')} className="ml-2 text-red-400 hover:text-red-600">✕</button>
              </div>
            )}
            <div className="flex items-center gap-2">
              {/* Attach button */}
              <button type="button" onClick={() => fileInputRef.current?.click()}
                disabled={sending || uploadProgress !== null}
                title="Attach file"
                className="w-9 h-9 rounded-xl border border-gray-200 hover:bg-gray-100 disabled:opacity-40 text-gray-500 flex items-center justify-center flex-shrink-0 transition-colors">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
              </button>

              {/* Share lead button */}
              <button
                type="button"
                onClick={openShareLead}
                disabled={sending || uploadProgress !== null}
                title="Share lead"
                className="w-9 h-9 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 text-blue-600 flex items-center justify-center flex-shrink-0 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                  />
                </svg>
              </button>

              <input value={draft} onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                placeholder={activePlaceholder} disabled={sending}
                className="flex-1 border border-gray-200 bg-gray-50 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white disabled:opacity-50 transition-colors" />

              {/* Send button */}
              <button type="button" onClick={handleSend} disabled={!draft.trim() || sending}
                className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center flex-shrink-0 transition-colors">
                {sending ? (
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M22 2L11 13" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M22 2l-7 20-4-9-9-4 20-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>

      {showCreateGroup && (
        <CreateGroupModal employees={employees} currentEmail={user?.email ?? ''}
          onClose={() => setShowCreateGroup(false)} onCreate={handleCreateGroup} />
      )}

      {showShareLead && (
        <ShareLeadModal
          leads={leads}
          loading={leadsLoading}
          onClose={() => setShowShareLead(false)}
          onShare={handleShareLead}
        />
      )}
    </div>
  );
}
