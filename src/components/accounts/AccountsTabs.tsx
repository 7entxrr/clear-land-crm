'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const TABS = [
  { label: 'Sales', href: '/accounts/sales' },
  { label: 'Ledgers', href: '/accounts/ledgers' },
  { label: 'Vouchers', href: '/accounts/vouchers' },
] as const;

export default function AccountsTabs() {
  const pathname = usePathname();

  return (
    <div className="flex border-b border-gray-200 bg-white rounded-t-lg mb-0">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              'px-6 py-3 text-sm font-medium border-b-2 transition-colors',
              active
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
