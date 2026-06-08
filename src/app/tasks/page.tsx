'use client';

import DashboardLayout from '@/components/DashboardLayout';
import PageLayout from '@/components/layout/PageLayout';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import TasksTable from '@/components/TasksTable';
import { useRouter } from 'next/navigation';

export default function TasksPage() {
  const router = useRouter();
  return (
    <DashboardLayout>
      <PageLayout>
        <PageHeader
          title="Tasks"
          description="Track work items, site visits, and deadlines"
          actions={
            <Button onClick={() => router.push('/tasks?modal=add')}>Add task</Button>
          }
        />
        <TasksTable />
      </PageLayout>
    </DashboardLayout>
  );
}
