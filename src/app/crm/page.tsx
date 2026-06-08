'use client';

import DashboardLayout from '@/components/DashboardLayout';
import PageLayout from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import CRMTable from '@/components/CRMTable';

export default function CRMPage() {
  return (
    <DashboardLayout>
      <PageLayout>
        <PageHeader
          title="CRM"
          description="Contacts, assignments, and lead relationships"
          actions={
            <Button onClick={() => window.dispatchEvent(new CustomEvent('crm:open-add'))}>
              Add lead
            </Button>
          }
        />
        <CRMTable />
      </PageLayout>
    </DashboardLayout>
  );
}
