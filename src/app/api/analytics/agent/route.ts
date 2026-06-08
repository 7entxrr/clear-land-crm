import { NextRequest, NextResponse } from 'next/server';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { AgentAnalyticsResponse } from '@/lib/analytics/types';
import { resolveDateRangeFromParams } from '@/lib/analytics/dateRange';
import { isInRange } from '@/lib/analytics/dateRange';
import { isLeadBooked, toDateSafe } from '@/lib/analytics/firestore-utils';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const name = sp.get('name')?.trim();
    const email = sp.get('email')?.trim();
    if (!name && !email) {
      return NextResponse.json({ error: 'name or email required' }, { status: 400 });
    }

    const range = resolveDateRangeFromParams(
      sp.get('range'),
      sp.get('from'),
      sp.get('to')
    );

    const matchPerson = (value?: string) => {
      const v = (value || '').trim();
      if (!v) return false;
      if (name && v === name) return true;
      return false;
    };

    const [leadsSnap, tasksSnap, bookingsSnap, attendanceSnap] = await Promise.all([
      getDocs(query(collection(db, 'leads'), orderBy('createdAt', 'desc'))),
      getDocs(query(collection(db, 'tasks'), orderBy('createdAt', 'desc'))),
      getDocs(query(collection(db, 'bookings'), orderBy('createdAt', 'desc'))),
      getDocs(collection(db, 'attendance')),
    ]);

    const leads = leadsSnap.docs.map((d) => d.data());
    const tasks = tasksSnap.docs.map((d) => d.data());
    const bookings = bookingsSnap.docs.map((d) => d.data());

    const inRangeCreated = (row: { createdAt?: unknown }) =>
      isInRange(toDateSafe(row.createdAt), range);

    const agentLeads = leads.filter(
      (l) =>
        inRangeCreated(l) &&
        (matchPerson(l.assignedTo) ||
          matchPerson(l.salesAgent) ||
          matchPerson(l.preSalesAgent))
    );

    const agentTasks = tasks.filter(
      (t) => inRangeCreated(t) && matchPerson(t.assigneeName)
    );

    const agentBookings = bookings.filter(
      (b) => inRangeCreated(b) && matchPerson(b.agentName)
    );

    const attendanceDays = new Set<string>();
    for (const r of attendanceSnap.docs.map((d) => d.data())) {
      if ((r.name || '').trim() !== name) continue;
      const d = toDateSafe(r.date) ?? toDateSafe(r.timestamp);
      if (!d || !isInRange(d, range)) continue;
      attendanceDays.add(d.toDateString());
    }

    const response: AgentAnalyticsResponse = {
      name: name || email || 'Unknown',
      email,
      period: {
        from: range.from?.toISOString().slice(0, 10) ?? null,
        to: range.to?.toISOString().slice(0, 10) ?? null,
      },
      leadsAssigned: agentLeads.length,
      leadsOpen: agentLeads.filter((l) => l.status === 'Open').length,
      leadsBooked: agentLeads.filter(isLeadBooked).length,
      tasksTotal: agentTasks.length,
      tasksCompleted: agentTasks.filter((t) => t.status === 'Done').length,
      tasksOverdue: agentTasks.filter((t) => {
        if (t.status === 'Done' || t.status === 'Cancelled') return false;
        const due = toDateSafe(t.dueDate);
        return due && due < new Date();
      }).length,
      siteVisitsDone: agentTasks.filter((t) => t.siteVisitDone).length,
      bookingsCount: agentBookings.length,
      bookingValue: agentBookings.reduce((s, b) => s + (Number(b.amount) || 0), 0),
      attendanceDays: attendanceDays.size,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Agent analytics error:', error);
    return NextResponse.json({ error: 'Failed to load agent analytics' }, { status: 500 });
  }
}
