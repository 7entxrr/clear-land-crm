import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  where,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type PostStatus = 'scheduled' | 'posting' | 'posted' | 'failed';

export interface PostAccount {
  id: string;
  username: string;
  accessToken: string;
  userId: string;
  profilePicture?: string;
}

export interface ScheduledPost {
  id: string;
  imageUrl: string;
  caption: string;
  propertyType?: string;
  propertyLink?: string;
  accounts: PostAccount[];
  scheduledAt: string; // ISO string
  status: PostStatus;
  errorMessage?: string;
  postedAt?: string;
  createdAt: Timestamp | null;
}

const postsRef = collection(db, 'scheduledPosts');

export async function getScheduledPosts(): Promise<ScheduledPost[]> {
  const q = query(postsRef, orderBy('scheduledAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as ScheduledPost));
}

export async function getDueScheduledPosts(): Promise<ScheduledPost[]> {
  const q = query(postsRef, where('status', '==', 'scheduled'));
  const snap = await getDocs(q);
  const now = new Date().toISOString();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as ScheduledPost))
    .filter((p) => p.scheduledAt <= now);
}

export async function createScheduledPost(
  data: Omit<ScheduledPost, 'id' | 'createdAt'>
): Promise<string> {
  const ref = await addDoc(postsRef, { ...data, createdAt: serverTimestamp() });
  return ref.id;
}

export async function updateScheduledPost(
  id: string,
  data: Partial<Omit<ScheduledPost, 'id' | 'createdAt'>>
) {
  await updateDoc(doc(db, 'scheduledPosts', id), data);
}

export async function deleteScheduledPost(id: string) {
  await deleteDoc(doc(db, 'scheduledPosts', id));
}
