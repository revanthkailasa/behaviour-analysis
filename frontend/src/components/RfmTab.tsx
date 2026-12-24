import { ArrowRight, Calendar } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RfmApiResponse } from '../types';
import { SEGMENT_BADGE_STYLES, fmtCurrency, fmtNumber } from '../utils';

interface RfmTabProps {
  data: RfmApiResponse;
  onFilterCustomersBySegment: (segment: string) => void;
}

export function RfmTab({ data, onFilterCustomersBySegment }: RfmTabProps) {
  const { segments, matrix, distributions, snapshot_date } = data;
  const maxCellCount = Math.max(1, ...matrix.map((m) => m.count));

  const getCell = (r: number, f: number) => matrix.find((m) => m.r === r && m.f === f);

  return (
    <div className="space-y-6">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-card">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">How Customers Are Scored (1 to 5)</h3>
          <p className="text-xs text-slate-500">
            5 is best, 1 is lowest — based on how recently they bought, how many orders they placed, and how much they spent (₹).
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
          <Calendar className="h-3.5 w-3.5 text-slate-500" />
          Data up to: {snapshot_date}
        </span>
      </div>

      {/* Segment Revenue Chart + R x F Heatmap */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card xl:col-span-7">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Sales by Customer Group</h3>
            <p className="text-xs text-slate-500">Click any bar to see the customers inside that group</p>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={segments}
                layout="vertical"
                margin={{ top: 4, right: 24, left: 10, bottom: 4 }}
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
                  dataKey="segment"
                  width={130}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: number, _name, item) => [
                    `${fmtCurrency(value)} (${item?.payload?.revenue_share ?? 0}% share · ${fmtNumber(
                      item?.payload?.customer_count ?? 0
                    )} customers)`,
                    'Revenue',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="total_revenue"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={24}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    if (entry?.segment) onFilterCustomersBySegment(entry.segment);
                  }}
                >
                  {segments.map((seg) => (
                    <Cell key={seg.segment} fill={seg.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5x5 Heatmap */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-card xl:col-span-5">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Last Order vs. Total Orders Grid</h3>
            <p className="text-xs text-slate-500">Number of customers in each score box (darker = more people)</p>
          </div>
          <div className="flex flex-col">
            <div className="grid grid-cols-6 gap-1.5 text-center">
              <div className="flex items-end justify-end pb-1 pr-1 text-[10px] font-semibold uppercase text-slate-400">
                R \ F
              </div>
              {[1, 2, 3, 4, 5].map((f) => (
                <div key={f} className="pb-1 text-[11px] font-semibold text-slate-600">
                  F{f}
                </div>
              ))}
              {[5, 4, 3, 2, 1].map((r) => (
                <>
                  <div
                    key={`label-${r}`}
                    className="flex items-center justify-end pr-1.5 text-[11px] font-semibold text-slate-600"
                  >
                    R{r}
                  </div>
                  {[1, 2, 3, 4, 5].map((f) => {
                    const cell = getCell(r, f);
                    const count = cell?.count ?? 0;
                    const intensity = count / maxCellCount;
                    const bg =
                      count === 0
                        ? 'rgba(241, 245, 249, 0.8)'
                        : `rgba(79, 70, 229, ${Math.min(0.92, 0.12 + intensity * 0.8)})`;
                    const textLight = intensity > 0.48;
                    return (
                      <button
                        key={`${r}-${f}`}
                        title={`R${r} × F${f} (${cell?.segment || ''}): ${count} customers, ${fmtCurrency(
                          cell?.revenue || 0
                        )} total`}
                        onClick={() => cell?.segment && onFilterCustomersBySegment(cell.segment)}
                        style={{ backgroundColor: bg }}
                        className={`flex h-12 flex-col items-center justify-center rounded-lg border border-white/60 transition hover:scale-[1.03] hover:ring-2 hover:ring-indigo-400 ${
                          textLight ? 'text-white' : 'text-slate-800'
                        }`}
                      >
                        <span className="text-xs font-semibold tabular-nums">{count}</span>
                        <span className={`text-[9px] tabular-nums ${textLight ? 'text-indigo-100' : 'text-slate-500'}`}>
                          {fmtCurrency(cell?.avg_monetary || 0, true)}
                        </span>
                      </button>
                    );
                  })}
                </>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
              <span>Low score = Old & few orders</span>
              <span>High score = Recent & frequent</span>
            </div>
          </div>
        </div>
      </div>

      {/* Distribution Histograms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {(
          [
            { key: 'recency', title: 'Days Since Last Order', subtitle: 'Lower days = bought more recently', color: '#4F46E5' },
            { key: 'frequency', title: 'Number of Orders', subtitle: 'How many times customers ordered', color: '#059669' },
            { key: 'monetary', title: 'Total Spend (₹)', subtitle: 'How much each customer spent', color: '#D97706' },
          ] as const
        ).map(({ key, title, subtitle, color }) => (
          <div key={key} className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-card">
            <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
            <p className="mb-3 text-xs text-slate-500">{subtitle}</p>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distributions[key]} margin={{ top: 4, right: 4, left: -18, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 9, fill: '#64748B' }}
                    interval={2}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value: number) => [fmtNumber(value), 'Customers']}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8F0',
                      borderRadius: 8,
                      fontSize: 11,
                    }}
                  />
                  <Bar dataKey="count" fill={color} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>

      {/* Customer Group Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-card">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-900">Customer Groups & What To Do</h3>
          <p className="text-xs text-slate-500">Average buying habits and simple next steps for each group</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3">Group</th>
                <th className="px-4 py-3 text-right">Customers</th>
                <th className="px-4 py-3 text-right">Total Sales</th>
                <th className="px-4 py-3 text-right">Avg Days Ago</th>
                <th className="px-4 py-3 text-right">Avg Orders</th>
                <th className="px-4 py-3 text-right">Avg Spend</th>
                <th className="px-4 py-3">Suggested Action</th>
                <th className="px-4 py-3 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {segments.map((seg) => (
                <tr key={seg.segment} className="transition hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                        SEGMENT_BADGE_STYLES[seg.segment] || 'bg-slate-100 text-slate-700 ring-slate-200'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: seg.color }}
                      />
                      {seg.segment}
                    </span>
                    <p className="mt-1 max-w-[200px] text-[11px] text-slate-400">{seg.description}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700">
                    <span className="font-semibold text-slate-900">{fmtNumber(seg.customer_count)}</span>{' '}
                    <span className="text-slate-400">({seg.customer_share}%)</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-700">
                    <span className="font-semibold text-slate-900">{fmtCurrency(seg.total_revenue, true)}</span>{' '}
                    <span className="text-slate-400">({seg.revenue_share}%)</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">
                    {seg.avg_recency}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-600">
                    {seg.avg_frequency}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-medium text-slate-800">
                    {fmtCurrency(seg.avg_monetary)}
                  </td>
                  <td className="max-w-xs px-4 py-3 text-slate-600">{seg.action}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      onClick={() => onFilterCustomersBySegment(seg.segment)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-indigo-600 transition hover:bg-indigo-50"
                    >
                      View
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
