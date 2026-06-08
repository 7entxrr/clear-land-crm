'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import type { ActivityFilters } from '@/lib/analytics/types';
import { matchesActivityFilters } from '@/lib/analytics/filterActivity';

const SITE_VISIT_STAGES = ['Site Visit Done', 'Re-visit Scheduled'];

type TaskTableProps = {
  appliedFilters?: ActivityFilters | null;
};

const TaskTable = ({ appliedFilters }: TaskTableProps) => {
  const [activeTab, setActiveTab] = useState<'Tasks' | 'Site Visits'>('Tasks');
  const [leads, setLeads] = useState<Lead[]>([]);

  useEffect(() => {
    getLeads().then(setLeads).catch(() => {});
  }, []);

  const scopedLeads = useMemo(() => {
    if (!appliedFilters) return leads;
    return leads.filter((l) => matchesActivityFilters(l, appliedFilters));
  }, [leads, appliedFilters]);

  const stageColor = (stage: string) => {
    const m: Record<string, string> = {
      New: 'bg-blue-100 text-blue-700',
      Open: 'bg-gray-100 text-gray-600',
      'On Followup': 'bg-yellow-100 text-yellow-700',
      Ringing: 'bg-purple-100 text-purple-700',
      'Site Visit Done': 'bg-teal-100 text-teal-700',
      'Re-visit Scheduled': 'bg-orange-100 text-orange-700',
    };
    return m[stage] ?? 'bg-gray-100 text-gray-600';
  };

  const statusColor = (status: string) => {
    if (status === 'Untouched') return 'text-red-500';
    if (status.startsWith('Delay')) return 'text-orange-500';
    if (status === 'Open') return 'text-green-600';
    return 'text-gray-500';
  };

  const formatDate = (ts: Lead['createdAt']) => {
    if (!ts) return '—';
    return ts.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  /**
   * Treat a lead as a site visit when EITHER:
   *   - its `leadStage` is one of the visit-related stages, OR
   *   - its `status` (from the Leads-table status pill) is "Site Visit"
   *     or "Office Visit". Both are explicit signals that a visit is on
   *     the books for this lead.
   */
  const isSiteVisit = (l: Lead) => {
    if (SITE_VISIT_STAGES.includes(l.leadStage)) return true;
    const s = (l.status || '').trim().toLowerCase();
    return s === 'site visit' || s === 'office visit';
  };

  const activeTasks = scopedLeads.filter((l) => !isSiteVisit(l));
  const siteVisits = scopedLeads.filter(isSiteVisit);

  const displayed = activeTab === 'Tasks' ? activeTasks : siteVisits;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100">
      <div className="flex border-b border-gray-200">
        {(['Tasks', 'Site Visits'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab === tab
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab}
            <span
              className={`ml-2 text-xs px-2 py-0.5 rounded-full ${
                activeTab === tab ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-500'
              }`}
            >
              {tab === 'Tasks' ? activeTasks.length : siteVisits.length}
            </span>
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        {activeTab === 'Tasks' ? (
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-200 bg-gray-50">
                <th className="p-3 font-medium">#</th>
                <th className="p-3 font-medium">Name</th>
                <th className="p-3 font-medium">Phone</th>
                <th className="p-3 font-medium">Source</th>
                <th className="p-3 font-medium">Assigned To</th>
                <th className="p-3 font-medium">Stage</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {displayed.slice(0, 8).map((l, idx) => (
                <tr key={l.id} className="border-b border-gray-100 text-sm hover:bg-gray-50 transition-colors">
                  <td className="p-3 text-gray-400">{idx + 1}</td>
                  <td className="p-3 font-medium text-gray-800 max-w-[130px] truncate" title={l.name}>{l.name}</td>
                  <td className="p-3 text-gray-600 whitespace-nowrap">{l.primaryNo || '—'}</td>
                  <td className="p-3 text-gray-600">{l.source || '—'}</td>
                  <td className="p-3 text-gray-600 max-w-[120px] truncate">{l.assignedTo || '—'}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${stageColor(l.leadStage)}`}>
                      {l.leadStage}
                    </span>
                  </td>
                  <td className="p-3">
                    <span className={`text-xs font-semibold ${statusColor(l.status)}`}>{l.status}</span>
                  </td>
                </tr>
              ))}
              {displayed.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-sm text-gray-400">
                    No active leads to display.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b border-gray-200 bg-gray-50">
                <th className="p-3 font-medium">#</th>
                <th className="p-3 font-medium">Name</th>
                <th className="p-3 font-medium">Phone</th>
                <th className="p-3 font-medium">Project</th>
                <th className="p-3 font-medium">Source</th>
                <th className="p-3 font-medium">Assigned To</th>
                <th className="p-3 font-medium">Stage</th>
              </tr>
            </thead>
            <tbody>
              {displayed.slice(0, 8).map((l, idx) => (
                <tr key={l.id} className="border-b border-gray-100 text-sm hover:bg-gray-50 transition-colors">
                  <td className="p-3 text-gray-400">{idx + 1}</td>
                  <td className="p-3 font-medium text-gray-800 max-w-[130px] truncate" title={l.name}>{l.name}</td>
                  <td className="p-3 text-gray-600 whitespace-nowrap">{l.primaryNo || '—'}</td>
                  <td className="p-3 text-gray-600 max-w-[130px] truncate" title={l.project}>{l.project || '—'}</td>
                  <td className="p-3 text-gray-600">{l.source || '—'}</td>
                  <td className="p-3 text-gray-600 max-w-[120px] truncate">{l.assignedTo || '—'}</td>
                  <td className="p-3">
                    <span className={`px-2 py-1 rounded-full text-xs ${stageColor(l.leadStage)}`}>
                      {l.leadStage}
                    </span>
                  </td>
                </tr>
              ))}
              {displayed.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-sm text-gray-400">
                    No site visit leads yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {displayed.length > 8 && (
        <div className="p-3 border-t border-gray-100 text-center">
          <a href="/leads" className="text-xs text-blue-600 hover:underline">
            View all {displayed.length} {activeTab === 'Tasks' ? 'leads' : 'site visits'} →
          </a>
        </div>
      )}
    </div>
  );
};

export default TaskTable;
