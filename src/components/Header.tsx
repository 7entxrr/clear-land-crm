'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { type Admin } from '@/lib/firestore/employees';
import { useDashboardDataOptional } from '@/context/DashboardDataContext';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getBreadcrumbs } from '@/lib/navigation';
import Link from 'next/link';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/DropdownMenu';
import { IoSearch, IoLogOut, IoChevronDown } from 'react-icons/io5';

const Header = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const router = useRouter();
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const dashboardData = useDashboardDataOptional();
  const [userInfo, setUserInfo] = useState<{ name: string; email: string; role: string } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const breadcrumbs = getBreadcrumbs(pathname);

  useEffect(() => {
    const fetchUserInfo = async () => {
      if (!user?.email) return;
      try {
        const adminDoc = await getDoc(doc(db, 'admin', user.uid));
        if (adminDoc.exists()) {
          const adminData = adminDoc.data() as Admin;
          setUserInfo({ name: adminData.name, email: adminData.email, role: 'Admin' });
          return;
        }
        const employee = dashboardData?.findEmployeeByEmail(user.email);
        if (employee) {
          setUserInfo({
            name: employee.name,
            email: employee.email,
            role: employee.role || 'Employee',
          });
          return;
        }
        setUserInfo({
          name: user.displayName || user.email?.split('@')[0] || 'User',
          email: user.email || '',
          role: 'User',
        });
      } catch {
        setUserInfo({
          name: user.displayName || user.email?.split('@')[0] || 'User',
          email: user.email || '',
          role: 'User',
        });
      }
    };
    fetchUserInfo();
  }, [user, dashboardData]);

  const submitSearch = useCallback(() => {
    const q = searchTerm.trim();
    if (!q) return;
    router.push(`/leads?search=${encodeURIComponent(q)}`);
  }, [searchTerm, router]);

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <header className="bg-surface/90 backdrop-blur-md border-b border-border h-16 flex items-center justify-between px-3 sm:px-5 fixed top-0 left-0 right-0 z-20 shadow-sm lg:pl-64">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          className="lg:hidden p-2 -ml-1 rounded-lg hover:bg-accent transition-colors shrink-0"
          aria-label="Open menu"
          onClick={() => window.dispatchEvent(new CustomEvent('sidebar:open'))}
        >
          <svg className="w-6 h-6 text-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <nav className="hidden md:flex items-center gap-1.5 text-sm text-muted min-w-0 truncate" aria-label="Breadcrumb">
          {breadcrumbs.map((item, i) => (
            <span key={i} className="flex items-center gap-1.5 shrink-0">
              {i > 0 && <span className="text-muted-foreground">/</span>}
              {item.href ? (
                <Link href={item.href} className="hover:text-primary transition-colors truncate">
                  {item.label}
                </Link>
              ) : (
                <span className="text-foreground font-medium truncate">{item.label}</span>
              )}
            </span>
          ))}
        </nav>
      </div>

      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <form
          className="hidden sm:flex items-center relative"
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch();
          }}
        >
          <IoSearch className="absolute left-3 w-4 h-4 text-muted pointer-events-none" />
          <input
            type="search"
            placeholder="Search leads..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-48 md:w-64 pl-9 pr-3 py-2 text-sm border border-border rounded-lg bg-surface focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
            aria-label="Search leads"
          />
        </form>

        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-accent transition-colors"
              aria-label="Account menu"
            >
              <div className="w-9 h-9 bg-gradient-to-br from-primary to-primary-dark rounded-full flex items-center justify-center shrink-0">
                <span className="text-white text-sm font-medium">
                  {userInfo?.name?.charAt(0).toUpperCase() || 'U'}
                </span>
              </div>
              <div className="hidden md:block text-left max-w-[140px]">
                <p className="text-sm font-medium text-foreground truncate">{userInfo?.name || 'User'}</p>
                <p className="text-xs text-muted truncate">{userInfo?.role}</p>
              </div>
              <IoChevronDown className="w-4 h-4 text-muted hidden md:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <div className="px-3 py-2 border-b border-border mb-1">
              <p className="text-sm font-medium text-foreground truncate">{userInfo?.name}</p>
              <p className="text-xs text-muted truncate">{userInfo?.email}</p>
            </div>
            <DropdownMenuItem onSelect={handleSignOut} destructive>
              <IoLogOut className="w-4 h-4 mr-2 inline" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};

export default Header;
