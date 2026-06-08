'use client';

import React, { useEffect, useState } from 'react';
import { type Task, updateTask } from '@/lib/firestore/tasks';
import { type Employee } from '@/lib/firestore/employees';
import { Timestamp } from 'firebase/firestore';

interface TaskDetailSheetProps {
  task: Task | null;
  onClose: () => void;
  onTaskUpdated?: (updated: Task) => void;
  nameByEmail: Map<string, string>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  propertyById: Map<string, any>;
  employees?: Employee[];
}

const fmt = (ts: Timestamp | null | undefined) => {
  if (!ts) return '—';
  return ts.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex gap-3 py-2.5 border-b border-gray-100 last:border-0">
    <span className="text-xs font-medium text-gray-500 w-36 shrink-0 pt-0.5">{label}</span>
    <span className="text-sm text-gray-800 break-words min-w-0">{value || '—'}</span>
  </div>
);

const Badge = ({ text, color }: { text: string; color: string }) => (
  <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${color}`}>{text}</span>
);

const statusColor = (s: string) => {
  const m: Record<string, string> = {
    Todo: 'bg-gray-100 text-gray-700',
    'In Progress': 'bg-blue-100 text-blue-700',
    Done: 'bg-green-100 text-green-700',
    Cancelled: 'bg-red-100 text-red-700',
    'Site Visit Done': 'bg-purple-100 text-purple-700',
    'Site Visit': 'bg-yellow-100 text-yellow-700',
  };
  return m[s] ?? 'bg-gray-100 text-gray-700';
};

export default function TaskDetailSheet({ task, onClose, onTaskUpdated, nameByEmail, propertyById, employees = [] }: TaskDetailSheetProps) {
  const [plotArea, setPlotArea] = useState('');
  const [plotPrice, setPlotPrice] = useState('');
  const [savingPlot, setSavingPlot] = useState(false);
  const [plotSaved, setPlotSaved] = useState(false);
  const [editingAssignee, setEditingAssignee] = useState(false);
  const [savingAssignee, setSavingAssignee] = useState(false);
  /** Local copy so assignment/plot edits reflect immediately in the sheet + table. */
  const [localTask, setLocalTask] = useState<Task | null>(task);

  useEffect(() => {
    setLocalTask(task);
    setEditingAssignee(false);
  }, [task]);

  useEffect(() => {
    setPlotArea(localTask?.plotArea ?? '');
    setPlotPrice(localTask?.plotPrice ?? '');
    setPlotSaved(false);
  }, [localTask?.id, localTask?.plotArea, localTask?.plotPrice]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const resolveAssigneeSelectValue = (t: Task) => {
    if (t.assignedTo) return t.assignedTo;
    if (t.assigneeName) {
      const byName = employees.find((e) => e.name === t.assigneeName);
      if (byName?.email) return byName.email;
    }
    return '';
  };

  const applyTaskPatch = (patch: Partial<Task>) => {
    if (!localTask) return;
    const next = { ...localTask, ...patch };
    setLocalTask(next);
    onTaskUpdated?.(next);
  };

  const handleSavePlot = async () => {
    if (!localTask) return;
    setSavingPlot(true);
    try {
      const plotAreaVal = plotArea.trim();
      const plotPriceVal = plotPrice.trim();
      await updateTask(localTask.id, {
        plotArea: plotAreaVal || '',
        plotPrice: plotPriceVal || '',
      });
      applyTaskPatch({ plotArea: plotAreaVal, plotPrice: plotPriceVal });
      setPlotSaved(true);
      setTimeout(() => setPlotSaved(false), 2000);
    } finally {
      setSavingPlot(false);
    }
  };

  const handleAssigneeChange = async (employeeEmail: string) => {
    if (!localTask) return;
    setSavingAssignee(true);
    try {
      const employee = employeeEmail
        ? employees.find((e) => e.email === employeeEmail)
        : undefined;
      const assigneeName = employee?.name ?? '';
      const isSiteVisit =
        (localTask.activityType || '').toLowerCase().includes('site visit') ||
        !!localTask.siteVisitStatus ||
        !!localTask.relatedBookingId;

      const patch: Partial<Task> = {
        assignedTo: employeeEmail,
        assigneeName,
        assignedAt: employeeEmail ? Timestamp.now() : null,
      };
      if (isSiteVisit) {
        patch.siteVisitBy = employeeEmail || assigneeName;
        patch.preSalesAgent = employeeEmail || assigneeName;
      }

      await updateTask(localTask.id, patch);
      applyTaskPatch(patch);
      setEditingAssignee(false);
    } finally {
      setSavingAssignee(false);
    }
  };

  const displayStatus = localTask?.siteVisitDone ? 'Site Visit Done' : (localTask?.status ?? '');
  const agentEmail = localTask?.siteVisitBy || localTask?.preSalesAgent;
  const agentName = agentEmail
    ? (nameByEmail.get(agentEmail) ?? agentEmail)
    : localTask?.assigneeName || '—';
  const displayAssigneeName =
    localTask?.assigneeName ||
    (localTask?.assignedTo ? nameByEmail.get(localTask.assignedTo) ?? localTask.assignedTo : '');

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/30 transition-opacity duration-300 ${localTask ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      {/* Sheet */}
      <div
        className={`fixed top-0 right-0 h-full z-50 w-full max-w-md bg-white shadow-2xl flex flex-col transition-transform duration-300 ease-in-out ${localTask ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 bg-gray-50">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{localTask?.title || 'Task Detail'}</h2>
            <p className="text-xs text-gray-400 mt-0.5">{localTask?.phoneNumber || ''}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-200 transition-colors">
            <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Status bar */}
        {localTask && (
          <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-100 bg-white">
            <Badge text={displayStatus} color={statusColor(displayStatus)} />
            <Badge text={localTask.priority} color="bg-orange-100 text-orange-700" />
            {localTask.siteVisitStatus && <Badge text={`Visit: ${localTask.siteVisitStatus}`} color="bg-teal-100 text-teal-700" />}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-2">
          {localTask && (
            <>
              {/* Lead Info */}
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mt-3 mb-1">Lead Info</p>
              <div className="bg-gray-50 rounded-lg px-3 py-1 mb-4">
                <Row label="Lead Name" value={localTask.title} />
                <Row label="Phone" value={localTask.phoneNumber} />
                <Row label="Source" value={localTask.source} />
                <Row label="Stage" value={localTask.stage} />
                <Row label="Activity Type" value={localTask.activityType} />
                <Row label="Call Status" value={localTask.callStatus} />
                <Row label="Project" value={localTask.relatedPropertyId ? propertyById.get(localTask.relatedPropertyId)?.title : undefined} />
              </div>

              {/* Plot Details */}
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mt-3 mb-1">Plot Details</p>
              <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-3 mb-4 space-y-3">
                <div>
                  <label className="text-xs font-medium text-gray-500 block mb-1">Plot Area (sq. ft / sq. yd)</label>
                  <input
                    type="text"
                    placeholder="e.g. 1200 sq.ft"
                    value={plotArea}
                    onChange={(e) => setPlotArea(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-500 block mb-1">Plot Price (₹)</label>
                  <input
                    type="text"
                    placeholder="e.g. 25,00,000"
                    value={plotPrice}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9]/g, '');
                      if (!raw) { setPlotPrice(''); return; }
                      // Indian number format: last 3 digits, then groups of 2
                      const lastThree = raw.slice(-3);
                      const rest = raw.slice(0, -3);
                      const formatted = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree : lastThree;
                      setPlotPrice(formatted);
                    }}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                </div>
                <button
                  onClick={handleSavePlot}
                  disabled={savingPlot}
                  className="w-full py-2 rounded-lg text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  {savingPlot ? 'Saving…' : plotSaved ? '✓ Saved' : 'Save Plot Details'}
                </button>
              </div>

              {/* Assignment */}
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Assignment</p>
              <div className="bg-gray-50 rounded-lg px-3 py-1 mb-4">
                <Row label="Assigned By" value={localTask.assignedBy} />
                <div className="flex gap-3 py-2.5 border-b border-gray-100">
                  <span className="text-xs font-medium text-gray-500 w-36 shrink-0 pt-0.5">Assigned To</span>
                  {editingAssignee ? (
                    <div className="flex-1 flex gap-2">
                      <select
                        value={resolveAssigneeSelectValue(localTask)}
                        onChange={(e) => handleAssigneeChange(e.target.value)}
                        disabled={savingAssignee}
                        className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="">Unassigned</option>
                        {employees.map((emp) => (
                          <option key={emp.id} value={emp.email}>
                            {emp.name} {emp.isSiteVisitor && '(Site Visitor)'}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => setEditingAssignee(false)}
                        className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-between">
                      <div>
                        <span className="text-sm text-gray-800">{displayAssigneeName || '—'}</span>
                        {localTask.assignedAt && (
                          <span className="text-xs text-gray-400 ml-2">({fmt(localTask.assignedAt)})</span>
                        )}
                      </div>
                      <button
                        onClick={() => setEditingAssignee(true)}
                        className="text-xs text-blue-600 hover:text-blue-800"
                      >
                        Change
                      </button>
                    </div>
                  )}
                </div>
                <Row label="Pre Sales Agent" value={agentName} />
              </div>

              {/* Dates */}
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Dates</p>
              <div className="bg-gray-50 rounded-lg px-3 py-1 mb-4">
                <Row label="Created At" value={fmt(localTask.createdAt)} />
                <Row label="Due Date" value={fmt(localTask.dueDate)} />
                <Row label="Completed At" value={fmt(localTask.completedAt)} />
                <Row label="Completed By" value={localTask.completedBy ? (nameByEmail.get(localTask.completedBy) ?? localTask.completedBy) : undefined} />
              </div>

              {/* Site Visit */}
              {(localTask.siteVisitDone || localTask.siteVisitBy || localTask.siteVisitStatus) && (
                <>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">Site Visit</p>
                  <div className="bg-gray-50 rounded-lg px-3 py-1 mb-4">
                    <Row label="Site Visit By" value={agentName} />
                    <Row label="Visit Done" value={localTask.siteVisitDone ? <Badge text="Yes" color="bg-green-100 text-green-700" /> : <Badge text="No" color="bg-gray-100 text-gray-600" />} />
                    <Row label="Visit Status" value={localTask.siteVisitStatus} />
                    <Row label="Accepted At" value={fmt(localTask.siteVisitAcceptAt)} />
                    <Row label="Done On" value={fmt(localTask.siteVisitDoneOn)} />
                  </div>
                </>
              )}

              {/* Site Images */}
              {localTask.siteImages && localTask.siteImages.length > 0 && (
                <>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Site Images</p>
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    {localTask.siteImages.map((img, i) => (
                      <div key={i} className="rounded-lg overflow-hidden border border-gray-200 bg-gray-100">
                        <a href={img.url} target="_blank" rel="noopener noreferrer">
                          <img src={img.url} alt={`Site ${i + 1}`} className="w-full h-28 object-cover hover:opacity-90 transition-opacity" />
                        </a>
                        {(img.lat || img.lng) && (
                          <p className="text-[10px] text-gray-400 px-2 py-1">{img.lat?.toFixed(4)}, {img.lng?.toFixed(4)}</p>
                        )}
                        {img.capturedAt && (
                          <p className="text-[10px] text-gray-400 px-2 pb-1">{fmt(img.capturedAt)}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Remarks */}
              {(localTask.remarks?.length || localTask.remark) && (
                <>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Remarks</p>
                  <div className="space-y-2 mb-4">
                    {localTask.remarks?.length ? localTask.remarks.map((r, i) => (
                      <div key={i} className="bg-yellow-50 border border-yellow-100 rounded-lg px-3 py-2">
                        <p className="text-sm text-gray-800">{r.text}</p>
                        <p className="text-[10px] text-gray-400 mt-1">{fmt(r.addedAt)}</p>
                      </div>
                    )) : (
                      <div className="bg-yellow-50 border border-yellow-100 rounded-lg px-3 py-2">
                        <p className="text-sm text-gray-800">{localTask.remark}</p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
