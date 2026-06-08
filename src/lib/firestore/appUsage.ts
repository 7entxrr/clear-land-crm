import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export interface AppUsageEntry {
  appName: string;
  iconUrl?: string;
  packageName?: string;
  lastTimeUsed?: number;
  totalTimeMs: number;
}

export interface AppUsageDoc {
  /** Firestore document id (the YYYY-MM-DD date). */
  id: string;
  /** Parent employee document id, derived from the doc path. */
  employeeId: string;
  employeeName?: string;
  employeeEmail?: string;
  date: string;
  apps: AppUsageEntry[];
  totalTimeMs: number;
  updatedAt: Timestamp | null;
}

/**
 * Today as "YYYY-MM-DD" in the user's local timezone. The Android app writes
 * the doc id in local time, so we mirror that here so the default fetch
 * lines up with what the sync just wrote.
 */
export function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeApps(raw: unknown): AppUsageEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const e = entry as Record<string, unknown>;
      const totalTimeMs = Number(e.totalTimeMs ?? 0);
      return {
        appName: String(e.appName ?? e.packageName ?? 'Unknown'),
        iconUrl: typeof e.iconUrl === 'string' ? e.iconUrl : undefined,
        packageName: typeof e.packageName === 'string' ? e.packageName : undefined,
        lastTimeUsed: typeof e.lastTimeUsed === 'number' ? e.lastTimeUsed : undefined,
        totalTimeMs: Number.isFinite(totalTimeMs) ? totalTimeMs : 0,
      } as AppUsageEntry;
    })
    .filter((x): x is AppUsageEntry => Boolean(x))
    .sort((a, b) => b.totalTimeMs - a.totalTimeMs);
}

function fromSnap(
  id: string,
  data: Record<string, unknown>,
  employeeId: string,
): AppUsageDoc {
  return {
    id,
    employeeId,
    employeeName: typeof data.employeeName === 'string' ? data.employeeName : undefined,
    employeeEmail: typeof data.employeeEmail === 'string' ? data.employeeEmail : undefined,
    date: String(data.date ?? id),
    apps: normalizeApps(data.apps),
    totalTimeMs: Number(data.totalTimeMs ?? 0),
    updatedAt: (data.updatedAt as Timestamp | undefined) ?? null,
  };
}

/**
 * Fetch every employee's phone usage for a given date.
 *
 * The Android client writes each day's snapshot into
 * `employees/{empId}/appUsage/{YYYY-MM-DD}`. We deliberately avoid a
 * `collectionGroup` query so we don't need a single-field index exemption on
 * `appUsage.date`; instead we enumerate employees and do a direct doc lookup
 * per employee, which Firestore handles in parallel.
 */
export async function getAppUsageForDate(date: string): Promise<AppUsageDoc[]> {
  const employeesSnap = await getDocs(collection(db, 'employees'));
  const reads = employeesSnap.docs.map(async (empDoc) => {
    const usageRef = doc(db, 'employees', empDoc.id, 'appUsage', date);
    const usageSnap = await getDoc(usageRef);
    if (!usageSnap.exists()) return null;
    const empData = empDoc.data() as Record<string, unknown>;
    const usageData = usageSnap.data() as Record<string, unknown>;
    // Fall back to the employee profile for name/email so cards stay
    // populated even when the device skipped writing those fields.
    const merged: Record<string, unknown> = {
      employeeName: usageData.employeeName ?? empData.name,
      employeeEmail: usageData.employeeEmail ?? empData.email,
      ...usageData,
    };
    return fromSnap(usageSnap.id, merged, empDoc.id);
  });
  const results = await Promise.all(reads);
  return results.filter((x): x is AppUsageDoc => Boolean(x));
}

/** All historical usage docs for a single employee, newest first. */
export async function getAppUsageForEmployee(
  employeeId: string,
): Promise<AppUsageDoc[]> {
  const q = query(
    collection(db, 'employees', employeeId, 'appUsage'),
    orderBy('date', 'desc'),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) =>
    fromSnap(d.id, d.data() as Record<string, unknown>, employeeId),
  );
}

/**
 * Fetch every employee's phone-usage docs for an inclusive [from, to] date
 * range. We query each employee's subcollection directly (no collection-group
 * index needed) and bound the range on the `date` field. Empty subcollections
 * are silently skipped.
 */
export async function getAppUsageForDateRange(
  from: string,
  to: string,
): Promise<AppUsageDoc[]> {
  const employeesSnap = await getDocs(collection(db, 'employees'));
  const reads = employeesSnap.docs.map(async (empDoc) => {
    const empData = empDoc.data() as Record<string, unknown>;
    const q = query(
      collection(db, 'employees', empDoc.id, 'appUsage'),
      where('date', '>=', from),
      where('date', '<=', to),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const usageData = d.data() as Record<string, unknown>;
      const merged: Record<string, unknown> = {
        employeeName: usageData.employeeName ?? empData.name,
        employeeEmail: usageData.employeeEmail ?? empData.email,
        ...usageData,
      };
      return fromSnap(d.id, merged, empDoc.id);
    });
  });
  const nested = await Promise.all(reads);
  return nested.flat();
}

/** Single date's usage doc for a specific employee. */
export async function getAppUsage(
  employeeId: string,
  date: string,
): Promise<AppUsageDoc | null> {
  const snap = await getDoc(doc(db, 'employees', employeeId, 'appUsage', date));
  if (!snap.exists()) return null;
  return fromSnap(snap.id, snap.data() as Record<string, unknown>, employeeId);
}

/** Pretty-print a millisecond duration as e.g. "1h 23m" or "45s". */
export function formatDuration(ms: number): string {
  if (!ms || ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
