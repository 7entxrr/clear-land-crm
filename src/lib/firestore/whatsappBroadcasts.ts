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

export type BroadcastStatus =
  | 'Draft'
  | 'Queued'
  | 'Processing'
  | 'Sending'
  | 'Completed'
  | 'Failed';

export interface WhatsAppBroadcast {
  id: string;
  name: string;
  template?: string;
  message?: string;
  /** Tag of audience used to pick recipients (Leads / Employees / Channel Partners / Custom). */
  audience?: string;
  /** When this broadcast should be / was sent. */
  scheduledAt: Timestamp | null;
  status: BroadcastStatus;
  /** Total contacts targeted. */
  recipients: number;
  /** Of those: how many in each delivery bucket. */
  sent: number;
  delivered: number;
  read: number;
  replied: number;
  sending: number;
  failed: number;
  processing: number;
  queued: number;
  createdAt: Timestamp | null;
  createdBy?: string;
}

const colRef = collection(db, 'whatsappBroadcasts');

export async function getBroadcasts(): Promise<WhatsAppBroadcast[]> {
  const snap = await getDocs(query(colRef, orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as WhatsAppBroadcast));
}

export async function createBroadcast(
  data: Omit<WhatsAppBroadcast, 'id' | 'createdAt'>,
) {
  return addDoc(colRef, {
    ...data,
    createdAt: serverTimestamp(),
  });
}

export async function updateBroadcast(
  id: string,
  data: Partial<Omit<WhatsAppBroadcast, 'id'>>,
) {
  await updateDoc(doc(db, 'whatsappBroadcasts', id), data);
}

export async function deleteBroadcast(id: string) {
  await deleteDoc(doc(db, 'whatsappBroadcasts', id));
}
