/**
 * Formats a numeric price in Indian currency conventions:
 * <1L → ₹ 12,345
 * <1Cr → ₹ 45 Lakh
 * ≥1Cr → ₹ 1.25 Cr
 */
export function formatPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';

  const num = Number(value);
  if (num >= 1_00_00_000) {
    const crore = num / 1_00_00_000;
    return `₹ ${crore.toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })} Cr`;
  }
  if (num >= 1_00_000) {
    const lakh = num / 1_00_000;
    return `₹ ${lakh.toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })} Lakh`;
  }
  return `₹ ${num.toLocaleString('en-IN')}`;
}
