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

export type EventColor = 'blue' | 'green' | 'orange' | 'purple' | 'red';

export interface CalendarEvent {
  id: string;
  title: string;
  date: Timestamp;
  endDate?: Timestamp | null;
  color: EventColor;
  allDay: boolean;
  description?: string;
  location?: string;
  attendees?: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

const eventsRef = collection(db, 'events');

export async function getEvents(): Promise<CalendarEvent[]> {
  const q = query(eventsRef, orderBy('date', 'asc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as CalendarEvent));
}

export async function getEvent(id: string): Promise<CalendarEvent | null> {
  const snap = await getDoc(doc(db, 'events', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as CalendarEvent;
}

export async function createEvent(data: Omit<CalendarEvent, 'id' | 'createdAt' | 'updatedAt'>) {
  return addDoc(eventsRef, {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateEvent(id: string, data: Partial<Omit<CalendarEvent, 'id' | 'createdAt'>>) {
  await updateDoc(doc(db, 'events', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteEvent(id: string) {
  await deleteDoc(doc(db, 'events', id));
}
