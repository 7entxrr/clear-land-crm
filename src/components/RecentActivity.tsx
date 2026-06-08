'use client';

import React, { useEffect, useState } from 'react';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { getLeads, type Lead } from '@/lib/firestore/leads';

type ActivityItem = {
  id: string;
  icon: string;
  user: string;
  action: string;
  target: string;
  time: string;
};

function timeAgo(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} hour${diffH > 1 ? 's' : ''} ago`;
  const diffD = Math.floor(diffH / 24);
  return `${diffD} day${diffD > 1 ? 's' : ''} ago`;
}

const RecentActivity = () => {
  const [activities, setActivities] = useState<ActivityItem[]>([]);

  useEffect(() => {
    Promise.all([getTasks().catch(() => [] as Task[]), getLeads().catch(() => [] as Lead[])]).then(
      ([tasks, leads]) => {
        const items: ActivityItem[] = [];

        for (const t of tasks.slice(0, 5)) {
          const date = t.createdAt?.toDate() ?? new Date();
          const icon = t.status === 'Done' ? '✓' : t.title.toLowerCase().includes('meeting') ? '📅' : '📋';
          items.push({
            id: `task-${t.id}`,
            icon,
            user: t.assigneeName || 'System',
            action: t.status === 'Done' ? 'completed task' : 'has task',
            target: t.title,
            time: timeAgo(date),
          });
        }

        for (const l of leads.slice(0, 3)) {
          const date = l.createdAt?.toDate() ?? new Date();
          items.push({
            id: `lead-${l.id}`,
            icon: '👤',
            user: 'System',
            action: 'added new lead',
            target: l.name,
            time: timeAgo(date),
          });
        }

        items.sort((a, b) => {
          const ta = a.time.includes('just now') ? 0 : parseInt(a.time) || 999;
          const tb = b.time.includes('just now') ? 0 : parseInt(b.time) || 999;
          return ta - tb;
        });

        setActivities(items.slice(0, 8));
      }
    );
  }, []);

  const fallback: ActivityItem[] = [
    { id: '1', user: 'System', action: 'is ready', target: 'Clear Land CRM', time: 'just now', icon: '🚀' },
    { id: '2', user: 'Admin', action: 'configured', target: 'Firebase integration', time: '2 minutes ago', icon: '🔧' },
    { id: '3', user: 'You', action: 'should visit', target: 'Manage → Seed Data to populate the system', time: '3 minutes ago', icon: '💡' },
  ];

  const displayed = activities.length > 0 ? activities : fallback;

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
      <h2 className="text-lg font-semibold text-gray-800 mb-4">Recent Activity</h2>
      <div className="space-y-3">
        {displayed.map((activity) => (
          <div key={activity.id} className="flex items-start space-x-3 p-3 hover:bg-gray-50 rounded-lg transition-colors">
            <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-base flex-shrink-0">
              {activity.icon}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-800">
                <span className="font-medium">{activity.user}</span>{' '}
                {activity.action}{' '}
                <span className="font-medium truncate">{activity.target}</span>
              </p>
              <p className="text-xs text-gray-400 mt-0.5">{activity.time}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RecentActivity;
