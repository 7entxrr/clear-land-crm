import DashboardLayout from '@/components/DashboardLayout';
import InstagramIntegration from '@/components/InstagramIntegration';
import ScheduledPosts from '@/components/ScheduledPosts';

export default function CampaignPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Instagram Campaign</h1>
          <p className="text-sm text-gray-500 mt-0.5">Schedule and manage Instagram posts across multiple accounts</p>
        </div>
        <InstagramIntegration />
        <ScheduledPosts />
      </div>
    </DashboardLayout>
  );
}
