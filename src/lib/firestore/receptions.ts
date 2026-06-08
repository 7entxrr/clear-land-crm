import {
  collection,
  doc,
  updateDoc,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  Timestamp,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export interface Reception {
  id: string;
  visitorName: string;
  visitorPhone: string;
  visitorEmail: string;
  source: string;
  noOfVisitors: number;
  purposeOfVisit: string;
  project: string;
  budget: string;
  unitTypes: string;
  channelPartner: string;
  cpPresent: boolean;
  preSalesAgent: string;
  sourcingManager: string;
  closingManager: string;
  leadStage: string;
  remark: string;
  visitStatus: 'Pending' | 'Accepted' | 'On Going' | 'Rejected' | 'Waiting' | 'Scheduled' | 'Completed';
  createdBy: string;
  createdAt: Timestamp | null;
  date: Timestamp | null;
  waitUntil?: string;
  waitNote?: string;
  scheduledDate?: string;
}

export function onPendingReceptions(callback: (receptions: Reception[]) => void): Unsubscribe {
  // Query for receptions that can surface in the visitor approval dialog.
  const q = query(
    collection(db, 'receptions'),
    orderBy('createdAt', 'asc'),
  );
  return onSnapshot(q, (snap) => {
    const all = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Reception));
    // Filter for visitors that still need an admin action or are currently on site.
    const pending = all.filter((r) =>
      !r.visitStatus ||
      r.visitStatus === 'Pending' ||
      r.visitStatus === 'Accepted' ||
      r.visitStatus === 'On Going' ||
      r.visitStatus === 'Scheduled'
    );
    callback(pending);
  });
}

export function onWaitingReceptions(callback: (receptions: Reception[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'receptions'),
    where('visitStatus', '==', 'Waiting'),
    orderBy('createdAt', 'asc'),
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Reception)));
  });
}

export function onAllReceptions(callback: (receptions: Reception[]) => void): Unsubscribe {
  const q = query(collection(db, 'receptions'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Reception)));
  });
}

export async function createReception(data: Omit<Reception, 'id' | 'createdAt'>) {
  return addDoc(collection(db, 'receptions'), {
    ...data,
    visitStatus: data.visitStatus || 'Pending',
    createdAt: serverTimestamp(),
  });
}

export async function updateReceptionStatus(
  id: string,
  status: 'Pending' | 'Accepted' | 'On Going' | 'Rejected' | 'Waiting' | 'Scheduled' | 'Completed',
  extra?: { waitUntil?: string; waitNote?: string; scheduledDate?: string },
) {
  const data: Record<string, unknown> = { visitStatus: status };
  if (extra?.waitUntil) data.waitUntil = extra.waitUntil;
  if (extra?.waitNote) data.waitNote = extra.waitNote;
  if (extra?.scheduledDate) data.scheduledDate = extra.scheduledDate;
  await updateDoc(doc(db, 'receptions', id), data);
}
