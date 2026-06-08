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

export type CPStatus = 'Active' | 'Inactive' | 'Pending';
export type CPExperience = 'Less than 1 year' | '1–3 years' | '3–5 years' | '5–10 years' | '10+ years';

export interface ChannelPartner {
  id: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  companyName?: string;
  reraNumber?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  profileImageUrl?: string;
  /** Firebase Storage bucket path for the profile image (used for cleanup). */
  profileImagePath?: string;
  city: string;
  area?: string;
  experience: CPExperience;
  projectsDealt?: string;
  status: CPStatus;
  /** Portal login (mobile / web partner app) */
  password?: string;
  notes?: string;
  createdAt: Timestamp | null;
}

const cpRef = collection(db, 'channelPartners');

/** Firestore rejects `undefined` field values on write. */
function stripUndefined<T extends Record<string, unknown>>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined),
  ) as Partial<T>;
}

export async function getChannelPartners(): Promise<ChannelPartner[]> {
  const q = query(cpRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChannelPartner));
}

export async function createChannelPartner(data: Omit<ChannelPartner, 'id' | 'createdAt'>) {
  return addDoc(cpRef, { ...stripUndefined(data), createdAt: serverTimestamp() });
}

export async function updateChannelPartner(id: string, data: Partial<Omit<ChannelPartner, 'id'>>) {
  const cleaned = stripUndefined(data);
  if (Object.keys(cleaned).length === 0) return;
  await updateDoc(doc(db, 'channelPartners', id), cleaned);
}

export async function deleteChannelPartner(id: string) {
  await deleteDoc(doc(db, 'channelPartners', id));
}
