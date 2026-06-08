import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type CallKind = 'offline' | 'ivr';
export type CallTarget = 'lead' | 'contact' | 'channel_partner';

export interface Call {
  id: string;
  kind: CallKind;
  target: CallTarget;
  agentId?: string;
  agentName?: string;
  team?: string;
  contactName?: string;
  contactPhone?: string;
  notes?: string;
  callAt: Timestamp | null;
  durationSec?: number;
  createdAt: Timestamp | null;
}

const callsRef = collection(db, 'calls');

export async function getCalls(): Promise<Call[]> {
  const q = query(callsRef, orderBy('callAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Call));
}

export async function getCall(id: string): Promise<Call | null> {
  const snap = await getDoc(doc(db, 'calls', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Call;
}

export async function createCall(data: Omit<Call, 'id' | 'createdAt'>) {
  return addDoc(callsRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateCall(id: string, data: Partial<Omit<Call, 'id'>>) {
  await updateDoc(doc(db, 'calls', id), data);
}

export async function deleteCall(id: string) {
  await deleteDoc(doc(db, 'calls', id));
}
