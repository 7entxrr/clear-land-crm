import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  limit as fbLimit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { createTask, getTaskByBookingId } from '@/lib/firestore/tasks';

export type BookingStatus =
  | 'Cancelled'
  | 'Completed'
  | 'Book Site Visit';

export interface Booking {
  id: string;
  clientName: string;
  clientPhone: string;
  propertyId: string;
  propertyTitle: string;
  agentId?: string;
  agentName?: string;
  status: BookingStatus;
  bookingDate: Timestamp | null;
  visitDate: Timestamp | null;
  /** Initial booking / token amount paid at booking time. */
  bookingAmount?: number;
  /** Final completed amount (a.k.a. sale value once booking is Completed). */
  amount: number;
  notes?: string;
  /** Source lead this booking was created from (when synced from leads collection). */
  leadId?: string;
  /** Source channel (e.g. lead source like Facebook, Housing) for analytics drill-down. */
  source?: string;
  createdAt: Timestamp | null;
}

/** Minimal lead shape needed to materialise a booking record. */
export interface LeadForBooking {
  id: string;
  name?: string;
  primaryNo?: string;
  project?: string;
  propertyId?: string;
  propertyTitle?: string;
  assignedTo?: string;
  assignedEmail?: string;
  salesAgent?: string;
  source?: string;
}

/** Lightweight property record used to resolve a property by title. */
export interface PropertyLookup {
  id: string;
  title: string;
}

/**
 * Try to resolve the canonical property record referenced by a lead. Uses
 * propertyId when available, otherwise falls back to a case-insensitive
 * match on the project / propertyTitle string against the properties list.
 */
export function resolveLeadProperty(
  lead: LeadForBooking,
  properties: PropertyLookup[] = [],
): PropertyLookup | null {
  if (lead.propertyId) {
    const byId = properties.find((p) => p.id === lead.propertyId);
    if (byId) return byId;
    if (lead.propertyTitle) return { id: lead.propertyId, title: lead.propertyTitle };
  }
  const needle = (lead.propertyTitle || lead.project || '').trim().toLowerCase();
  if (!needle) return null;
  const exact = properties.find((p) => (p.title || '').trim().toLowerCase() === needle);
  if (exact) return exact;
  return properties.find((p) => (p.title || '').toLowerCase().includes(needle)) ?? null;
}

const bookingsRef = collection(db, 'bookings');

export async function getBookings(): Promise<Booking[]> {
  const q = query(bookingsRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Booking));
}

export async function getBooking(id: string): Promise<Booking | null> {
  const snap = await getDoc(doc(db, 'bookings', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Booking;
}

export async function createBooking(data: Omit<Booking, 'id' | 'createdAt'>) {
  return addDoc(bookingsRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateBooking(id: string, data: Partial<Omit<Booking, 'id'>>) {
  await updateDoc(doc(db, 'bookings', id), data);
}

export async function deleteBooking(id: string) {
  await deleteDoc(doc(db, 'bookings', id));
}

/**
 * Return the booking that was previously created for a given lead, if any.
 * Used to keep the lead → booking sync idempotent.
 */
export async function getBookingByLeadId(leadId: string): Promise<Booking | null> {
  if (!leadId) return null;
  const q = query(bookingsRef, where('leadId', '==', leadId), fbLimit(1));
  const snap = await getDocs(q);
  const first = snap.docs[0];
  return first ? ({ id: first.id, ...first.data() } as Booking) : null;
}

/**
 * Ensure a booking row exists for the given lead. When the lead has been
 * marked `Booked` on the Leads page, the BookingsTable would previously stay
 * empty because the two collections are unrelated. This helper closes that
 * gap by creating a placeholder booking (idempotent on `leadId`) so the user
 * can edit booking-specific fields (amount, dates) from the Bookings tab.
 */
export async function ensureBookingForLead(
  lead: LeadForBooking,
  properties: PropertyLookup[] = [],
): Promise<{ created: boolean; bookingId: string }> {
  if (!lead?.id) {
    throw new Error('ensureBookingForLead requires a lead with an id');
  }
  const existing = await getBookingByLeadId(lead.id);
  if (existing) {
    return { created: false, bookingId: existing.id };
  }

  const matchedProperty = resolveLeadProperty(lead, properties);
  const payload: Omit<Booking, 'id' | 'createdAt'> = {
    clientName: lead.name?.trim() || 'Unknown client',
    clientPhone: lead.primaryNo?.trim() || '',
    propertyId: matchedProperty?.id || lead.propertyId || '',
    propertyTitle: matchedProperty?.title || lead.propertyTitle || lead.project || '',
    agentName: lead.salesAgent || lead.assignedTo || '',
    agentId: lead.assignedEmail || '',
    status: 'Book Site Visit',
    // Stamp the date the lead was marked Booked so the row isn't blank.
    bookingDate: Timestamp.now(),
    visitDate: null,
    bookingAmount: 0,
    amount: 0,
    notes: '',
    leadId: lead.id,
    source: lead.source || '',
  };

  const ref = await addDoc(bookingsRef, { ...payload, createdAt: serverTimestamp() });
  return { created: true, bookingId: ref.id };
}

export function isSiteVisitBookingStatus(status: string | undefined): boolean {
  return (status || '').trim() === 'Book Site Visit';
}

/**
 * Map an internal booking status to the label shown in the UI. The
 * "Book Site Visit" value is stored verbatim in Firestore (used as a
 * sentinel by sync + task-creation logic), but users see it as "Booked"
 * everywhere it's rendered.
 */
export function formatBookingStatus(status: string | undefined): string {
  if (!status) return '';
  if (status === 'Book Site Visit') return 'Booked';
  return status;
}

/**
 * When a booking is in "Book Site Visit" status, ensure a matching task exists in
 * the tasks collection (idempotent on relatedBookingId). Runs on save and on
 * Bookings page load so missed tasks are backfilled.
 */
export async function ensureSiteVisitTaskForBooking(
  booking: Booking,
  assignedBy = 'Admin',
): Promise<{ created: boolean; taskId: string }> {
  if (!booking?.id || !isSiteVisitBookingStatus(booking.status)) {
    throw new Error('ensureSiteVisitTaskForBooking requires a Book Site Visit booking');
  }

  const existing = await getTaskByBookingId(booking.id);
  if (existing) {
    return { created: false, taskId: existing.id };
  }

  const dueDate =
    booking.visitDate ??
    booking.bookingDate ??
    null;

  const ref = await createTask({
    title: `Site visit for ${booking.clientName} — ${booking.propertyTitle}`,
    description: booking.notes || '',
    phoneNumber: booking.clientPhone,
    source: booking.source || '',
    activityType: 'SITE VISIT',
    status: 'Todo',
    priority: 'High',
    assigneeName: booking.agentName,
    assignedBy,
    relatedLeadId: booking.leadId,
    relatedPropertyId: booking.propertyId,
    relatedBookingId: booking.id,
    siteVisitBy: booking.agentName,
    siteVisitStatus: 'Scheduled',
    dueDate,
  });

  return { created: true, taskId: ref.id };
}
