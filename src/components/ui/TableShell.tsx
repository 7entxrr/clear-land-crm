import React from 'react';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/Card';

export function TableShell({
  children,
  className,
  compact,
}: {
  children: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <div
        className={cn(
          'overflow-x-auto max-h-[calc(100vh-280px)]',
          '[&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10 [&_thead]:bg-surface [&_thead]:shadow-sm',
          compact ? '[&_td]:py-2 [&_th]:py-2' : '[&_td]:py-3 [&_th]:py-3'
        )}
      >
        {children}
      </div>
    </Card>
  );
}
