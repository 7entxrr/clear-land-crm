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
  where,
  limit as fbLimit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type LeadStage =
  | 'New'
  | 'Open'
  | 'Follow'
  | 'Unfollow'
  | 'Untouched'
  | 'On Followup'
  | 'Ringing'
  | 'Site Visit Done'
  | 'Re-visit Scheduled';

export type LeadStatus = 'Open' | 'Untouched' | `Delay - ${string}`;

export interface Lead {
  id: string;
  leadId: number;
  name: string;
  primaryNo: string;
  status: string;
  leadStage: LeadStage;
  stageReason: string;
  source: string;
  project: string;
  tags: string[];
  createdAt: Timestamp | null;
  assignedAt: Timestamp | null;
  assignedTo?: string;
  assignedEmail?: string;
  preSalesAgent?: string;
  salesAgent?: string;
  channelPartner?: string;
  sourcingManager?: string;
  requirement?: string;
  subLocation?: string;
  budget?: string;
  remark?: string;
  siteVisit?: number | string | boolean;
  lastActivity?: Timestamp | Date | string | null;
  /** Optional reference to a property this lead is interested in. */
  propertyId?: string;
  propertyTitle?: string;
  /** Stamped when the lead status is changed to "Booked". */
  bookingDate?: Timestamp | null;
  /** Scheduled date for an upcoming site visit (when status / stage moves to a site visit). */
  siteVisitDate?: Timestamp | null;
  /** Call disposition / response (e.g. "Scheduled", "Busy", "Picked"). */
  callResponse?: string;
  /** Email of the last user who set callResponse. */
  callResponseBy?: string;
  /** Timestamp of when callResponse was last set. */
  callResponseAt?: Timestamp | null;
  /**
   * Future date/time the lead is scheduled to be called/met. Populated when
   * the call response is "Scheduled" (either via the mobile dialer flow or
   * the lead edit modal).
   */
  scheduledAt?: Timestamp | null;
  /** Duration of the most recent call in milliseconds (set by mobile app). */
  callDurationMs?: number;
}

const leadsRef = collection(db, 'leads');

function pickPhone(data: Record<string, unknown>): string {
  const candidates = [
    data.primaryNo,
    data.phone,
    data.phoneNumber,
    data.mobile,
    data.mobileNo,
    data.contactNumber,
    data.contact,
  ];
  for (const v of candidates) {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '';
}

/**
 * Generate a stable numeric leadId from the Firestore document id.
 * Hashing the doc id keeps the ID deterministic per lead while looking
 * random/short (6-digit). Collisions are very rare across a single CRM.
 */
function leadIdFromDocId(docId: string): number {
  let h = 0;
  for (let i = 0; i < docId.length; i += 1) {
    h = (h * 31 + docId.charCodeAt(i)) | 0;
  }
  // Force positive 6-digit number (100000–999999).
  const n = Math.abs(h) % 900000;
  return n + 100000;
}

function toLead(id: string, data: Record<string, unknown>): Lead {
  const tags = Array.isArray(data.tags) ? (data.tags as string[]) : [];
  const status =
    typeof data.status === 'string' && data.status.trim()
      ? data.status.trim()
      : 'Open';
  // Some legacy / imported leads store the phone as `phone` (or `mobile` /
  // `phoneNumber`) instead of `primaryNo`. Normalise to `primaryNo` so the UI
  // doesn't render blanks.
  const primaryNo = pickPhone(data);
  // Backfill a stable, friendly Lead ID for older docs that never got one.
  const leadId =
    typeof data.leadId === 'number' && data.leadId > 0
      ? data.leadId
      : leadIdFromDocId(id);
  return { id, ...data, tags, status, primaryNo, leadId } as Lead;
}

/** Random 6-digit lead id used when creating new leads without one. */
function generateLeadId(): number {
  return Math.floor(100000 + Math.random() * 900000);
}

export async function getLeads(): Promise<Lead[]> {
  const q = query(leadsRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => toLead(d.id, d.data() as Record<string, unknown>));
}

export async function getLead(id: string): Promise<Lead | null> {
  const snap = await getDoc(doc(db, 'leads', id));
  if (!snap.exists()) return null;
  return toLead(snap.id, snap.data() as Record<string, unknown>);
}

export async function getLeadsByProperty(propertyId: string, max = 10): Promise<Lead[]> {
  if (!propertyId) return [];
  // Avoid composite index requirements: filter only, sort client-side.
  const q = query(collection(db, 'leads'), where('propertyId', '==', propertyId), fbLimit(max));
  const snap = await getDocs(q);
  const leads = snap.docs.map((d) => toLead(d.id, d.data() as Record<string, unknown>));
  return leads.sort((a, b) => {
    const ta = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
    return tb - ta;
  });
}

export async function createLead(data: Omit<Lead, 'id' | 'createdAt' | 'assignedAt'>) {
  const hasLeadId = typeof data.leadId === 'number' && data.leadId > 0;
  return addDoc(leadsRef, {
    ...data,
    leadId: hasLeadId ? data.leadId : generateLeadId(),
    createdAt: serverTimestamp(),
    assignedAt: serverTimestamp(),
  });
}

export async function updateLead(id: string, data: Partial<Omit<Lead, 'id'>>) {
  const payload: Record<string, unknown> = { ...data };
  // When assigning to someone, stamp the assignedAt time
  if (data.assignedTo !== undefined) {
    payload.assignedAt = serverTimestamp();
  }
  await updateDoc(doc(db, 'leads', id), payload);
}

export async function deleteLead(id: string) {
  await deleteDoc(doc(db, 'leads', id));
}
