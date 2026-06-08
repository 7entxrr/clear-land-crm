import React from 'react';
import { cn } from '@/lib/utils';

export default function PageLayout({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-[1600px] space-y-6', className)}>{children}</div>
  );
}
