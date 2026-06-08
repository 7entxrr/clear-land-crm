'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type CompanyInfo = {
  companyName: string;
  email: string;
  phone: string;
  address: string;
};

const DEFAULT_COMPANY: CompanyInfo = {
  companyName: 'Clear Land',
  email: '',
  phone: '',
  address: '',
};

const CACHE_KEY = 'company_settings_cache';

type CompanyContextValue = {
  company: CompanyInfo;
  loading: boolean;
  refresh: () => Promise<void>;
};

const CompanyContext = createContext<CompanyContextValue | null>(null);

function readCache(): CompanyInfo | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CompanyInfo>;
    if (!parsed.companyName) return null;
    return { ...DEFAULT_COMPANY, ...parsed };
  } catch {
    return null;
  }
}

function writeCache(info: CompanyInfo): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(info));
  } catch {
    /* ignore */
  }
}

export function CompanyProvider({ children }: { children: React.ReactNode }) {
  const [company, setCompany] = useState<CompanyInfo>(() => readCache() ?? DEFAULT_COMPANY);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'company'));
      if (snap.exists()) {
        const data = snap.data() as Partial<CompanyInfo>;
        const next: CompanyInfo = {
          companyName: (data.companyName ?? DEFAULT_COMPANY.companyName).trim() || DEFAULT_COMPANY.companyName,
          email: data.email ?? '',
          phone: data.phone ?? '',
          address: data.address ?? '',
        };
        setCompany(next);
        writeCache(next);
      }
    } catch (err) {
      console.warn('CompanyContext: could not load company settings', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onUpdate = () => refresh();
    window.addEventListener('company-settings:updated', onUpdate);
    return () => window.removeEventListener('company-settings:updated', onUpdate);
  }, [refresh]);

  const value = useMemo<CompanyContextValue>(() => ({ company, loading, refresh }), [company, loading, refresh]);

  return <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>;
}

export function useCompany(): CompanyContextValue {
  const ctx = useContext(CompanyContext);
  if (!ctx) {
    return {
      company: readCache() ?? DEFAULT_COMPANY,
      loading: false,
      refresh: async () => {},
    };
  }
  return ctx;
}
