import React from 'react';

interface Props {
  /** Value 0–100. */
  value: number;
  size?: number;
  stroke?: number;
  /** Tailwind text-* class for the ring colour. */
  colorClass?: string;
}

/**
 * Compact donut showing a single percentage in the centre.
 * Used in the broadcast list to visualise success / read / reply rates.
 */
export function PercentRing({
  value,
  size = 56,
  stroke = 6,
  colorClass = 'text-emerald-500',
}: Props) {
  const safe = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (safe / 100) * circumference;

  return (
    <div
      className="inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="block -rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={stroke}
          fill="none"
          className="text-gray-100"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          className={colorClass}
        />
      </svg>
      <span
        className="absolute text-[11px] font-semibold text-gray-800"
        style={{ marginLeft: -size, width: size, textAlign: 'center' }}
      >
        {Math.round(safe)}%
      </span>
    </div>
  );
}

export default PercentRing;
