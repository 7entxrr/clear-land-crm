'use client';

import React from 'react';

type TooltipPayloadItem = {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
};

export default function ChartTooltip({
  active,
  label,
  payload,
  valueFormatter,
}: {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  valueFormatter?: (v: number, dataKey?: string, name?: string) => string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-gray-200 bg-white/95 shadow-lg backdrop-blur px-3 py-2">
      {label ? <div className="text-xs font-semibold text-gray-900 mb-1">{label}</div> : null}
      <div className="space-y-1">
        {payload
          .filter((p) => p.value !== undefined && p.value !== null)
          .map((p, idx) => {
            const raw = p.value as number;
            const formatted =
              typeof raw === 'number' && valueFormatter
                ? valueFormatter(raw, p.dataKey, p.name)
                : String(p.value);
            return (
              <div key={`${p.dataKey ?? p.name ?? idx}`} className="flex items-center justify-between gap-6 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full" style={{ background: p.color ?? '#94a3b8' }} />
                  <span className="text-gray-600 truncate">{p.name ?? p.dataKey}</span>
                </div>
                <span className="font-semibold text-gray-900">{formatted}</span>
              </div>
            );
          })}
      </div>
    </div>
  );
}

