import {
  addDoc,
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Timestamp } from 'firebase/firestore';
import type { CpSiteVisit } from './types';

const siteVisitsRef = collection(db, 'siteVisits');

function toDateString(value: unknown): string | undefined {
  if (value == null) return undefined;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString().slice(0, 10);
  }
  if (typeof value === 'object' && value !== null) {
    const v = value as { seconds?: number; nanoseconds?: number; toDate?: () => Date };
    if (typeof v.toDate === 'function') {
      try {
        return v.toDate().toISOString().slice(0, 10);
      } catch {
        // fall through
      }
    }
    if (typeof v.seconds === 'number') {
      return new Date(v.seconds * 1000).toISOString().slice(0, 10);
    }
  }
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return new Date(value).toISOString().slice(0, 10);
  return undefined;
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
    date: toDateString(data.date),
  };
}

function cpSiteVisitsQuery(partnerName: string) {
  return query(
    siteVisitsRef,
    where('employeeName', '==', partnerName),
    orderBy('timestamp', 'desc'),
  );
}

export function subscribeCpSiteVisits(
  partnerName: string,
  onData: (items: CpSiteVisit[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    cpSiteVisitsQuery(partnerName),
    (snap) => {
      onData(snap.docs.map((d) => mapSiteVisit(d.id, d.data() as Record<string, unknown>)));
    },
    (err) => onError?.(err),
  );
}

export async function fetchCpSiteVisits(partnerName: string): Promise<CpSiteVisit[]> {
  const snap = await getDocs(cpSiteVisitsQuery(partnerName));
  return snap.docs.map((d) => mapSiteVisit(d.id, d.data() as Record<string, unknown>));
}

export async function logCpSiteVisit(input: {
  partnerName: string;
  leadName: string;
  taskId?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  imageUrls?: string[];
}) {
  const imageUrls = input.imageUrls ?? [];
  return addDoc(siteVisitsRef, {
    leadName: input.leadName,
    taskId: input.taskId ?? '',
    employeeName: input.partnerName,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    accuracy: input.accuracy ?? null,
    imageUrls,
    imageCount: imageUrls.length,
    timestamp: serverTimestamp(),
    date: new Date().toISOString().slice(0, 10),
  });
}
