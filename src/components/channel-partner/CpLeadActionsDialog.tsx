'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { CpCall, CpFollowup, CpLead, CpSiteVisit } from '@/lib/firestore/cpPortal/types';
import { updateCpLeadStatus } from '@/lib/firestore/cpPortal/leads';
import { logCpCall } from '@/lib/firestore/cpPortal/calls';
import { completeCpFollowup, scheduleCpFollowup } from '@/lib/firestore/cpPortal/followups';
import { logCpSiteVisit } from '@/lib/firestore/cpPortal/siteVisits';
import { formatFirestoreDateTime, leadStatusColor } from '@/lib/channel-partner/format';
import { toast } from 'sonner';

type CpLeadStatus = 'New' | 'Contacted' | 'Converted';

export default function CpLeadActionsDialog({
  lead,
  partnerName,
  open,
  onClose,
  calls = [],
  followups = [],
  siteVisits = [],
  onPreviewImage,
}: {
  lead: CpLead | null;
  partnerName: string;
  open: boolean;
  onClose: () => void;
  calls?: CpCall[];
  followups?: CpFollowup[];
  siteVisits?: CpSiteVisit[];
  onPreviewImage?: (url: string) => void;
}) {
  const [callNote, setCallNote] = useState('');
  const [followNote, setFollowNote] = useState('');
  const [followDate, setFollowDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [siteFiles, setSiteFiles] = useState<File[]>([]);
  const [uploadedUrls, setUploadedUrls] = useState<string[]>([]);

  const previews = useMemo(() => siteFiles.map((f) => URL.createObjectURL(f)), [siteFiles]);

  useEffect(() => {
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previews]);

  useEffect(() => {
    if (!open) {
      setSiteFiles([]);
      setUploadedUrls([]);
    }
  }, [open]);

  const leadCalls = useMemo(
    () => (lead ? calls.filter((c) => c.leadId === lead.id || c.leadName === lead.name) : []),
    [calls, lead],
  );
  const leadFollowups = useMemo(
    () =>
      lead ? followups.filter((f) => f.leadId === lead.id || f.leadName === lead.name) : [],
    [followups, lead],
  );
  const leadSiteVisits = useMemo(
    () =>
      lead
        ? siteVisits.filter(
            (sv) => sv.taskId === lead.id || sv.leadName === lead.name,
          )
        : [],
    [siteVisits, lead],
  );
  const totalPhotos = useMemo(
    () => leadSiteVisits.reduce((sum, sv) => sum + (sv.imageCount || sv.imageUrls.length), 0),
    [leadSiteVisits],
  );

  if (!open || !lead) return null;

  const setStatus = async (status: CpLeadStatus) => {
    setBusy(true);
    try {
      await updateCpLeadStatus(lead.id, status);
      toast.success(`Status updated to ${status}`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleLogCall = async () => {
    setBusy(true);
    try {
      await logCpCall({
        leadId: lead.id,
        leadName: lead.name,
        partnerName,
        note: callNote.trim() || 'Call logged',
      });
      toast.success('Call logged');
      setCallNote('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log call');
    } finally {
      setBusy(false);
    }
  };

  const handleFollowup = async () => {
    if (!followDate) {
      toast.error('Pick a follow-up date');
      return;
    }
    setBusy(true);
    try {
      await scheduleCpFollowup({
        leadId: lead.id,
        leadName: lead.name,
        partnerName,
        note: followNote.trim() || 'Follow-up scheduled',
        scheduledDate: new Date(followDate),
      });
      toast.success('Follow-up scheduled');
      setFollowNote('');
      setFollowDate('');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to schedule');
    } finally {
      setBusy(false);
    }
  };

  const uploadImages = async (): Promise<string[]> => {
    if (siteFiles.length === 0) return [];
    const form = new FormData();
    siteFiles.forEach((f) => form.append('files', f));
    const res = await fetch('/api/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    const files = data.files as { url: string }[] | undefined;
    return files?.map((f) => f.url) ?? [];
  };

  const handleSiteVisit = async () => {
    setBusy(true);
    try {
      let latitude: number | undefined;
      let longitude: number | undefined;
      let accuracy: number | undefined;
      if (navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000 }),
          );
          latitude = pos.coords.latitude;
          longitude = pos.coords.longitude;
          accuracy = pos.coords.accuracy;
        } catch {
          /* optional */
        }
      }
      const imageUrls = await uploadImages();
      await logCpSiteVisit({
        partnerName,
        leadName: lead.name,
        taskId: lead.id,
        latitude,
        longitude,
        accuracy,
        imageUrls,
      });
      toast.success(
        imageUrls.length
          ? `Site visit recorded with ${imageUrls.length} image${imageUrls.length > 1 ? 's' : ''}`
          : 'Site visit recorded',
      );
      setUploadedUrls(imageUrls);
      setSiteFiles([]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Site visit failed');
    } finally {
      setBusy(false);
    }
  };

  const tel = lead.phone.replace(/\s/g, '');
  const wa = tel.startsWith('+') ? tel.slice(1) : tel.startsWith('91') ? tel : `91${tel}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-gray-900">{lead.name}</h3>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${leadStatusColor(lead.status)}`}>
                {lead.status}
              </span>
            </div>
            <p className="text-sm text-gray-500 mt-1">{lead.phone}</p>
            {lead.email && <p className="text-xs text-gray-500">{lead.email}</p>}
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-400 mt-1">
              {lead.project && <span>Project: {lead.project}</span>}
              {lead.source && <span>Source: {lead.source}</span>}
              {lead.referredBy && <span>Partner: {lead.referredBy}</span>}
            </div>
            {lead.note && (
              <p className="text-xs text-gray-600 mt-2 italic bg-gray-50 rounded px-2 py-1">
                {lead.note}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 shrink-0">
            ✕
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 mb-5">
          <div className="rounded-lg bg-blue-50 border border-blue-100 p-2 text-center">
            <p className="text-[10px] text-blue-700 uppercase tracking-wide">Calls</p>
            <p className="text-lg font-bold text-blue-700">{leadCalls.length}</p>
          </div>
          <div className="rounded-lg bg-amber-50 border border-amber-100 p-2 text-center">
            <p className="text-[10px] text-amber-700 uppercase tracking-wide">Follow-ups</p>
            <p className="text-lg font-bold text-amber-700">{leadFollowups.length}</p>
          </div>
          <div className="rounded-lg bg-emerald-50 border border-emerald-100 p-2 text-center">
            <p className="text-[10px] text-emerald-700 uppercase tracking-wide">Visits</p>
            <p className="text-lg font-bold text-emerald-700">{leadSiteVisits.length}</p>
          </div>
          <div className="rounded-lg bg-purple-50 border border-purple-100 p-2 text-center">
            <p className="text-[10px] text-purple-700 uppercase tracking-wide">Photos</p>
            <p className="text-lg font-bold text-purple-700">{totalPhotos}</p>
          </div>
        </div>

        <div className="flex gap-2 mb-5">
          <a
            href={`tel:${tel}`}
            className="flex-1 rounded-lg border border-gray-200 py-2 text-center text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            📞 Call
          </a>
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noreferrer"
            className="flex-1 rounded-lg border border-green-200 py-2 text-center text-sm font-medium text-green-700 hover:bg-green-50"
          >
            💬 WhatsApp
          </a>
        </div>

        <section className="mb-5">
          <p className="text-xs font-semibold uppercase text-gray-400 mb-2">Update status</p>
          <div className="flex flex-wrap gap-2">
            {(['New', 'Contacted', 'Converted'] as const).map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy}
                onClick={() => setStatus(s)}
                className={`rounded-full px-3 py-1 text-xs font-medium border ${
                  lead.status === s
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </section>

        <section className="mb-5 space-y-2">
          <p className="text-xs font-semibold uppercase text-gray-400">Log call</p>
          <input
            value={callNote}
            onChange={(e) => setCallNote(e.target.value)}
            placeholder="Call notes"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleLogCall}
            className="w-full rounded-lg bg-gray-900 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            Save call
          </button>
        </section>

        <section className="mb-5 space-y-2">
          <p className="text-xs font-semibold uppercase text-gray-400">Schedule follow-up</p>
          <input
            type="datetime-local"
            value={followDate}
            onChange={(e) => setFollowDate(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <input
            value={followNote}
            onChange={(e) => setFollowNote(e.target.value)}
            placeholder="Follow-up note"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleFollowup}
            className="w-full rounded-lg border border-blue-600 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
          >
            Schedule
          </button>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-gray-400">Site visit</p>
            {siteFiles.length > 0 && (
              <button
                type="button"
                onClick={() => setSiteFiles([])}
                className="text-xs text-red-500 hover:underline"
              >
                Clear all
              </button>
            )}
          </div>

          <label
            htmlFor="cp-site-visit-files"
            className="block w-full cursor-pointer rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center text-sm text-gray-500 hover:border-blue-400 hover:bg-blue-50"
          >
            {siteFiles.length > 0
              ? `${siteFiles.length} image${siteFiles.length > 1 ? 's' : ''} selected · click to add more`
              : 'Click or drag photos to upload'}
            <input
              id="cp-site-visit-files"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                setSiteFiles((prev) => [...prev, ...picked]);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          {siteFiles.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {previews.map((url, i) => (
                <div key={url} className="relative group">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`Preview ${i + 1}`}
                    className="h-24 w-full rounded-lg object-cover border border-gray-200"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setSiteFiles((prev) => prev.filter((_, idx) => idx !== i))
                    }
                    className="absolute top-1 right-1 bg-black/60 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center opacity-0 group-hover:opacity-100"
                    aria-label="Remove image"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {uploadedUrls.length > 0 && (
            <div className="rounded-lg border border-green-200 bg-green-50 p-3">
              <p className="text-xs font-medium text-green-800 mb-2">
                Uploaded ({uploadedUrls.length})
              </p>
              <div className="grid grid-cols-3 gap-2">
                {uploadedUrls.map((url, i) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Uploaded ${i + 1}`}
                      className="h-24 w-full rounded-lg object-cover border border-green-200 hover:opacity-90"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleSiteVisit}
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Submit site visit'}
          </button>
        </section>

        <hr className="my-6 border-gray-100" />

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-gray-400">
              Site visit history ({leadSiteVisits.length})
            </p>
          </div>
          {leadSiteVisits.length === 0 ? (
            <p className="text-xs text-gray-400 italic">No site visits yet for this lead.</p>
          ) : (
            <div className="space-y-3">
              {leadSiteVisits.map((sv) => {
                const photoCount = sv.imageCount || sv.imageUrls.length;
                return (
                  <div key={sv.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <p className="text-xs text-gray-700">
                          {formatFirestoreDateTime(sv.timestamp)}
                        </p>
                        {sv.employeeName && (
                          <p className="text-[11px] text-blue-600">By {sv.employeeName}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-full bg-blue-100 text-blue-700 text-[10px] px-2 py-0.5 font-medium">
                        {photoCount} photo{photoCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    {sv.imageUrls.length > 0 && (
                      <div className="grid grid-cols-4 gap-1.5">
                        {sv.imageUrls.map((url, i) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() =>
                              onPreviewImage ? onPreviewImage(url) : window.open(url, '_blank')
                            }
                            className="block rounded overflow-hidden border border-gray-200 hover:border-blue-300"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Visit ${i + 1}`}
                              className="h-16 w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                    {sv.latitude != null && sv.longitude != null && (
                      <a
                        href={`https://www.google.com/maps?q=${sv.latitude},${sv.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block mt-2 text-[11px] text-blue-600 hover:underline"
                      >
                        📍 View on map
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-5 space-y-3">
          <p className="text-xs font-semibold uppercase text-gray-400">
            Call history ({leadCalls.length})
          </p>
          {leadCalls.length === 0 ? (
            <p className="text-xs text-gray-400 italic">No calls logged yet.</p>
          ) : (
            <ul className="space-y-2">
              {leadCalls.map((c) => (
                <li key={c.id} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-gray-700">{c.note || 'Call'}</p>
                    <span className="text-[10px] text-gray-400 shrink-0">
                      {formatFirestoreDateTime(c.timestamp)}
                    </span>
                  </div>
                  {c.partnerName && (
                    <p className="text-[11px] text-blue-600 mt-0.5">By {c.partnerName}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-5 space-y-3">
          <p className="text-xs font-semibold uppercase text-gray-400">
            Follow-up history ({leadFollowups.length})
          </p>
          {leadFollowups.length === 0 ? (
            <p className="text-xs text-gray-400 italic">No follow-ups scheduled yet.</p>
          ) : (
            <ul className="space-y-2">
              {leadFollowups.map((f) => (
                <li key={f.id} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-gray-700">{f.note || 'Follow-up'}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {formatFirestoreDateTime(f.scheduledDate)}
                        {f.partnerName ? ` · By ${f.partnerName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          f.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {f.status}
                      </span>
                      {f.status !== 'Completed' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await completeCpFollowup(f.id);
                              toast.success('Follow-up completed');
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : 'Failed');
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="text-[10px] text-blue-600 hover:underline disabled:opacity-50"
                        >
                          Mark done
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
