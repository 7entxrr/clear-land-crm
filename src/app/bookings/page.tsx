import DashboardLayout from '@/components/DashboardLayout';
import BookingsTable from '@/components/BookingsTable';

export default function BookingsPage() {
  return (
    <DashboardLayout>
      <BookingsTable />
    </DashboardLayout>
  );
}
