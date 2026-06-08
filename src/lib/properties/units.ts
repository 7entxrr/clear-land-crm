import type { AreaUnit, AreaMeasurement } from '@/lib/firestore/properties';

/**
 * Conversion factor → square feet.
 *
 * Note on regional units (bigha, kanal, marla, ground, cent): these vary by state.
 * We use the most commonly cited North-India values; the user can keep entering the
 * raw value in their preferred unit and we'll convert to sqft for filtering/display.
 */
export const AREA_UNIT_TO_SQFT: Record<AreaUnit, number> = {
  sqft: 1,
  sqm: 10.7639,
  sqyd: 9, // 1 sq yard / gaj = 9 sqft
  acre: 43560,
  hectare: 107639,
  bigha: 27225, // UP/Uttarakhand standard (1 pucca bigha)
  guntha: 1089,
  kanal: 5445, // 1 kanal = 20 marla = 5445 sqft (Punjab/Haryana)
  marla: 272.25,
  cent: 435.6, // common in TN/Kerala
  ground: 2400, // common in TN
};

export const AREA_UNIT_LABEL: Record<AreaUnit, string> = {
  sqft: 'Sq.ft',
  sqm: 'Sq.m',
  sqyd: 'Sq.yard (Gaj)',
  acre: 'Acre',
  hectare: 'Hectare',
  bigha: 'Bigha',
  guntha: 'Guntha',
  kanal: 'Kanal',
  marla: 'Marla',
  cent: 'Cent',
  ground: 'Ground',
};

export const AREA_UNITS: AreaUnit[] = [
  'sqft',
  'sqm',
  'sqyd',
  'acre',
  'hectare',
  'bigha',
  'guntha',
  'kanal',
  'marla',
  'cent',
  'ground',
];

export function toSqft(value: number, unit: AreaUnit): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * (AREA_UNIT_TO_SQFT[unit] ?? 1));
}

export function fromSqft(sqft: number, unit: AreaUnit): number {
  if (!Number.isFinite(sqft) || sqft <= 0) return 0;
  return sqft / (AREA_UNIT_TO_SQFT[unit] ?? 1);
}

export function formatAreaMeasurement(m: AreaMeasurement | undefined): string {
  if (!m || !m.value) return '—';
  const label = AREA_UNIT_LABEL[m.unit] ?? m.unit;
  const formatted = m.value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  if (m.unit === 'sqft') return `${formatted} ${label}`;
  const sqft = toSqft(m.value, m.unit);
  return `${formatted} ${label} (${sqft.toLocaleString('en-IN')} sqft)`;
}
