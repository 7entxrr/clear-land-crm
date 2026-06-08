'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { getLeadsByProperty, type Lead } from '@/lib/firestore/leads';
import { Timestamp } from 'firebase/firestore';

function stageColor(stage: string): string {
  switch (stage) {
    case 'New':
      return 'bg-blue-50 text-blue-700 border-blue-100';
    case 'Open':
      return 'bg-emerald-50 text-emerald-700 border-emerald-100';
    case 'Follow':
    case 'On Followup':
      return 'bg-amber-50 text-amber-700 border-amber-100';
    case 'Unfollow':
    case 'Untouched':
      return 'bg-gray-50 text-gray-600 border-gray-200';
    case 'Ringing':
      return 'bg-violet-50 text-violet-700 border-violet-100';
    case 'Site Visit Done':
      return 'bg-sky-50 text-sky-700 border-sky-100';
    case 'Re-visit Scheduled':
      return 'bg-indigo-50 text-indigo-700 border-indigo-100';
    default:
      return 'bg-gray-50 text-gray-600 border-gray-200';
  }
}

function timeAgo(ts: Timestamp | Date | string | null | undefined): string {
  if (!ts) return '—';
  let d: Date;
  if (ts instanceof Timestamp) d = ts.toDate();
  else if (ts instanceof Date) d = ts;
  else d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return d.toLocaleDateString();
}

export default function LinkedLeads({
  propertyId,
  refreshKey,
}: {
  propertyId: string;
  refreshKey?: number;
}) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!propertyId) return;
    setLoading(true);
    getLeadsByProperty(propertyId, 10)
      .then((rows) => setLeads(rows))
      .catch((err) => {
        console.error('LinkedLeads load failed', err);
        setLeads([]);
      })
      .finally(() => setLoading(false));
  }, [propertyId, refreshKey]);

  return (
    <section className="border border-gray-200 rounded-xl bg-white overflow-hidden">
      <header className="px-4 py-2.5 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
        <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
        <h3 className="text-sm font-semibold text-gray-800">Linked Leads</h3>
        <span className="text-xs text-gray-500 ml-auto">{leads.length} {leads.length === 1 ? 'lead' : 'leads'}</span>
      </header>

      <div className="divide-y divide-gray-100">
        {loading && (
          <div className="px-4 py-6 text-center text-xs text-gray-500">Loading…</div>
        )}
        {!loading && leads.length === 0 && (
          <div className="px-4 py-6 text-center">
            <p className="text-sm text-gray-600">No leads linked to this property yet.</p>
            <p className="text-xs text-gray-400 mt-1">Use “New Lead” in the sidebar to capture interest.</p>
          </div>
        )}
        {leads.map((l) => (
          <div key={l.id} className="px-4 py-3 hover:bg-gray-50">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900 truncate">{l.name}</p>
                <p className="text-xs text-gray-500 truncate">
                  {l.primaryNo}
                  {l.source ? <> • <span className="text-gray-600">{l.source}</span></> : null}
                </p>
                {l.requirement && (
                  <p className="text-xs text-gray-500 mt-1 line-clamp-1">{l.requirement}</p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${stageColor(l.leadStage)}`}>
                  {l.leadStage}
                </span>
                <span className="text-[10px] text-gray-400">{timeAgo(l.createdAt)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {leads.length > 0 && (
        <div className="px-4 py-2 border-t border-gray-100 bg-gray-50 text-right">
          <Link
            href="/crm"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            Open in CRM →
          </Link>
        </div>
      )}
    </section>
  );
}
