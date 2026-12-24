import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { ColumnMapping, DatasetSummary, InspectUploadResponse } from '../types';
import { fmtBytes, fmtNumber } from '../utils';

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onDatasetReady: (summary: DatasetSummary) => void;
}

const REQUIRED_FIELDS: Array<{ key: keyof ColumnMapping; label: string; hint: string }> = [
  { key: 'customer_id', label: 'Customer ID', hint: 'ID, email, or phone per buyer' },
  { key: 'transaction_date', label: 'Order / Bill Date', hint: 'Date of the purchase' },
];

const OPTIONAL_FIELDS: Array<{ key: keyof ColumnMapping; label: string; hint: string }> = [
  { key: 'order_id', label: 'Order / Bill Number', hint: 'Counts each bill once' },
  { key: 'category', label: 'Product Category', hint: 'Shows top categories' },
  { key: 'channel', label: 'Where Bought', hint: 'App, Website, UPI, Store' },
  { key: 'region', label: 'State / City / Pincode', hint: 'Shows top locations' },
];

export function UploadModal({ open, onClose, onDatasetReady }: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sampleFiles, setSampleFiles] = useState<Array<{ filename: string; size_bytes: number }>>([]);
  const [inspected, setInspected] = useState<InspectUploadResponse | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [mapping, setMapping] = useState<ColumnMapping>({
    customer_id: '',
    transaction_date: '',
    amount: '',
    quantity: '',
    unit_price: '',
    order_id: '',
    category: '',
    channel: '',
    region: '',
  });
  const [excludeReturns, setExcludeReturns] = useState(true);
  const [clipOutliers, setClipOutliers] = useState(true);
  const [autoK, setAutoK] = useState(true);
  const [customK, setCustomK] = useState(4);

  useEffect(() => {
    if (open) {
      setError(null);
      api
        .listSampleFiles()
        .then((res) => setSampleFiles(res.files))
        .catch(() => {});
    } else {
      setInspected(null);
      setError(null);
      setDatasetName('');
    }
  }, [open]);

  if (!open) return null;

  const applyInspected = (res: InspectUploadResponse) => {
    setInspected(res);
    setDatasetName(res.filename.replace(/\.(csv|xlsx|xls)$/i, '').replace(/[_-]+/g, ' '));
    setMapping({
      customer_id: res.detected_mapping.customer_id || '',
      transaction_date: res.detected_mapping.transaction_date || '',
      amount: res.detected_mapping.amount || '',
      quantity: res.detected_mapping.quantity || '',
      unit_price: res.detected_mapping.unit_price || '',
      order_id: res.detected_mapping.order_id || '',
      category: res.detected_mapping.category || '',
      channel: res.detected_mapping.channel || '',
      region: res.detected_mapping.region || '',
    });
  };

  const handleFile = async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.inspectUpload(file);
      applyInspected(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to inspect file.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = async (filename: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.inspectSampleFile(filename);
      applyInspected(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sample file.');
    } finally {
      setLoading(false);
    }
  };

  const hasValidAmount =
    Boolean(mapping.amount) || (Boolean(mapping.quantity) && Boolean(mapping.unit_price));
  const canRun =
    Boolean(inspected) && Boolean(mapping.customer_id) && Boolean(mapping.transaction_date) && hasValidAmount;

  const handleRunAnalysis = async () => {
    if (!inspected || !canRun) return;
    setSubmitting(true);
    setError(null);
    try {
      const cleanMapping: ColumnMapping = {
        customer_id: mapping.customer_id,
        transaction_date: mapping.transaction_date,
        amount: mapping.amount || null,
        quantity: mapping.quantity || null,
        unit_price: mapping.unit_price || null,
        order_id: mapping.order_id || null,
        category: mapping.category || null,
        channel: mapping.channel || null,
        region: mapping.region || null,
      };
      const summary = await api.configureDataset(
        inspected.upload_id,
        cleanMapping,
        {
          exclude_returns: excludeReturns,
          clip_outliers: clipOutliers,
          n_clusters: autoK ? null : customK,
          use_aov: false,
        },
        datasetName
      );
      onDatasetReady(summary);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze dataset.');
    } finally {
      setSubmitting(false);
    }
  };

  const updateField = (key: keyof ColumnMapping, value: string) => {
    setMapping((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {inspected ? 'Match Your Columns & Start' : 'Upload Sales File'}
            </h2>
            <p className="text-xs text-slate-500">
              {inspected
                ? `${inspected.filename} · ${fmtNumber(inspected.row_count)} rows · ${fmtBytes(inspected.file_size_bytes)}`
                : 'Upload any CSV or Excel file (up to 50 MB). Columns are matched automatically.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!inspected ? (
            <div className="space-y-5">
              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFile(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${
                  dragging
                    ? 'border-indigo-500 bg-indigo-50/70'
                    : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                  }}
                />
                {loading ? (
                  <Loader2 className="h-9 w-9 animate-spin text-indigo-600" />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
                    <Upload className="h-6 w-6" />
                  </div>
                )}
                <p className="mt-3 text-sm font-medium text-slate-900">
                  {loading ? 'Inspecting dataset schema...' : 'Drop your CSV or Excel file here, or click to browse'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Requires Customer ID, Date, and either Amount or Quantity + Unit Price
                </p>
              </div>

              {/* Quick sample files */}
              {sampleFiles.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Or try a bundled sample CSV
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {sampleFiles.map((sf) => (
                      <button
                        key={sf.filename}
                        disabled={loading}
                        onClick={() => handleLoadSample(sf.filename)}
                        className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/30 disabled:opacity-60"
                      >
                        <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">{sf.filename}</p>
                          <p className="text-[11px] text-slate-500">
                            {sf.filename.includes('alt')
                              ? 'City sample file (Qty × Price in ₹)'
                              : 'India retail sample (State, Channel & ₹ Amount)'}{' '}
                            · {fmtBytes(sf.size_bytes)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Dataset name + quality bar */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Dataset Name</label>
                  <input
                    value={datasetName}
                    onChange={(e) => setDatasetName(e.target.value)}
                    placeholder="e.g., Diwali Retail Transactions"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div className="flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs">
                  <div>
                    <p className="text-slate-500">Rows</p>
                    <p className="font-semibold text-slate-900 tabular-nums">{fmtNumber(inspected.row_count)}</p>
                  </div>
                  <div className="h-7 w-px bg-slate-200" />
                  <div>
                    <p className="text-slate-500">Columns</p>
                    <p className="font-semibold text-slate-900 tabular-nums">{inspected.columns.length}</p>
                  </div>
                  <div className="h-7 w-px bg-slate-200" />
                  <div>
                    <p className="text-slate-500">Repeated Rows</p>
                    <p className="font-semibold text-slate-900 tabular-nums">
                      {fmtNumber(inspected.duplicate_rows)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Required mapping */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                  Must-Have Columns (Auto-Matched)
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {REQUIRED_FIELDS.map(({ key, label, hint }) => (
                    <div key={key}>
                      <label className="mb-1 flex items-center justify-between text-xs font-medium text-slate-700">
                        <span>
                          {label} <span className="text-rose-500">*</span>
                        </span>
                        <span className="text-[11px] font-normal text-slate-400">{hint}</span>
                      </label>
                      <select
                        value={(mapping[key] as string) || ''}
                        onChange={(e) => updateField(key, e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="">Select column...</option>
                        {inspected.columns.map((c) => (
                          <option key={c} value={c}>
                            {c} {inspected.missing_counts[c] > 0 ? `(${inspected.missing_counts[c]} null)` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Spend mapping */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="text-xs font-semibold text-indigo-900">
                    Spend / Revenue Source <span className="text-rose-500">*</span>
                  </p>
                  {hasValidAmount ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {mapping.amount ? 'Using Amount column' : 'Computing Quantity × Unit Price'}
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-amber-700">
                      Map Amount, or both Quantity and Unit Price
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {(
                    [
                      ['amount', 'Total Amount'],
                      ['quantity', 'Quantity'],
                      ['unit_price', 'Unit Price'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="mb-1 block text-xs font-medium text-slate-700">{label}</label>
                      <select
                        value={(mapping[key] as string) || ''}
                        onChange={(e) => updateField(key, e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="">None</option>
                        {inspected.columns.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Optional mapping */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Extra Columns (Optional — Adds More Charts)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {OPTIONAL_FIELDS.map(({ key, label }) => (
                    <div key={key}>
                      <label className="mb-1 block text-xs font-medium text-slate-700">{label}</label>
                      <select
                        value={(mapping[key] as string) || ''}
                        onChange={(e) => updateField(key, e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                      >
                        <option value="">None</option>
                        {inspected.columns.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Options */}
              <div className="flex flex-wrap items-center gap-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={excludeReturns}
                    onChange={(e) => setExcludeReturns(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Exclude returns & cancelled bills
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={clipOutliers}
                    onChange={(e) => setClipOutliers(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Ignore extreme spenders when grouping
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={autoK}
                    onChange={(e) => setAutoK(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Pick best number of groups automatically
                </label>
                {!autoK && (
                  <label className="flex items-center gap-2 text-slate-700">
                    Groups =
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={customK}
                      onChange={(e) => setCustomK(Math.max(2, Math.min(8, Number(e.target.value) || 4)))}
                      className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </label>
                )}
              </div>

              {/* Preview Table */}
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Data Preview (First {inspected.sample_rows.length} rows)
                </p>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-xs">
                    <thead className="bg-slate-50">
                      <tr>
                        {inspected.columns.map((c) => (
                          <th
                            key={c}
                            className="whitespace-nowrap px-3 py-2 text-left font-medium text-slate-600"
                          >
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {inspected.sample_rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          {inspected.columns.map((c) => (
                            <td key={c} className="max-w-[180px] truncate whitespace-nowrap px-3 py-1.5 text-slate-700">
                              {row[c] === null || row[c] === undefined ? (
                                <span className="italic text-slate-300">null</span>
                              ) : (
                                String(row[c])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-6 py-3.5">
          {inspected ? (
            <button
              onClick={() => setInspected(null)}
              className="rounded-lg px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70"
            >
              Choose Different File
            </button>
          ) : (
            <span className="text-xs text-slate-400">Files are processed locally on this machine.</span>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            {inspected && (
              <button
                disabled={!canRun || submitting}
                onClick={handleRunAnalysis}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {submitting ? 'Building groups...' : 'Show Insights'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
