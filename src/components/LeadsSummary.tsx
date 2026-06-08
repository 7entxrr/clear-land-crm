'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getLeads, type Lead } from '@/lib/firestore/leads';
import { getEmployees, type Employee } from '@/lib/firestore/employees';

type Metric = {
  label: string;
  value: number;
  icon: React.ReactNode;
  iconBgClass: string;
};

const MetricTile = ({ label, value, icon, iconBgClass }: Metric) => (
  <div className="flex items-center justify-between bg-white rounded-lg shadow-sm border border-gray-100 px-4 py-4">
    <div className="flex items-center gap-3">
      <div className="w-1 self-stretch rounded-full bg-blue-600" />
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-lg font-semibold text-gray-800">{value.toLocaleString('en-IN')}</p>
      </div>
    </div>
    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${iconBgClass}`}>{icon}</div>
  </div>
);

const SectionHeader = ({ 
  title, 
  selectedTeam, 
  selectedAgent, 
  onTeamChange, 
  onAgentChange,
  teams,
  agents 
}: { 
  title: string; 
  selectedTeam: string; 
  selectedAgent: string; 
  onTeamChange: (v: string) => void; 
  onAgentChange: (v: string) => void;
  teams: (string | undefined)[];
  agents: Employee[];
}) => (
  <div className="flex items-center justify-between gap-3 mb-3">
    <h2 className="text-sm font-semibold text-gray-700">{title}</h2>
    <div className="flex flex-wrap gap-3 items-center justify-end">
      <select 
        value={selectedTeam}
        onChange={(e) => onTeamChange(e.target.value)}
        className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
      >
        <option value="">All Teams</option>
        {teams.filter(Boolean).map((team) => (
          <option key={team} value={team}>{team}</option>
        ))}
      </select>
      <select 
        value={selectedAgent}
        onChange={(e) => onAgentChange(e.target.value)}
        className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
      >
        <option value="">All Agents</option>
        {agents.map((agent) => (
          <option key={agent.email} value={agent.email}>{agent.name}</option>
        ))}
      </select>
    </div>
  </div>
);

export default function LeadsSummary() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedTeam, setSelectedTeam] = useState('');
  const [selectedAgent, setSelectedAgent] = useState('');

  useEffect(() => {
    getLeads().then(setLeads).catch(() => {});
    getEmployees().then(setEmployees).catch(() => {});
  }, []);

  const today = useMemo(() => new Date().toDateString(), []);

  // Get unique teams from employees
  const teams = useMemo(() => {
    const teamSet = new Set(employees.map((e) => e.role).filter(Boolean) as string[]);
    return Array.from(teamSet);
  }, [employees]);

  // Filter leads based on selected team and agent
  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (selectedTeam && selectedAgent) {
        return lead.assignedEmail === selectedAgent;
      }
      if (selectedTeam) {
        const teamEmployees = employees.filter((e) => e.role === selectedTeam);
        return teamEmployees.some((e) => lead.assignedEmail === e.email);
      }
      if (selectedAgent) {
        return lead.assignedEmail === selectedAgent;
      }
      return true;
    });
  }, [leads, selectedTeam, selectedAgent, employees]);

  const stats = useMemo(() => {
    const total = filteredLeads.length;
    const fresh = filteredLeads.filter((l) => l.leadStage === 'New').length;
    const returning = filteredLeads.filter((l) => l.leadStage !== 'New').length;
    const untouched = filteredLeads.filter((l) => l.status === 'Untouched').length;
    const unassigned = filteredLeads.filter((l) => !l.assignedAt).length;
    return { total, fresh, returning, untouched, unassigned };
  }, [filteredLeads]);

  const todayStats = useMemo(() => {
    const todayLeads = leads.filter((l) => {
      if (!l.createdAt) return false;
      return l.createdAt.toDate().toDateString() === today;
    });
    const tasksDueToday = leads.filter((l) => {
      if (!l.createdAt) return false;
      const isActiveStage = !['Site Visit Done', 'Re-visit Scheduled'].includes(l.leadStage);
      return isActiveStage && l.createdAt.toDate().toDateString() === today;
    });
    const siteVisitsToday = leads.filter((l) => {
      if (!l.createdAt) return false;
      return (
        (l.leadStage === 'Site Visit Done' || l.leadStage === 'Re-visit Scheduled') &&
        l.createdAt.toDate().toDateString() === today
      );
    });
    return {
      leads: todayLeads.length,
      fresh: todayLeads.filter((l) => l.leadStage === 'New').length,
      returning: todayLeads.filter((l) => l.leadStage !== 'New').length,
      tasksDueToday: tasksDueToday.length,
      siteVisits: siteVisitsToday.length,
    };
  }, [leads, today]);

  const allLeads: Metric[] = [
    {
      label: 'Total Leads',
      value: stats.total,
      iconBgClass: 'bg-indigo-50',
      icon: (
        <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
    {
      label: 'Fresh Leads',
      value: stats.fresh,
      iconBgClass: 'bg-blue-50',
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
    },
    {
      label: 'Returning',
      value: stats.returning,
      iconBgClass: 'bg-rose-50',
      icon: (
        <svg className="w-5 h-5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v6h6M20 20v-6h-6" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 11A8 8 0 006.343 6.343M4 13a8 8 0 0013.657 4.657" />
        </svg>
      ),
    },
    {
      label: 'Untouched',
      value: stats.untouched,
      iconBgClass: 'bg-amber-50',
      icon: (
        <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M5.07 19h13.86c1.54 0 2.5-1.667 1.73-3L13.73 4c-.77-1.333-2.69-1.333-3.46 0L3.34 16c-.77 1.333.19 3 1.73 3z" />
        </svg>
      ),
    },
    {
      label: 'Unassigned',
      value: stats.unassigned,
      iconBgClass: 'bg-emerald-50',
      icon: (
        <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3M12 6a4 4 0 11-8 0 4 4 0 018 0zM3 20a7 7 0 0114 0v1H3v-1z" />
        </svg>
      ),
    },
  ];

  const todaysLeads: Metric[] = [
    {
      label: 'Leads',
      value: todayStats.leads,
      iconBgClass: 'bg-indigo-50',
      icon: (
        <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
    },
    {
      label: 'Fresh Leads',
      value: todayStats.fresh,
      iconBgClass: 'bg-blue-50',
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
      ),
    },
    {
      label: 'Returning',
      value: todayStats.returning,
      iconBgClass: 'bg-rose-50',
      icon: (
        <svg className="w-5 h-5 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v6h6M20 20v-6h-6" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 11A8 8 0 006.343 6.343M4 13a8 8 0 0013.657 4.657" />
        </svg>
      ),
    },
    {
      label: 'Tasks Due Today',
      value: todayStats.tasksDueToday,
      iconBgClass: 'bg-amber-50',
      icon: (
        <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 13l2 2 4-4" />
        </svg>
      ),
    },
    {
      label: 'Site Visits',
      value: todayStats.siteVisits,
      iconBgClass: 'bg-emerald-50',
      icon: (
        <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 21s-6-4.35-6-10a6 6 0 1112 0c0 5.65-6 10-6 10z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11a2 2 0 100-4 2 2 0 000 4z" />
        </svg>
      ),
    },
  ];

  return (
    <div className="mb-6 space-y-5">
      <div>
        <SectionHeader 
          title="All Leads" 
          selectedTeam={selectedTeam}
          selectedAgent={selectedAgent}
          onTeamChange={setSelectedTeam}
          onAgentChange={setSelectedAgent}
          teams={teams}
          agents={employees}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {allLeads.map((m) => (
            <MetricTile key={m.label} {...m} />
          ))}
        </div>
      </div>

      <div>
        <SectionHeader 
          title="Today's Leads" 
          selectedTeam={selectedTeam}
          selectedAgent={selectedAgent}
          onTeamChange={setSelectedTeam}
          onAgentChange={setSelectedAgent}
          teams={teams}
          agents={employees}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {todaysLeads.map((m) => (
            <MetricTile key={m.label} {...m} />
          ))}
        </div>
      </div>
    </div>
  );
}
