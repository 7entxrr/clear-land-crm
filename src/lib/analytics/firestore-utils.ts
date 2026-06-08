export function toDateSafe(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof (v as { toDate?: () => Date }).toDate === 'function') {
    return (v as { toDate: () => Date }).toDate();
  }
  if (typeof (v as { seconds?: number }).seconds === 'number') {
    return new Date((v as { seconds: number }).seconds * 1000);
  }
  return null;
}

export function normalizeStr(v: unknown): string {
  return String(v ?? '').trim().toLowerCase();
}

export function parsePlotPrice(v: string | undefined): number {
  if (!v) return 0;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isNaN(n) ? 0 : n;
}

/** Primary booked signal: bookings collection; secondary: lead stage / task status */
export function isLeadBooked(lead: { leadStage?: string; status?: string }): boolean {
  const stage = (lead.leadStage || '').toLowerCase();
  const status = (lead.status || '').toLowerCase();
  return stage.includes('book') || status.includes('book');
}

export function isTaskBooked(task: { status?: string }): boolean {
  return (task.status || '').trim() === 'Booked';
}
