import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type LedgerType =
  | 'Customer'
  | 'Vendor'
  | 'Bank'
  | 'Cash'
  | 'Employee'
  | 'Channel Partner'
  | 'Other'
  | '';

export interface Ledger {
  id: string;
  name: string;
  email: string;
  mobile: string;
  openingBalance: number;
  type: LedgerType;
  createdAt: Timestamp | null;
}

const ledgersRef = collection(db, 'ledgers');

export async function getLedgers(): Promise<Ledger[]> {
  const snap = await getDocs(ledgersRef);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as Ledger))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

export async function getLedger(id: string): Promise<Ledger | null> {
  const snap = await getDoc(doc(db, 'ledgers', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Ledger;
}

export async function createLedger(data: Omit<Ledger, 'id' | 'createdAt'>) {
  return addDoc(ledgersRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateLedger(id: string, data: Partial<Omit<Ledger, 'id'>>) {
  await updateDoc(doc(db, 'ledgers', id), data);
}

export async function deleteLedger(id: string) {
  await deleteDoc(doc(db, 'ledgers', id));
}
