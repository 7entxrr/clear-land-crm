'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { getEmployees } from '@/lib/firestore/employees';
import { getLeads } from '@/lib/firestore/leads';
import { getChannelPartners } from '@/lib/firestore/channelPartners';

// ── types ────────────────────────────────────────────────────────────────────

type FolderId = 'inbox' | 'sent' | 'draft' | 'spam' | 'trash' | 'starred' | 'important';

interface GmailEmail {
  id: string;
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  snippet: string;
  date: Date;
  dateLabel: string;
  unread: boolean;
  starred: boolean;
  important: boolean;
  labelIds: string[];
}

interface RecipientEntry {
  email: string;
  label: string;
  source: 'employee' | 'lead' | 'partner';
  selected: boolean;
}

interface ExcelRecipient {
  name: string;
  email: string;
  [key: string]: string;
}

interface BulkSendProgress {
  sending: boolean;
  sentCount: number;
  totalCount: number;
  failedEmails: string[];
  done: boolean;
  error: string;
}

// ── constants ────────────────────────────────────────────────────────────────

const FOLDER_LABEL: Record<FolderId, string> = {
  inbox: 'INBOX',
  sent: 'SENT',
  draft: 'DRAFT',
  spam: 'SPAM',
  trash: 'TRASH',
  starred: 'STARRED',
  important: 'IMPORTANT',
};

const FOLDERS: Array<{ id: FolderId; label: string; icon: React.ReactNode }> = [
  {
    id: 'inbox',
    label: 'Inbox',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 13V7a2 2 0 00-2-2H6a2 2 0 00-2 2v6m16 0l-2 2H8l-2-2m16 0v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6" />
      </svg>
    ),
  },
  {
    id: 'sent',
    label: 'Sent',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
      </svg>
    ),
  },
  {
    id: 'draft',
    label: 'Drafts',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
    ),
  },
  {
    id: 'spam',
    label: 'Spam',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    id: 'trash',
    label: 'Trash',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
      </svg>
    ),
  },
  {
    id: 'starred',
    label: 'Starred',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.518 4.674a1 1 0 00.95.69h4.913c.969 0 1.371 1.24.588 1.81l-3.976 2.89a1 1 0 00-.364 1.118l1.518 4.674c.3.921-.755 1.688-1.538 1.118l-3.976-2.89a1 1 0 00-1.176 0l-3.976 2.89c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.364-1.118L2.98 10.1c-.783-.57-.38-1.81.588-1.81h4.913a1 1 0 00.95-.69l1.518-4.674z" />
      </svg>
    ),
  },
  {
    id: 'important',
    label: 'Important',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      </svg>
    ),
  },
];

const GMAIL_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
// gmail.modify covers read + mark-as-read + send
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
const CLIENT_ID = process.env.NEXT_PUBLIC_GMAIL_CLIENT_ID ?? '';

// ── helpers ───────────────────────────────────────────────────────────────────

function parseFrom(from: string): { name: string; email: string } {
  const m = from.match(/^"?([^"<]*?)"?\s*<([^>]+)>$/);
  if (m) return { name: m[1].trim() || m[2].split('@')[0], email: m[2].trim() };
  if (from.includes('@')) return { name: from.split('@')[0], email: from };
  return { name: from, email: '' };
}

