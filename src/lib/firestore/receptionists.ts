import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export interface Receptionist {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  status: 'Active' | 'Inactive';
  avatarUrl?: string;
  /** Firebase Storage bucket path for the avatar (used for cleanup). */
  avatarPath?: string;
  createdAt: Timestamp | null;
}

const collectionRef = collection(db, 'receptionists');

function stripUndefined<T extends Record<string, unknown>>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

export async function getReceptionists(): Promise<Receptionist[]> {
  const q = query(collectionRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Receptionist));
}

export async function createReceptionist(data: Omit<Receptionist, 'id' | 'createdAt'>) {
  return addDoc(collectionRef, { ...stripUndefined(data), createdAt: serverTimestamp() });
}

export async function updateReceptionist(id: string, data: Partial<Omit<Receptionist, 'id'>>) {
  const cleaned = stripUndefined(data);
  if (Object.keys(cleaned).length === 0) return;
  await updateDoc(doc(db, 'receptionists', id), cleaned);
}

export async function deleteReceptionist(id: string) {
  await deleteDoc(doc(db, 'receptionists', id));
}
