import { normalizeStr, toDateSafe } from '@/lib/analytics/firestore-utils';

export type LogQueryFilters = {
  fromDate?: string | null;
  toDate?: string | null;
  source?: string | null;
  logsType?: string | null;
  entityType?: string | null;
  project?: string | null;
  search?: string | null;
};

export function parseLogDate(row: Record<string, unknown>): Date | null {
  const fromClient = toDateSafe(row.clientCreatedAt);
  if (fromClient) return fromClient;

  const fromTimestamp = toDateSafe(row.createdAt);
  if (fromTimestamp) return fromTimestamp;

  const dateStr = String(row.date ?? '').trim();
  if (!dateStr) return null;

  const parsed = new Date(dateStr);
  if (!Number.isNaN(parsed.getTime())) return parsed;

  return null;
}

export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function serializeActivityLog(row: Record<string, unknown>) {
  return {
    id: String(row.id ?? ''),
    date: String(row.date ?? '—'),
    details: String(row.details ?? '—'),
    executive: String(row.executive ?? 'System'),
    remark: String(row.remark ?? '—'),
    project: String(row.project ?? '—'),
    stage: String(row.stage ?? '—'),
    source: String(row.source ?? '—'),
    logsType: String(row.logsType ?? 'Other'),
    entityType: String(row.entityType ?? ''),
    createdAt: row.createdAt ?? row.clientCreatedAt ?? null,
  };
}

export function sortLogsByDateDesc(rows: Record<string, unknown>[]) {
  return [...rows].sort((a, b) => {
    const da = parseLogDate(a)?.getTime() ?? 0;
    const db = parseLogDate(b)?.getTime() ?? 0;
    return db - da;
  });
}

export function filterActivityLogRows(
  rows: Record<string, unknown>[],
  filters: LogQueryFilters,
): Record<string, unknown>[] {
  const from = filters.fromDate ? new Date(`${filters.fromDate}T00:00:00`) : null;
  const to = filters.toDate ? new Date(`${filters.toDate}T23:59:59.999`) : null;
  const sourceNorm = normalizeStr(filters.source);
  const logsTypeNorm = normalizeStr(filters.logsType);
  const entityTypeNorm = normalizeStr(filters.entityType);
  const projectNorm = normalizeStr(filters.project);
  const searchNorm = normalizeStr(filters.search);

  return rows.filter((row) => {
    const logDate = parseLogDate(row);
    if (from && logDate && logDate < from) return false;
    if (to && logDate && logDate > to) return false;

    if (sourceNorm && normalizeStr(row.source) !== sourceNorm) return false;
    if (logsTypeNorm && normalizeStr(row.logsType) !== logsTypeNorm) return false;

    if (entityTypeNorm) {
      const candidate = normalizeStr(row.entityType || row.entity);
      const details = normalizeStr(row.details);
      if (candidate !== entityTypeNorm && !details.includes(entityTypeNorm)) return false;
    }

    if (projectNorm && !normalizeStr(row.project).includes(projectNorm)) return false;

    if (searchNorm) {
      const haystack = [
        row.date,
        row.details,
        row.executive,
        row.remark,
        row.project,
        row.stage,
        row.source,
        row.logsType,
        row.entityType,
      ]
        .map((v) => normalizeStr(v))
        .join(' ');
      if (!haystack.includes(searchNorm)) return false;
    }

    return true;
  });
}
