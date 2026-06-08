import {
  collection,
  doc,
  getDoc,
  addDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type CPInviteStatus = 'pending' | 'submitted' | 'revoked';

export interface ChannelPartnerInvite {
  id: string;
  token: string;
  status: CPInviteStatus;
  createdBy?: string;
  createdAt: Timestamp | null;
  submittedAt?: Timestamp | null;
  partnerId?: string;
  note?: string;
}

const invitesRef = collection(db, 'channelPartnerInvites');

function generateToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createChannelPartnerInvite(createdBy?: string): Promise<{
  id: string;
  token: string;
}> {
  const token = generateToken();
  const docRef = await addDoc(invitesRef, {
    token,
    status: 'pending' as CPInviteStatus,
    createdBy: createdBy ?? '',
    createdAt: serverTimestamp(),
  });
  return { id: docRef.id, token };
}

export async function getChannelPartnerInviteByToken(
  token: string,
): Promise<ChannelPartnerInvite | null> {
  // We need to query; using getDocs from a query
  const { query, where, getDocs, limit } = await import('firebase/firestore');
  const q = query(invitesRef, where('token', '==', token), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const d = snap.docs[0];
  return { id: d.id, ...(d.data() as Omit<ChannelPartnerInvite, 'id'>) };
}

export async function getChannelPartnerInvite(id: string): Promise<ChannelPartnerInvite | null> {
  const snap = await getDoc(doc(db, 'channelPartnerInvites', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<ChannelPartnerInvite, 'id'>) };
}

export async function markInviteSubmitted(id: string, partnerId: string) {
  await updateDoc(doc(db, 'channelPartnerInvites', id), {
    status: 'submitted',
    submittedAt: serverTimestamp(),
    partnerId,
  });
}

export async function revokeInvite(id: string) {
  await updateDoc(doc(db, 'channelPartnerInvites', id), {
    status: 'revoked',
  });
}
