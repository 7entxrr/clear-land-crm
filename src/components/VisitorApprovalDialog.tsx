'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  onPendingReceptions,
  onWaitingReceptions,
  updateReceptionStatus,
  type Reception,
} from '@/lib/firestore/receptions';

function isOngoing(status?: string): boolean {
  return status === 'Accepted' || status === 'On Going';
}

function isScheduledDue(reception: Reception, now: number): boolean {
  if (reception.visitStatus !== 'Scheduled') return true;
  if (!reception.scheduledDate) return false;
  return new Date(reception.scheduledDate).getTime() <= now;
}

function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    '-',
    pad(date.getMonth() + 1),
    '-',
    pad(date.getDate()),
    'T',
    pad(date.getHours()),
    ':',
    pad(date.getMinutes()),
  ].join('');
}

export default function VisitorApprovalDialog() {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [pending, setPending] = useState<Reception[]>([]);
  const [waiting, setWaiting] = useState<Reception[]>([]);
  const [acting, setActing] = useState<'schedule' | null>(null);
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduleNote, setScheduleNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [widgetExpanded, setWidgetExpanded] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const expiredRef = useRef<Set<string>>(new Set());

  // Check admin/manager role
  useEffect(() => {
    if (!user?.email) return;
    const email = user.email;
    (async () => {
      const adminSnap = await getDocs(
        query(collection(db, 'admin'), where('email', '==', email)),
      );
      if (!adminSnap.empty) { setIsAdmin(true); return; }
      const empSnap = await getDocs(
        query(collection(db, 'employees'), where('email', '==', email)),
      );
      if (!empSnap.empty) {
        const role = (empSnap.docs[0]!.data().role ?? '') as string;
        setIsAdmin(role === 'Admin' || role === 'Manager');
      }
    })();
  }, [user]);

  useEffect(() => {
    if (!isAdmin) return;
    return onPendingReceptions((data) => {
      setPending(data);
    });
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    return onWaitingReceptions((data) => {
      setWaiting(data);
    });
  }, [isAdmin]);

  // Tick every second so countdown display stays live
  useEffect(() => {
    if (!isAdmin) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isAdmin]);

  // Auto-expire: when waitUntil passes, flip back to Pending so the dialog re-appears
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    waiting.forEach((r) => {
      if (!r.waitUntil || expiredRef.current.has(r.id)) return;
      const diff = new Date(r.waitUntil).getTime() - Date.now();
      if (diff <= 0) {
        expiredRef.current.add(r.id);
        updateReceptionStatus(r.id, 'Pending').catch(console.error);
      } else {
        timers.push(
          setTimeout(() => {
            expiredRef.current.add(r.id);
            updateReceptionStatus(r.id, 'Pending').catch(console.error);
          }, diff),
        );
      }
    });
    return () => timers.forEach(clearTimeout);
  }, [waiting]);

  const readyVisitors = pending.filter((r) => isScheduledDue(r, now));
  const hiddenVisitors = readyVisitors.filter((r) => dismissedIds.has(r.id));
  const current = readyVisitors.find((r) => !dismissedIds.has(r.id)) ?? null;
  const currentIsOngoing = isOngoing(current?.visitStatus);

  const resetSchedule = useCallback(() => {
    setScheduledDate('');
    setScheduleNote('');
    setActing(null);
  }, []);

  const setScheduleAfterMinutes = (minutes: number) => {
    setScheduledDate(toDateTimeLocalValue(new Date(now + minutes * 60_000)));
  };

  const openSchedule = () => {
    if (!scheduledDate) {
      setScheduleAfterMinutes(10);
    }
    setActing('schedule');
  };

  const handleAction = async (status: 'Accepted' | 'Rejected' | 'Scheduled' | 'Completed') => {
    if (!current) return;
    setSubmitting(true);
    try {
      const extra: { scheduledDate?: string; waitNote?: string } = {};
      if (status === 'Scheduled') {
        if (!scheduledDate.trim()) {
          alert('Please select a schedule date and time.');
          return;
        }
        if (scheduledDate.trim()) {
          extra.scheduledDate = scheduledDate.trim();
        }
        if (scheduleNote.trim()) {
          extra.waitNote = scheduleNote.trim();
        }
      }
      await updateReceptionStatus(
        current.id,
        status,
        Object.keys(extra).length ? extra : undefined,
      );
      resetSchedule();
    } finally {
      setSubmitting(false);
    }
  };

  const closeCurrent = () => {
    if (!current) return;
    resetSchedule();
    setDismissedIds((ids) => {
      const next = new Set(ids);
      readyVisitors.forEach((r) => next.add(r.id));
      return next;
    });
  };

  const reopenHiddenVisitor = (id: string) => {
    resetSchedule();
    setDismissedIds((ids) => {
      const next = new Set(ids);
      next.delete(id);
      return next;
    });
  };

  const handleWidgetAction = async (r: Reception, status: 'Accepted' | 'Rejected') => {
    await updateReceptionStatus(r.id, status);
  };

  const getCountdown = (waitUntil: string): string => {
    const diff = new Date(waitUntil).getTime() - now;
    if (diff <= 0) return '00:00';
    const mins = Math.floor(diff / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  if (!isAdmin) return null;

  return (
    <>
      {/* ── Main pending dialog ── */}
      {current && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">

            {/* Header */}
            <div className={`relative bg-gradient-to-r ${currentIsOngoing ? 'from-green-600 to-green-700' : 'from-blue-600 to-blue-700'} px-6 py-5 pr-14`}>
              <button
                onClick={closeCurrent}
                className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white/85 transition-colors hover:bg-white/25 hover:text-white"
                aria-label="Close visitor dialog"
                title="Close"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                </div>
                <div>
                  <p className="text-white/90 text-xs font-medium uppercase tracking-wider">
                    {currentIsOngoing ? 'On Going Visit' : 'New Visitor Arrived'}
                  </p>
                  <h2 className="text-white text-xl font-bold leading-tight">
                    {current.visitorName || 'Unknown Visitor'}
                  </h2>
                  <p className="text-white/90 text-sm mt-0.5">
                    via {current.source || 'Walk In'}
                    {current.createdAt
                      ? ` · ${new Date(current.createdAt.seconds * 1000).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                      : ''}
                  </p>
                </div>
              </div>
              {readyVisitors.length > 1 && (
                <div className="mt-3 bg-white/20 rounded-lg px-3 py-1.5 inline-flex items-center gap-2">
                  <span className="w-2 h-2 bg-yellow-300 rounded-full animate-pulse" />
                  <span className="text-white text-xs font-medium">
                    {readyVisitors.length - 1} more visitor{readyVisitors.length - 1 > 1 ? 's' : ''} active
                  </span>
                </div>
              )}
            </div>

            {/* Visitor details */}
            <div className="px-6 py-5">
              <div className="grid grid-cols-2 gap-3">
                {current.visitorPhone && <Detail icon="phone" label="Phone" value={current.visitorPhone} />}
                <Detail icon="group" label="No. of Visitors" value={String(current.noOfVisitors || 1)} />
                {current.purposeOfVisit && <Detail icon="flag" label="Purpose" value={current.purposeOfVisit} />}
                {current.project && <Detail icon="building" label="Project" value={current.project} />}
                {current.budget && <Detail icon="money" label="Budget" value={current.budget} />}
                <Detail icon="person" label="Created By" value={current.createdBy || '—'} />
              </div>

              {/* Schedule form (inline) */}
              {acting === 'schedule' && (
                <div className="mt-4 bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
                  <p className="text-sm font-semibold text-blue-800">Schedule Visit</p>
                  <div>
                    <label className="text-xs font-medium text-blue-700 block mb-1">
                      Scheduled Date & Time
                    </label>
                    <input
                      type="datetime-local"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full border border-blue-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {[10, 15, 30].map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        onClick={() => setScheduleAfterMinutes(minutes)}
                        className="rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                      >
                        {minutes} min
                      </button>
                    ))}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-blue-700 block mb-1">Note — optional</label>
                    <input
                      type="text"
                      value={scheduleNote}
                      onChange={(e) => setScheduleNote(e.target.value)}
                      placeholder="e.g. Customer requested afternoon visit"
                      className="w-full border border-blue-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Action buttons */}
            <div className="px-6 pb-6">
              {acting !== 'schedule' ? (
                <div className="flex gap-3">
                  {currentIsOngoing ? (
                    <>
                      <button
                        onClick={() => handleAction('Completed')}
                        disabled={submitting}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-60"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        Complete
                      </button>
                      <button
                        onClick={openSchedule}
                        disabled={submitting}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-60"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        Schedule
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => handleAction('Accepted')}
                        disabled={submitting}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-60"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        Accept
                      </button>
                      <button
                        onClick={openSchedule}
                        disabled={submitting}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-60"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        Schedule
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => handleAction('Rejected')}
                    disabled={submitting}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-60"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    Reject
                  </button>
                </div>
              ) : (
                <div className="flex gap-3">
                  <button
                    onClick={resetSchedule}
                    disabled={submitting}
                    className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-xl font-semibold text-sm hover:bg-gray-50 transition-colors disabled:opacity-60"
                  >
                    Back
                  </button>
                  <button
                    onClick={() => handleAction('Scheduled')}
                    disabled={submitting}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm transition-colors disabled:opacity-60"
                  >
                    {submitting ? 'Saving…' : 'Confirm Schedule'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {hiddenVisitors.length > 0 && (
        <div className="fixed bottom-4 right-4 z-[9998] w-72 overflow-hidden rounded-2xl border border-green-100 bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-green-600 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="flex h-2.5 w-2.5 rounded-full bg-white" />
              <span className="text-sm font-semibold text-white">Visitors</span>
            </div>
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-semibold text-white">
              {hiddenVisitors.length}
            </span>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-gray-100">
            {hiddenVisitors.map((visitor) => (
              <button
                key={visitor.id}
                onClick={() => reopenHiddenVisitor(visitor.id)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-green-50"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-gray-900">
                    {visitor.visitorName || 'Unknown Visitor'}
                  </span>
                  <span className="block truncate text-xs text-gray-500">
                    {visitor.source || 'Walk In'}
                    {visitor.project ? ` · ${visitor.project}` : ''}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-green-100 px-2 py-1 text-xs font-semibold text-green-700">
                  Open
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Bottom-right waiting widget ── */}
      {waiting.length > 0 && (
        <div className={`fixed right-4 z-[9998] flex flex-col items-end gap-2 ${hiddenVisitors.length > 0 ? 'bottom-80' : 'bottom-4'}`}>
          {widgetExpanded ? (
            <div className="bg-white rounded-2xl shadow-2xl border border-gray-100 w-80 overflow-hidden">
              {/* Widget header */}
              <div className="bg-yellow-500 px-4 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-white font-semibold text-sm">
                    Waiting ({waiting.length})
                  </span>
                </div>
                <button
                  onClick={() => setWidgetExpanded(false)}
                  className="text-white/80 hover:text-white transition-colors"
                  aria-label="Collapse"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
              </div>

              {/* Visitor rows */}
              <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
                {waiting.map((r) => (
                  <div key={r.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-800 truncate">
                          {r.visitorName || 'Unknown Visitor'}
                        </p>
                        {r.waitNote && (
                          <p className="text-xs text-gray-500 mt-0.5 truncate">{r.waitNote}</p>
                        )}
                        {!r.waitNote && !r.waitUntil && (
                          <p className="text-xs text-gray-400 mt-0.5">Manual wait</p>
                        )}
                      </div>
                      {r.waitUntil ? (
                        <div className="flex-shrink-0 bg-yellow-50 border border-yellow-200 rounded-lg px-2.5 py-1 text-center min-w-[54px]">
                          <p className="text-xs text-yellow-700 font-mono font-bold tracking-wider">
                            {getCountdown(r.waitUntil)}
                          </p>
                          <p className="text-[10px] text-yellow-500 leading-none mt-0.5">left</p>
                        </div>
                      ) : (
                        <span className="flex-shrink-0 text-xs bg-gray-100 text-gray-500 px-2 py-1 rounded-lg font-medium">
                          Manual
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleWidgetAction(r, 'Accepted')}
                        className="flex-1 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs font-semibold transition-colors"
                      >
                        Let In
                      </button>
                      <button
                        onClick={() => handleWidgetAction(r, 'Rejected')}
                        className="flex-1 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg text-xs font-semibold transition-colors"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Collapsed pill */
            <button
              onClick={() => setWidgetExpanded(true)}
              className="flex items-center gap-2 bg-yellow-500 hover:bg-yellow-600 text-white pl-3 pr-4 py-2.5 rounded-full shadow-lg transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-sm font-semibold">Waiting</span>
              <span className="bg-white text-yellow-600 text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                {waiting.length}
              </span>
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Detail({ label, value, icon }: { label: string; value: string; icon: string }) {
  const paths: Record<string, React.ReactNode> = {
    phone: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />,
    group: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />,
    flag: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9" />,
    building: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />,
    money: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
    person: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />,
  };

  return (
    <div className="flex items-start gap-2">
      <div className="w-7 h-7 bg-blue-50 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
        <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          {paths[icon]}
        </svg>
      </div>
      <div className="min-w-0">
        <p className="text-xs text-gray-400 font-medium">{label}</p>
        <p className="text-sm text-gray-800 font-semibold truncate">{value}</p>
      </div>
    </div>
  );
}
