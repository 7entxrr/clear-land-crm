import {
  collection,
  addDoc,
  updateDoc,
  doc,
  query,
  orderBy,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';

export interface ChatFile {
  url: string;
  name: string;
  type: string;
  size: number;
}

/**
 * Lightweight lead reference that can be attached to a chat message so
 * recipients can open the lead directly from the conversation. Stored
 * inline on the message doc — we keep just enough fields for the card
 * to render without an extra Firestore read.
 */
export interface ChatLeadRef {
  id: string;
  name: string;
  primaryNo?: string;
  project?: string;
  source?: string;
  status?: string;
  leadStage?: string;
  assignedTo?: string;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: Timestamp | null;
  file?: ChatFile;
  lead?: ChatLeadRef;
}

export interface ChatGroup {
  id: string;
  name: string;
  members: string[];
  createdBy: string;
  createdAt: Timestamp | null;
  lastMessage?: string;
  lastMessageAt?: Timestamp | null;
}

// ─── File Upload ─────────────────────────────────────────────────────────────

export function uploadChatFile(
  conversationId: string,
  file: File,
  onProgress: (pct: number) => void,
): Promise<ChatFile> {
  return new Promise((resolve, reject) => {
    const path = `chatFiles/${conversationId}/${Date.now()}_${file.name}`;
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, file);

    task.on(
      'state_changed',
      (snap) => onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
      reject,
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        resolve({ url, name: file.name, type: file.type, size: file.size });
      },
    );
  });
}

// ─── Direct Messages ────────────────────────────────────────────────────────

export function getConversationId(emailA: string, emailB: string): string {
  return [emailA, emailB].sort().join('__');
}

export function subscribeToMessages(
  conversationId: string,
  onUpdate: (messages: ChatMessage[]) => void,
): Unsubscribe {
  const ref = collection(db, 'chats', conversationId, 'messages');
  const q = query(ref, orderBy('createdAt', 'asc'));
  return onSnapshot(q, (snap) => {
    onUpdate(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage)));
  });
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  senderName: string,
  text: string,
  file?: ChatFile,
  lead?: ChatLeadRef,
): Promise<void> {
  const ref = collection(db, 'chats', conversationId, 'messages');
  await addDoc(ref, {
    senderId,
    senderName,
    text,
    createdAt: serverTimestamp(),
    ...(file ? { file } : {}),
    ...(lead ? { lead } : {}),
  });
}

// ─── Groups ─────────────────────────────────────────────────────────────────

export async function createGroup(
  name: string,
  members: string[],
  createdBy: string,
): Promise<string> {
  const ref = collection(db, 'chatGroups');
  const docRef = await addDoc(ref, {
    name,
    members,
    createdBy,
    createdAt: serverTimestamp(),
    lastMessage: '',
    lastMessageAt: null,
  });
  return docRef.id;
}

export function subscribeToGroups(
  userEmail: string,
  onUpdate: (groups: ChatGroup[]) => void,
): Unsubscribe {
  const ref = collection(db, 'chatGroups');
  const q = query(ref, where('members', 'array-contains', userEmail));
  return onSnapshot(q, (snap) => {
    const groups = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as ChatGroup))
      .sort((a, b) => {
        const ta = a.lastMessageAt?.toMillis() ?? a.createdAt?.toMillis() ?? 0;
        const tb = b.lastMessageAt?.toMillis() ?? b.createdAt?.toMillis() ?? 0;
        return tb - ta;
      });
    onUpdate(groups);
  });
}

export function subscribeToGroupMessages(
  groupId: string,
  onUpdate: (messages: ChatMessage[]) => void,
): Unsubscribe {
  const ref = collection(db, 'chatGroups', groupId, 'messages');
  const q = query(ref, orderBy('createdAt', 'asc'));
  return onSnapshot(q, (snap) => {
    onUpdate(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage)));
  });
}

export async function sendGroupMessage(
  groupId: string,
  senderId: string,
  senderName: string,
  text: string,
  file?: ChatFile,
  lead?: ChatLeadRef,
): Promise<void> {
  const msgRef = collection(db, 'chatGroups', groupId, 'messages');
  await addDoc(msgRef, {
    senderId,
    senderName,
    text,
    createdAt: serverTimestamp(),
    ...(file ? { file } : {}),
    ...(lead ? { lead } : {}),
  });
  await updateDoc(doc(db, 'chatGroups', groupId), {
    lastMessage: lead
      ? `🧾 Lead: ${lead.name}`
      : file
        ? `📎 ${file.name}`
        : text,
    lastMessageAt: serverTimestamp(),
  });
}
