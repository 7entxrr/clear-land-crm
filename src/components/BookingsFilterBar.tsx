'use client';

import React from 'react';

export type BookingsDateRange =
  | ''
  | 'Today'
  | 'This Week'
  | 'This Month'
  | 'This Quarter'
  | 'This Year'
  | 'Custom';

type SelectFieldProps = {
  label: string;
  placeholder: string;
  value?: string;
  onChange?: (value: string) => void;
  options?: string[];
  className?: string;
};

const SelectField = ({ label, placeholder, value, onChange, options, className }: SelectFieldProps) => (
  <div className={className}>
    <p className="text-[11px] font-semibold text-gray-600 mb-1">{label}</p>
    <select
      value={value || ''}
      onChange={(e) => onChange?.(e.target.value)}
      className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      <option value="">{placeholder}</option>
      {options?.map((opt) => (
        <option key={opt} value={opt}>{opt}</option>
      ))}
    </select>
  </div>
);

interface BookingsFilterBarProps {
  dateRange?: BookingsDateRange;
  onDateRangeChange?: (value: BookingsDateRange) => void;
  customFrom?: string;
  onCustomFromChange?: (value: string) => void;
  customTo?: string;
  onCustomToChange?: (value: string) => void;
  preSalesAgent?: string;
  onPreSalesAgentChange?: (value: string) => void;
  preSalesAgentOptions?: string[];
  salesAgent?: string;
  onSalesAgentChange?: (value: string) => void;
  salesAgentOptions?: string[];
  project?: string;
  onProjectChange?: (value: string) => void;
  projectOptions?: string[];
  source?: string;
  onSourceChange?: (value: string) => void;
  sourceOptions?: string[];
  channelPartner?: string;
  onChannelPartnerChange?: (value: string) => void;
  channelPartnerOptions?: string[];
  onApply?: () => void;
  onClear?: () => void;
}

const DEFAULT_DATE_RANGES: BookingsDateRange[] = [
  'Today',
  'This Week',
  'This Month',
  'This Quarter',
  'This Year',
  'Custom',
];

const DEFAULT_SOURCES = [
  'Facebook',
  'Social Media',
  'Website',
  'Referral',
  'Advertisement',
  '99 Acre',
  'Housing',
  'Magic Brick',
  'Quikr',
  'OLX',
  'Channel Partner',
  'Direct',
  'Other',
];

export default function BookingsFilterBar({
  dateRange = '',
  onDateRangeChange,
  customFrom = '',
  onCustomFromChange,
  customTo = '',
  onCustomToChange,
  preSalesAgent = '',
  onPreSalesAgentChange,
  preSalesAgentOptions,
  salesAgent = '',
  onSalesAgentChange,
  salesAgentOptions,
  project = '',
  onProjectChange,
  projectOptions,
  source = '',
  onSourceChange,
  sourceOptions,
  channelPartner = '',
  onChannelPartnerChange,
  channelPartnerOptions,
  onApply,
  onClear,
}: BookingsFilterBarProps) {
  const sources = sourceOptions?.length ? sourceOptions : DEFAULT_SOURCES;
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <SelectField
          label="Date Range"
          placeholder="All time"
          value={dateRange}
          onChange={(v) => onDateRangeChange?.(v as BookingsDateRange)}
          options={DEFAULT_DATE_RANGES}
        />
        {preSalesAgentOptions && preSalesAgentOptions.length > 0 ? (
          <SelectField
            label="Pre Sales Agent"
            placeholder="Select Employee / Channel Partner"
            value={preSalesAgent}
            onChange={onPreSalesAgentChange}
            options={preSalesAgentOptions}
          />
        ) : (
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Pre Sales Agent</p>
            <input
              type="text"
              placeholder="Search Pre Sales Agent"
              value={preSalesAgent}
              onChange={(e) => onPreSalesAgentChange?.(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}
        {salesAgentOptions && salesAgentOptions.length > 0 ? (
          <SelectField
            label="Sales Agent"
            placeholder="Select Employee / Channel Partner"
            value={salesAgent}
            onChange={onSalesAgentChange}
            options={salesAgentOptions}
          />
        ) : (
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Sales Agent</p>
            <input
              type="text"
              placeholder="Search Sales Agent"
              value={salesAgent}
              onChange={(e) => onSalesAgentChange?.(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}
        {projectOptions && projectOptions.length > 0 ? (
          <SelectField
            label="Project"
            placeholder="Search & Select Project"
            value={project}
            onChange={onProjectChange}
            options={projectOptions}
          />
        ) : (
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Project</p>
            <input
              type="text"
              placeholder="Search & Select Project"
              value={project}
              onChange={(e) => onProjectChange?.(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}
        <SelectField
          label="Source"
          placeholder="Select Source"
          value={source}
          onChange={onSourceChange}
          options={sources}
        />

        {channelPartnerOptions && channelPartnerOptions.length > 0 ? (
          <SelectField
            label="Channel Partner"
            placeholder="Select Channel Partner"
            value={channelPartner}
            onChange={onChannelPartnerChange}
            options={channelPartnerOptions}
          />
        ) : (
          <div>
            <p className="text-[11px] font-semibold text-gray-600 mb-1">Channel Partner</p>
            <input
              type="text"
              placeholder="Search & Select Channel Partner"
              value={channelPartner}
              onChange={(e) => onChannelPartnerChange?.(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}

        {dateRange === 'Custom' && (
          <>
            <div>
              <p className="text-[11px] font-semibold text-gray-600 mb-1">From</p>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => onCustomFromChange?.(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-gray-600 mb-1">To</p>
              <input
                type="date"
                value={customTo}
                onChange={(e) => onCustomToChange?.(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </>
        )}

        <div className="lg:col-span-6 flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onApply}
            className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={onClear}
            className="px-4 py-2 rounded-md border border-gray-300 bg-white text-sm font-medium hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
