import {
  addDoc,
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { CpCall } from './types';

const callsRef = collection(db, 'calls');

export function mapCall(id: string, data: Record<string, unknown>): CpCall {
  return {
    id,
    leadId: String(data.leadId ?? ''),
    leadName: String(data.leadName ?? ''),
    partnerName: String(data.partnerName ?? ''),
    note: String(data.note ?? ''),
    duration: Number(data.duration ?? 0),
    status: String(data.status ?? 'Completed'),
    timestamp: (data.timestamp as CpCall['timestamp']) ?? null,
  };
}

function cpCallsQuery(partnerName: string) {
  return query(
    callsRef,
    where('partnerName', '==', partnerName),
    orderBy('timestamp', 'desc'),
  );
}

export function subscribeCpCalls(
  partnerName: string,
  onData: (calls: CpCall[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    cpCallsQuery(partnerName),
    (snap) => {
      onData(snap.docs.map((d) => mapCall(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err),
  );
}

export async function fetchCpCalls(partnerName: string): Promise<CpCall[]> {
  const snap = await getDocs(cpCallsQuery(partnerName));
  return snap.docs.map((d) => mapCall(d.id, d.data() as Record<string, unknown>));
}

export async function logCpCall(input: {
  leadId: string;
  leadName: string;
  partnerName: string;
  note: string;
}) {
  return addDoc(callsRef, {
    leadId: input.leadId,
    leadName: input.leadName,
    partnerName: input.partnerName,
    note: input.note,
    duration: 0,
    status: 'Completed',
    timestamp: serverTimestamp(),
  });
}
