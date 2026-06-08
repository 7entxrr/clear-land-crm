import { NextRequest, NextResponse } from 'next/server';
import { collection, getDocs, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { LogsStatsResponse } from '@/lib/analytics/types';
import { filterActivityLogRows } from '@/lib/analytics/logs-utils';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;

    const snapshot = await getDocs(
      query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc')),
    );
    const allLogs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Record<
      string,
      unknown
    >[];

    const filtered = filterActivityLogRows(allLogs, {
      fromDate: sp.get('fromDate'),
      toDate: sp.get('toDate'),
      source: sp.get('source'),
      logsType: sp.get('logsType'),
      entityType: sp.get('entityType'),
      project: sp.get('project'),
      search: sp.get('search'),
    });

    const byType = new Map<string, number>();
    const byExec = new Map<string, number>();
    const byProject = new Map<string, number>();

    for (const row of filtered) {
      const lt = String(row.logsType || 'Other');
      byType.set(lt, (byType.get(lt) ?? 0) + 1);
      const ex = String(row.executive || 'Unknown');
      byExec.set(ex, (byExec.get(ex) ?? 0) + 1);
      const pr = String(row.project || '').trim() || '—';
      byProject.set(pr, (byProject.get(pr) ?? 0) + 1);
    }

    const response: LogsStatsResponse = {
      total: filtered.length,
      byLogsType: [...byType.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
      topExecutives: [...byExec.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
      topProjects: [...byProject.entries()]
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5),
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error('Logs stats error:', error);
    return NextResponse.json({ error: 'Failed to load log stats' }, { status: 500 });
  }
}
