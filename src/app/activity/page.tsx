'use client';

import { useState, useMemo, useEffect } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import ActivityCards from '@/components/ActivityCards';
import TaskTable from '@/components/TaskTable';
import { useDashboardDataOptional } from '@/context/DashboardDataContext';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { getProperties } from '@/lib/firestore/properties';
import type { ActivityFilters } from '@/lib/analytics/types';
import { FilterPanel } from '@/components/ui/FilterPanel';

export default function ActivityPage() {
  const dashboardData = useDashboardDataOptional();
  const [localEmployees, setLocalEmployees] = useState<Employee[]>([]);
  const [propertyOptions, setPropertyOptions] = useState<string[]>([]);

  useEffect(() => {
    if (!dashboardData?.employees?.length) {
      getEmployees()
        .then((e) => setLocalEmployees(e))
        .catch(() => setLocalEmployees([]));
    }
    getProperties()
      .then((rows) => {
        const titles = rows
          .map((p) => (p.title || '').trim())
          .filter(Boolean);
        setPropertyOptions([...new Set(titles)].sort((a, b) => a.localeCompare(b)));
      })
      .catch(() => setPropertyOptions([]));
  }, [dashboardData?.employees]);

  const employees = dashboardData?.employees ?? localEmployees;

  /** Property titles from the Property tab; fall back to names seen on leads/tasks. */
  const projects = useMemo(() => {
    const set = new Set<string>(propertyOptions);
    for (const p of dashboardData?.projects ?? []) {
      const t = (p || '').trim();
      if (t) set.add(t);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [propertyOptions, dashboardData?.projects]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedActivityType, setSelectedActivityType] = useState('');
  const [selectedDateRange, setSelectedDateRange] = useState<ActivityFilters['dateRange']>('all-time');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedPreSalesAgent, setSelectedPreSalesAgent] = useState('');
  const [selectedAssignedTo, setSelectedAssignedTo] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedAssignedBy, setSelectedAssignedBy] = useState('');
  const [appliedFilters, setAppliedFilters] = useState<ActivityFilters | null>(null);

  const agentNames = useMemo(() => {
    return employees.map((e) => e.name).filter(Boolean).sort();
  }, [employees]);

  const assignedByOptions = useMemo(() => {
    const names = new Set<string>(['Admin']);
    employees
      .filter((e) => {
        const role = (e.role || '').toLowerCase();
        return role.includes('manager') || role.includes('lead') || role.includes('admin');
      })
      .forEach((e) => e.name && names.add(e.name));
    return Array.from(names).sort();
  }, [employees]);

  const activityTypes = [
    'All Types',
    'Tasks',
    'Meetings',
    'Calls (Offline)',
    'Calls (IVR)',
    'Site Visits',
    'Email',
    'Notes',
  ];

  const statuses = [
    'All Status',
    'Pending',
    'In Progress',
    'Completed',
    'Scheduled',
    'Cancelled',
  ];

  const dateRanges = [
    { label: 'All Time', value: 'all-time' },
    { label: 'Today', value: 'today' },
    { label: 'This Week', value: 'this-week' },
    { label: 'This Month', value: 'this-month' },
    { label: 'Last 30 Days', value: 'last-30' },
    { label: 'Last 90 Days', value: 'last-90' },
    { label: 'Custom', value: 'custom' },
  ];

  const buildFilters = (): ActivityFilters => ({
    searchQuery,
    project: selectedProject,
    activityType: selectedActivityType,
    dateRange: selectedDateRange,
    customFrom: selectedDateRange === 'custom' ? customFrom : undefined,
    customTo: selectedDateRange === 'custom' ? customTo : undefined,
    preSalesAgent: selectedPreSalesAgent,
    assignedTo: selectedAssignedTo,
    status: selectedStatus,
    assignedBy: selectedAssignedBy,
  });

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedProject('');
    setSelectedActivityType('');
    setSelectedDateRange('all-time');
    setCustomFrom('');
    setCustomTo('');
    setSelectedPreSalesAgent('');
    setSelectedAssignedTo('');
    setSelectedStatus('');
    setSelectedAssignedBy('');
    setAppliedFilters(null);
  };

  const handleSearch = () => {
    setAppliedFilters(buildFilters());
  };

  const handleAdd = () => {
    window.location.href = '/tasks?modal=add';
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold text-gray-900">Activity Dashboard</h1>
          <p className="text-gray-600 text-sm">
            Monitor performance across calls, meetings, site visits, and assigned tasks. Use the filters below to analyze activity by date range or individual employee/channel partner.
          </p>
        </div>

        <FilterPanel title="Activity Filters" onApply={handleSearch} onClear={handleClearFilters}>
          <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Property</label>
              <select
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">All properties</option>
                {projects.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Activity Type</label>
              <select
                value={selectedActivityType}
                onChange={(e) => setSelectedActivityType(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Activity Types</option>
                {activityTypes.map((at) => (
                  <option key={at} value={at}>
                    {at}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date Range</label>
              <select
                value={selectedDateRange}
                onChange={(e) => setSelectedDateRange(e.target.value as ActivityFilters['dateRange'])}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {dateRanges.map((dr) => (
                  <option key={dr.value} value={dr.value}>
                    {dr.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Pre Sales Agent</label>
              <select
                value={selectedPreSalesAgent}
                onChange={(e) => setSelectedPreSalesAgent(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Employee</option>
                {agentNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedDateRange === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">From</label>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">To</label>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Assigned To Employee</label>
              <select
                value={selectedAssignedTo}
                onChange={(e) => setSelectedAssignedTo(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Employee</option>
                {agentNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Status</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Assigned By</label>
              <select
                value={selectedAssignedBy}
                onChange={(e) => setSelectedAssignedBy(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select Admin / Manager</option>
                {assignedByOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">Search</label>
              <input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={handleAdd}
              className="bg-gray-900 hover:bg-gray-800 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Add
            </button>
          </div>
          </div>
        </FilterPanel>

        <ActivityCards appliedFilters={appliedFilters} hideInlineFilters />

        <TaskTable appliedFilters={appliedFilters} />
      </div>
    </DashboardLayout>
  );
}
