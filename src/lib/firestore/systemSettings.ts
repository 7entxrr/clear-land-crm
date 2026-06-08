import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type SystemSettings = {
  emailNotifications: boolean;
  twoFactorAuth: boolean;
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  emailNotifications: true,
  twoFactorAuth: false,
};

export async function getSystemSettings(): Promise<SystemSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'system'));
    if (!snap.exists()) return DEFAULT_SYSTEM_SETTINGS;
    const data = snap.data() as Partial<SystemSettings>;
    return {
      emailNotifications: data.emailNotifications ?? DEFAULT_SYSTEM_SETTINGS.emailNotifications,
      twoFactorAuth: data.twoFactorAuth ?? DEFAULT_SYSTEM_SETTINGS.twoFactorAuth,
    };
  } catch (err) {
    console.warn('getSystemSettings failed', err);
    return DEFAULT_SYSTEM_SETTINGS;
  }
}
