/** Shared analytics types for CRM dashboards */

export type DateRangePreset =
  | 'all-time'
  | 'today'
  | 'this-week'
  | 'this-month'
  | 'last-30'
  | 'last-90'
  | 'custom';

export type ActivityFilters = {
  searchQuery: string;
  project: string;
  activityType: string;
  dateRange: DateRangePreset;
  customFrom?: string;
  customTo?: string;
  preSalesAgent: string;
  assignedTo: string;
  status: string;
  assignedBy: string;
};

export type AnalyticsQuery = {
  from?: string;
  to?: string;
  range?: DateRangePreset;
  project?: string;
  source?: string;
  employees?: string[];
  channelPartners?: string[];
};

export type PipelineSummary = {
  totalPipelineLeads: number;
  openLeads: number;
  siteVisitDone: number;
  bookedLeads: number;
  untouchedLeads: number;
  pipelineConversionRate: number;
  bySource: { name: string; count: number; booked: number }[];
  byStage: { name: string; count: number }[];
};

export type ExecutionSummary = {
  totalWorkItems: number;
  siteVisits: number;
  bookedWorkItems: number;
  workItemConversionRate: number;
  overdueTasks: number;
  dueTodayTasks: number;
  taskBreakdown: { name: string; value: number }[];
  funnel: { status: string; count: number }[];
};

export type RevenueSummary = {
  totalBookings: number;
  bookingValue: number;
  totalPlotValue: number;
  leadsWithPrice: number;
};

export type AnalyticsSummaryResponse = {
  pipeline: PipelineSummary;
  execution: ExecutionSummary;
  revenue: RevenueSummary;
  period: { from: string | null; to: string | null; label: string };
};

export type AgentAnalyticsResponse = {
  name: string;
  email?: string;
  period: { from: string | null; to: string | null };
  leadsAssigned: number;
  leadsOpen: number;
  leadsBooked: number;
  tasksTotal: number;
  tasksCompleted: number;
  tasksOverdue: number;
  siteVisitsDone: number;
  bookingsCount: number;
  bookingValue: number;
  attendanceDays: number;
};

export type PartnerAnalyticsResponse = {
  name: string;
  leadsReferred: number;
  leadsBooked: number;
  bookingsCount: number;
  bookingValue: number;
  projects: { name: string; count: number }[];
};

export type LogsStatsResponse = {
  total: number;
  byLogsType: { name: string; count: number }[];
  topExecutives: { name: string; count: number }[];
  topProjects: { name: string; count: number }[];
};
