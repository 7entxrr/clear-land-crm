import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { CpLead, CpLeadFilter, CpLeadStatus } from './types';

const leadsRef = collection(db, 'leads');

function mapLead(id: string, data: Record<string, unknown>): CpLead {
  const phone = String(data.phone ?? data.primaryNo ?? data.phoneNumber ?? '');
  return {
    id,
    name: String(data.name ?? ''),
    phone,
    status: String(data.status ?? 'New'),
    source: String(data.source ?? ''),
    referredBy: String(data.referredBy ?? ''),
    createdAt: (data.createdAt as CpLead['createdAt']) ?? null,
    email: data.email ? String(data.email) : undefined,
    note: data.note ? String(data.note) : undefined,
    callResponseAt: (data.callResponseAt as CpLead['callResponseAt']) ?? null,
    callStatus: data.callStatus ? String(data.callStatus) : undefined,
    project: data.project ? String(data.project) : undefined,
  };
}

function cpLeadsQuery(partnerName: string) {
  return query(
    leadsRef,
    where('source', '==', 'Channel Partner'),
    where('referredBy', '==', partnerName),
    orderBy('createdAt', 'desc'),
  );
}

export function subscribeCpLeads(
  partnerName: string,
  onData: (leads: CpLead[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    cpLeadsQuery(partnerName),
    (snap) => {
      onData(snap.docs.map((d) => mapLead(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err),
  );
}

export async function fetchCpLeads(partnerName: string): Promise<CpLead[]> {
  const snap = await getDocs(cpLeadsQuery(partnerName));
  return snap.docs.map((d) => mapLead(d.id, d.data() as Record<string, unknown>));
}

export function filterCpLeads(leads: CpLead[], filter: CpLeadFilter): CpLead[] {
  if (filter === 'All') return leads;
  if (filter === 'New') {
    return leads.filter(
      (l) =>
        l.status === 'New' &&
        !l.callResponseAt &&
        (!l.callStatus || l.callStatus.trim() === ''),
    );
  }
  return leads.filter((l) => l.status === filter);
}

export async function referCpLead(
  partnerName: string,
  input: { name: string; phone: string; note?: string; project?: string },
) {
  return addDoc(leadsRef, {
    name: input.name.trim(),
    phone: input.phone.trim(),
    primaryNo: input.phone.trim(),
    status: 'New',
    source: 'Channel Partner',
    referredBy: partnerName,
    note: input.note?.trim() ?? '',
    project: input.project?.trim() ?? '',
    createdAt: serverTimestamp(),
  });
}

export async function updateCpLeadStatus(leadId: string, status: CpLeadStatus) {
  await updateDoc(doc(db, 'leads', leadId), { status });
}
