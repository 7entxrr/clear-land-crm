'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import DashboardLayout from '@/components/DashboardLayout';
import PageLayout from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import DashboardClient from '@/components/dashboard/DashboardClient';
import { useCompany } from '@/context/CompanyContext';

export default function HomePage() {
  const { user, loading } = useAuth();
  const { company } = useCompany();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace('/login');
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <DashboardLayout>
      <PageLayout>
        <PageHeader
          title="Dashboard"
          description={`Welcome back to ${company.companyName || 'your CRM'}.`}
        />
        <DashboardClient />
      </PageLayout>
    </DashboardLayout>
  );
}
