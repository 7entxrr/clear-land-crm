import {
  collection,
  collectionGroup,
  getDocs,
  query,
  where,
  orderBy,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

/**
 * Attendance documents live as a sub-collection on each employee:
 *
 *   employees/{employeeId}/attendance/{YYYY-MM-DD}
 *
 * The raw shape on disk:
 *   {
 *     date: "2026-05-21" (string YYYY-MM-DD)
 *     checkInTime / checkOutTime: Timestamp
 *     checkInLatitude / checkInLongitude / checkInAccuracy: number
 *     checkOutLatitude / checkOutLongitude / checkOutAccuracy: number
 *     checkInSelfieUrl / checkOutSelfieUrl: string  (Firebase Storage URL)
 *     employeeEmail / employeeName: string
 *     hoursWorked: number
 *   }
 *
 * `AttendanceRecord` below is the normalised view used by the UI. It
 * preserves both the raw check-in / check-out fields and a set of
 * backward-compatible aliases (`date`, `timestamp`, `name`, `email`,
 * `latitude`, `longitude`, `imageUrl`) so existing consumers keep working.
 */
export interface AttendanceRecord {
  id: string;
  employeeId: string;
  /** Date string in YYYY-MM-DD (matches the Firestore document id). */
  dateString: string;
  /** Same date but as a Timestamp at local midnight — derived from `dateString`. */
  date: Timestamp;
  /** Alias for check-in time (used by older callers). */
  timestamp: Timestamp;

  employeeEmail: string;
  employeeName: string;
  /** Aliases (used by older callers / reports). */
  email: string;
  name: string;
  department: string;
  role: string;
  status?: string;

  checkInTime: Timestamp;
  checkInLatitude?: number;
  checkInLongitude?: number;
  checkInAccuracy?: number;
  checkInSelfieUrl?: string;

  checkOutTime?: Timestamp | null;
  checkOutLatitude?: number;
  checkOutLongitude?: number;
  checkOutAccuracy?: number;
  checkOutSelfieUrl?: string;

  hoursWorked?: number;

  /** Backward-compat — flat check-in coords. */
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  imageUrl?: string;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateString(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function dateStringToTimestamp(value: unknown): Timestamp {
  if (value instanceof Timestamp) return value;
  if (typeof value === 'string') {
    const [y, m, d] = value.split('-').map((p) => Number(p));
    if (y && m && d) return Timestamp.fromDate(new Date(y, m - 1, d));
  }
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (value && typeof value === 'object') {
    const v = value as { seconds?: number; toDate?: () => Date };
    if (typeof v.toDate === 'function') return Timestamp.fromDate(v.toDate());
    if (typeof v.seconds === 'number') return Timestamp.fromMillis(v.seconds * 1000);
  }
  return Timestamp.fromDate(new Date());
}

function normaliseRecord(
  raw: Record<string, unknown>,
  docId: string,
  employeeId: string,
): AttendanceRecord {
  const checkInTime =
    (raw.checkInTime as Timestamp | undefined) ??
    (raw.timestamp as Timestamp | undefined) ??
    Timestamp.fromDate(new Date());
  const checkOutTime = (raw.checkOutTime as Timestamp | undefined) ?? null;

  const dateString =
    typeof raw.date === 'string'
      ? (raw.date as string)
      : docId.match(/^\d{4}-\d{2}-\d{2}$/)
        ? docId
        : toDateString(checkInTime.toDate());

  const dateTs = dateStringToTimestamp(dateString);

  const employeeEmail = String(raw.employeeEmail ?? raw.email ?? '');
  const employeeName = String(raw.employeeName ?? raw.name ?? '');

  const checkInLat = raw.checkInLatitude != null ? Number(raw.checkInLatitude) : undefined;
  const checkInLng = raw.checkInLongitude != null ? Number(raw.checkInLongitude) : undefined;
  const checkInAcc = raw.checkInAccuracy != null ? Number(raw.checkInAccuracy) : undefined;

  return {
    id: docId,
    employeeId,
    dateString,
    date: dateTs,
    timestamp: checkInTime,
    employeeEmail,
    employeeName,
    email: employeeEmail,
    name: employeeName,
    department: String(raw.department ?? ''),
    role: String(raw.role ?? ''),
    status: raw.status ? String(raw.status) : undefined,
    checkInTime,
    checkInLatitude: checkInLat,
    checkInLongitude: checkInLng,
    checkInAccuracy: checkInAcc,
    checkInSelfieUrl: raw.checkInSelfieUrl ? String(raw.checkInSelfieUrl) : undefined,
    checkOutTime,
    checkOutLatitude:
      raw.checkOutLatitude != null ? Number(raw.checkOutLatitude) : undefined,
    checkOutLongitude:
      raw.checkOutLongitude != null ? Number(raw.checkOutLongitude) : undefined,
    checkOutAccuracy:
      raw.checkOutAccuracy != null ? Number(raw.checkOutAccuracy) : undefined,
    checkOutSelfieUrl: raw.checkOutSelfieUrl ? String(raw.checkOutSelfieUrl) : undefined,
    hoursWorked: raw.hoursWorked != null ? Number(raw.hoursWorked) : undefined,
    latitude: checkInLat,
    longitude: checkInLng,
    accuracy: checkInAcc,
    imageUrl: raw.checkInSelfieUrl
      ? String(raw.checkInSelfieUrl)
      : raw.imageUrl
        ? String(raw.imageUrl)
        : undefined,
  };
}

/** Pull every attendance document across every employee. */
export async function getAttendance(): Promise<AttendanceRecord[]> {
  const snap = await getDocs(collectionGroup(db, 'attendance'));
  const records = snap.docs.map((d) => {
    const employeeId = d.ref.parent.parent?.id ?? '';
    return normaliseRecord(d.data() as Record<string, unknown>, d.id, employeeId);
  });
  records.sort((a, b) => b.checkInTime.toMillis() - a.checkInTime.toMillis());
  return records;
}

/** All attendance docs for a single calendar day across every employee. */
export async function getAttendanceByDate(date: Date): Promise<AttendanceRecord[]> {
  const target = toDateString(date);
  const snap = await getDocs(
    query(collectionGroup(db, 'attendance'), where('date', '==', target)),
  );
  return snap.docs.map((d) => {
    const employeeId = d.ref.parent.parent?.id ?? '';
    return normaliseRecord(d.data() as Record<string, unknown>, d.id, employeeId);
  });
}

/**
 * Attendance records for one employee between two dates (inclusive).
 *
 * `employeeKey` is the employee document id (preferred) or their email — we
 * try the direct sub-collection first and fall back to a collectionGroup
 * query keyed on the e-mail so legacy data still loads.
 */
export async function getAttendanceByEmployee(
  employeeKey: string,
  startDate: Date,
  endDate: Date,
): Promise<AttendanceRecord[]> {
  if (!employeeKey) return [];
  const startStr = toDateString(startDate);
  const endStr = toDateString(endDate);

  // Preferred path: direct sub-collection lookup. Avoids needing a
  // composite collectionGroup index and works whether or not the doc
  // contains an `email` field.
  try {
    const subRef = collection(db, 'employees', employeeKey, 'attendance');
    const subSnap = await getDocs(
      query(subRef, where('date', '>=', startStr), where('date', '<=', endStr), orderBy('date', 'desc')),
    );
    if (!subSnap.empty) {
      return subSnap.docs.map((d) =>
        normaliseRecord(d.data() as Record<string, unknown>, d.id, employeeKey),
      );
    }
  } catch {
    // Sub-collection unreadable (rules, missing doc, etc.) — fall through.
  }

  // Fallback: search the whole `attendance` collection group by email.
  try {
    const group = collectionGroup(db, 'attendance');
    const groupSnap = await getDocs(
      query(
        group,
        where('employeeEmail', '==', employeeKey),
        where('date', '>=', startStr),
        where('date', '<=', endStr),
      ),
    );
    return groupSnap.docs.map((d) => {
      const employeeId = d.ref.parent.parent?.id ?? employeeKey;
      return normaliseRecord(d.data() as Record<string, unknown>, d.id, employeeId);
    });
  } catch {
    return [];
  }
}
