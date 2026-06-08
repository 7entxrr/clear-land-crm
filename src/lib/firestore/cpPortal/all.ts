import { collection, onSnapshot, orderBy, query, type Unsubscribe } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { CpCall } from './types';
import { mapCall } from './calls';
import type { CpFollowup } from './types';
import type { CpSiteVisit } from './types';
import type { CpLead } from './types';

const leadsRef = collection(db, 'leads');
const callsRef = collection(db, 'calls');
const followupsRef = collection(db, 'followups');
const siteVisitsRef = collection(db, 'siteVisits');

function mapLead(id: string, data: Record<string, unknown>): CpLead {
  const phone = String(data.phone ?? data.primaryNo ?? data.phoneNumber ?? '');
  return {
    id,
    name: String(data.name ?? ''),
    phone,
    status: String(data.status ?? 'New'),
    source: String(data.source ?? ''),
    referredBy: String(data.referredBy ?? data.channelPartner ?? ''),
    createdAt: (data.createdAt as CpLead['createdAt']) ?? null,
    email: data.email ? String(data.email) : undefined,
    note: data.note ? String(data.note) : undefined,
    callResponseAt: (data.callResponseAt as CpLead['callResponseAt']) ?? null,
    callStatus: data.callStatus ? String(data.callStatus) : undefined,
    project: data.project ? String(data.project) : undefined,
  };
}

function isCpLead(lead: CpLead) {
  const source = lead.source.trim();
  if (source === 'Channel Partner') return true;
  return Boolean(lead.referredBy.trim());
}

function mapFollowup(id: string, data: Record<string, unknown>): CpFollowup {
  return {
    id,
    leadId: String(data.leadId ?? ''),
    leadName: String(data.leadName ?? ''),
    partnerName: String(data.partnerName ?? ''),
    note: String(data.note ?? ''),
    scheduledDate: (data.scheduledDate as CpFollowup['scheduledDate']) ?? null,
    status: String(data.status ?? 'Pending'),
    createdAt: (data.createdAt as CpFollowup['createdAt']) ?? null,
  };
}

function mapSiteVisit(id: string, data: Record<string, unknown>): CpSiteVisit {
  const imageUrls = Array.isArray(data.imageUrls) ? (data.imageUrls as string[]) : [];
  return {
    id,
    taskId: String(data.taskId ?? ''),
    leadName: String(data.leadName ?? ''),
    employeeName: String(data.employeeName ?? ''),
    latitude: data.latitude != null ? Number(data.latitude) : undefined,
    longitude: data.longitude != null ? Number(data.longitude) : undefined,
    accuracy: data.accuracy != null ? Number(data.accuracy) : undefined,
    imageUrls,
    imageCount: Number(data.imageCount ?? imageUrls.length),
    timestamp: (data.timestamp as CpSiteVisit['timestamp']) ?? null,
    date: data.date ? String(data.date) : undefined,
  };
}

export function subscribeAllCpLeads(
  onData: (leads: CpLead[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(leadsRef, orderBy('createdAt', 'desc')),
    (snap) => {
      const leads = snap.docs
        .map((d) => mapLead(d.id, d.data() as Record<string, unknown>))
        .filter(isCpLead);
      onData(leads);
    },
    (err) => onError?.(err),
  );
}

export function subscribeAllCpCalls(
  onData: (calls: CpCall[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(callsRef, orderBy('timestamp', 'desc')),
    (snap) => {
      onData(snap.docs.map((d) => mapCall(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err),
  );
}

export function subscribeAllCpFollowups(
  onData: (items: CpFollowup[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(followupsRef, orderBy('scheduledDate', 'desc')),
    (snap) => {
      onData(snap.docs.map((d) => mapFollowup(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err),
  );
}

export function subscribeAllCpSiteVisits(
  onData: (items: CpSiteVisit[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(siteVisitsRef, orderBy('timestamp', 'desc')),
    (snap) => {
      onData(snap.docs.map((d) => mapSiteVisit(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err),
  );
}
