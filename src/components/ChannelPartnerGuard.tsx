'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useChannelPartner } from '@/context/ChannelPartnerContext';

export default function ChannelPartnerGuard({ children }: { children: React.ReactNode }) {
  const { partnerName, loading } = useChannelPartner();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !partnerName) {
      router.replace('/channel-partners/login');
    }
  }, [loading, partnerName, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!partnerName) return null;

  return <>{children}</>;
}
