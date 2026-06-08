'use client';

import DashboardLayout from '@/components/DashboardLayout';
import PageLayout from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import LeadsTable from '@/components/LeadsTable';
import { useRouter } from 'next/navigation';

export default function LeadsPage() {
  const router = useRouter();
  return (
    <DashboardLayout>
      <PageLayout>
        <PageHeader
          title="Leads"
          description="Manage pipeline, sources, and lead stages"
          actions={
            <Button onClick={() => router.push('/leads?modal=add')}>Add lead</Button>
          }
        />
        <LeadsTable />
      </PageLayout>
    </DashboardLayout>
  );
}
