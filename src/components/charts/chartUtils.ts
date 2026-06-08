export const formatInrFull = (value: number) => `₹${value.toLocaleString('en-IN')}`;

export const formatInrCompact = (value: number) => {
  // Compact, India-friendly units
  const abs = Math.abs(value);
  if (abs >= 1e7) return `₹${(value / 1e7).toFixed(abs >= 1e8 ? 0 : 1)}Cr`;
  if (abs >= 1e5) return `₹${(value / 1e5).toFixed(abs >= 1e6 ? 0 : 1)}L`;
  if (abs >= 1e3) return `₹${(value / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  return `₹${value}`;
};

export const formatNumberCompact = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${(value / 1e6).toFixed(abs >= 1e7 ? 0 : 1)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(abs >= 1e4 ? 0 : 1)}K`;
  return String(value);
};

