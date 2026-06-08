'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getPartnerSession, clearPartnerSession, setPartnerSession } from '@/lib/channel-partner/session';
import { getChannelPartnerByName } from '@/lib/firestore/cpPortal/auth';
import type { CpPartnerProfile } from '@/lib/firestore/cpPortal/types';

type ChannelPartnerContextValue = {
  partnerName: string | null;
  profile: CpPartnerProfile | null;
  loading: boolean;
  signIn: (partnerName: string) => void;
  signOut: () => void;
  refreshProfile: () => Promise<void>;
};

const ChannelPartnerContext = createContext<ChannelPartnerContextValue | null>(null);

export function ChannelPartnerProvider({ children }: { children: React.ReactNode }) {
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [profile, setProfile] = useState<CpPartnerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    if (!partnerName) {
      setProfile(null);
      return;
    }
    const p = await getChannelPartnerByName(partnerName);
    setProfile(p);
  }, [partnerName]);

  useEffect(() => {
    const session = getPartnerSession();
    if (session) {
      setPartnerName(session.partnerName);
    } else {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!partnerName) return;
    setLoading(true);
    getChannelPartnerByName(partnerName)
      .then(setProfile)
      .finally(() => setLoading(false));
  }, [partnerName]);

  const signIn = useCallback((name: string) => {
    setPartnerSession(name);
    setPartnerName(name);
  }, []);

  const signOut = useCallback(() => {
    clearPartnerSession();
    setPartnerName(null);
    setProfile(null);
  }, []);

  const value = useMemo(
    () => ({
      partnerName,
      profile,
      loading,
      signIn,
      signOut,
      refreshProfile,
    }),
    [partnerName, profile, loading, signIn, signOut, refreshProfile],
  );

  return (
    <ChannelPartnerContext.Provider value={value}>{children}</ChannelPartnerContext.Provider>
  );
}

export function useChannelPartner() {
  const ctx = useContext(ChannelPartnerContext);
  if (!ctx) throw new Error('useChannelPartner must be used within ChannelPartnerProvider');
  return ctx;
}
