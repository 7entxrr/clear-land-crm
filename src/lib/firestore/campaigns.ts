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

export type CampaignStatus = 'Active' | 'Completed' | 'Scheduled' | 'Paused' | 'Draft';
export type CampaignType = 'Email' | 'Social Media' | 'PPC' | 'Messaging' | 'SMS' | 'WhatsApp' | 'Other';

export interface Campaign {
  id: string;
  campaignName: string;
  type: CampaignType;
  startDate: string;
  endDate: string;
  targetAudience: string;
  status: CampaignStatus;
  budget: number;
  spent: number;
  leadsGenerated: number;
  description?: string;
  createdAt: Timestamp | null;
}

const campaignsRef = collection(db, 'campaigns');

export async function getCampaigns(): Promise<Campaign[]> {
  const q = query(campaignsRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Campaign));
}

export async function getCampaign(id: string): Promise<Campaign | null> {
  const snap = await getDoc(doc(db, 'campaigns', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Campaign;
}

export async function createCampaign(data: Omit<Campaign, 'id' | 'createdAt'>) {
  return addDoc(campaignsRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateCampaign(id: string, data: Partial<Omit<Campaign, 'id'>>) {
  await updateDoc(doc(db, 'campaigns', id), data);
}

export async function deleteCampaign(id: string) {
  await deleteDoc(doc(db, 'campaigns', id));
}
