import { NextRequest, NextResponse } from 'next/server';
import { addDoc, collection, getDocs, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { LOG_REPORT_TYPES, buildReportSummary } from '@/lib/firestore/logTypes';
import {
  filterActivityLogRows,
  serializeActivityLog,
  sortLogsByDateDesc,
} from '@/lib/analytics/logs-utils';
import type { ActivityLogInput } from '@/lib/firestore/activityLogs';

function withTimeout<T>(promise: Promise<T>, ms = 12000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Firestore request timed out')), ms),
    ),
  ]);
}

async function fetchAllLogs() {
  try {
    const snapshot = await withTimeout(
      getDocs(query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'))),
    );
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Record<string, unknown>[];
  } catch {
    const snapshot = await withTimeout(getDocs(collection(db, 'activityLogs')));
    return sortLogsByDateDesc(
      snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })) as Record<string, unknown>[],
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');

    const allLogs = await fetchAllLogs();

    const uniqueSorted = (values: unknown[]) =>
      [...new Set(values.map((v) => String(v ?? '').trim()).filter(Boolean))].sort();

    const filterOptions = {
      sources: uniqueSorted(allLogs.map((l) => l.source)),
      projects: uniqueSorted(allLogs.map((l) => l.project)),
      logTypes: uniqueSorted([...LOG_REPORT_TYPES, ...allLogs.map((l) => l.logsType)]),
      entityTypes: uniqueSorted(allLogs.map((l) => l.entityType || l.entity)),
    };

    const filteredLogs = sortLogsByDateDesc(
      filterActivityLogRows(allLogs, {
        fromDate: searchParams.get('fromDate') || null,
        toDate: searchParams.get('toDate') || null,
        source: searchParams.get('source'),
        logsType: searchParams.get('logsType'),
        entityType: searchParams.get('entityType'),
        project: searchParams.get('project'),
        search: searchParams.get('search'),
      }),
    );

    const reportSummary = buildReportSummary(filteredLogs);

    const startIndex = (page - 1) * limit;
    const paginatedLogs = filteredLogs
      .slice(startIndex, startIndex + limit)
      .map(serializeActivityLog);

    return NextResponse.json({
      logs: paginatedLogs,
      total: filteredLogs.length,
      page,
      totalPages: Math.max(1, Math.ceil(filteredLogs.length / limit) || 1),
      reportSummary,
      filterOptions,
    });
  } catch (error) {
    console.error('Error fetching logs:', error);
    return NextResponse.json({ error: 'Failed to fetch logs' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ActivityLogInput;
    if (!body.logsType?.trim() || !body.details?.trim()) {
      return NextResponse.json({ error: 'logsType and details are required' }, { status: 400 });
    }

    const now = new Date();
    const date =
      body.date ??
      now.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

    const docRef = await withTimeout(
      addDoc(collection(db, 'activityLogs'), {
        date,
        details: body.details,
        executive: body.executive ?? 'System',
        remark: body.remark ?? '',
        project: body.project ?? '',
        stage: body.stage ?? '',
        source: body.source ?? '',
        logsType: body.logsType,
        entityType: body.entityType ?? 'Lead',
        clientCreatedAt: now.toISOString(),
        createdAt: serverTimestamp(),
      }),
    );

    return NextResponse.json({ ok: true, id: docRef.id });
  } catch (error) {
    console.error('Error creating log:', error);
    return NextResponse.json({ error: 'Failed to create log' }, { status: 500 });
  }
}
