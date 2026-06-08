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

export type MeetingStatus = 'Scheduled' | 'Completed' | 'Cancelled';

export interface Meeting {
  id: string;
  title: string;
  agentId?: string;
  agentName?: string;
  team?: string;
  attendees?: string[];
  status: MeetingStatus;
  meetingAt: Timestamp | null;
  notes?: string;
  createdAt: Timestamp | null;
}

const meetingsRef = collection(db, 'meetings');

export async function getMeetings(): Promise<Meeting[]> {
  const q = query(meetingsRef, orderBy('meetingAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Meeting));
}

export async function getMeeting(id: string): Promise<Meeting | null> {
  const snap = await getDoc(doc(db, 'meetings', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Meeting;
}

export async function createMeeting(data: Omit<Meeting, 'id' | 'createdAt'>) {
  return addDoc(meetingsRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateMeeting(id: string, data: Partial<Omit<Meeting, 'id'>>) {
  await updateDoc(doc(db, 'meetings', id), data);
}

export async function deleteMeeting(id: string) {
  await deleteDoc(doc(db, 'meetings', id));
}
