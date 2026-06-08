import { NextRequest, NextResponse } from 'next/server';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { buildAnalyticsSummary } from '@/lib/analytics/metrics';
import { resolveDateRangeFromParams } from '@/lib/analytics/dateRange';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const range = resolveDateRangeFromParams(
      sp.get('range'),
      sp.get('from'),
      sp.get('to')
    );
    const project = sp.get('project') || undefined;
    const source = sp.get('source') || undefined;
    const employees = sp.getAll('employee').filter(Boolean);
    const channelPartners = sp.getAll('channelPartner').filter(Boolean);

    const [leadsSnap, tasksSnap, bookingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'leads'), orderBy('createdAt', 'desc'))),
      getDocs(query(collection(db, 'tasks'), orderBy('createdAt', 'desc'))),
      getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc'))),
    ]);

    const leads = leadsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const tasks = tasksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const bookings = bookingsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

    const summary = buildAnalyticsSummary(
      leads as Parameters<typeof buildAnalyticsSummary>[0],
      tasks as Parameters<typeof buildAnalyticsSummary>[1],
      bookings as Parameters<typeof buildAnalyticsSummary>[2],
      range,
      {
      project,
      source,
      employees,
      channelPartners,
    }
    );

    return NextResponse.json(summary);
  } catch (error) {
    console.error('Analytics summary error:', error);
    return NextResponse.json({ error: 'Failed to load analytics summary' }, { status: 500 });
  }
}
