import {
  Activity,
  BarChart3,
  Database,
  LayoutDashboard,
  Plus,
  ScatterChart,
  Trash2,
  Users,
} from 'lucide-react';
import type { DatasetSummary, TabKey } from '../types';
import { fmtNumber } from '../utils';

interface SidebarProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  datasets: DatasetSummary[];
  activeDatasetId: string | null;
  onSelectDataset: (id: string) => void;
  onDeleteDataset: (id: string) => void;
  onOpenUpload: () => void;
}

const NAV_ITEMS: Array<{ key: TabKey; label: string; desc: string; icon: typeof LayoutDashboard }> = [
  { key: 'overview', label: 'Overview', desc: 'Sales & buyers summary', icon: LayoutDashboard },
  { key: 'rfm', label: 'Customer Groups', desc: 'By recentness, orders & ₹', icon: BarChart3 },
  { key: 'clustering', label: 'Smart Groups', desc: 'Auto-found buyer groups', icon: ScatterChart },
  { key: 'customers', label: 'All Customers', desc: 'Search & download list', icon: Users },
];

export function Sidebar({
  activeTab,
  onTabChange,
  datasets,
  activeDatasetId,
  onSelectDataset,
  onDeleteDataset,
  onOpenUpload,
}: SidebarProps) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
      {/* Brand */}
      <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
          <Activity className="h-4.5 w-4.5" />
        </div>
        <div>
          <p className="text-sm font-semibold leading-tight text-slate-900">PulseRFM</p>
          <p className="text-[11px] leading-tight text-slate-500">Simple Customer Insights (₹)</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Menu
        </p>
        {NAV_ITEMS.map(({ key, label, desc, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => onTabChange(key)}
              className={`group flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition ${
                active
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`h-4.5 w-4.5 shrink-0 ${
                  active ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                }`}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium leading-tight">{label}</p>
                <p className={`truncate text-[11px] ${active ? 'text-indigo-500' : 'text-slate-400'}`}>
                  {desc}
                </p>
              </div>
            </button>
          );
        })}

        {/* Datasets */}
        <div className="pt-6">
          <div className="mb-2 flex items-center justify-between px-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Datasets
            </p>
            <button
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50"
              title="Upload new CSV or Excel dataset"
            >
              <Plus className="h-3 w-3" />
              Add
            </button>
          </div>
          <div className="space-y-1">
            {datasets.length === 0 && (
              <p className="px-2.5 py-2 text-[11px] italic text-slate-400">
                No datasets loaded
              </p>
            )}
            {datasets.map((ds) => {
              const selected = ds.dataset_id === activeDatasetId;
              return (
                <div
                  key={ds.dataset_id}
                  onClick={() => onSelectDataset(ds.dataset_id)}
                  className={`group flex cursor-pointer items-start justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                    selected
                      ? 'border-indigo-200 bg-indigo-50/70'
                      : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <Database
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        selected ? 'text-indigo-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <p
                        className={`truncate text-xs font-medium ${
                          selected ? 'text-indigo-900' : 'text-slate-700'
                        }`}
                      >
                        {ds.name}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {fmtNumber(ds.customer_count)} customers
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteDataset(ds.dataset_id);
                    }}
                    className={`rounded p-1 transition hover:bg-rose-50 hover:text-rose-600 ${
                      selected ? 'text-indigo-400' : 'text-slate-300 group-hover:text-slate-500'
                    }`}
                    title="Remove dataset"
                    aria-label={`Remove ${ds.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Upload CTA */}
      <div className="border-t border-slate-100 p-3">
        <button
          onClick={onOpenUpload}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2.5 text-xs font-medium text-white shadow-sm transition hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          Upload Data File
        </button>
      </div>
    </aside>
  );
}
