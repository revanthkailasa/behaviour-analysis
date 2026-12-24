import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Database, Download, Loader2, Trash2, Upload } from 'lucide-react';
import { api } from './api';
import { ClusteringTab } from './components/ClusteringTab';
import { CustomersTab } from './components/CustomersTab';
import { OverviewTab } from './components/OverviewTab';
import { RfmTab } from './components/RfmTab';
import { Sidebar } from './components/Sidebar';
import { UploadModal } from './components/UploadModal';
import type {
  ClusteringPayload,
  DatasetSummary,
  OverviewPayload,
  RfmApiResponse,
  TabKey,
} from './types';
import { fmtCurrency, fmtNumber } from './utils';

const TAB_TITLES: Record<TabKey, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Your total sales, orders, repeat buyers, and top customer highlights at a glance.',
  },
  rfm: {
    title: 'Customer Groups',
    subtitle: 'Customers grouped by when they last bought, how often they order, and how much they spend (₹).',
  },
  clustering: {
    title: 'Smart Groups (Auto)',
    subtitle: 'Automatically groups customers with similar buying habits using their order history.',
  },
  customers: {
    title: 'All Customers',
    subtitle: 'Find any customer, see their past orders, and download your customer lists.',
  },
};

export default function App() {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [rfm, setRfm] = useState<RfmApiResponse | null>(null);
  const [clustering, setClustering] = useState<ClusteringPayload | null>(null);

  const [loading, setLoading] = useState(true);
  const [clusterLoading, setClusterLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const [presetSegment, setPresetSegment] = useState('');
  const [presetClusterId, setPresetClusterId] = useState<number | null>(null);

  const loadDatasetAnalytics = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const [ov, rfmRes, cl] = await Promise.all([
        api.getOverview(id),
        api.getRfm(id),
        api.getClustering(id),
      ]);
      setOverview(ov);
      setRfm(rfmRes);
      setClustering(cl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshDatasets = useCallback(
    async (selectId?: string) => {
      try {
        const res = await api.listDatasets();
        setDatasets(res.datasets);
        const targetId =
          selectId || res.active_dataset_id || res.datasets[0]?.dataset_id || null;
        setActiveDatasetId(targetId);
        if (targetId) {
          await loadDatasetAnalytics(targetId);
        } else {
          setOverview(null);
          setRfm(null);
          setClustering(null);
          setLoading(false);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? `Cannot reach analysis backend: ${err.message}`
            : 'Cannot reach analysis backend. Ensure FastAPI is running on port 8000.'
        );
        setLoading(false);
      }
    },
    [loadDatasetAnalytics]
  );

  useEffect(() => {
    refreshDatasets();
  }, [refreshDatasets]);

  const handleSelectDataset = async (id: string) => {
    if (id === activeDatasetId) return;
    setActiveDatasetId(id);
    setPresetSegment('');
    setPresetClusterId(null);
    await loadDatasetAnalytics(id);
  };

  const handleRequestDeleteDataset = (id: string) => {
    setConfirmRemoveId(id);
  };

  const handleConfirmDeleteDataset = async () => {
    if (!confirmRemoveId) return;
    setRemoving(true);
    setError(null);
    try {
      const res = await api.deleteDataset(confirmRemoveId);
      setPresetSegment('');
      setPresetClusterId(null);
      setConfirmRemoveId(null);
      await refreshDatasets(res.active_dataset_id || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove dataset.');
    } finally {
      setRemoving(false);
    }
  };

  const handleRestoreSample = async () => {
    setLoading(true);
    setError(null);
    try {
      const summary = await api.restoreSample();
      await refreshDatasets(summary.dataset_id);
      setActiveTab('overview');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sample dataset.');
      setLoading(false);
    }
  };

  const handleDatasetReady = async (summary: DatasetSummary) => {
    setPresetSegment('');
    setPresetClusterId(null);
    await refreshDatasets(summary.dataset_id);
    setActiveTab('overview');
  };

  const handleRerunClustering = async (params: {
    n_clusters: number | null;
    clip_outliers: boolean;
    use_aov: boolean;
  }) => {
    if (!activeDatasetId) return;
    setClusterLoading(true);
    try {
      const updated = await api.rerunClustering(activeDatasetId, params);
      setClustering(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rerun K-Means.');
    } finally {
      setClusterLoading(false);
    }
  };

  const activeSummary = datasets.find((d) => d.dataset_id === activeDatasetId) || null;
  const headerMeta = TAB_TITLES[activeTab];

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        datasets={datasets}
        activeDatasetId={activeDatasetId}
        onSelectDataset={handleSelectDataset}
        onDeleteDataset={handleRequestDeleteDataset}
        onOpenUpload={() => setUploadOpen(true)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-slate-900">{headerMeta.title}</h1>
            <p className="truncate text-xs text-slate-500">{headerMeta.subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {activeSummary && (
              <div className="hidden items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:flex">
                <span className="max-w-[180px] truncate font-semibold text-slate-800">
                  {activeSummary.name}
                </span>
                <span className="h-3.5 w-px bg-slate-200" />
                <span className="text-slate-500 tabular-nums">
                  {fmtNumber(activeSummary.customer_count)} customers
                </span>
                <span className="h-3.5 w-px bg-slate-200" />
                <span className="font-medium text-emerald-700 tabular-nums">
                  {fmtCurrency(activeSummary.total_revenue, true)}
                </span>
              </div>
            )}
            {activeDatasetId && (
              <button
                onClick={() => handleRequestDeleteDataset(activeDatasetId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                title="Remove current dataset"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Remove Dataset</span>
              </button>
            )}
            {activeDatasetId && (
              <a
                href={api.exportUrl(activeDatasetId)}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 md:inline-flex"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </a>
            )}
            <button
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Dataset
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-7xl">
            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="flex h-96 flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
                <p className="text-xs font-medium">Organizing your customers into groups...</p>
              </div>
            ) : !activeDatasetId || !overview || !rfm || !clustering ? (
              <div className="flex h-96 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
                <Upload className="h-10 w-10 text-indigo-500" />
                <h2 className="mt-3 text-base font-semibold text-slate-900">No dataset loaded yet</h2>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Upload a CSV or Excel sales file to see customer groups, trends, and top buyers — or reload the built-in India sample dataset.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    onClick={() => setUploadOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Upload Dataset
                  </button>
                  <button
                    onClick={handleRestoreSample}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Database className="h-3.5 w-3.5" />
                    Load India Sample Data
                  </button>
                </div>
              </div>
            ) : (
              <>
                {activeTab === 'overview' && (
                  <OverviewTab data={overview} onJumpToTab={(t) => setActiveTab(t)} />
                )}
                {activeTab === 'rfm' && (
                  <RfmTab
                    data={rfm}
                    onFilterCustomersBySegment={(seg) => {
                      setPresetSegment(seg);
                      setPresetClusterId(null);
                      setActiveTab('customers');
                    }}
                  />
                )}
                {activeTab === 'clustering' && (
                  <ClusteringTab
                    data={clustering}
                    loading={clusterLoading}
                    onRerun={handleRerunClustering}
                    onFilterCustomersByCluster={(cid) => {
                      setPresetSegment('');
                      setPresetClusterId(cid);
                      setActiveTab('customers');
                    }}
                  />
                )}
                {activeTab === 'customers' && (
                  <CustomersTab
                    datasetId={activeDatasetId}
                    segments={rfm.segments}
                    clusters={clustering.profiles}
                    initialSegment={presetSegment}
                    initialClusterId={presetClusterId}
                    onClearPresetFilters={() => {
                      setPresetSegment('');
                      setPresetClusterId(null);
                    }}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onDatasetReady={handleDatasetReady}
      />

      {confirmRemoveId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <Trash2 className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-slate-900">Remove Dataset?</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              This will remove{' '}
              <span className="font-semibold text-slate-800">
                {datasets.find((d) => d.dataset_id === confirmRemoveId)?.name || 'this dataset'}
              </span>{' '}
              from the dashboard. You can upload it again anytime (or reload the sample data).
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                disabled={removing}
                onClick={() => setConfirmRemoveId(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                disabled={removing}
                onClick={handleConfirmDeleteDataset}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
              >
                {removing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {removing ? 'Removing...' : 'Remove Dataset'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
