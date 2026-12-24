import type { ReactNode } from 'react';

interface KpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  icon?: ReactNode;
  accent?: 'indigo' | 'emerald' | 'blue' | 'amber' | 'slate';
}

const ACCENT_BG: Record<NonNullable<KpiCardProps['accent']>, string> = {
  indigo: 'bg-indigo-50 text-indigo-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  blue: 'bg-blue-50 text-blue-600',
  amber: 'bg-amber-50 text-amber-600',
  slate: 'bg-slate-100 text-slate-600',
};

export function KpiCard({ label, value, subtitle, icon, accent = 'indigo' }: KpiCardProps) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card transition hover:border-slate-300/80">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {value}
          </p>
        </div>
        {icon && (
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ACCENT_BG[accent]}`}>
            {icon}
          </div>
        )}
      </div>
      {subtitle && <p className="mt-2 text-xs text-slate-500">{subtitle}</p>}
    </div>
  );
}
