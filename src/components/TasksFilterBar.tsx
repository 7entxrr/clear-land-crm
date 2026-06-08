'use client';

import React from 'react';

type SelectFieldProps = {
  label: string;
  placeholder: string;
  value?: string;
  onChange?: (value: string) => void;
  options?: Array<{ label: string; value: string }>;
};

const SelectField = ({ label, placeholder, value, onChange, options }: SelectFieldProps) => (
  <div>
    <p className="text-[11px] font-semibold text-gray-600 mb-1">{label}</p>
    <select
      value={value || ''}
      onChange={(e) => onChange?.(e.target.value)}
      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <option value="">{placeholder}</option>
      {options?.map((opt) => (
        <option key={opt.value} value={opt.value}>{opt.label}</option>
      ))}
    </select>
  </div>
);

interface TasksFilterBarProps {
  project?: string;
  onProjectChange?: (value: string) => void;
  projectOptions?: Array<{ id: string; title: string }>;
  activityType?: string;
  onActivityTypeChange?: (value: string) => void;
  activityTypeOptions?: string[];
  dateRange?: string;
  onDateRangeChange?: (value: string) => void;
  preSalesAgent?: string;
  onPreSalesAgentChange?: (value: string) => void;
  preSalesAgentOptions?: Array<{ email: string; name: string }>;
  assignedTo?: string;
  onAssignedToChange?: (value: string) => void;
  assignedToOptions?: string[];
  status?: string;
  onStatusChange?: (value: string) => void;
  assignedBy?: string;
  onAssignedByChange?: (value: string) => void;
  assignedByOptions?: string[];
  onSearch?: () => void;
  onClear?: () => void;
  onAdd?: () => void;
}

export default function TasksFilterBar({
  project = '',
  onProjectChange,
  projectOptions = [],
  activityType = '',
  onActivityTypeChange,
  activityTypeOptions = [],
  dateRange = '',
  onDateRangeChange,
  preSalesAgent = '',
  onPreSalesAgentChange,
  preSalesAgentOptions = [],
  assignedTo = '',
  onAssignedToChange,
  assignedToOptions = [],
  status = '',
  onStatusChange,
  assignedBy = '',
  onAssignedByChange,
  assignedByOptions = [],
  onSearch,
  onClear,
  onAdd,
}: TasksFilterBarProps) {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-4">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {/* Project */}
        <div>
          <p className="text-[11px] font-semibold text-gray-600 mb-1">Project</p>
          <select
            value={project}
            onChange={(e) => onProjectChange?.(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Search & Select Project</option>
            {projectOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.title}</option>
            ))}
          </select>
        </div>

        {/* Activity Type */}
        <SelectField
          label="Activity Type"
          placeholder="Select Activity Type"
          value={activityType}
          onChange={onActivityTypeChange}
          options={activityTypeOptions.map((v) => ({ label: v, value: v }))}
        />

        {/* Date Range */}
        <SelectField
          label="Date Range"
          placeholder="All Time"
          value={dateRange}
          onChange={onDateRangeChange}
          options={[
            { label: 'Today', value: 'Today' },
            { label: 'This Week', value: 'This Week' },
            { label: 'This Month', value: 'This Month' },
            { label: 'This Quarter', value: 'This Quarter' },
            { label: 'This Year', value: 'This Year' },
          ]}
        />

        {/* Pre Sales Agent */}
        <SelectField
          label="Pre Sales Agent"
          placeholder="Select Employee / Channel Partner"
          value={preSalesAgent}
          onChange={onPreSalesAgentChange}
          options={preSalesAgentOptions.map((e) => ({ label: e.name, value: e.email }))}
        />

        {/* Assigned To */}
        <SelectField
          label="Assigned To"
          placeholder="Select Employee / Channel Partner"
          value={assignedTo}
          onChange={onAssignedToChange}
          options={assignedToOptions.map((v) => ({ label: v, value: v }))}
        />

        {/* Status */}
        <SelectField
          label="Status"
          placeholder="Select Status"
          value={status}
          onChange={onStatusChange}
          options={[
            'Todo', 'In Progress', 'Done', 'Cancelled',
            'Site Visit', 'Site Visit Done', 'Open', 'Called',
            'Office Visit', 'Not Interested', 'Booked',
          ].map((v) => ({ label: v, value: v }))}
        />

        {/* Assigned By */}
        <SelectField
          label="Assigned By"
          placeholder="Select Assigned By"
          value={assignedBy}
          onChange={onAssignedByChange}
          options={assignedByOptions.map((v) => ({ label: v, value: v }))}
        />

        {/* Buttons */}
        <div className="lg:col-span-5 flex items-end justify-end gap-2">
          <button
            type="button"
            onClick={onSearch}
            className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Search
          </button>
          <button
            type="button"
            onClick={onClear}
            className="px-4 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="px-4 py-2 rounded-md bg-slate-800 text-white text-sm font-medium hover:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
