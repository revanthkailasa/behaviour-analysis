import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { ClusterProfile, CustomerDetail, CustomerRow, RfmSegmentRow } from '../types';
import { CLUSTER_COLORS, SEGMENT_BADGE_STYLES, fmtCurrency, fmtNumber } from '../utils';

interface CustomersTabProps {
  datasetId: string;
  segments: RfmSegmentRow[];
  clusters: ClusterProfile[];
  initialSegment?: string;
  initialClusterId?: number | null;
  onClearPresetFilters: () => void;
}

export function CustomersTab({
  datasetId,
  segments,
  clusters,
  initialSegment = '',
  initialClusterId = null,
  onClearPresetFilters,
}: CustomersTabProps) {
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState(initialSegment);
  const [clusterFilter, setClusterFilter] = useState<string>(
    initialClusterId !== null && initialClusterId !== undefined ? String(initialClusterId) : ''
  );
  const [sortBy, setSortBy] = useState('monetary');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    setSegmentFilter(initialSegment);
    setClusterFilter(
      initialClusterId !== null && initialClusterId !== undefined ? String(initialClusterId) : ''
    );
    setSelectedCustomerId(null);
    setPage(1);
  }, [datasetId, initialSegment, initialClusterId]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .listCustomers(datasetId, {
          search,
          segment: segmentFilter,
          cluster_id: clusterFilter === '' ? null : Number(clusterFilter),
          sort_by: sortBy,
          sort_dir: sortDir,
          page,
          page_size: 20,
        })
        .then((res) => {
          if (cancelled) return;
          setRows(res.items);
          setTotal(res.total);
          setTotalPages(res.total_pages);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [datasetId, search, segmentFilter, clusterFilter, sortBy, sortDir, page]);

  useEffect(() => {
    if (!selectedCustomerId) {
      setDetail(null);
      return;
    }
    setDetailLoading(true);
    api
      .getCustomerDetail(datasetId, selectedCustomerId)
      .then((d) => setDetail(d))
      .catch(() => setDetail(null))
      .finally(() => setDetailLoading(false));
  }, [datasetId, selectedCustomerId]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'recency' || col === 'customer_id' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const SortIcon = ({ col }: { col: string }) => {
    if (sortBy !== col) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="inline h-3 w-3 text-indigo-600" />
    ) : (
      <ArrowDown className="inline h-3 w-3 text-indigo-600" />
    );
  };

  const hasActiveFilter = Boolean(search || segmentFilter || clusterFilter !== '');
  const exportHref = api.exportUrl(
    datasetId,
    segmentFilter || undefined,
    clusterFilter === '' ? null : Number(clusterFilter)
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 shadow-card">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, segment, category..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <select
            value={segmentFilter}
            onChange={(e) => {
              setSegmentFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Customer Groups</option>
            {segments.map((s) => (
              <option key={s.segment} value={s.segment}>
                {s.segment} ({s.customer_count})
              </option>
            ))}
          </select>

          <select
            value={clusterFilter}
            onChange={(e) => {
              setClusterFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Smart Groups</option>
            {clusters.map((c) => (
              <option key={c.cluster_id} value={String(c.cluster_id)}>
                G{c.cluster_id + 1}: {c.name} ({c.customer_count})
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <button
              onClick={() => {
                setSearch('');
                setSegmentFilter('');
                setClusterFilter('');
                setPage(1);
                onClearPresetFilters();
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        <a
          href={exportHref}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          Download CSV ({fmtNumber(total)})
        </a>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="cursor-pointer px-4 py-3 hover:text-slate-800" onClick={() => toggleSort('customer_id')}>
                  Customer <SortIcon col="customer_id" />
                </th>
                <th className="cursor-pointer px-3 py-3 text-right hover:text-slate-800" onClick={() => toggleSort('recency')}>
                  Last Order <SortIcon col="recency" />
                </th>
                <th className="cursor-pointer px-3 py-3 text-right hover:text-slate-800" onClick={() => toggleSort('frequency')}>
                  Orders <SortIcon col="frequency" />
                </th>
                <th className="cursor-pointer px-3 py-3 text-right hover:text-slate-800" onClick={() => toggleSort('monetary')}>
                  Total Spend <SortIcon col="monetary" />
                </th>
                <th className="cursor-pointer px-3 py-3 text-right hover:text-slate-800" onClick={() => toggleSort('aov')}>
                  Avg Bill <SortIcon col="aov" />
                </th>
                <th className="cursor-pointer px-3 py-3 text-center hover:text-slate-800" onClick={() => toggleSort('rfm_sum')}>
                  Score <SortIcon col="rfm_sum" />
                </th>
                <th className="px-3 py-3">Group</th>
                <th className="cursor-pointer px-3 py-3 hover:text-slate-800" onClick={() => toggleSort('cluster_id')}>
                  Smart Group <SortIcon col="cluster_id" />
                </th>
                <th className="px-3 py-3">Fav Category</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-indigo-500" />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center text-xs text-slate-500">
                    No customers match the current filters.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.customer_id}
                    onClick={() => setSelectedCustomerId(row.customer_id)}
                    className="cursor-pointer transition hover:bg-indigo-50/40"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] font-semibold text-indigo-700">
                      {row.customer_id}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {row.recency}d
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700">
                      {row.frequency}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                      {fmtCurrency(row.monetary)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-600">
                      {fmtCurrency(row.aov)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-center font-mono text-[11px] text-slate-600">
                      {row.rfm_score}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
                          SEGMENT_BADGE_STYLES[row.rfm_segment] || 'bg-slate-100 text-slate-700 ring-slate-200'
                        }`}
                      >
                        {row.rfm_segment}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: CLUSTER_COLORS[row.cluster_id % CLUSTER_COLORS.length] }}
                        />
                        {row.cluster_name}
                      </span>
                    </td>
                    <td className="max-w-[140px] truncate whitespace-nowrap px-3 py-2.5 text-slate-500">
                      {row.primary_category}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-4 py-3 text-xs text-slate-600">
          <span className="tabular-nums">
            Showing page <strong>{page}</strong> of <strong>{totalPages}</strong> ({fmtNumber(total)} customers)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Customer Detail Drawer */}
      {selectedCustomerId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Customer Profile
                </p>
                <h3 className="font-mono text-base font-semibold text-slate-900">{selectedCustomerId}</h3>
              </div>
              <button
                onClick={() => setSelectedCustomerId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {detailLoading || !detail ? (
                <div className="flex h-40 items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${
                        SEGMENT_BADGE_STYLES[detail.rfm_segment] || 'bg-slate-100 text-slate-700 ring-slate-200'
                      }`}
                    >
                      {detail.rfm_segment} · Score {detail.rfm_score}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: CLUSTER_COLORS[detail.cluster_id % CLUSTER_COLORS.length] }}
                      />
                      Group {detail.cluster_id + 1}: {detail.cluster_name}
                    </span>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-400">Total Spend</span>
                      <p className="text-base font-semibold text-slate-900">{fmtCurrency(detail.monetary)}</p>
                    </div>
                    <div>
                      <span className="text-slate-400">Avg Bill Size</span>
                      <p className="text-base font-semibold text-slate-900">{fmtCurrency(detail.aov)}</p>
                    </div>
                    <div>
                      <span className="text-slate-400">Total Orders</span>
                      <p className="font-semibold text-slate-800">{detail.frequency}</p>
                    </div>
                    <div>
                      <span className="text-slate-400">Last Order</span>
                      <p className="font-semibold text-slate-800">{detail.recency} days ago</p>
                    </div>
                    <div>
                      <span className="text-slate-400">First Order</span>
                      <p className="font-medium text-slate-700">{detail.first_purchase}</p>
                    </div>
                    <div>
                      <span className="text-slate-400">Latest Order</span>
                      <p className="font-medium text-slate-700">{detail.last_purchase}</p>
                    </div>
                  </div>

                  {/* Standing bars */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      How They Compare to Others
                    </h4>
                    {(
                      [
                        { label: 'How Recent', val: detail.percentiles.recency, color: '#4F46E5' },
                        { label: 'How Often They Buy', val: detail.percentiles.frequency, color: '#059669' },
                        { label: 'How Much They Spend', val: detail.percentiles.monetary, color: '#D97706' },
                      ] as const
                    ).map((item) => (
                      <div key={item.label}>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-slate-600">{item.label}</span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            Better than {item.val.toFixed(0)}%
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.max(3, item.val)}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Recent transactions */}
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Recent Orders ({detail.total_transactions} total)
                    </h4>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {detail.recent_transactions.map((tx, idx) => (
                        <div key={`${tx.order_id}-${idx}`} className="flex items-center justify-between px-3 py-2 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-800">{tx.category}</p>
                            <p className="text-[11px] text-slate-400">
                              {tx.date} · {tx.channel} · {tx.order_id}
                            </p>
                          </div>
                          <span className="ml-3 shrink-0 font-semibold tabular-nums text-slate-900">
                            {fmtCurrency(tx.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
