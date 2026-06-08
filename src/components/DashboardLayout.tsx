'use client';

import Header from '@/components/Header';
import Sidebar from '@/components/Sidebar';
import VisitorApprovalDialog from '@/components/VisitorApprovalDialog';
import { DashboardDataProvider } from '@/context/DashboardDataContext';
import AuthGuard from '@/components/AuthGuard';
import { ToastProvider } from '@/components/providers/ToastProvider';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      <DashboardDataProvider>
        <ToastProvider />
        <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
          <Sidebar />
          <Header />
          <div className="lg:pl-64">
            <main className="pt-16">
              <div className="w-full px-4 sm:px-6 py-4">{children}</div>
            </main>
          </div>
          <VisitorApprovalDialog />
        </div>
      </DashboardDataProvider>
    </AuthGuard>
  );
}
