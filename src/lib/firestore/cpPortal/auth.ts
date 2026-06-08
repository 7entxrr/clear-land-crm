import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { CpPartnerProfile } from './types';

export async function getChannelPartnerByEmail(email: string): Promise<CpPartnerProfile | null> {
  const normalized = email.trim().toLowerCase();
  const snap = await getDocs(
    query(collection(db, 'channelPartners'), where('email', '==', normalized)),
  );
  if (snap.empty) {
    const snapOriginal = await getDocs(
      query(collection(db, 'channelPartners'), where('email', '==', email.trim())),
    );
    if (snapOriginal.empty) return null;
    const doc = snapOriginal.docs[0]!;
    return { id: doc.id, ...doc.data() } as CpPartnerProfile;
  }
  const doc = snap.docs[0]!;
  return { id: doc.id, ...doc.data() } as CpPartnerProfile;
}

export async function loginChannelPartner(
  email: string,
  password: string,
): Promise<CpPartnerProfile> {
  const partner = await getChannelPartnerByEmail(email);
  if (!partner) {
    throw new Error('Invalid email or password.');
  }
  const status = String(partner.status ?? '').toLowerCase();
  if (status !== 'active') {
    throw new Error('Your account is not active. Please contact the administrator.');
  }
  const storedPassword = String(partner.password ?? '');
  if (!storedPassword || storedPassword !== password) {
    throw new Error('Invalid email or password.');
  }
  if (!partner.name?.trim()) {
    throw new Error('Partner profile is missing a name.');
  }
  return partner;
}

export async function getChannelPartnerByName(name: string): Promise<CpPartnerProfile | null> {
  const snap = await getDocs(
    query(collection(db, 'channelPartners'), where('name', '==', name.trim())),
  );
  if (snap.empty) return null;
  const doc = snap.docs[0]!;
  return { id: doc.id, ...doc.data() } as CpPartnerProfile;
}
