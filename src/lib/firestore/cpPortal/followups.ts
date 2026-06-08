import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { CpFollowup } from './types';

const followupsRef = collection(db, 'followups');

function mapFollowup(id: string, data: Record<string, unknown>): CpFollowup {
  return {
    id,
    leadId: String(data.leadId ?? ''),
    leadName: String(data.leadName ?? ''),
    partnerName: String(data.partnerName ?? ''),
    note: String(data.note ?? ''),
    scheduledDate: (data.scheduledDate as CpFollowup['scheduledDate']) ?? null,
    status: String(data.status ?? 'Pending'),
    createdAt: (data.createdAt as CpFollowup['createdAt']) ?? null,
  };
}

function cpFollowupsQuery(partnerName: string) {
  return query(
    followupsRef,
    where('partnerName', '==', partnerName),
    orderBy('scheduledDate', 'desc'),
  );
}

export function subscribeCpFollowups(
  partnerName: string,
  onData: (items: CpFollowup[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    cpFollowupsQuery(partnerName),
    (snap) => {
      onData(snap.docs.map((d) => mapFollowup(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err),
  );
}

export async function fetchCpFollowups(partnerName: string): Promise<CpFollowup[]> {
  const snap = await getDocs(cpFollowupsQuery(partnerName));
  return snap.docs.map((d) => mapFollowup(d.id, d.data() as Record<string, unknown>));
}

export async function scheduleCpFollowup(input: {
  leadId: string;
  leadName: string;
  partnerName: string;
  note: string;
  scheduledDate: Date;
}) {
  return addDoc(followupsRef, {
    leadId: input.leadId,
    leadName: input.leadName,
    partnerName: input.partnerName,
    note: input.note,
    scheduledDate: Timestamp.fromDate(input.scheduledDate),
    status: 'Pending',
    createdAt: serverTimestamp(),
  });
}

export async function completeCpFollowup(followupId: string) {
  await updateDoc(doc(db, 'followups', followupId), { status: 'Completed' });
}
