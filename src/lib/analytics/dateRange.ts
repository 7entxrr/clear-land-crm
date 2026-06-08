import type { DateRangePreset } from './types';

export type ResolvedDateRange = {
  from: Date | null;
  to: Date | null;
  label: string;
};

export function resolveDateRange(
  preset: DateRangePreset,
  customFrom?: string,
  customTo?: string
): ResolvedDateRange {
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  switch (preset) {
    case 'today': {
      const from = startOfDay(now);
      const to = endOfDay(now);
      return { from, to, label: 'Today' };
    }
    case 'this-week': {
      const day = now.getDay();
      const diff = day === 0 ? 6 : day - 1;
      const from = startOfDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff));
      return { from, to: endOfDay(now), label: 'This week' };
    }
    case 'this-month': {
      const from = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from, to: endOfDay(now), label: 'This month' };
    }
    case 'last-30': {
      const from = startOfDay(new Date(now.getTime() - 29 * 86400000));
      return { from, to: endOfDay(now), label: 'Last 30 days' };
    }
    case 'last-90': {
      const from = startOfDay(new Date(now.getTime() - 89 * 86400000));
      return { from, to: endOfDay(now), label: 'Last 90 days' };
    }
    case 'custom': {
      const from = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
      const to = customTo ? new Date(`${customTo}T23:59:59.999`) : null;
      return {
        from,
        to,
        label: customFrom && customTo ? `${customFrom} – ${customTo}` : 'Custom range',
      };
    }
    case 'all-time':
    default:
      return { from: null, to: null, label: 'All time' };
  }
}

export function resolveDateRangeFromParams(
  range?: string | null,
  from?: string | null,
  to?: string | null
): ResolvedDateRange {
  if (from || to) {
    return {
      from: from ? new Date(`${from}T00:00:00`) : null,
      to: to ? new Date(`${to}T23:59:59.999`) : null,
      label: from && to ? `${from} – ${to}` : 'Custom range',
    };
  }
  const preset = (range as DateRangePreset) || 'all-time';
  return resolveDateRange(preset);
}

export function isInRange(
  date: Date | null,
  range: ResolvedDateRange
): boolean {
  if (!date) return range.from === null && range.to === null;
  if (range.from && date < range.from) return false;
  if (range.to && date > range.to) return false;
  return true;
}
