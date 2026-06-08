'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

export function FilterPanel({
  title = 'Filters',
  children,
  onApply,
  onClear,
  applyLabel = 'Apply',
  defaultOpen = true,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  onApply?: () => void;
  onClear?: () => void;
  applyLabel?: string;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="py-3 flex flex-row items-center justify-between">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 text-sm font-semibold text-foreground"
        >
          <svg
            className={cn('w-4 h-4 transition-transform', open && 'rotate-180')}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
          {title}
        </button>
        {(onApply || onClear) && (
          <div className="flex gap-2">
            {onClear && (
              <Button variant="ghost" size="sm" onClick={onClear}>
                Clear
              </Button>
            )}
            {onApply && (
              <Button variant="primary" size="sm" onClick={onApply}>
                {applyLabel}
              </Button>
            )}
          </div>
        )}
      </CardHeader>
      {open && <CardContent className="pt-0">{children}</CardContent>}
    </Card>
  );
}
