import DashboardLayout from '@/components/DashboardLayout';
import LeadDetailClient from '@/components/LeadDetailClient';

export default async function LeadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <DashboardLayout>
      <LeadDetailClient leadId={id} />
    </DashboardLayout>
  );
}
