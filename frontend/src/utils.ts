export function fmtCurrency(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '₹0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (compact) {
    if (abs >= 1_00_00_000) return `${sign}₹${(abs / 1_00_00_000).toFixed(2)} Cr`;
    if (abs >= 1_00_000) return `${sign}₹${(abs / 1_00_000).toFixed(2)} L`;
    if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1)}K`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: abs >= 100 ? 0 : 2,
  }).format(value);
}

export function fmtNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-IN').format(value);
}

export function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SEGMENT_BADGE_STYLES: Record<string, string> = {
  Champions: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Loyal Customers': 'bg-blue-50 text-blue-700 ring-blue-200',
  'Potential Loyalists': 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'New Customers': 'bg-cyan-50 text-cyan-700 ring-cyan-200',
  Promising: 'bg-sky-50 text-sky-700 ring-sky-200',
  'Need Attention': 'bg-amber-50 text-amber-700 ring-amber-200',
  'About to Sleep': 'bg-yellow-50 text-yellow-700 ring-yellow-200',
  'At Risk': 'bg-orange-50 text-orange-700 ring-orange-200',
  'Cannot Lose Them': 'bg-rose-50 text-rose-700 ring-rose-200',
  Hibernating: 'bg-slate-100 text-slate-600 ring-slate-200',
};

export const CLUSTER_COLORS = [
  '#4F46E5',
  '#059669',
  '#D97706',
  '#DC2626',
  '#0891B2',
  '#7C3AED',
  '#EA580C',
  '#2563EB',
];
