import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '@/lib/firebase';

export interface UploadedFile {
  /** Public download URL — store this in Firestore so the UI can link to the file. */
  url: string;
  /** Bucket path (e.g. "leads/abc123/documents/foo.pdf") — store this too so we can delete it later. */
  path: string;
  /** Original filename as uploaded by the user. */
  originalName: string;
  /** File size in bytes. */
  size: number;
  /** Inferred or browser-reported MIME type. */
  contentType: string;
}

const MAX_SIZE = 25 * 1024 * 1024;

function randomId(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2, 18);
}

function safeExtension(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]+$/i.test(fromName)) return fromName;
  return 'bin';
}

/**
 * Upload an arbitrary file to a Firebase Storage folder. Use for documents,
 * attachments, ID proofs, etc. — anything that isn't strictly an image.
 */
export async function uploadFileToStorage(
  file: File,
  folder: string,
): Promise<UploadedFile> {
  if (!file) throw new Error('No file selected.');
  if (file.size > MAX_SIZE) {
    throw new Error('File is too large (max 25MB).');
  }

  const filename = `${Date.now()}-${randomId()}.${safeExtension(file)}`;
  const path = `${folder.replace(/^\/+|\/+$/g, '')}/${filename}`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, file, {
    contentType: file.type || 'application/octet-stream',
    cacheControl: 'public, max-age=31536000, immutable',
  });
  const url = await getDownloadURL(storageRef);
  return {
    url,
    path,
    originalName: file.name,
    size: file.size,
    contentType: file.type || 'application/octet-stream',
  };
}
