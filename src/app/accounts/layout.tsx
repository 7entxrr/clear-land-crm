'use client';

import DashboardLayout from '@/components/DashboardLayout';
import AccountsTabs from '@/components/accounts/AccountsTabs';

export default function AccountsLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardLayout>
      <div className="space-y-0">
        <AccountsTabs />
        {children}
      </div>
    </DashboardLayout>
  );
}
