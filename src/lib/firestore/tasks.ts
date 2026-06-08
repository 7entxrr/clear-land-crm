import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  limit as fbLimit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type TaskStatus = 'Todo' | 'In Progress' | 'Done' | 'Cancelled';
export type LeadStatus = 'Open' | 'Called' | 'Office Visit' | 'Site Visit' | 'Not Interested' | 'Booked' | 'Untouched' | 'Delay - 1 day' | 'Delay - 3 days' | 'Delay - 1 week';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface TaskRemark {
  addedAt: Timestamp;
  text: string;
}

export interface SiteImage {
  capturedAt: Timestamp | null;
  lat?: number;
  lng?: number;
  url: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  phoneNumber?: string;
  source?: string;
  assignedBy?: string;
  preSalesAgent?: string;
  remark?: string;
  remarks?: TaskRemark[];
  activityType?: string;
  stage?: string;
  completedBy?: string;
  status: TaskStatus | LeadStatus;
  priority: TaskPriority;
  assignedTo?: string;
  assigneeName?: string;
  assignedAt?: Timestamp;
  relatedLeadId?: string;
  relatedPropertyId?: string;
  /** Booking this task was created for (e.g. site visit tasks from Bookings page). */
  relatedBookingId?: string;
  dueDate: Timestamp | null;
  completedAt: Timestamp | null;
  createdAt: Timestamp | null;
  siteVisitBy?: string;
  siteVisitDone?: boolean;
  siteVisitDoneOn?: Timestamp | null;
  siteVisitAcceptAt?: Timestamp | null;
  siteVisitStatus?: string;
  siteImages?: SiteImage[];
  callStatus?: string;
  plotArea?: string;
  plotPrice?: string;
}

const tasksRef = collection(db, 'tasks');

export async function getTasks(): Promise<Task[]> {
  const q = query(tasksRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Task));
}

export async function getTask(id: string): Promise<Task | null> {
  const snap = await getDoc(doc(db, 'tasks', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Task;
}

/** Task already created for a booking (site visit flow). */
export async function getTaskByBookingId(bookingId: string): Promise<Task | null> {
  if (!bookingId) return null;
  const q = query(tasksRef, where('relatedBookingId', '==', bookingId), fbLimit(1));
  const snap = await getDocs(q);
  const first = snap.docs[0];
  return first ? ({ id: first.id, ...first.data() } as Task) : null;
}

/**
 * Find an existing task for a lead, optionally narrowed to an activity-type
 * bucket (e.g. "site visit", "office visit", "booking"). Used to avoid
 * duplicating site-visit tasks each time the lead status is toggled.
 */
export async function getTaskByLeadId(
  leadId: string,
  activityTypeMatch?: string,
): Promise<Task | null> {
  if (!leadId) return null;
  const q = query(tasksRef, where('relatedLeadId', '==', leadId));
  const snap = await getDocs(q);
  const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Task));
  const match = activityTypeMatch?.trim().toLowerCase();
  const filtered = match
    ? docs.filter((t) => (t.activityType || '').toLowerCase().includes(match))
    : docs;
  // Most recently created first.
  filtered.sort((a, b) => {
    const at = a.createdAt?.toMillis?.() ?? 0;
    const bt = b.createdAt?.toMillis?.() ?? 0;
    return bt - at;
  });
  return filtered[0] ?? null;
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export async function createTask(data: Omit<Task, 'id' | 'createdAt' | 'completedAt'>) {
  const clean = stripUndefined(data);
  return addDoc(tasksRef, { ...clean, completedAt: null, createdAt: serverTimestamp() });
}

export async function updateTask(id: string, data: Partial<Omit<Task, 'id'>>) {
  await updateDoc(doc(db, 'tasks', id), stripUndefined(data));
}

export async function deleteTask(id: string) {
  await deleteDoc(doc(db, 'tasks', id));
}
