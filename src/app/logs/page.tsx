'use client';

import { useState, useEffect } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { FilterPanel } from '@/components/ui/FilterPanel';
import { toast } from 'sonner';

type ActivityLog = {
  id: string;
  date: string;
  details: string;
  executive: string;
  remark: string;
  project: string;
  stage: string;
  source: string;
  logsType: string;
  createdAt?: unknown;
};

import type { LogsStatsResponse } from '@/lib/analytics/types';
import { LOG_REPORT_GROUPS, type LogReportType } from '@/lib/firestore/logTypes';
import { formatLocalDate } from '@/lib/analytics/logs-utils';

type LogFilterOptions = {
  sources: string[];
  projects: string[];
  logTypes: string[];
  entityTypes: string[];
};

const EMPTY_REPORT: Record<LogReportType, number> = Object.fromEntries(
  LOG_REPORT_GROUPS.flatMap((g) => g.types).map((t) => [t, 0]),
) as Record<LogReportType, number>;

const getMonthRange = () => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    from: formatLocalDate(start),
    to: formatLocalDate(now),
  };
};

export default function LogsPage() {
  const [timeRange, setTimeRange] = useState('all-time');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedSource, setSelectedSource] = useState('');
  const [selectedEntityType, setSelectedEntityType] = useState('');
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedLogsFilter, setSelectedLogsFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);
  const [totalLogs, setTotalLogs] = useState(0);
  const [logsStats, setLogsStats] = useState<LogsStatsResponse | null>(null);
  const [reportSummary, setReportSummary] = useState<Record<LogReportType, number>>(EMPTY_REPORT);
  const [seeding, setSeeding] = useState(false);
  const [filterOptions, setFilterOptions] = useState<LogFilterOptions>({
    sources: [],
    projects: [],
    logTypes: [],
    entityTypes: [],
  });

  useEffect(() => {
    if (timeRange === 'custom' || timeRange === 'all-time') return;
    const now = new Date();
    const start = new Date(now);
    const end = new Date(now);

    if (timeRange === 'yesterday') {
      start.setDate(now.getDate() - 1);
      end.setDate(now.getDate() - 1);
    } else if (timeRange === 'this-week') {
      start.setDate(now.getDate() - now.getDay());
    } else if (timeRange === 'this-month') {
      start.setDate(1);
    }

    setFromDate(formatLocalDate(start));
    setToDate(formatLocalDate(end));
  }, [timeRange]);

  const fetchLogs = async (
    targetPage = page,
    overrides?: Partial<{
      fromDate: string;
      toDate: string;
      source: string;
      entityType: string;
      project: string;
      logsType: string;
      search: string;
    }>
  ) => {
    setLoading(true);
    setFetchError('');
    try {
      const effectiveFromDate = overrides?.fromDate ?? fromDate;
      const effectiveToDate = overrides?.toDate ?? toDate;
      const effectiveSource = overrides?.source ?? selectedSource;
      const effectiveEntityType = overrides?.entityType ?? selectedEntityType;
      const effectiveProject = overrides?.project ?? selectedProject;
      const effectiveLogsType = overrides?.logsType ?? selectedLogsFilter;
      const effectiveSearch = overrides?.search ?? searchQuery;

      const params = new URLSearchParams({
        fromDate: effectiveFromDate,
        toDate: effectiveToDate,
        source: effectiveSource,
        entityType: effectiveEntityType,
        project: effectiveProject,
        logsType: effectiveLogsType,
        search: effectiveSearch,
        page: targetPage.toString(),
        limit: limit.toString(),
      });

      const [res, statsRes] = await Promise.all([
        fetch(`/api/logs?${params}`),
        fetch(`/api/logs/stats?${params}`),
      ]);
      const data = await res.json();
      const statsData = statsRes.ok ? await statsRes.json() : null;
      setLogsStats(statsData);

      if (res.ok) {
        setActivityLogs(data.logs || []);
        setTotalLogs(data.total || 0);
        setReportSummary({ ...EMPTY_REPORT, ...(data.reportSummary || {}) });
        if (data.filterOptions) {
          setFilterOptions(data.filterOptions);
        }
      } else {
        console.error('Failed to fetch logs:', data.error);
        setFetchError(data.error || 'Failed to load logs');
        setActivityLogs([]);
        setTotalLogs(0);
        setReportSummary(EMPTY_REPORT);
      }
    } catch (error) {
      console.error('Error fetching logs:', error);
      setFetchError(error instanceof Error ? error.message : 'Failed to load logs');
      setActivityLogs([]);
      setTotalLogs(0);
      setReportSummary(EMPTY_REPORT);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, fromDate, toDate]);

  const handleApplyFilters = () => {
    setPage(1);
    fetchLogs(1);
  };

  const handleSearch = () => {
    setPage(1);
    fetchLogs(1);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setPage(1);
    fetchLogs(1, { search: '' });
  };

  const handleLogTypeClick = (type: LogReportType) => {
    setSelectedLogsFilter(type);
    setPage(1);
    fetchLogs(1, { logsType: type });
  };

  const handleRefresh = () => {
    fetchLogs(page);
  };

  const handleSeedSampleLogs = async () => {
    setSeeding(true);
    try {
      const res = await fetch('/api/logs/seed', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to seed logs');
      toast.success(
        data.seeded > 0
          ? `Loaded ${data.seeded} sample logs`
          : data.message || 'Sample logs already exist',
      );
      setPage(1);
      await fetchLogs(1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load sample logs');
    } finally {
      setSeeding(false);
    }
  };

  const handleClearFilters = () => {
    setTimeRange('all-time');
    setFromDate('');
    setToDate('');
    setSelectedSource('');
    setSelectedEntityType('');
    setSelectedProject('');
    setSelectedLogsFilter('');
    setSearchQuery('');
    setPage(1);
    fetchLogs(1, {
      fromDate: '',
      toDate: '',
      source: '',
      entityType: '',
      project: '',
      logsType: '',
      search: '',
    });
  };

  const { sources, projects, logTypes, entityTypes } = filterOptions;
  const rangeStart = totalLogs === 0 ? 0 : (page - 1) * limit + 1;
  const rangeEnd = totalLogs === 0 ? 0 : Math.min(page * limit, totalLogs);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Filters Section */}
        <FilterPanel title="Log filters" onApply={handleApplyFilters} onClear={handleClearFilters}>
          <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Time Range</label>
              <select
                value={timeRange}
                onChange={(e) => setTimeRange(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all-time">All Time</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="this-week">This Week</option>
                <option value="this-month">This Month</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">From Date</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">To Date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Source</label>
              <select
                value={selectedSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Source</option>
                {sources.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </div>

          </div>

          {/* Second Row of Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Entity Type</label>
              <select
                value={selectedEntityType}
                onChange={(e) => setSelectedEntityType(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Entity</option>
                {entityTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Project</label>
              <select
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Search & Select Project</option>
                {projects.map((project) => (
                  <option key={project} value={project}>
                    {project}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Logs Filter</label>
              <select
                value={selectedLogsFilter}
                onChange={(e) => setSelectedLogsFilter(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Filter Types</option>
                {logTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

          </div>
          </div>
        </FilterPanel>

        {logsStats && (
          <div className="bg-white rounded-lg border border-gray-200 p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Filtered total</p>
              <p className="text-2xl font-bold text-gray-900">{logsStats.total}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Top executives</p>
              {logsStats.topExecutives.map((e) => (
                <p key={e.name} className="text-gray-700">{e.name}: <span className="font-semibold">{e.count}</span></p>
              ))}
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Top projects</p>
              {logsStats.topProjects.map((p) => (
                <p key={p.name} className="text-gray-700">{p.name}: <span className="font-semibold">{p.count}</span></p>
              ))}
            </div>
          </div>
        )}

        {/* Lead Logs Report */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-gray-900">Lead Logs Report</h2>
            <button
              type="button"
              onClick={handleRefresh}
              className="text-sm text-blue-600 hover:text-blue-800 font-medium"
            >
              Refresh counts
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {LOG_REPORT_GROUPS.map((group) => (
              <div
                key={group.types.join('-')}
                className={`bg-white rounded-lg p-6 border border-gray-200 border-l-4 ${group.borderColor}`}
              >
                <div className="space-y-3">
                  {group.types.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => handleLogTypeClick(type as LogReportType)}
                      className="w-full flex justify-between items-center text-left hover:bg-gray-50 rounded-lg px-2 py-1 -mx-2 transition-colors"
                    >
                      <span className="text-gray-600 font-medium">{type}</span>
                      <span className="text-2xl font-bold text-gray-800">
                        {reportSummary[type as LogReportType] ?? 0}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Logs Table Section */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <h3 className="text-lg font-semibold text-gray-800">Logs ({totalLogs})</h3>
              {totalLogs === 0 && (
                <button
                  type="button"
                  onClick={handleSeedSampleLogs}
                  disabled={seeding || loading}
                  className="text-sm px-3 py-1.5 rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                >
                  {seeding ? 'Loading samples…' : 'Load sample logs'}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handleSearch}
                className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                aria-label="Search logs"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </button>
              <button
                type="button"
                onClick={handleClearSearch}
                className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                aria-label="Clear search"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <select 
                value={limit}
                onChange={(e) => {
                  setLimit(parseInt(e.target.value));
                  setPage(1);
                }}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </div>
          </div>

          {fetchError && (
            <div className="mx-6 mt-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {fetchError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">#</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">DATE</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">DETAILS</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">EXECUTIVE</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">REMARK</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">PROJECT</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">STAGE</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">SOURCE</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700">LOGS TYPE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-8 text-center text-sm text-gray-500">
                      Loading logs…
                    </td>
                  </tr>
                ) : activityLogs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-8 text-center text-sm text-gray-500">
                      {fetchError
                        ? 'Could not load logs. Check your connection and try Refresh.'
                        : 'No logs found for the selected filters. Perform an action (add lead, assign contact, send WhatsApp, etc.) then click Refresh counts.'}
                    </td>
                  </tr>
                ) : (
                  activityLogs.map((log, index) => (
                    <tr key={log.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">{(page - 1) * limit + index + 1}</td>
                      <td className="px-6 py-4 text-sm text-gray-600 whitespace-nowrap">{log.date || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600 max-w-xs truncate" title={log.details}>{log.details || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600">{log.executive || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600 max-w-[160px] truncate" title={log.remark}>{log.remark || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600 max-w-[160px] truncate" title={log.project}>{log.project || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600">{log.stage || '—'}</td>
                      <td className="px-6 py-4 text-sm text-gray-600">{log.source || '—'}</td>
                      <td className="px-6 py-4 text-sm">
                        <span className="px-2 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium">{log.logsType}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="bg-gray-50 px-6 py-4 border-t border-gray-200 flex items-center justify-between flex-wrap gap-3">
            <div className="text-sm text-gray-600">
              Showing <strong>{rangeStart}</strong> to <strong>{rangeEnd}</strong> of <strong>{totalLogs}</strong> entries
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1 || loading}
                className="px-3 py-1 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50"
              >
                Previous
              </button>
              <span className="px-3 py-1 text-sm text-gray-600">
                Page {page} of {Math.max(1, Math.ceil(totalLogs / limit) || 1)}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page * limit >= totalLogs || loading || totalLogs === 0}
                className="px-3 py-1 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

