import React from 'react';
import { cn } from '@/lib/utils';

export type StatCardTone = 'blue' | 'green' | 'amber' | 'rose' | 'violet' | 'slate';

type ToneStyle = {
  /** Soft pastel gradient background behind the card body. */
  bg: string;
  /** Tone-matched border colour for the card shell. */
  border: string;
  /** Icon pill background (solid). */
  iconBg: string;
  /** Icon foreground colour. */
  iconText: string;
  /** Left accent bar colour. */
  accentBar: string;
  /** Decorative blob colour used in corner. */
  blob: string;
  /** Label text colour (uppercase eyebrow). */
  labelText: string;
  /** Value text (heading) colour. */
  valueText: string;
};

/**
 * Single-hue palette per tone — modelled after the Reception screen's
 * StatCard combination:
 *   bg: 50 → 100 gradient · border: 200 · label: 800 · value: 900 · icon: 500
 */
const TONES: Record<StatCardTone, ToneStyle> = {
  blue: {
    bg: 'bg-gradient-to-br from-blue-50 to-blue-100',
    border: 'border-blue-200',
    iconBg: 'bg-blue-500',
    iconText: 'text-white',
    accentBar: 'bg-blue-500',
    blob: 'bg-blue-200/40',
    labelText: 'text-blue-800',
    valueText: 'text-blue-900',
  },
  green: {
    bg: 'bg-gradient-to-br from-emerald-50 to-emerald-100',
    border: 'border-emerald-200',
    iconBg: 'bg-emerald-500',
    iconText: 'text-white',
    accentBar: 'bg-emerald-500',
    blob: 'bg-emerald-200/40',
    labelText: 'text-emerald-800',
    valueText: 'text-emerald-900',
  },
  amber: {
    bg: 'bg-gradient-to-br from-amber-50 to-amber-100',
    border: 'border-amber-200',
    iconBg: 'bg-amber-500',
    iconText: 'text-white',
    accentBar: 'bg-amber-500',
    blob: 'bg-amber-200/40',
    labelText: 'text-amber-800',
    valueText: 'text-amber-900',
  },
  rose: {
    bg: 'bg-gradient-to-br from-rose-50 to-rose-100',
    border: 'border-rose-200',
    iconBg: 'bg-rose-500',
    iconText: 'text-white',
    accentBar: 'bg-rose-500',
    blob: 'bg-rose-200/40',
    labelText: 'text-rose-800',
    valueText: 'text-rose-900',
  },
  violet: {
    bg: 'bg-gradient-to-br from-violet-50 to-violet-100',
    border: 'border-violet-200',
    iconBg: 'bg-violet-500',
    iconText: 'text-white',
    accentBar: 'bg-violet-500',
    blob: 'bg-violet-200/40',
    labelText: 'text-violet-800',
    valueText: 'text-violet-900',
  },
  slate: {
    bg: 'bg-gradient-to-br from-slate-50 to-slate-100',
    border: 'border-slate-200',
    iconBg: 'bg-slate-500',
    iconText: 'text-white',
    accentBar: 'bg-slate-500',
    blob: 'bg-slate-200/40',
    labelText: 'text-slate-700',
    valueText: 'text-slate-900',
  },
};

/** Legacy soft-tone palette used by MiniStatRow. */
const MINI_TONES: Record<StatCardTone, string> = {
  blue: 'bg-blue-50 text-blue-600',
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
  violet: 'bg-violet-50 text-violet-600',
  slate: 'bg-slate-100 text-slate-600',
};

export function StatCard({
  label,
  value,
  icon,
  tone = 'blue',
  accent = true,
  loading,
  hint,
}: {
  label: string;
  value: number | string;
  icon?: React.ReactNode;
  tone?: StatCardTone;
  /** Show the left colour accent bar. */
  accent?: boolean;
  loading?: boolean;
  /** Optional helper line under the value (e.g. "vs last week"). */
  hint?: string;
}) {
  const t = TONES[tone];

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border px-5 py-4',
        'shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_-2px_rgba(15,23,42,0.04)]',
        'transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-[0_2px_4px_rgba(15,23,42,0.06),0_12px_24px_-6px_rgba(15,23,42,0.08)]',
        t.bg,
        t.border,
      )}
    >
      {/* decorative corner blob */}
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute -top-10 -right-10 w-28 h-28 rounded-full blur-2xl transition-opacity duration-300 opacity-70 group-hover:opacity-100',
          t.blob,
        )}
      />

      {/* left accent */}
      {accent && (
        <span
          aria-hidden
          className={cn(
            'absolute left-0 top-3 bottom-3 w-1 rounded-r-full',
            t.accentBar,
          )}
        />
      )}

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className={cn(
              'text-[11px] uppercase tracking-wider font-semibold truncate',
              t.labelText,
            )}
          >
            {label}
          </p>
          <p
            className={cn(
              'mt-2 text-3xl font-bold leading-none tabular-nums truncate',
              t.valueText,
            )}
            title={typeof value === 'string' ? value : undefined}
          >
            {loading ? (
              <span className="inline-block h-7 w-14 rounded bg-gray-200/70 animate-pulse" />
            ) : (
              value
            )}
          </p>
          {hint && !loading && (
            <p className="mt-1.5 text-[11px] text-gray-600 truncate">{hint}</p>
          )}
        </div>

        {icon && (
          <div
            className={cn(
              'shrink-0 w-11 h-11 rounded-full flex items-center justify-center shadow-sm ring-1 ring-white/50 transition-transform duration-200 group-hover:scale-105',
              t.iconBg,
              t.iconText,
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export function MiniStatRow({
  label,
  value,
  icon,
  tone = 'slate',
}: {
  label: string;
  value: number | string;
  icon?: React.ReactNode;
  tone?: StatCardTone;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        {icon && (
          <span
            className={cn(
              'w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0',
              MINI_TONES[tone],
            )}
          >
            {icon}
          </span>
        )}
        <span className="text-sm text-gray-700 truncate">{label}</span>
      </div>
      <span className="text-sm font-semibold text-gray-900 tabular-nums">{value}</span>
    </div>
  );
}
