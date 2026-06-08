import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type CompanySettings = {
  companyName: string;
  email: string;
  phone: string;
  address: string;
};

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'Clear Land',
  email: '',
  phone: '',
  address: '',
};

export async function getCompanySettings(): Promise<CompanySettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'company'));
    if (!snap.exists()) return DEFAULT_COMPANY_SETTINGS;
    const data = snap.data() as Partial<CompanySettings>;
    return {
      companyName: (data.companyName ?? DEFAULT_COMPANY_SETTINGS.companyName).trim() || DEFAULT_COMPANY_SETTINGS.companyName,
      email: (data.email ?? '').trim(),
      phone: (data.phone ?? '').trim(),
      address: (data.address ?? '').trim(),
    };
  } catch (err) {
    console.warn('getCompanySettings failed', err);
    return DEFAULT_COMPANY_SETTINGS;
  }
}
