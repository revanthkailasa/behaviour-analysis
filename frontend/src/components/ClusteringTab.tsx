import { useEffect, useState } from 'react';
import { ArrowRight, Loader2, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import type { ClusteringPayload, ScatterPoint } from '../types';
import { CLUSTER_COLORS, fmtCurrency, fmtNumber } from '../utils';

interface ClusteringTabProps {
  data: ClusteringPayload;
  loading: boolean;
  onRerun: (params: { n_clusters: number | null; clip_outliers: boolean; use_aov: boolean }) => void;
  onFilterCustomersByCluster: (clusterId: number) => void;
}

export function ClusteringTab({
  data,
  loading,
  onRerun,
  onFilterCustomersByCluster,
}: ClusteringTabProps) {
  const [selectedK, setSelectedK] = useState<number>(data.selected_k);
  const [clipOutliers, setClipOutliers] = useState<boolean>(data.clip_outliers);
  const [useAov, setUseAov] = useState<boolean>(data.use_aov);
  const [metricView, setMetricView] = useState<'silhouette' | 'inertia'>('silhouette');

  useEffect(() => {
    setSelectedK(data.selected_k);
    setClipOutliers(data.clip_outliers);
    setUseAov(data.use_aov);
  }, [data.selected_k, data.clip_outliers, data.use_aov]);

  const isDirty =
    selectedK !== data.selected_k ||
    clipOutliers !== data.clip_outliers ||
    useAov !== data.use_aov;

  // Group scatter points by cluster_id for clean legend & coloring
  const seriesByCluster = data.profiles.map((p) => ({
    profile: p,
    points: data.scatter_points.filter((pt) => pt.cluster_id === p.cluster_id),
  }));

  // Comparison radar data (scores out of 100 — higher is better)
  const radarData = [
    {
      metric: 'Recentness',
      ...Object.fromEntries(data.profiles.map((p) => [`c${p.cluster_id}`, p.scores.recency_health])),
    },
    {
      metric: 'Total Orders',
      ...Object.fromEntries(data.profiles.map((p) => [`c${p.cluster_id}`, p.scores.frequency])),
    },
    {
      metric: 'Total Spend',
      ...Object.fromEntries(data.profiles.map((p) => [`c${p.cluster_id}`, p.scores.monetary])),
    },
    {
      metric: 'Avg Bill Size',
      ...Object.fromEntries(data.profiles.map((p) => [`c${p.cluster_id}`, p.scores.aov])),
    },
  ];

  // Plain-English group quality label
  const silQuality =
    data.silhouette_score >= 0.45
      ? { label: 'Very clear groups', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
      : data.silhouette_score >= 0.3
      ? { label: 'Good clear groups', cls: 'bg-blue-50 text-blue-700 ring-blue-200' }
      : { label: 'Some overlap', cls: 'bg-amber-50 text-amber-700 ring-amber-200' };

  const pc1 = data.pca_variance_explained[0] ?? 0;
  const pc2 = data.pca_variance_explained[1] ?? 0;

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <SlidersHorizontal className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">Group Settings</h3>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${silQuality.cls}`}
                >
                  Quality: {silQuality.label} ({data.silhouette_score.toFixed(2)})
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Groups customers automatically by last order, order count, and spend (₹)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Group Count Slider */}
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="text-xs font-medium text-slate-600">Number of Groups</span>
              <input
                type="range"
                min={2}
                max={Math.min(8, data.evaluation[data.evaluation.length - 1]?.k ?? 8)}
                value={selectedK}
                onChange={(e) => setSelectedK(Number(e.target.value))}
                className="w-24"
              />
              <span className="w-5 text-center text-sm font-bold text-indigo-700 tabular-nums">
                {selectedK}
              </span>
            </div>

            {/* Toggles */}
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={clipOutliers}
                onChange={(e) => setClipOutliers(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Ignore Extreme Spenders
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={useAov}
                onChange={(e) => setUseAov(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Use Avg Bill Size
            </label>

            {/* Buttons */}
            <div className="flex items-center gap-2">
              <button
                disabled={loading}
                onClick={() => {
                  setSelectedK(data.recommended_k);
                  onRerun({ n_clusters: null, clip_outliers: clipOutliers, use_aov: useAov });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Pick Best ({data.recommended_k})
              </button>
              <button
                disabled={loading || (!isDirty && selectedK === data.selected_k)}
                onClick={() =>
                  onRerun({ n_clusters: selectedK, clip_outliers: clipOutliers, use_aov: useAov })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Update Groups
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* PCA Scatter + Elbow/Silhouette Evaluation */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Customer Groups Map</h3>
              <p className="text-xs text-slate-500">
                Each dot is one customer ({fmtNumber(data.plotted_points)} of {fmtNumber(data.total_points)} shown). Hover any dot to see details.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.profiles.map((p) => (
                <button
                  key={p.cluster_id}
                  onClick={() => onFilterCustomersByCluster(p.cluster_id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 10, left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Overall Buying Activity"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  label={{ value: 'Lower ← Buying Activity → Higher', position: 'insideBottom', offset: -4, fontSize: 10, fill: '#94A3B8' }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Buying Pattern"
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  label={{ value: 'Buying Pattern', angle: -90, position: 'insideLeft', offset: 18, fontSize: 10, fill: '#94A3B8' }}
                />
                <ZAxis range={[36, 36]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0].payload as ScatterPoint;
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
                        <p className="font-semibold text-slate-900">{pt.customer_id}</p>
                        <p className="mt-0.5 text-[11px] font-medium" style={{ color: CLUSTER_COLORS[pt.cluster_id % CLUSTER_COLORS.length] }}>
                          Group {pt.cluster_id + 1}: {pt.cluster_name}
                        </p>
                        <p className="text-[11px] text-slate-500">Customer Type: {pt.rfm_segment}</p>
                        <div className="mt-2 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2 text-[11px] tabular-nums">
                          <div>
                            <span className="block text-slate-400">Last Order</span>
                            <span className="font-semibold text-slate-800">{pt.recency}d ago</span>
                          </div>
                          <div>
                            <span className="block text-slate-400">Orders</span>
                            <span className="font-semibold text-slate-800">{pt.frequency}</span>
                          </div>
                          <div>
                            <span className="block text-slate-400">Spent</span>
                            <span className="font-semibold text-slate-800">{fmtCurrency(pt.monetary, true)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                {seriesByCluster.map(({ profile, points }) => (
                  <Scatter
                    key={profile.cluster_id}
                    name={profile.name}
                    data={points}
                    fill={profile.color}
                    fillOpacity={0.72}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Optimal K Evaluation */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card xl:col-span-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Best Number of Groups</h3>
              <p className="text-xs text-slate-500">
                {metricView === 'silhouette' ? 'Higher bar/point = clearer groups' : 'Pick the point where the line flattens'}
              </p>
            </div>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium">
              <button
                onClick={() => setMetricView('silhouette')}
                className={`rounded-md px-2 py-1 transition ${
                  metricView === 'silhouette' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                Clarity
              </button>
              <button
                onClick={() => setMetricView('inertia')}
                className={`rounded-md px-2 py-1 transition ${
                  metricView === 'inertia' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                Balance
              </button>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.evaluation} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis dataKey="k" tickFormatter={(v) => `${v}`} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  labelFormatter={(k) => `${k} groups`}
                  formatter={(v: number) => [
                    metricView === 'silhouette' ? v.toFixed(2) : fmtNumber(Math.round(v)),
                    metricView === 'silhouette' ? 'Clarity Score' : 'Spread Score',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <ReferenceLine x={data.selected_k} stroke="#4F46E5" strokeDasharray="4 4" />
                <Line
                  type="monotone"
                  dataKey={metricView}
                  stroke={metricView === 'silhouette' ? '#059669' : '#4F46E5'}
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#FFFFFF', strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            Suggested: <strong className="text-slate-900">{data.recommended_k} groups</strong> (clearest separation).
            Showing: <strong className="text-indigo-700">{data.selected_k} groups</strong>.
          </div>
        </div>
      </div>

      {/* Radar Comparison + Share Bar Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
          <h3 className="text-sm font-semibold text-slate-900">How Each Group Compares</h3>
          <p className="mb-3 text-xs text-slate-500">Score out of 100 — further from the center means stronger</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} outerRadius="72%">
                <PolarGrid stroke="#E2E8F0" />
                <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11, fill: '#475569' }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 9, fill: '#94A3B8' }} />
                {data.profiles.slice(0, 6).map((p) => (
                  <Radar
                    key={p.cluster_id}
                    name={p.name}
                    dataKey={`c${p.cluster_id}`}
                    stroke={p.color}
                    fill={p.color}
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                ))}
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card">
          <h3 className="text-sm font-semibold text-slate-900">Share of Customers vs. Share of Sales</h3>
          <p className="mb-3 text-xs text-slate-500">See which small groups bring in the biggest share of money</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.profiles} margin={{ top: 10, right: 12, left: -10, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis unit="%" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(v: number, name: string) => [
                    `${v}%`,
                    name === 'customer_share' ? 'Customers %' : 'Sales %',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 12 }} />
                <Bar dataKey="customer_share" name="Customers %" fill="#94A3B8" radius={[5, 5, 0, 0]} maxBarSize={28} />
                <Bar dataKey="revenue_share" name="Sales %" fill="#4F46E5" radius={[5, 5, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Cluster Profile Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.profiles.map((p) => (
          <div
            key={p.cluster_id}
            className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 shadow-card transition hover:border-slate-300"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Group {p.cluster_id + 1}
                    </p>
                    <h4 className="text-sm font-semibold text-slate-900">{p.name}</h4>
                  </div>
                </div>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums">
                  {p.revenue_share}% of sales
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">{p.description}</p>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs tabular-nums">
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Customers</span>
                  <span className="font-semibold text-slate-900">
                    {fmtNumber(p.customer_count)} ({p.customer_share}%)
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Total Sales</span>
                  <span className="font-semibold text-slate-900">{fmtCurrency(p.total_revenue, true)}</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Last Order (avg)</span>
                  <span className="font-semibold text-slate-900">{p.avg_recency} days ago</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Orders (avg)</span>
                  <span className="font-semibold text-slate-900">{p.avg_frequency} orders</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Total Spend (avg)</span>
                  <span className="font-semibold text-slate-900">{fmtCurrency(p.avg_monetary)}</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">Avg Bill Size</span>
                  <span className="font-semibold text-slate-900">{fmtCurrency(p.avg_aov)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-[11px] text-slate-500">
                Mostly: <strong className="text-slate-700">{p.dominant_segment}</strong>
              </span>
              <button
                onClick={() => onFilterCustomersByCluster(p.cluster_id)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-50"
              >
                See Customers
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
