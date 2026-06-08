'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/context/AuthContext';
import {
  IoHome,
  IoStatsChart,
  IoDocumentText,
  IoPeople,
  IoPerson,
  IoCalendar,
  IoMegaphone,
  IoBusiness,
  IoMail,
  IoChatbubbles,
  IoCash,
  IoSettings,
  IoLogOut,
  IoChevronDown,
  IoPhonePortrait,
} from 'react-icons/io5';
import { cn } from '@/lib/utils';
import { useCompany } from '@/context/CompanyContext';

type NavChild = {
  name: string;
  path: string;
};

type NavItem = {
  name: string;
  path?: string;
  icon: React.ReactNode;
  customIcon?: boolean;
  children?: NavChild[];
};

type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      { name: 'Dashboard', path: '/', icon: <IoHome className="w-5 h-5" /> },
      { name: 'Report', path: '/report', icon: <IoStatsChart className="w-5 h-5" /> },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    items: [
      { name: 'Leads', path: '/leads', icon: <IoDocumentText className="w-5 h-5" /> },
      { name: 'CRM', path: '/crm', icon: <IoPeople className="w-5 h-5" /> },
      { name: 'Tasks', path: '/tasks', icon: <IoDocumentText className="w-5 h-5" /> },
      { name: 'Activity', path: '/activity', icon: <IoStatsChart className="w-5 h-5" /> },
      { name: 'Bookings', path: '/bookings', icon: <IoCalendar className="w-5 h-5" /> },
    ],
  },
  {
    id: 'people',
    label: 'People',
    items: [
      { name: 'Employees', path: '/employees', icon: <IoPerson className="w-5 h-5" /> },
      { name: 'Phone Usage', path: '/phone-usage', icon: <IoPhonePortrait className="w-5 h-5" /> },
      { name: 'Channel Partners', path: '/channel-partners', icon: <IoPeople className="w-5 h-5" /> },
      { name: 'Reception', path: '/reception', icon: <IoBusiness className="w-5 h-5" /> },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    items: [
      { name: 'Campaign', path: '/campaign', icon: <IoMegaphone className="w-5 h-5" /> },
      { name: 'Property', path: '/property', icon: <IoBusiness className="w-5 h-5" /> },
      { name: 'Email', path: '/email', icon: <IoMail className="w-5 h-5" /> },
      { name: 'Chat', path: '/chat', icon: <IoChatbubbles className="w-5 h-5" /> },
      { name: 'WhatsApp', path: '/whatsapp', icon: null, customIcon: true },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    items: [
      { name: 'Logs', path: '/logs', icon: <IoDocumentText className="w-5 h-5" /> },
      {
        name: 'Accounts',
        icon: <IoCash className="w-5 h-5" />,
        children: [
          { name: 'Sales', path: '/accounts/sales' },
          { name: 'Ledgers', path: '/accounts/ledgers' },
          { name: 'Vouchers', path: '/accounts/vouchers' },
        ],
      },
      { name: 'Manage', path: '/manage', icon: <IoSettings className="w-5 h-5" /> },
    ],
  },
];

function loadCollapsed(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem('sidebar-collapsed');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const Sidebar = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useAuth();
  const { company } = useCompany();
  const [isOpen, setIsOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [accountsOpen, setAccountsOpen] = useState(true);
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setCollapsed(loadCollapsed());
  }, []);

  useEffect(() => {
    const onOpen = () => setIsOpen(true);
    const onClose = () => setIsOpen(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('sidebar:open', onOpen as EventListener);
    window.addEventListener('sidebar:close', onClose as EventListener);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('sidebar:open', onOpen as EventListener);
      window.removeEventListener('sidebar:close', onClose as EventListener);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (pathname.startsWith('/accounts')) {
      setAccountsOpen(true);
    }
  }, [pathname]);

  useEffect(() => {
    if (!isOpen || !asideRef.current) return;
    const focusable = asideRef.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled])'
    );
    focusable[0]?.focus();
  }, [isOpen]);

  const toggleGroup = (id: string) => {
    setCollapsed((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      localStorage.setItem('sidebar-collapsed', JSON.stringify(next));
      return next;
    });
  };

  const isActive = (path: string) => {
    if (path === '/') return pathname === '/';
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <>
      <div
        className={cn(
          'fixed inset-0 bg-black/40 z-30 transition-opacity lg:hidden',
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        aria-hidden="true"
        onClick={() => setIsOpen(false)}
      />

      <aside
        ref={asideRef}
        className={cn(
          'w-64 text-white h-screen flex flex-col fixed left-0 top-0 z-40 transform transition-transform lg:translate-x-0 bg-[var(--sidebar-bg)] border-r border-[var(--sidebar-border)]',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-label="Sidebar navigation"
      >
        <div className="p-4 flex items-center border-b border-[var(--sidebar-border)]">
          <Image
            src="/logo2.png"
            alt={company.companyName}
            width={64}
            height={64}
            className="w-16 h-16 rounded-lg object-contain shrink-0"
            priority
          />
          <span className="ml-3 text-lg font-semibold tracking-tight truncate">{company.companyName}</span>
          <button
            type="button"
            className="ml-auto lg:hidden p-2 rounded-lg hover:bg-[var(--sidebar-hover)]"
            aria-label="Close menu"
            onClick={() => setIsOpen(false)}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2">
          {NAV_GROUPS.map((group) => {
            const isGroupCollapsed = collapsed[group.id];
            return (
              <div key={group.id} className="mb-2">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200"
                >
                  {group.label}
                  <IoChevronDown
                    className={cn('w-3.5 h-3.5 transition-transform', isGroupCollapsed && '-rotate-90')}
                  />
                </button>
                {!isGroupCollapsed && (
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      if (item.children?.length) {
                        const sectionActive = item.children.some(
                          (c) => pathname === c.path || pathname.startsWith(`${c.path}/`),
                        );
                        return (
                          <li key={item.name}>
                            <div
                              className={cn(
                                'flex items-center rounded-lg text-sm font-medium transition-colors',
                                sectionActive
                                  ? 'bg-white/10 text-white'
                                  : 'text-slate-300 hover:bg-[var(--sidebar-hover)] hover:text-white',
                              )}
                            >
                              <Link
                                href={item.children[0]?.path ?? '/accounts/ledgers'}
                                className="flex flex-1 items-center gap-3 px-3 py-2.5 min-w-0"
                              >
                                <span className={cn(sectionActive && 'text-primary')}>{item.icon}</span>
                                <span className="truncate">{item.name}</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => setAccountsOpen((o) => !o)}
                                className="px-2 py-2.5 rounded-lg hover:bg-white/5 shrink-0"
                                aria-label={accountsOpen ? 'Collapse Accounts menu' : 'Expand Accounts menu'}
                              >
                                <IoChevronDown
                                  className={cn('w-3.5 h-3.5 transition-transform', !accountsOpen && '-rotate-90')}
                                />
                              </button>
                            </div>
                            {accountsOpen && (
                              <ul className="mt-0.5 ml-4 pl-3 border-l border-white/10 space-y-0.5">
                                {item.children.map((child) => {
                                  const childActive = pathname === child.path;
                                  return (
                                    <li key={child.path}>
                                      <Link
                                        href={child.path}
                                        className={cn(
                                          'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors',
                                          childActive
                                            ? 'bg-white/10 text-white font-medium'
                                            : 'text-slate-400 hover:bg-[var(--sidebar-hover)] hover:text-white',
                                        )}
                                      >
                                        {child.name}
                                      </Link>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </li>
                        );
                      }

                      const path = item.path!;
                      const active = isActive(path);
                      return (
                        <li key={path}>
                          <Link
                            href={path}
                            className={cn(
                              'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                              active
                                ? 'bg-white/10 text-white border-l-2 border-primary -ml-px pl-[11px]'
                                : 'text-slate-300 hover:bg-[var(--sidebar-hover)] hover:text-white',
                            )}
                          >
                            <span className={cn(active && 'text-primary')}>
                              {item.customIcon ? (
                                <Image src="/whatsapp.png" alt="" width={20} height={20} className="w-5 h-5" />
                              ) : (
                                item.icon
                              )}
                            </span>
                            {item.name}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--sidebar-border)]">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-300 hover:bg-[var(--sidebar-hover)] hover:text-white transition-colors"
          >
            <IoLogOut className="w-5 h-5" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
