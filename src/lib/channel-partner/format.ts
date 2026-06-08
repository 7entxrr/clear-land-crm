import { Timestamp } from 'firebase/firestore';

type FirestoreDateInput =
  | Timestamp
  | Date
  | string
  | number
  | { toDate: () => Date }
  | null
  | undefined;

function toDate(value: FirestoreDateInput): Date | null {
  if (value == null) return null;
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function formatFirestoreDateTime(value: FirestoreDateInput): string {
  const date = toDate(value);
  return date ? dateTimeFormatter.format(date) : '—';
}

export function formatFirestoreDate(value: FirestoreDateInput): string {
  const date = toDate(value);
  return date ? dateFormatter.format(date) : '—';
}

const LEAD_STATUS_COLORS: Record<string, string> = {
  New: 'bg-blue-100 text-blue-700',
  Contacted: 'bg-amber-100 text-amber-700',
  Converted: 'bg-emerald-100 text-emerald-700',
};

export function leadStatusColor(status: string | undefined | null): string {
  if (!status) return 'bg-gray-100 text-gray-600';
  return LEAD_STATUS_COLORS[status] ?? 'bg-gray-100 text-gray-600';
}
