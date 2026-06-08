import { NextRequest, NextResponse } from 'next/server';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { PartnerAnalyticsResponse } from '@/lib/analytics/types';
import { resolveDateRangeFromParams, isInRange } from '@/lib/analytics/dateRange';
import { isLeadBooked, toDateSafe } from '@/lib/analytics/firestore-utils';

export async function GET(request: NextRequest) {
  try {
    const name = request.nextUrl.searchParams.get('name')?.trim();
    if (!name) {
      return NextResponse.json({ error: 'name required' }, { status: 400 });
    }

    const range = resolveDateRangeFromParams(
      request.nextUrl.searchParams.get('range'),
      request.nextUrl.searchParams.get('from'),
      request.nextUrl.searchParams.get('to')
    );

    const [leadsSnap, bookingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'leads'), orderBy('createdAt', 'desc'))),
      getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc'))),
    ]);

    const leads = leadsSnap.docs
      .map((d) => d.data())
      .filter((l) => {
        const referredBy = String(l.referredBy ?? l.channelPartner ?? '').trim();
        if (referredBy !== name) return false;
        const source = String(l.source ?? '').trim();
        if (source && source !== 'Channel Partner') return false;
        return isInRange(toDateSafe(l.createdAt), range);
      });

    const bookings = bookingsSnap.docs
      .map((d) => d.data())
      .filter((b) => isInRange(toDateSafe(b.createdAt), range));

    const projectMap = new Map<string, number>();
    for (const l of leads) {
      const p = (l.project || 'Unknown').trim() || 'Unknown';
      projectMap.set(p, (projectMap.get(p) ?? 0) + 1);
    }

    const response: PartnerAnalyticsResponse = {
      name,
      leadsReferred: leads.length,
      leadsBooked: leads.filter(isLeadBooked).length,
      bookingsCount: bookings.length,
      bookingValue: bookings.reduce((s, b) => s + (Number(b.amount) || 0), 0),
      projects: [...projectMap.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Partner analytics error:', error);
    return NextResponse.json({ error: 'Failed to load partner analytics' }, { status: 500 });
  }
}
