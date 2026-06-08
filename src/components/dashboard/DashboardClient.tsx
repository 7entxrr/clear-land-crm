'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  IoPeopleOutline,
  IoPersonAddOutline,
  IoRefreshOutline,
  IoTimerOutline,
  IoPersonRemoveOutline,
  IoCheckmarkDoneOutline,
  IoClipboardOutline,
  IoCalendarOutline,
  IoHomeOutline,
  IoCallOutline,
  IoHeadsetOutline,
  IoWalkOutline,
  IoHourglassOutline,
  IoCalendarNumberOutline,
  IoCheckmarkCircleOutline,
} from 'react-icons/io5';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { getCalls, type Call } from '@/lib/firestore/calls';
import { getMeetings, type Meeting } from '@/lib/firestore/meetings';
import { onAllReceptions, type Reception } from '@/lib/firestore/receptions';
import { useDashboardData } from '@/context/DashboardDataContext';
import { computeDashboardSummary, computeVisitorStats, toDate } from '@/lib/dashboard/stats';
import { StatCard, MiniStatRow } from '@/components/dashboard/StatCard';
import { cn } from '@/lib/utils';

type TaskTab = 'tasks' | 'siteVisits';

function formatDateTime(value: Task['dueDate']): string {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function isTodayDate(d: Date | null): boolean {
  if (!d) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function taskIsSiteVisit(task: Task): boolean {
  const type = (task.activityType || '').toLowerCase();
  return type.includes('site visit') || !!task.siteVisitBy || !!task.siteVisitDone;
}

function taskTypeBadge(task: Task) {
  if (taskIsSiteVisit(task)) {
    return <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[11px] font-semibold">Visit</span>;
  }
  if ((task.activityType || '').toLowerCase().includes('call')) {
    return <span className="inline-block px-2 py-0.5 rounded-md bg-blue-100 text-blue-700 text-[11px] font-semibold">Call</span>;
  }
  if ((task.activityType || '').toLowerCase().includes('meeting')) {
    return <span className="inline-block px-2 py-0.5 rounded-md bg-violet-100 text-violet-700 text-[11px] font-semibold">Meeting</span>;
  }
  return <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-700 text-[11px] font-semibold">Lead</span>;
}

function taskStatusBadge(status: string | undefined) {
  const s = (status || '').trim();
  const map: Record<string, string> = {
    Todo: 'bg-orange-100 text-orange-700',
    'In Progress': 'bg-blue-100 text-blue-700',
    Done: 'bg-emerald-100 text-emerald-700',
    Cancelled: 'bg-gray-200 text-gray-600',
  };
  const cls = map[s] || 'bg-gray-100 text-gray-700';
  return <span className={cn('inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium', cls)}>{s || '—'}</span>;
}

export default function DashboardClient() {
  const { employees } = useDashboardData();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [receptions, setReceptions] = useState<Reception[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>('');

  const [allLeadsTeam, setAllLeadsTeam] = useState('');
  const [allLeadsAgent, setAllLeadsAgent] = useState('');
  const [todayLeadsTeam, setTodayLeadsTeam] = useState('');
  const [todayLeadsAgent, setTodayLeadsAgent] = useState('');
  const [activityTeam, setActivityTeam] = useState('');
  const [activityAgent, setActivityAgent] = useState('');
  const [taskTab, setTaskTab] = useState<TaskTab>('tasks');
  const [analysisTeam, setAnalysisTeam] = useState('');
  const [analysisAgent, setAnalysisAgent] = useState('');
  const [visitorTeam, setVisitorTeam] = useState('');
  const [visitorAgent, setVisitorAgent] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [l, t, c, m] = await Promise.all([
          getLeads().catch(() => [] as Lead[]),
          getTasks().catch(() => [] as Task[]),
          getCalls().catch(() => [] as Call[]),
          getMeetings().catch(() => [] as Meeting[]),
        ]);
        if (cancelled) return;
        setLeads(l);
        setTasks(t);
        setCalls(c);
        setMeetings(m);
        setError('');
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    const unsubscribe = onAllReceptions((rows) => {
      if (cancelled) return;
      setReceptions(rows);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const teamOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of employees) {
      const d = (e.department || '').trim();
      if (d) set.add(d);
    }
    return [...set].sort();
  }, [employees]);

  const agentOptions = useMemo(() => {
    return [...employees]
      .map((e) => ({ name: e.name, department: e.department }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [employees]);

  const matchesAgent = (agentName: string | undefined, team: string, agent: string) => {
    if (!agentName) return !team && !agent;
    if (agent && agentName.toLowerCase() !== agent.toLowerCase()) return false;
    if (team) {
      const emp = employees.find((e) => e.name.toLowerCase() === agentName.toLowerCase());
      if (!emp || (emp.department || '').toLowerCase() !== team.toLowerCase()) return false;
    }
    return true;
  };

  const allLeadsSummary = useMemo(() => {
    const filtered = leads.filter((l) =>
      matchesAgent(l.assignedTo || l.salesAgent || l.preSalesAgent || '', allLeadsTeam, allLeadsAgent),
    );
    return computeDashboardSummary({ leads: filtered, tasks: [], calls: [], meetings: [] }).leads;
  }, [leads, allLeadsTeam, allLeadsAgent, employees]); // eslint-disable-line react-hooks/exhaustive-deps

  const todayLeadsSummary = useMemo(() => {
    const filteredLeads = leads.filter((l) =>
      matchesAgent(l.assignedTo || l.salesAgent || l.preSalesAgent || '', todayLeadsTeam, todayLeadsAgent),
    );
    const filteredTasks = tasks.filter((t) =>
      matchesAgent(t.assigneeName || t.assignedTo || '', todayLeadsTeam, todayLeadsAgent),
    );
    return computeDashboardSummary({
      leads: filteredLeads,
      tasks: filteredTasks,
      calls: [],
      meetings: [],
    }).today;
  }, [leads, tasks, todayLeadsTeam, todayLeadsAgent, employees]); // eslint-disable-line react-hooks/exhaustive-deps

  const activitySummary = useMemo(() => {
    const filteredTasks = tasks.filter((t) =>
      matchesAgent(t.assigneeName || t.assignedTo || '', activityTeam, activityAgent),
    );
    const filteredMeetings = meetings.filter((m) =>
      matchesAgent(m.agentName || '', activityTeam, activityAgent),
    );
    const filteredCalls = calls.filter((c) => matchesAgent(c.agentName || '', activityTeam, activityAgent));
    const summary = computeDashboardSummary({
      leads: [],
      tasks: filteredTasks,
      calls: filteredCalls,
      meetings: filteredMeetings,
    });
    return {
      activity: summary.activity,
      offlineCalls: summary.offlineCalls,
      ivrCalls: summary.ivrCalls,
    };
  }, [tasks, meetings, calls, activityTeam, activityAgent, employees]); // eslint-disable-line react-hooks/exhaustive-deps

  const visitorSummary = useMemo(() => {
    const filtered = receptions.filter((r) => {
      const agent = r.preSalesAgent || r.sourcingManager || r.closingManager || '';
      return matchesAgent(agent, visitorTeam, visitorAgent);
    });
    return computeVisitorStats(filtered);
  }, [receptions, visitorTeam, visitorAgent, employees]); // eslint-disable-line react-hooks/exhaustive-deps

  const todaysTasks = useMemo(() => {
    const today = tasks.filter((t) => {
      const due = toDate(t.dueDate);
      const created = toDate(t.createdAt);
      return isTodayDate(due) || isTodayDate(created);
    });
    if (taskTab === 'siteVisits') return today.filter(taskIsSiteVisit);
    return today;
  }, [tasks, taskTab]);

  const leadAnalysis = useMemo(() => {
    const buckets: Record<string, { source: string; total: number; converted: number; pending: number }> = {};
    const filtered = leads.filter((l) =>
      matchesAgent(l.assignedTo || l.salesAgent || l.preSalesAgent || '', analysisTeam, analysisAgent),
    );
    for (const lead of filtered) {
      const source = (lead.source || 'Unknown').trim() || 'Unknown';
      const stage = (lead.leadStage || '').toLowerCase();
      const bucket = buckets[source] || { source, total: 0, converted: 0, pending: 0 };
      bucket.total += 1;
      if (stage.includes('done') || stage.includes('converted') || stage.includes('booked')) bucket.converted += 1;
      else bucket.pending += 1;
      buckets[source] = bucket;
    }
    return Object.values(buckets).sort((a, b) => b.total - a.total);
  }, [leads, analysisTeam, analysisAgent, employees]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !loading) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Section
        title="All Leads"
        team={allLeadsTeam}
        agent={allLeadsAgent}
        onTeam={setAllLeadsTeam}
        onAgent={setAllLeadsAgent}
        teamOptions={teamOptions}
        agentOptions={agentOptions}
      >
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <StatCard
            label="Total Leads"
            value={allLeadsSummary.total}
            loading={loading}
            tone="violet"
            icon={<IoPeopleOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Fresh Leads"
            value={allLeadsSummary.fresh}
            loading={loading}
            tone="blue"
            icon={<IoPersonAddOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Returning"
            value={allLeadsSummary.returning}
            loading={loading}
            tone="rose"
            icon={<IoRefreshOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Untouched"
            value={allLeadsSummary.untouched}
            loading={loading}
            tone="amber"
            icon={<IoTimerOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Unassigned"
            value={allLeadsSummary.unassigned}
            loading={loading}
            tone="green"
            icon={<IoPersonRemoveOutline className="w-5 h-5" />}
          />
        </div>
      </Section>

      <Section
        title="Today's Leads"
        team={todayLeadsTeam}
        agent={todayLeadsAgent}
        onTeam={setTodayLeadsTeam}
        onAgent={setTodayLeadsAgent}
        teamOptions={teamOptions}
        agentOptions={agentOptions}
      >
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <StatCard
            label="Leads"
            value={todayLeadsSummary.total}
            loading={loading}
            tone="violet"
            icon={<IoPeopleOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Fresh Leads"
            value={todayLeadsSummary.fresh}
            loading={loading}
            tone="blue"
            icon={<IoPersonAddOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Returning"
            value={todayLeadsSummary.returning}
            loading={loading}
            tone="rose"
            icon={<IoRefreshOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Tasks"
            value={todayLeadsSummary.tasks}
            loading={loading}
            tone="amber"
            icon={<IoClipboardOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Site Visits"
            value={todayLeadsSummary.siteVisits}
            loading={loading}
            tone="green"
            icon={<IoHomeOutline className="w-5 h-5" />}
          />
        </div>
      </Section>

      <Section
        title="Today's Activities Report"
        team={activityTeam}
        agent={activityAgent}
        onTeam={setActivityTeam}
        onAgent={setActivityAgent}
        teamOptions={teamOptions}
        agentOptions={agentOptions}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-gray-200 bg-white p-2">
            <MiniStatRow
              label="Tasks"
              value={activitySummary.activity.tasks}
              tone="amber"
              icon={<IoClipboardOutline className="w-4 h-4" />}
            />
            <MiniStatRow
              label="Meetings"
              value={activitySummary.activity.meetings}
              tone="blue"
              icon={<IoCalendarOutline className="w-4 h-4" />}
            />
            <MiniStatRow
              label="Site Visit Scheduled"
              value={activitySummary.activity.siteVisitsScheduled}
              tone="green"
              icon={<IoHomeOutline className="w-4 h-4" />}
            />
            <MiniStatRow
              label="Site Visit Completed"
              value={activitySummary.activity.siteVisitsCompleted}
              tone="green"
              icon={<IoCheckmarkDoneOutline className="w-4 h-4" />}
            />
          </div>

          <CallsCard
            title="Total Offline Calls"
            data={activitySummary.offlineCalls}
            icon={<IoCallOutline className="w-4 h-4" />}
            tone="blue"
          />
          <CallsCard
            title="Total IVR Calls"
            data={activitySummary.ivrCalls}
            icon={<IoHeadsetOutline className="w-4 h-4" />}
            tone="violet"
          />
        </div>
      </Section>

      <Section
        title="Visitor Reception"
        team={visitorTeam}
        agent={visitorAgent}
        onTeam={setVisitorTeam}
        onAgent={setVisitorAgent}
        teamOptions={teamOptions}
        agentOptions={agentOptions}
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            label="On Going Visit"
            value={visitorSummary.onGoing}
            loading={loading}
            tone="blue"
            icon={<IoWalkOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Pending Visit"
            value={visitorSummary.pending}
            loading={loading}
            tone="amber"
            icon={<IoHourglassOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Scheduled Visits"
            value={visitorSummary.scheduled}
            loading={loading}
            tone="violet"
            icon={<IoCalendarNumberOutline className="w-5 h-5" />}
          />
          <StatCard
            label="Completed Visit"
            value={visitorSummary.completed}
            loading={loading}
            tone="green"
            icon={<IoCheckmarkCircleOutline className="w-5 h-5" />}
          />
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Pending / Scheduled / Completed reflect today. On Going shows visitors currently on site regardless of date.
        </p>
      </Section>

      <section className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex items-center justify-between flex-wrap gap-2 border-b border-gray-100 pb-2 mb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTaskTab('tasks')}
              className={cn(
                'px-4 py-2 text-sm font-medium rounded-md',
                taskTab === 'tasks' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100',
              )}
            >
              Tasks ({todaysTasks.length})
            </button>
            <button
              type="button"
              onClick={() => setTaskTab('siteVisits')}
              className={cn(
                'px-4 py-2 text-sm font-medium rounded-md',
                taskTab === 'siteVisits' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100',
              )}
            >
              Site Visit ({todaysTasks.filter(taskIsSiteVisit).length})
            </button>
          </div>
          <span className="inline-flex items-center text-xs px-3 py-1 rounded-md bg-gray-100 text-gray-600">Today</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-gray-500">
                <th className="px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Details</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Schedule date</th>
                <th className="px-3 py-2 font-medium">Agenda</th>
                <th className="px-3 py-2 font-medium">Activity type</th>
                <th className="px-3 py-2 font-medium">Sales agent</th>
                <th className="px-3 py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-gray-400">Loading tasks…</td>
                </tr>
              ) : todaysTasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-gray-400">
                    No {taskTab === 'siteVisits' ? 'site visits' : 'tasks'} scheduled for today.
                  </td>
                </tr>
              ) : (
                todaysTasks.map((task, idx) => (
                  <tr key={task.id} className="border-t border-gray-100">
                    <td className="px-3 py-2 text-gray-500">{idx + 1}</td>
                    <td className="px-3 py-2 text-gray-800">
                      <Link
                        href={task.relatedLeadId ? `/leads?lead=${task.relatedLeadId}` : '/tasks'}
                        className="hover:text-blue-600"
                      >
                        {task.title || task.phoneNumber || 'Untitled'}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{taskTypeBadge(task)}</td>
                    <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{formatDateTime(task.dueDate)}</td>
                    <td className="px-3 py-2 text-gray-700">{task.description || task.remark || '—'}</td>
                    <td className="px-3 py-2 text-gray-700">{task.activityType || '—'}</td>
                    <td className="px-3 py-2 text-gray-700">{task.assigneeName || task.assignedTo || '—'}</td>
                    <td className="px-3 py-2">{taskStatusBadge(task.status as string)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Section
        title="Executive Lead Analysis"
        team={analysisTeam}
        agent={analysisAgent}
        onTeam={setAnalysisTeam}
        onAgent={setAnalysisAgent}
        teamOptions={teamOptions}
        agentOptions={agentOptions}
      >
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="text-left px-3 py-2 font-medium">Source</th>
                <th className="text-right px-3 py-2 font-medium">Total</th>
                <th className="text-right px-3 py-2 font-medium">Converted</th>
                <th className="text-right px-3 py-2 font-medium">Pending</th>
                <th className="text-right px-3 py-2 font-medium">Conversion</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-gray-400">Loading…</td>
                </tr>
              ) : leadAnalysis.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-gray-400">No leads yet.</td>
                </tr>
              ) : (
                leadAnalysis.map((row) => {
                  const rate = row.total > 0 ? Math.round((row.converted / row.total) * 100) : 0;
                  return (
                    <tr key={row.source} className="border-t border-gray-100">
                      <td className="px-3 py-2 text-gray-800">{row.source}</td>
                      <td className="px-3 py-2 text-right text-gray-700">{row.total}</td>
                      <td className="px-3 py-2 text-right text-emerald-700">{row.converted}</td>
                      <td className="px-3 py-2 text-right text-amber-700">{row.pending}</td>
                      <td className="px-3 py-2 text-right font-semibold text-gray-800">{rate}%</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

type SectionProps = {
  title: string;
  team: string;
  agent: string;
  onTeam: (val: string) => void;
  onAgent: (val: string) => void;
  teamOptions: string[];
  agentOptions: { name: string; department: string }[];
  children: React.ReactNode;
};

function Section({ title, team, agent, onTeam, onAgent, teamOptions, agentOptions, children }: SectionProps) {
  const filteredAgents = team
    ? agentOptions.filter((a) => (a.department || '').toLowerCase() === team.toLowerCase())
    : agentOptions;
  return (
    <section className="rounded-2xl border border-gray-100 bg-white/60 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <div className="flex items-center gap-2">
          <span className="inline-block w-1.5 h-5 rounded-full bg-gradient-to-b from-blue-500 to-violet-500" />
          <h2 className="text-sm sm:text-base font-semibold text-gray-800">{title}</h2>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={team}
            onChange={(e) => {
              onTeam(e.target.value);
              onAgent('');
            }}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 hover:border-gray-300"
          >
            <option value="">Select Team</option>
            {teamOptions.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={agent}
            onChange={(e) => onAgent(e.target.value)}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 hover:border-gray-300"
          >
            <option value="">Select Sales Agent</option>
            {filteredAgents.map((a) => (
              <option key={a.name} value={a.name}>{a.name}</option>
            ))}
          </select>
        </div>
      </div>
      {children}
    </section>
  );
}

function CallsCard({
  title,
  data,
  icon,
  tone,
}: {
  title: string;
  data: { total: number; lead: number; contact: number; channelPartner: number };
  icon: React.ReactNode;
  tone: 'blue' | 'violet';
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-2">
      <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={cn('w-8 h-8 rounded-full inline-flex items-center justify-center', tone === 'blue' ? 'bg-blue-50 text-blue-600' : 'bg-violet-50 text-violet-600')}>
            {icon}
          </span>
          <span className="text-sm font-medium text-gray-800">{title}</span>
        </div>
        <span className="text-base font-semibold text-gray-900">{data.total}</span>
      </div>
      <MiniStatRow label="Calls To Lead" value={data.lead} tone="blue" icon={<IoCallOutline className="w-4 h-4" />} />
      <MiniStatRow label="Calls To Contact" value={data.contact} tone="violet" icon={<IoCallOutline className="w-4 h-4" />} />
      <MiniStatRow label="Calls To Channel Partner" value={data.channelPartner} tone="slate" icon={<IoCallOutline className="w-4 h-4" />} />
    </div>
  );
}
