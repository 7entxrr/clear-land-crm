import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '@/lib/firebase';

export interface UploadedImage {
  /** Public download URL — store this in Firestore so the UI can render the image. */
  url: string;
  /** Bucket path (e.g. "channel-partners/avatars/123.jpg") — store this too so we can later
   *  delete or move the file. */
  path: string;
}

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_SIZE = 10 * 1024 * 1024;

function safeExtension(file: File): string {
  const fromName = file.name.split('.').pop()?.toLowerCase();
  if (fromName && /^[a-z0-9]+$/i.test(fromName)) return fromName;
  if (file.type === 'image/jpeg') return 'jpg';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  return 'bin';
}

function randomId(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2, 18);
}

/**
 * Upload an image to a Firebase Storage folder and return the download URL + bucket path.
 *
 * Example folders:
 *   - "channel-partners/avatars"
 *   - "employees/avatars"
 *   - "receptionists/avatars"
 */
export async function uploadImageToStorage(
  file: File,
  folder: string,
): Promise<UploadedImage> {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Invalid file type. Use JPEG, PNG, or WebP.');
  }
  if (file.size > MAX_SIZE) {
    throw new Error('Image is too large (max 10MB).');
  }

  const filename = `${Date.now()}-${randomId()}.${safeExtension(file)}`;
  const path = `${folder.replace(/^\/+|\/+$/g, '')}/${filename}`;
  const storageRef = ref(storage, path);

  await uploadBytes(storageRef, file, {
    contentType: file.type,
    cacheControl: 'public, max-age=31536000, immutable',
  });
  const url = await getDownloadURL(storageRef);
  return { url, path };
}

/** Best-effort cleanup. Safe to call with an empty / invalid path — errors are swallowed. */
export async function deleteStorageObject(path: string | undefined | null): Promise<void> {
  if (!path) return;
  try {
    await deleteObject(ref(storage, path));
  } catch {
    // Ignore — the object may already be gone or the rules may not permit delete.
  }
}