function decodeB64(str: string): string {
  try {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeRaw(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const binary = Array.from(bytes, b => String.fromCharCode(b)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function extractBody(payload: unknown): { html: string; text: string } {
  let html = '';
  let text = '';
  function walk(p: unknown): void {
    if (!p || typeof p !== 'object') return;
    const part = p as Record<string, unknown>;
    const body = part.body as Record<string, string> | undefined;
    if (part.mimeType === 'text/html' && body?.data) html = decodeB64(body.data);
    else if (part.mimeType === 'text/plain' && body?.data && !text) text = decodeB64(body.data);
    (part.parts as unknown[] | undefined)?.forEach(walk);
  }
  walk(payload);
  return { html, text };
}

function fmtDate(ms: string | number): string {
  const d = new Date(typeof ms === 'string' ? Number(ms) : ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  if (now.getTime() - d.getTime() < 7 * 86_400_000)
    return d.toLocaleDateString('en-IN', { weekday: 'short' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function hdr(headers: Array<{ name: string; value: string }>, name: string): string {
  return headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';
}

// ── Gmail API ─────────────────────────────────────────────────────────────────

class AuthError extends Error { status = 401; }
class ScopeError extends Error { status = 403; }

// Bump this whenever GMAIL_SCOPE changes — clears stale tokens automatically
const SCOPE_VERSION = 'v2-modify';

async function gFetch(
  token: string,
  path: string,
  params: Record<string, string | string[]> = {},
): Promise<Record<string, unknown>> {
  const url = new URL(`${GMAIL_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) v.forEach(x => url.searchParams.append(k, x));
    else url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new AuthError('Session expired');
  if (!res.ok) throw new Error(`Gmail API error ${res.status}`);
  return res.json() as Promise<Record<string, unknown>>;
}

async function gPost(
  token: string,
  path: string,
  body: unknown,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${GMAIL_BASE}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.status === 401) throw new AuthError('Session expired');
  if (!res.ok) {
    const err = await res.json().catch(() => ({})) as Record<string, unknown>;
    const msg = (err.error as Record<string, string> | undefined)?.message ?? `Gmail API error ${res.status}`;
    if (res.status === 403 && msg.toLowerCase().includes('insufficient')) throw new ScopeError(msg);
    throw new Error(msg);
  }
  return res.json() as Promise<Record<string, unknown>>;
}

async function fetchProfile(token: string): Promise<string> {
  const d = await gFetch(token, '/profile');
  return (d.emailAddress as string) ?? '';
}

async function fetchMsgList(
  token: string,
  label: string,
  pageToken?: string,
): Promise<{ ids: string[]; nextPageToken?: string }> {
  const params: Record<string, string> = { labelIds: label, maxResults: '50' };
  if (pageToken) params.pageToken = pageToken;
  const d = await gFetch(token, '/messages', params);
  const messages = (d.messages as Array<{ id: string }> | undefined) ?? [];
  return { ids: messages.map(m => m.id), nextPageToken: d.nextPageToken as string | undefined };
}

async function fetchMsgMeta(token: string, id: string): Promise<GmailEmail | null> {
  try {
    const d = await gFetch(token, `/messages/${id}`, {
      format: 'metadata',
      metadataHeaders: ['From', 'To', 'Subject', 'Date'],
    });
    const headers = ((d.payload as Record<string, unknown> | undefined)?.headers ?? []) as Array<{ name: string; value: string }>;
    const from = parseFrom(hdr(headers, 'From'));
    const labelIds = (d.labelIds as string[]) ?? [];
    return {
      id: d.id as string,
      fromName: from.name,
      fromEmail: from.email,
      to: hdr(headers, 'To'),
      subject: hdr(headers, 'Subject') || '(no subject)',
      snippet: (d.snippet as string) ?? '',
      date: new Date(Number(d.internalDate)),
      dateLabel: fmtDate(d.internalDate as string),
      unread: labelIds.includes('UNREAD'),
      starred: labelIds.includes('STARRED'),
      important: labelIds.includes('IMPORTANT'),
      labelIds,
    };
  } catch {
    return null;
  }
}

async function fetchMsgBody(token: string, id: string): Promise<{ html: string; text: string }> {
  const d = await gFetch(token, `/messages/${id}`, { format: 'full' });
  return extractBody(d.payload);
}

async function markAsRead(token: string, id: string): Promise<void> {
  await gPost(token, `/messages/${id}/modify`, { removeLabelIds: ['UNREAD'] });
}

async function sendMessage(
  token: string,
  from: string,
  to: string,
  subject: string,
  body: string,
  cc?: string,
): Promise<void> {
  const lines: string[] = [
    `From: ${from}`,
    `To: ${to}`,
    ...(cc ? [`Cc: ${cc}`] : []),
    `Subject: ${subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    '',       // required blank line — separates headers from body (RFC 2822)
    body,
  ];

  await gPost(token, '/messages/send', { raw: encodeRaw(lines.join('\r\n')) });
}

async function batchMeta(token: string, ids: string[]): Promise<GmailEmail[]> {
  const result: GmailEmail[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = await Promise.all(ids.slice(i, i + 10).map(id => fetchMsgMeta(token, id)));
    result.push(...(chunk.filter(Boolean) as GmailEmail[]));
  }
  return result;
}

// ── token storage with localStorage + expiry ──────────────────────────────────

const TOKEN_KEY       = 'gmail_token';
const EMAIL_KEY       = 'gmail_email';
const SCOPE_KEY       = 'gmail_scope_version';
const EXPIRY_KEY      = 'gmail_token_expiry';
const TOKEN_TTL_MS    = 55 * 60 * 1000;

function saveToken(token: string, email: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(EMAIL_KEY, email);
  localStorage.setItem(SCOPE_KEY, SCOPE_VERSION);
  localStorage.setItem(EXPIRY_KEY, String(Date.now() + TOKEN_TTL_MS));
}

function loadToken(): { token: string; email: string } | null {
  if (typeof window === 'undefined') return null;
  const token   = localStorage.getItem(TOKEN_KEY);
  const email   = localStorage.getItem(EMAIL_KEY) ?? '';
  const version = localStorage.getItem(SCOPE_KEY);
  const expiry  = Number(localStorage.getItem(EXPIRY_KEY) ?? 0);
  if (!token || version !== SCOPE_VERSION) { clearToken(); return null; }
  if (Date.now() > expiry) return null;
  return { token, email };
}

function clearToken(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(EMAIL_KEY);
  localStorage.removeItem(SCOPE_KEY);
  localStorage.removeItem(EXPIRY_KEY);
}

function isTokenExpired(): boolean {
  if (typeof window === 'undefined') return false;
  const expiry = Number(localStorage.getItem(EXPIRY_KEY) ?? 0);
  return Date.now() > expiry;
}

// ── template variable substitution ────────────────────────────────────────────

function substituteTemplate(template: string, data: Record<string, string>): string {
  let result = template;
  for (const [key, value] of Object.entries(data)) {
    const regex = new RegExp(`\\$${key}`, 'gi');
    result = result.replace(regex, value || '');
  }
  return result;
}

function parseExcelFile(file: File): Promise<ExcelRecipient[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result as ArrayBuffer;
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!sheet) { reject(new Error('No sheet found')); return; }
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

        const recipients = rows
          .map(row => {
            const name = String(row.name || row.Name || row.NAME || '').trim();
            const email = String(row.email || row.Email || row.EMAIL || '').trim();
            if (!email) return null;
            return { name, email, ...row } as ExcelRecipient;
          })
          .filter((r): r is ExcelRecipient => r !== null);

        if (recipients.length === 0) {
          reject(new Error('No valid recipients found (need "name" and "email" columns)'));
          return;
        }
        resolve(recipients);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

// ── sub-components ────────────────────────────────────────────────────────────

function ConnectScreen({ onConnect, error }: { onConnect: () => void; error: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-[calc(100vh-8.5rem)] min-h-[520px] bg-white rounded-lg shadow-sm border border-gray-100">
      <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mb-6">
        <svg className="w-8 h-8 text-red-500" viewBox="0 0 24 24" fill="currentColor">
          <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
        </svg>
      </div>
      <h2 className="text-xl font-semibold text-gray-800 mb-2">Connect your Gmail</h2>
      <p className="text-sm text-gray-500 mb-8 text-center max-w-xs">
        Sign in with Google to read and send emails directly in this CRM.
      </p>
      {error && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2 mb-4 max-w-xs text-center">
          {error}
        </p>
      )}
      <button
        onClick={onConnect}
        className="flex items-center gap-3 bg-white border border-gray-300 rounded-lg px-6 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 shadow-sm transition-colors"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        Sign in with Google
      </button>
      {!CLIENT_ID && (
        <p className="mt-6 text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2 max-w-sm text-center">
          Set <code className="font-mono">NEXT_PUBLIC_GMAIL_CLIENT_ID</code> in{' '}
          <code className="font-mono">.env.local</code> to enable Gmail login.
        </p>
      )}
    </div>
  );
}

function Spinner({ small }: { small?: boolean }) {
  return (
    <svg
      className={`animate-spin text-blue-500 ${small ? 'w-4 h-4' : 'w-5 h-5'}`}
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

// ── Compose window ────────────────────────────────────────────────────────────

interface ComposeProps {
  from: string;
  onClose: () => void;
  onSend: (to: string, subject: string, body: string, cc: string) => Promise<void>;
}

function ComposeWindow({ from, onClose, onSend }: ComposeProps) {
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [showCc, setShowCc] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    if (!to.trim()) return;
    setSending(true);
    setSendError('');
    try {
      await onSend(to.trim(), subject, body, cc.trim());
      setSent(true);
      setTimeout(onClose, 1500);
    } catch (e: unknown) {
      setSendError((e as Error).message ?? 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-0 right-6 z-50 w-[520px] bg-white rounded-t-xl shadow-2xl border border-gray-200 flex flex-col"
      style={{ maxHeight: '520px' }}
    >
      {/* header */}
      <div className="flex items-center justify-between px-4 py-3 bg-gray-800 rounded-t-xl shrink-0">
        <span className="text-sm font-medium text-white">New Message</span>
        <div className="flex items-center gap-2">
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors"
            title="Discard"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* fields */}
      <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
        {/* From (read-only) */}
        <div className="flex items-center px-4 py-2 gap-2">
          <span className="text-xs text-gray-400 w-10 shrink-0">From</span>
          <span className="text-sm text-gray-600 truncate">{from}</span>
        </div>

        {/* To */}
        <div className="flex items-center px-4 py-2 gap-2">
          <span className="text-xs text-gray-400 w-10 shrink-0">To</span>
          <input
            type="email"
            value={to}
            onChange={e => setTo(e.target.value)}
            placeholder="recipient@email.com"
            className="flex-1 text-sm outline-none text-gray-800 placeholder-gray-300"
            autoFocus
          />
          <button
            onClick={() => setShowCc(v => !v)}
            className="text-xs text-blue-500 hover:text-blue-700 shrink-0"
          >
            Cc
          </button>
        </div>

        {/* Cc */}
        {showCc && (
          <div className="flex items-center px-4 py-2 gap-2">
            <span className="text-xs text-gray-400 w-10 shrink-0">Cc</span>
            <input
              type="text"
              value={cc}
              onChange={e => setCc(e.target.value)}
              placeholder="cc@email.com"
              className="flex-1 text-sm outline-none text-gray-800 placeholder-gray-300"
            />
          </div>
        )}

        {/* Subject */}
        <div className="flex items-center px-4 py-2 gap-2">
          <span className="text-xs text-gray-400 w-10 shrink-0">Sub</span>
          <input
            type="text"
            value={subject}
            onChange={e => setSubject(e.target.value)}
            placeholder="Subject"
            className="flex-1 text-sm outline-none text-gray-800 placeholder-gray-300"
          />
        </div>

        {/* Body */}
        <textarea
          value={body}
          onChange={e => setBody(e.target.value)}
          placeholder="Write your message…"
          className="w-full px-4 py-3 text-sm text-gray-800 outline-none resize-none placeholder-gray-300"
          style={{ minHeight: '200px' }}
        />
      </div>

      {/* footer */}
      <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={handleSend}
            disabled={sending || !to.trim() || sent}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors"
          >
            {sending && <Spinner small />}
            {sent ? 'Sent!' : sending ? 'Sending…' : 'Send'}
          </button>
          {sendError && (
            <span className="text-xs text-red-600">{sendError}</span>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600"
          title="Discard"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      </div>
    </div>
  );
}

// ── Bulk Compose Window ──────────────────────────────────────────────────────

interface BulkComposeProps {
  from: string;
  onClose: () => void;
  onSendBulk: (
    recipients: Array<{ email: string; data: Record<string, string> }>,
    subject: string,
    body: string,
    onProgress: (sent: number, total: number, failedEmail?: string) => void,
  ) => Promise<void>;
}

function BulkComposeWindow({ from, onClose, onSendBulk }: BulkComposeProps) {
  const [crmRecipients, setCrmRecipients] = useState<RecipientEntry[]>([]);
  const [crmLoading, setCrmLoading] = useState(false);
  const [crmError, setCrmError] = useState('');
  const [crmTab, setCrmTab] = useState<'employee' | 'lead' | 'partner'>('employee');
  const [searchQuery, setSearchQuery] = useState('');
  const [manualEmails, setManualEmails] = useState('');
  const [excelRecipients, setExcelRecipients] = useState<ExcelRecipient[]>([]);
  const [excelLoading, setExcelLoading] = useState(false);
  const [excelError, setExcelError] = useState('');
  const [activeSource, setActiveSource] = useState<'crm' | 'manual' | 'excel'>('crm');

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [showTour, setShowTour] = useState(false);

  const [progress, setProgress] = useState<BulkSendProgress>({
    sending: false,
    sentCount: 0,
    totalCount: 0,
    failedEmails: [],
    done: false,
    error: '',
  });

  // Load CRM data on mount
  useEffect(() => {
    setCrmLoading(true);
    setCrmError('');
    Promise.all([
      getEmployees(),
      getLeads(),
      getChannelPartners(),
    ]).then(([employees, leads, partners]) => {
      const entries: RecipientEntry[] = [
        ...employees
          .filter(e => e.email)
          .map(e => ({ email: e.email, label: `${e.name} (Employee)`, source: 'employee' as const, selected: false })),
        ...leads
          .filter(l => l.assignedEmail)
          .map(l => ({ email: l.assignedEmail!, label: `${l.name} (Lead)`, source: 'lead' as const, selected: false })),
        ...partners
          .filter(p => p.email)
          .map(p => ({ email: p.email!, label: `${p.name} (Partner)`, source: 'partner' as const, selected: false })),
      ];
      // Deduplicate by email
      const seen = new Set<string>();
      const deduped = entries.filter(e => {
        const key = e.email.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setCrmRecipients(deduped);
    }).catch(err => setCrmError(err.message ?? 'Failed to load recipients')).finally(() => setCrmLoading(false));
  }, []);

  const filteredRecipients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return crmRecipients
      .filter(r => r.source === crmTab)
      .filter(r => !q || r.label.toLowerCase().includes(q) || r.email.toLowerCase().includes(q));
  }, [crmRecipients, crmTab, searchQuery]);

  const selectedCount = useMemo(
    () => crmRecipients.filter(r => r.selected).length,
    [crmRecipients],
  );

  const handleToggleRecipient = (email: string) => {
    setCrmRecipients(prev =>
      prev.map(r => r.email === email ? { ...r, selected: !r.selected } : r)
    );
  };

  const handleExcelUpload = async (file: File) => {
    setExcelLoading(true);
    setExcelError('');
    try {
      const recipients = await parseExcelFile(file);
      setExcelRecipients(recipients);
      setActiveSource('excel');
    } catch (err) {
      setExcelError((err as Error).message ?? 'Failed to parse Excel file');
    } finally {
      setExcelLoading(false);
    }
  };

  const handleSend = async () => {
    let allRecipients: Array<{ email: string; data: Record<string, string> }> = [];

    if (activeSource === 'crm') {
      const selectedCrm = crmRecipients.filter(r => r.selected);
      allRecipients = selectedCrm.map(r => ({
        email: r.email,
        data: { name: r.label.split(' (')[0], email: r.email },
      }));
    } else if (activeSource === 'manual') {
      const manual = manualEmails
        .split(/[\s,;]+/)
        .map(s => s.trim())
        .filter(s => s.includes('@'));
      allRecipients = [...new Set(manual.map(e => e.toLowerCase()))].map(email => ({
        email,
        data: { name: email.split('@')[0], email },
      }));
    } else if (activeSource === 'excel') {
      allRecipients = excelRecipients.map(r => ({
        email: r.email,
        data: r as Record<string, string>,
      }));
    }

    if (!allRecipients.length || !subject.trim()) return;

    setProgress({ sending: true, sentCount: 0, totalCount: allRecipients.length, failedEmails: [], done: false, error: '' });

    try {
      await onSendBulk(allRecipients, subject, body, (sent, total, failedEmail) => {
        setProgress(p => ({
          ...p,
          sentCount: sent,
          totalCount: total,
          failedEmails: failedEmail ? [...p.failedEmails, failedEmail] : p.failedEmails,
        }));
      });
      setProgress(p => ({ ...p, sending: false, done: true }));
    } catch (e: unknown) {
      setProgress(p => ({ ...p, sending: false, error: (e as Error).message ?? 'Send failed' }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-4xl h-[680px] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 shrink-0">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-gray-900">Bulk Send Emails</h2>
            <button
              onClick={() => setShowTour(!showTour)}
              className="text-sm px-3 py-1 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors flex items-center gap-1.5"
              title="Show guide"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Guide
            </button>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tour overlay */}
        {showTour && (
          <div className="fixed inset-0 z-[100] bg-black/40 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl max-w-lg p-8 space-y-6">
              <div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">How to Bulk Send Emails</h3>
                <p className="text-sm text-gray-600">3 ways to add recipients:</p>
              </div>
              <div className="space-y-4">
                <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <p className="font-semibold text-sm text-blue-900 mb-1">📋 From CRM</p>
                  <p className="text-xs text-blue-800">Select from your Employees, Leads, or Channel Partners</p>
                </div>
                <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                  <p className="font-semibold text-sm text-green-900 mb-1">✏️ Type Emails</p>
                  <p className="text-xs text-green-800">Paste comma-separated email addresses</p>
                </div>
                <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
                  <p className="font-semibold text-sm text-purple-900 mb-1">📊 Excel Upload</p>
                  <p className="text-xs text-purple-800">Upload Excel with "name" and "email" columns</p>
                </div>
              </div>
              <div className="space-y-3 pt-2">
                <p className="font-semibold text-sm text-gray-900">Use Template Variables:</p>
                <div className="bg-gray-100 rounded-lg p-3 space-y-2 text-xs font-mono">
                  <p><span className="text-red-600">$name</span> → Recipient&apos;s name</p>
                  <p><span className="text-red-600">$email</span> → Recipient&apos;s email</p>
                  <p className="text-gray-600 mt-3">Example subject: "Hello $name!"</p>
                  <p className="text-gray-600">Becomes: "Hello John!" (for each recipient)</p>
                </div>
              </div>
              <button
                onClick={() => setShowTour(false)}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors"
              >
                Got it, close guide
              </button>
            </div>
          </div>
        )}

        {/* Main content */}
        <div className="flex flex-1 min-h-0 gap-4 p-6">
          {/* Left panel: Recipients */}
          <div className="w-1/2 flex flex-col border border-gray-200 rounded-lg overflow-hidden bg-gray-50">
            {/* Source Tabs */}
            <div className="flex border-b border-gray-200 shrink-0 bg-white">
              {(['crm', 'manual', 'excel'] as const).map(source => (
                <button
                  key={source}
                  onClick={() => { setActiveSource(source); setSearchQuery(''); setExcelError(''); }}
                  className={`flex-1 px-3 py-2 text-sm font-medium transition-colors ${
                    activeSource === source
                      ? 'bg-blue-50 text-blue-700 border-b-2 border-b-blue-600'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  {source === 'crm' ? '📋 CRM' : source === 'manual' ? '✏️ Type' : '📊 Excel'}
                </button>
              ))}
            </div>

            {/* CRM Tab Content */}
            {activeSource === 'crm' && (
              <>
                {/* CRM Source Tabs */}
                <div className="flex border-b border-gray-200 shrink-0">
                  {(['employee', 'lead', 'partner'] as const).map(tab => (
                    <button
                      key={tab}
                      onClick={() => { setCrmTab(tab); setSearchQuery(''); }}
                      className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
                        crmTab === tab
                          ? 'bg-blue-100 text-blue-700'
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {tab === 'employee' ? 'Employees' : tab === 'lead' ? 'Leads' : 'Partners'}
                    </button>
                  ))}
                </div>

                {/* Search */}
                <div className="px-4 py-3 border-b border-gray-200 shrink-0">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Search recipients…"
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Recipients list */}
                {crmLoading ? (
                  <div className="flex-1 flex items-center justify-center text-gray-500">
                    <div className="flex items-center gap-2">
                      <Spinner small />
                      <span className="text-sm">Loading recipients…</span>
                    </div>
                  </div>
                ) : crmError ? (
                  <div className="flex-1 flex items-center justify-center text-red-600 text-sm px-4 text-center">
                    {crmError}
                  </div>
                ) : filteredRecipients.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
                    No recipients found
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto">
                    <ul className="divide-y divide-gray-200">
                      {filteredRecipients.map(r => (
                        <li key={r.email} className="px-4 py-2 hover:bg-gray-100">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={r.selected}
                              onChange={() => handleToggleRecipient(r.email)}
                              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">{r.label}</p>
                              <p className="text-xs text-gray-500 truncate">{r.email}</p>
                            </div>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Selected count */}
                <div className="border-t border-gray-200 px-4 py-2 bg-white text-xs text-gray-600 shrink-0">
                  Selected: {selectedCount} recipient(s)
                </div>
              </>
            )}

            {/* Manual Tab Content */}
            {activeSource === 'manual' && (
              <div className="flex flex-col flex-1 p-4 justify-center">
                <div className="space-y-3">
                  <p className="text-xs font-semibold text-gray-600">Paste email addresses:</p>
                  <textarea
                    value={manualEmails}
                    onChange={e => setManualEmails(e.target.value)}
                    placeholder="email1@example.com&#10;email2@example.com&#10;email3@example.com"
                    className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none flex-1"
                  />
                  <p className="text-xs text-gray-500">Separate emails with commas, spaces, or new lines</p>
                  <p className="text-xs text-gray-600 p-2 bg-blue-50 rounded">
                    Found: {manualEmails.split(/[\s,;]+/).filter(s => s.includes('@')).length} email(s)
                  </p>
                </div>
              </div>
            )}

            {/* Excel Tab Content */}
            {activeSource === 'excel' && (
              <div className="flex flex-col flex-1 p-4 justify-center items-center gap-4">
                {excelRecipients.length === 0 ? (
                  <>
                    <div className="text-center">
                      <svg className="w-12 h-12 text-gray-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <p className="text-sm font-semibold text-gray-900 mb-1">Upload Excel File</p>
                      <p className="text-xs text-gray-600 mb-4">Must have "name" and "email" columns</p>
                    </div>
                    <label className="w-full">
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={(e) => {
                          const file = e.currentTarget.files?.[0];
                          if (file) handleExcelUpload(file);
                        }}
                        className="hidden"
                      />
                      <div className="w-full px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer transition-colors text-center">
                        <p className="text-sm font-medium text-gray-700">Click to upload or drag & drop</p>
                      </div>
                    </label>
                  </>
                ) : (
                  <div className="w-full flex flex-col h-full">
                    <p className="text-xs font-semibold text-gray-600 mb-2">✓ {excelRecipients.length} recipients loaded</p>
                    <div className="flex-1 overflow-y-auto border border-gray-200 rounded-lg">
                      <ul className="divide-y divide-gray-100">
                        {excelRecipients.map((r, i) => (
                          <li key={i} className="px-3 py-2 text-xs">
                            <p className="font-medium text-gray-900">{r.name}</p>
                            <p className="text-gray-500">{r.email}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <label className="mt-3">
                      <input
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        onChange={(e) => {
                          const file = e.currentTarget.files?.[0];
                          if (file) handleExcelUpload(file);
                        }}
                        className="hidden"
                      />
                      <div className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer transition-colors text-center">
                        <p className="text-xs font-medium text-gray-700">Change file</p>
                      </div>
                    </label>
                  </div>
                )}
                {excelError && (
                  <div className="w-full text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {excelError}
                  </div>
                )}
                {excelLoading && (
                  <div className="flex items-center gap-2 text-gray-600">
                    <Spinner small />
                    <span className="text-sm">Parsing file…</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right panel: Compose */}
          <div className="w-1/2 flex flex-col gap-3">
            {/* From */}
            <div>
              <label className="text-xs font-semibold text-gray-600">From</label>
              <p className="text-sm text-gray-700 mt-1 p-2 bg-gray-100 rounded">{from}</p>
            </div>

            {/* Template Variables Hint */}
            <div className="text-xs text-blue-600 bg-blue-50 p-2 rounded border border-blue-200">
              💡 Use <code className="font-mono font-semibold">$name</code> and <code className="font-mono font-semibold">$email</code> for personalization
            </div>

            {/* Subject */}
            <div>
              <label className="text-xs font-semibold text-gray-600">Subject</label>
              <input
                type="text"
                value={subject}
                onChange={e => setSubject(e.target.value)}
                disabled={progress.sending}
                placeholder="e.g., Hello $name!"
                className="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 mt-1 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              />
            </div>

            {/* Body */}
            <div className="flex-1 flex flex-col">
              <label className="text-xs font-semibold text-gray-600">Body</label>
              <textarea
                value={body}
                onChange={e => setBody(e.target.value)}
                disabled={progress.sending}
                placeholder="Hi $name, your email is $email…"
                className="flex-1 text-sm border border-gray-300 rounded-lg px-3 py-2 mt-1 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 resize-none"
              />
            </div>

            {/* Progress or send button */}
            {progress.sending || progress.done ? (
              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                {progress.done ? (
                  <div className="text-center">
                    <div className="text-green-600 text-sm font-semibold mb-2">
                      ✓ Done! Sent {progress.sentCount} of {progress.totalCount} emails.
                    </div>
                    {progress.failedEmails.length > 0 && (
                      <div className="text-left mt-3 max-h-20 overflow-y-auto">
                        <p className="text-xs font-semibold text-red-600 mb-1">Failed emails:</p>
                        <ul className="text-xs text-red-600 space-y-0.5">
                          {progress.failedEmails.map(email => (
                            <li key={email}>• {email}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="text-sm font-semibold text-gray-900 mb-2">
                      Sending {progress.sentCount} / {progress.totalCount}…
                    </div>
                    <div className="w-full bg-gray-300 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-blue-600 h-full transition-all duration-300"
                        style={{ width: `${(progress.sentCount / progress.totalCount) * 100}%` }}
                      />
                    </div>
                    {progress.failedEmails.length > 0 && (
                      <div className="text-xs text-red-600 mt-2">
                        Failed: {progress.failedEmails.join(', ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (() => {
              let recipientCount = 0;
              if (activeSource === 'crm') {
                recipientCount = selectedCount;
              } else if (activeSource === 'manual') {
                recipientCount = manualEmails.split(/[\s,;]+/).filter(s => s.includes('@')).length;
              } else if (activeSource === 'excel') {
                recipientCount = excelRecipients.length;
              }
              return (
                <button
                  onClick={handleSend}
                  disabled={recipientCount === 0 || !subject.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                  Send to {recipientCount} recipient{recipientCount !== 1 ? 's' : ''}
                </button>
              );
            })()}

            {progress.error && (
              <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {progress.error}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── main component ────────────────────────────────────────────────────────────

const EmailClient = () => {
  const [token, setToken] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState('');
  const [emails, setEmails] = useState<GmailEmail[]>([]);
  const [nextPT, setNextPT] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [activeFolder, setActiveFolder] = useState<FolderId>('inbox');
  const [activeFilter, setActiveFilter] = useState<'all' | 'unread'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedBody, setSelectedBody] = useState<{ html: string; text: string } | null>(null);
  const [bodyLoading, setBodyLoading] = useState(false);
  const [showCompose, setShowCompose] = useState(false);
  const [showBulkCompose, setShowBulkCompose] = useState(false);
  const tokenClientRef = useRef<unknown>(null);

  // Restore session from localStorage on mount
  useEffect(() => {
    const saved = loadToken();
    if (saved) {
      setToken(saved.token);
      setUserEmail(saved.email);
    } else {
      clearToken();
    }
  }, []);

  // Silent re-auth if token expired but GIS is available
  useEffect(() => {
    const hadToken = !!localStorage.getItem(TOKEN_KEY);
    const expired  = isTokenExpired();
    if (!hadToken || !expired || token) return;

    const attemptSilentAuth = () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const g = (window as any).google;
      if (!g?.accounts?.oauth2 || !CLIENT_ID) return;

      const client = g.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: GMAIL_SCOPE,
        callback: async (resp: { access_token?: string; error?: string }) => {
          if (!resp.access_token || resp.error) {
            clearToken();
            return;
          }
          const email = await fetchProfile(resp.access_token).catch(() => localStorage.getItem(EMAIL_KEY) ?? '');
          saveToken(resp.access_token, email);
          setToken(resp.access_token);
          setUserEmail(email);
        },
      });
      client.requestAccessToken({ prompt: '' });
    };

    const startTime = Date.now();
    const interval = setInterval(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((window as any).google?.accounts?.oauth2) {
        clearInterval(interval);
        attemptSilentAuth();
      } else if (Date.now() - startTime > 5000) {
        clearInterval(interval);
      }
    }, 200);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Load GIS script once
  useEffect(() => {
    if (document.querySelector('script[src*="accounts.google.com/gsi/client"]')) return;
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }, []);

  const handleTokenExpiry = useCallback(() => {
    clearToken();
    setToken(null);
    setUserEmail('');
    setEmails([]);
    setError('Session expired. Please sign in again.');
  }, []);

  const loadEmails = useCallback(async (tok: string, folder: FolderId, pageToken?: string) => {
    if (pageToken) setLoadingMore(true);
    else { setLoading(true); setEmails([]); setSelectedId(null); setSelectedBody(null); }
    setError('');
    try {
      const { ids, nextPageToken } = await fetchMsgList(tok, FOLDER_LABEL[folder], pageToken);
      if (!ids.length) { setNextPT(undefined); return; }
      const metas = await batchMeta(tok, ids);
      setEmails(prev => pageToken ? [...prev, ...metas] : metas);
      setNextPT(nextPageToken);
    } catch (e: unknown) {
      if (e instanceof AuthError) { handleTokenExpiry(); return; }
      setError((e as Error).message ?? 'Failed to load emails');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [handleTokenExpiry]);

  useEffect(() => {
    if (token) loadEmails(token, activeFolder);
  }, [token, activeFolder, loadEmails]);

  const handleConnect = useCallback(() => {
    if (!CLIENT_ID) { setError('NEXT_PUBLIC_GMAIL_CLIENT_ID not set in .env.local'); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const g = (window as any).google;
    if (!g?.accounts?.oauth2) { setError('Google Identity Services not ready. Refresh and try again.'); return; }
    tokenClientRef.current = g.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: GMAIL_SCOPE,
      callback: async (resp: { access_token?: string; error?: string }) => {
        if (!resp.access_token || resp.error) { setError(resp.error ?? 'Sign-in failed'); return; }
        try {
          const email = await fetchProfile(resp.access_token);
          saveToken(resp.access_token, email);
          setToken(resp.access_token);
          setUserEmail(email);
        } catch { setError('Failed to fetch profile'); }
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (tokenClientRef.current as any).requestAccessToken({ prompt: '' });
  }, []);

  const handleSignOut = useCallback(() => {
    clearToken();
    setToken(null); setUserEmail(''); setEmails([]);
    setSelectedId(null); setSelectedBody(null); setError('');
  }, []);

  const handleSelectEmail = useCallback(async (id: string) => {
    if (!token) return;
    setSelectedId(id);
    setSelectedBody(null);

    // Optimistically mark as read in local state
    setEmails(prev =>
      prev.map(e => e.id === id && e.unread ? { ...e, unread: false } : e)
    );

    // Load body
    setBodyLoading(true);
    try {
      const body = await fetchMsgBody(token, id);
      setSelectedBody(body);
      // Persist mark-as-read to Gmail (fire-and-forget)
      markAsRead(token, id).catch(() => { /* ignore */ });
    } catch (e: unknown) {
      if (e instanceof AuthError) handleTokenExpiry();
    } finally {
      setBodyLoading(false);
    }
  }, [token, handleTokenExpiry]);

  const handleFolderChange = useCallback((folder: FolderId) => {
    setActiveFolder(folder);
    setSelectedId(null);
    setSelectedBody(null);
    setSearchTerm('');
    setActiveFilter('all');
  }, []);

  const handleSendEmail = useCallback(async (to: string, subject: string, body: string, cc: string) => {
    if (!token) throw new Error('Not connected');
    try {
      await sendMessage(token, userEmail, to, subject, body, cc || undefined);
    } catch (e: unknown) {
      if (e instanceof AuthError) { handleTokenExpiry(); throw e; }
      if (e instanceof ScopeError) {
        throw new Error('Permission denied. Please sign out and sign in again to grant send access.');
      }
      throw e;
    }
  }, [token, userEmail, handleTokenExpiry]);

  const handleSendBulk = useCallback(async (
    recipients: Array<{ email: string; data: Record<string, string> }>,
    subject: string,
    body: string,
    onProgress: (sent: number, total: number, failedEmail?: string) => void,
  ) => {
    if (!token) throw new Error('Not connected');
    let sent = 0;
    for (const recipient of recipients) {
      try {
        const personalizedSubject = substituteTemplate(subject, recipient.data);
        const personalizedBody = substituteTemplate(body, recipient.data);
        await sendMessage(token, userEmail, recipient.email, personalizedSubject, personalizedBody);
        sent++;
        onProgress(sent, recipients.length);
      } catch (e: unknown) {
        if (e instanceof AuthError) { handleTokenExpiry(); throw e; }
        onProgress(sent, recipients.length, recipient.email);
      }
    }
  }, [token, userEmail, handleTokenExpiry]);

  // Filter emails based on activeFilter and search
  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return emails
      .filter(e => activeFilter === 'all' || e.unread)
      .filter(e =>
        !q || [e.fromName, e.fromEmail, e.subject, e.snippet].some(v => v.toLowerCase().includes(q))
      );
  }, [emails, activeFilter, searchTerm]);

  const selected = useMemo(() => emails.find(e => e.id === selectedId) ?? null, [emails, selectedId]);

  // Unread count across the currently loaded folder emails
  const unreadCount = useMemo(() => emails.filter(e => e.unread).length, [emails]);

  if (!token) {
    return <ConnectScreen onConnect={handleConnect} error={error} />;
  }

  return (
    <>
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
        <div className="flex h-[calc(100vh-8.5rem)] min-h-[520px]">

          {/* ── sidebar ───────────────────────────────────────── */}
          <aside className="w-60 border-r border-gray-200 bg-gray-50/60 flex flex-col shrink-0">
            {/* account */}
            <div className="p-4 border-b border-gray-200">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                  {userEmail ? userEmail[0].toUpperCase() : 'G'}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-gray-800 truncate">{userEmail || 'Gmail'}</p>
                  <p className="text-xs text-gray-400">Connected</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowCompose(true)}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Compose
                </button>
                <button
                  onClick={() => setShowBulkCompose(true)}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors"
                  title="Bulk Send"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  Bulk
                </button>
              </div>
            </div>

            {/* folders */}
            <div className="flex-1 overflow-y-auto p-3">
              <p className="text-xs font-semibold text-gray-400 px-2 mb-2 uppercase tracking-wider">Mailbox</p>
              <ul className="space-y-0.5">
                {FOLDERS.slice(0, 5).map(f => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => handleFolderChange(f.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-colors ${
                        activeFolder === f.id
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={activeFolder === f.id ? 'text-blue-600' : 'text-gray-400'}>
                          {f.icon}
                        </span>
                        <span className="font-medium">{f.label}</span>
                      </span>
                      {f.id === 'inbox' && unreadCount > 0 && (
                        <span className="text-xs px-1.5 py-0.5 rounded-full bg-blue-600 text-white font-medium">
                          {unreadCount}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>

              <p className="text-xs font-semibold text-gray-400 px-2 mt-4 mb-2 uppercase tracking-wider">More</p>
              <ul className="space-y-0.5">
                {FOLDERS.slice(5).map(f => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => handleFolderChange(f.id)}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors ${
                        activeFolder === f.id
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <span className={activeFolder === f.id ? 'text-blue-600' : 'text-gray-400'}>
                        {f.icon}
                      </span>
                      <span className="font-medium">{f.label}</span>
                    </button>
                  </li>
                ))}
              </ul>

              <div className="mt-4 pt-4 border-t border-gray-200">
                <button
                  onClick={handleSignOut}
                  className="w-full text-xs text-gray-400 hover:text-gray-600 py-1.5 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  Sign out
                </button>
              </div>
            </div>
          </aside>

          {/* ── email list ─────────────────────────────────────── */}
          <section className="w-[380px] border-r border-gray-200 flex flex-col shrink-0">
            {/* list header */}
            <div className="p-3 border-b border-gray-200 space-y-2">
              <div className="flex items-center justify-between">
                <div className="inline-flex rounded-lg bg-gray-100 p-1">
                  <button
                    type="button"
                    onClick={() => setActiveFilter('all')}
                    className={`px-3 py-1.5 text-xs rounded-md font-medium transition-colors ${
                      activeFilter === 'all' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveFilter('unread')}
                    className={`px-3 py-1.5 text-xs rounded-md font-medium flex items-center gap-1.5 transition-colors ${
                      activeFilter === 'unread' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Unread
                    {unreadCount > 0 && (
                      <span className={`text-xs px-1.5 py-0.5 rounded-full font-medium ${
                        activeFilter === 'unread'
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-300 text-gray-600'
                      }`}>
                        {unreadCount}
                      </span>
                    )}
                  </button>
                </div>
                <button
                  onClick={() => loadEmails(token, activeFolder)}
                  disabled={loading}
                  className="p-1.5 rounded hover:bg-gray-100 text-gray-500 disabled:opacity-40"
                  title="Refresh"
                >
                  <svg className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v6h6M20 20v-6h-6" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 11a8 8 0 00-14.909-3M4 13a8 8 0 0014.909 3" />
                  </svg>
                </button>
              </div>

              <div className="relative">
                <input
                  value={searchTerm}
                  onChange={e => { setSearchTerm(e.target.value); }}
                  placeholder="Search emails…"
                  className="w-full border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <svg className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {/* list body */}
            <div className="flex-1 overflow-y-auto">
              {error && (
                <div className="m-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}
              {loading ? (
                <div className="flex flex-col items-center justify-center h-40 gap-3">
                  <Spinner />
                  <p className="text-xs text-gray-400">Loading emails…</p>
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 gap-2">
                  <svg className="w-8 h-8 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  <p className="text-sm text-gray-400">
                    {activeFilter === 'unread' ? 'No unread emails' : 'No emails found'}
                  </p>
                  {activeFilter === 'unread' && (
                    <button
                      onClick={() => setActiveFilter('all')}
                      className="text-xs text-blue-500 hover:text-blue-700"
                    >
                      Show all emails
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <ul>
                    {filtered.map(e => (
                      <li key={e.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectEmail(e.id)}
                          className={`w-full text-left px-4 py-3 border-b border-gray-100 hover:bg-gray-50 transition-colors ${
                            selectedId === e.id ? 'bg-blue-50/70 border-l-2 border-l-blue-500' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {e.unread
                                  ? <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                                  : <span className="w-2 h-2 shrink-0" />}
                                <p className={`text-sm truncate ${e.unread ? 'font-semibold text-gray-900' : 'font-medium text-gray-600'}`}>
                                  {e.fromName || e.fromEmail}
                                </p>
                                {e.starred && (
                                  <svg className="w-3.5 h-3.5 text-amber-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.518 4.674a1 1 0 00.95.69h4.913c.969 0 1.371 1.24.588 1.81l-3.976 2.89a1 1 0 00-.364 1.118l1.518 4.674c.3.921-.755 1.688-1.538 1.118l-3.976-2.89a1 1 0 00-1.176 0l-3.976 2.89c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.364-1.118L2.98 10.1c-.783-.57-.38-1.81.588-1.81h4.913a1 1 0 00.95-.69l1.518-4.674z" />
                                  </svg>
                                )}
                              </div>
                              <p className={`text-xs truncate mt-0.5 ${e.unread ? 'text-gray-800 font-medium' : 'text-gray-500'}`}>
                                {e.subject}
                              </p>
                              <p className="text-xs text-gray-400 truncate mt-0.5">{e.snippet}</p>
                            </div>
                            <span className="text-xs text-gray-400 shrink-0 mt-0.5">{e.dateLabel}</span>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {nextPT && (
                    <div className="p-3 flex justify-center">
                      <button
                        onClick={() => loadEmails(token, activeFolder, nextPT)}
                        disabled={loadingMore}
                        className="text-sm text-blue-600 hover:text-blue-800 font-medium flex items-center gap-2 disabled:opacity-50"
                      >
                        {loadingMore && <Spinner small />}
                        {loadingMore ? 'Loading…' : 'Load more'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* ── email reader ─────────────────────────────────────── */}
          <section className="flex-1 flex flex-col min-w-0">
            {selected ? (
              <>
                {/* reader header */}
                <div className="px-6 py-4 border-b border-gray-200">
                  <h3 className="text-base font-semibold text-gray-900 mb-3">{selected.subject}</h3>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-semibold shrink-0">
                        {(selected.fromName || selected.fromEmail)[0]?.toUpperCase() ?? '?'}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">{selected.fromName || selected.fromEmail}</p>
                        <p className="text-xs text-gray-500">{selected.fromEmail}</p>
                        {selected.to && <p className="text-xs text-gray-400 mt-0.5">To: {selected.to}</p>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-gray-400">
                        {selected.date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {/* Reply button */}
                      <button
                        onClick={() => setShowCompose(true)}
                        className="flex items-center gap-1.5 text-xs border border-gray-200 rounded-lg px-3 py-1.5 text-gray-600 hover:bg-gray-50 transition-colors"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                        </svg>
                        Reply
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-1 mt-2 flex-wrap">
                    {selected.unread && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 font-medium">Unread</span>
                    )}
                    {selected.starred && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">Starred</span>
                    )}
                    {selected.important && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-700 font-medium">Important</span>
                    )}
                  </div>
                </div>

                {/* reader body */}
                <div className="flex-1 overflow-y-auto px-6 py-4">
                  {bodyLoading ? (
                    <div className="flex items-center justify-center h-32 gap-3">
                      <Spinner />
                      <span className="text-sm text-gray-400">Loading email…</span>
                    </div>
                  ) : selectedBody ? (
                    selectedBody.html ? (
                      <iframe
                        srcDoc={selectedBody.html}
                        className="w-full border-0 rounded-lg"
                        style={{ minHeight: '400px', height: '100%' }}
                        sandbox="allow-same-origin"
                        title="Email content"
                      />
                    ) : (
                      <pre className="text-sm text-gray-700 whitespace-pre-wrap font-sans leading-relaxed">
                        {selectedBody.text || selected.snippet}
                      </pre>
                    )
                  ) : (
                    <p className="text-sm text-gray-500">{selected.snippet}</p>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-3">
                <svg className="w-12 h-12 text-gray-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <p className="text-sm text-gray-400">Select an email to read</p>
                <button
                  onClick={() => setShowCompose(true)}
                  className="text-sm text-blue-500 hover:text-blue-700 font-medium flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Compose new email
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ── Compose floating window ──────────────────────────────── */}
      {showCompose && (
        <ComposeWindow
          from={userEmail}
          onClose={() => setShowCompose(false)}
          onSend={handleSendEmail}
        />
      )}

      {/* ── Bulk Compose window ───────────────────────────────────── */}
      {showBulkCompose && (
        <BulkComposeWindow
          from={userEmail}
          onClose={() => setShowBulkCompose(false)}
          onSendBulk={handleSendBulk}
        />
      )}
    </>
  );
};

export default EmailClient;
