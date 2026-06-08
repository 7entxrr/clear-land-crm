'use client';

import { IoHome, IoPeople, IoPulse, IoStatsChart, IoPerson } from 'react-icons/io5';

export type CpTabId = 'home' | 'leads' | 'activity' | 'siteVisits' | 'performance' | 'profile';

const TABS: { id: CpTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <IoHome className="w-5 h-5" /> },
  { id: 'leads', label: 'My Leads', icon: <IoPeople className="w-5 h-5" /> },
  { id: 'activity', label: 'Activity', icon: <IoPulse className="w-5 h-5" /> },
  { id: 'performance', label: 'Performance', icon: <IoStatsChart className="w-5 h-5" /> },
  { id: 'profile', label: 'Profile', icon: <IoPerson className="w-5 h-5" /> },
];

export default function CpBottomNav({
  active,
  onChange,
}: {
  active: CpTabId;
  onChange: (tab: CpTabId) => void;
}) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-lg justify-around px-1 py-2">
        {TABS.map((tab) => {
          const isActive = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium transition-colors ${
                isActive ? 'text-blue-600' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <span className={isActive ? 'text-blue-600' : 'text-gray-400'}>{tab.icon}</span>
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
