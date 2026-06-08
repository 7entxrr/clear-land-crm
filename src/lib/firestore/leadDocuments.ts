import {
  collection,
  doc,
  addDoc,
  deleteDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export interface LeadDocument {
  id: string;
  /** Human-readable label set by the uploader (e.g. "PAN Card"). */
  name: string;
  /** Original filename as uploaded. */
  originalName: string;
  /** Storage bucket path (used to delete the object later). */
  storagePath: string;
  /** Public download URL. */
  url: string;
  /** MIME type from upload. */
  contentType: string;
  /** Size in bytes. */
  size: number;
  /** User that uploaded the document. */
  uploadedBy?: string;
  createdAt: Timestamp | null;
}

function colRef(leadId: string) {
  return collection(db, 'leads', leadId, 'documents');
}

export async function getLeadDocuments(leadId: string): Promise<LeadDocument[]> {
  if (!leadId) return [];
  const snap = await getDocs(query(colRef(leadId), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as LeadDocument));
}

export async function addLeadDocument(
  leadId: string,
  data: Omit<LeadDocument, 'id' | 'createdAt'>,
) {
  return addDoc(colRef(leadId), {
    ...data,
    createdAt: serverTimestamp(),
  });
}

export async function updateLeadDocument(
  leadId: string,
  docId: string,
  data: Partial<Pick<LeadDocument, 'name'>>,
) {
  await updateDoc(doc(db, 'leads', leadId, 'documents', docId), data);
}

export async function deleteLeadDocument(leadId: string, docId: string) {
  await deleteDoc(doc(db, 'leads', leadId, 'documents', docId));
}
