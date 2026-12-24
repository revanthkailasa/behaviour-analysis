import {
  AlertTriangle,
  IndianRupee,
  Repeat,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OverviewPayload } from '../types';
import { CLUSTER_COLORS, fmtCurrency, fmtNumber } from '../utils';
import { KpiCard } from './KpiCard';

interface OverviewTabProps {
  data: OverviewPayload;
  onJumpToTab: (tab: 'rfm' | 'clustering' | 'customers') => void;
}

const TONE_CLASSES: Record<string, string> = {
  indigo: 'border-indigo-200/80 bg-indigo-50/50 text-indigo-900',
  emerald: 'border-emerald-200/80 bg-emerald-50/50 text-emerald-900',
  amber: 'border-amber-200/80 bg-amber-50/60 text-amber-900',
  slate: 'border-slate-200 bg-slate-50 text-slate-900',
};

export function OverviewTab({ data, onJumpToTab }: OverviewTabProps) {
  const { kpis, monthly_trend, categories, channels, regions, weekday_pattern, insights, summary } = data;

  return (
    <div className="space-y-6">
      {/* Cleaning warnings if any */}
      {summary.warnings.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-0.5">
            {summary.warnings.map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Sales"
          value={fmtCurrency(kpis.total_revenue, true)}
          subtitle={`${fmtNumber(kpis.order_count)} orders · ${kpis.date_min} to ${kpis.date_max}`}
          icon={<IndianRupee className="h-4.5 w-4.5" />}
          accent="indigo"
        />
        <KpiCard
          label="Total Customers"
          value={fmtNumber(kpis.customer_count)}
          subtitle={`Avg spend per customer: ${fmtCurrency(kpis.avg_ltv)}`}
          icon={<Users className="h-4.5 w-4.5" />}
          accent="blue"
        />
        <KpiCard
          label="Repeat Buyers"
          value={`${kpis.repeat_rate.toFixed(1)}%`}
          subtitle={`${fmtNumber(kpis.repeat_customers)} customers ordered 2 or more times`}
          icon={<Repeat className="h-4.5 w-4.5" />}
          accent="emerald"
        />
        <KpiCard
          label="Avg Bill Size"
          value={fmtCurrency(kpis.aov)}
          subtitle="Average value of one order"
          icon={<ShoppingBag className="h-4.5 w-4.5" />}
          accent="amber"
        />
      </div>

      {/* Insight Highlights */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {insights.map((ins) => (
          <div
            key={ins.title}
            className={`rounded-xl border p-4 ${TONE_CLASSES[ins.tone] || TONE_CLASSES.slate}`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-80">
                <Sparkles className="h-3.5 w-3.5" />
                {ins.title}
              </span>
              <span className="text-lg font-bold tabular-nums">{ins.value}</span>
            </div>
            <p className="mt-1.5 text-xs opacity-80">{ins.detail}</p>
          </div>
        ))}
      </div>

      {/* Revenue & Orders Trend */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Monthly Sales Trend</h3>
            <p className="text-xs text-slate-500">Total sales for each month</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onJumpToTab('rfm')}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              See Customer Groups →
            </button>
            <button
              onClick={() => onJumpToTab('clustering')}
              className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100"
            >
              See Smart Groups →
            </button>
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={monthly_trend} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => fmtCurrency(Number(v), true)}
                tick={{ fontSize: 11, fill: '#64748B' }}
                axisLine={false}
                tickLine={false}
                width={64}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: 10,
                  fontSize: 12,
                  boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                }}
                formatter={(value: number, name: string) => [
                  name === 'revenue' ? fmtCurrency(value) : fmtNumber(value),
                  name === 'revenue' ? 'Revenue' : name === 'orders' ? 'Orders' : 'Active Customers',
                ]}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#4F46E5"
                strokeWidth={2.2}
                fillOpacity={1}
                fill="url(#revGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Breakdowns Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Categories */}
        {categories.length > 0 && (
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-slate-900">Sales by Category</h3>
              <p className="text-xs text-slate-500">Which products bring in the most money</p>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categories}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => fmtCurrency(Number(v), true)}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: number) => [fmtCurrency(value), 'Revenue']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="revenue" radius={[0, 6, 6, 0]} maxBarSize={24}>
                    {categories.map((_, idx) => (
                      <Cell key={idx} fill={CLUSTER_COLORS[idx % CLUSTER_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Weekday pattern */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Busiest Days of the Week</h3>
              <p className="text-xs text-slate-500">Total orders placed each day</p>
            </div>
            <TrendingUp className="h-4 w-4 text-slate-400" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekday_pattern} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={44} />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    name === 'orders' ? fmtNumber(value) : fmtCurrency(value),
                    name === 'orders' ? 'Orders' : 'Revenue',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="orders" fill="#059669" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Channels & Regions */}
      {(channels.length > 0 || regions.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {channels.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h3 className="text-sm font-semibold text-slate-900">Where People Buy</h3>
              <p className="mb-4 text-xs text-slate-500">Share of sales from App, Website, UPI, or Store</p>
              <div className="space-y-3">
                {channels.map((ch, idx) => (
                  <div key={ch.name}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{ch.name}</span>
                      <span className="text-slate-500 tabular-nums">
                        {fmtCurrency(ch.revenue, true)} · <strong className="text-slate-800">{ch.share}%</strong>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(2, ch.share)}%`,
                          backgroundColor: CLUSTER_COLORS[idx % CLUSTER_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {regions.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
              <h3 className="text-sm font-semibold text-slate-900">Sales by State / City</h3>
              <p className="mb-4 text-xs text-slate-500">Top places where your customers shop</p>
              <div className="space-y-3">
                {regions.map((reg, idx) => (
                  <div key={reg.name}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{reg.name}</span>
                      <span className="text-slate-500 tabular-nums">
                        {fmtCurrency(reg.revenue, true)} · <strong className="text-slate-800">{reg.share}%</strong>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(2, reg.share)}%`,
                          backgroundColor: CLUSTER_COLORS[(idx + 1) % CLUSTER_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
