export const LOG_REPORT_GROUPS = [
  {
    borderColor: 'border-l-blue-600',
    types: ['Lead Added', 'Lead Returned', 'Lead Transferred', 'Lead Stage Changed', 'Site Visit'],
  },
  {
    borderColor: 'border-l-teal-600',
    types: ['Contact Transferred', 'Contact Merged', 'Contact Stage Changed', 'WhatsApp Message'],
  },
  {
    borderColor: 'border-l-purple-600',
    types: ['CP Merged', 'CP Transferred', 'Property Stage Changed', 'Property Transferred'],
  },
] as const;

export const LOG_REPORT_TYPES = LOG_REPORT_GROUPS.flatMap((g) => g.types);

export type LogReportType = (typeof LOG_REPORT_TYPES)[number];

export function buildReportSummary(
  rows: { logsType?: unknown }[],
): Record<LogReportType, number> {
  const counts = Object.fromEntries(
    LOG_REPORT_TYPES.map((type) => [type, 0]),
  ) as Record<LogReportType, number>;

  for (const row of rows) {
    const type = String(row.logsType ?? '') as LogReportType;
    if (type in counts) counts[type] += 1;
  }

  return counts;
}
