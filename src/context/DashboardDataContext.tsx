'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getEmployees, type Employee } from '@/lib/firestore/employees';
import { getChannelPartners, type ChannelPartner } from '@/lib/firestore/channelPartners';
import { getLeads } from '@/lib/firestore/leads';
import { getTasks } from '@/lib/firestore/tasks';
import { getProperties } from '@/lib/firestore/properties';

const TTL_MS = 5 * 60 * 1000;

type DashboardDataContextValue = {
  employees: Employee[];
  channelPartners: ChannelPartner[];
  projects: string[];
  loading: boolean;
  refresh: () => Promise<void>;
  findEmployeeByEmail: (email: string) => Employee | undefined;
};

const DashboardDataContext = createContext<DashboardDataContextValue | null>(null);

export function DashboardDataProvider({ children }: { children: React.ReactNode }) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [channelPartners, setChannelPartners] = useState<ChannelPartner[]>([]);
  const [projects, setProjects] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const lastFetch = useRef(0);

  const load = useCallback(async (force = false) => {
    if (!force && Date.now() - lastFetch.current < TTL_MS && employees.length > 0) {
      return;
    }
    setLoading(true);
    try {
      const [e, cp, leads, tasks, properties] = await Promise.all([
        getEmployees(),
        getChannelPartners(),
        getLeads(),
        getTasks(),
        getProperties().catch(() => []),
      ]);
      setEmployees(e);
      setChannelPartners(cp);
      const projectSet = new Set<string>();
      for (const prop of properties) {
        const title = (prop.title || '').trim();
        if (title) projectSet.add(title);
      }
      for (const l of leads) {
        const p = (l.project || l.propertyTitle || '').trim();
        if (p) projectSet.add(p);
      }
      for (const t of tasks) {
        const p = (t as { project?: string }).project?.trim();
        if (p) projectSet.add(p);
      }
      setProjects([...projectSet].sort());
      lastFetch.current = Date.now();
    } catch {
      // keep prior cache on error
    } finally {
      setLoading(false);
    }
  }, [employees.length]);

  useEffect(() => {
    load(true);
  }, [load]);

  const findEmployeeByEmail = useCallback(
    (email: string) => employees.find((emp) => emp.email === email),
    [employees]
  );

  const value = useMemo(
    () => ({
      employees,
      channelPartners,
      projects,
      loading,
      refresh: () => load(true),
      findEmployeeByEmail,
    }),
    [employees, channelPartners, projects, loading, load, findEmployeeByEmail]
  );

  return (
    <DashboardDataContext.Provider value={value}>{children}</DashboardDataContext.Provider>
  );
}

export function useDashboardData() {
  const ctx = useContext(DashboardDataContext);
  if (!ctx) {
    throw new Error('useDashboardData must be used within DashboardDataProvider');
  }
  return ctx;
}

export function useDashboardDataOptional() {
  return useContext(DashboardDataContext);
}
