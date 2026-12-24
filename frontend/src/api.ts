import type {
  AnalysisOptions,
  ClusteringPayload,
  ColumnMapping,
  CustomerDetail,
  CustomersPageResponse,
  DatasetSummary,
  InspectUploadResponse,
  OverviewPayload,
  RfmApiResponse,
} from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) msg = String(body.detail);
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listDatasets: () =>
    request<{ active_dataset_id: string | null; datasets: DatasetSummary[] }>('/api/datasets'),

  listSampleFiles: () =>
    request<{ files: Array<{ filename: string; size_bytes: number }> }>('/api/sample-files'),

  inspectUpload: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<InspectUploadResponse>('/api/datasets/inspect', {
      method: 'POST',
      body: fd,
    });
  },

  inspectSampleFile: (filename: string) =>
    request<InspectUploadResponse>(`/api/datasets/inspect-sample/${encodeURIComponent(filename)}`, {
      method: 'POST',
    }),

  configureDataset: (
    uploadId: string,
    mapping: ColumnMapping,
    options: AnalysisOptions,
    name?: string
  ) => {
    const qs = name?.trim() ? `?name=${encodeURIComponent(name.trim())}` : '';
    return request<DatasetSummary>(`/api/datasets/${encodeURIComponent(uploadId)}/configure${qs}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mapping, options }),
    });
  },

  getOverview: (datasetId: string) =>
    request<OverviewPayload>(`/api/datasets/${encodeURIComponent(datasetId)}/overview`),

  getRfm: (datasetId: string) =>
    request<RfmApiResponse>(`/api/datasets/${encodeURIComponent(datasetId)}/rfm`),

  getClustering: (datasetId: string) =>
    request<ClusteringPayload>(`/api/datasets/${encodeURIComponent(datasetId)}/clustering`),

  rerunClustering: (
    datasetId: string,
    params: { n_clusters?: number | null; clip_outliers: boolean; use_aov: boolean }
  ) =>
    request<ClusteringPayload>(`/api/datasets/${encodeURIComponent(datasetId)}/clustering/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    }),

  listCustomers: (
    datasetId: string,
    params: {
      search?: string;
      segment?: string;
      cluster_id?: number | null;
      sort_by?: string;
      sort_dir?: string;
      page?: number;
      page_size?: number;
    }
  ) => {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.segment) q.set('segment', params.segment);
    if (params.cluster_id !== null && params.cluster_id !== undefined) {
      q.set('cluster_id', String(params.cluster_id));
    }
    if (params.sort_by) q.set('sort_by', params.sort_by);
    if (params.sort_dir) q.set('sort_dir', params.sort_dir);
    if (params.page) q.set('page', String(params.page));
    if (params.page_size) q.set('page_size', String(params.page_size));
    return request<CustomersPageResponse>(
      `/api/datasets/${encodeURIComponent(datasetId)}/customers?${q.toString()}`
    );
  },

  getCustomerDetail: (datasetId: string, customerId: string) =>
    request<CustomerDetail>(
      `/api/datasets/${encodeURIComponent(datasetId)}/customers/${encodeURIComponent(customerId)}`
    ),

  exportUrl: (datasetId: string, segment?: string, clusterId?: number | null) => {
    const q = new URLSearchParams();
    if (segment) q.set('segment', segment);
    if (clusterId !== null && clusterId !== undefined) q.set('cluster_id', String(clusterId));
    const qs = q.toString();
    return `/api/datasets/${encodeURIComponent(datasetId)}/export${qs ? `?${qs}` : ''}`;
  },

  deleteDataset: (datasetId: string) =>
    request<{ deleted: string; active_dataset_id: string | null }>(
      `/api/datasets/${encodeURIComponent(datasetId)}`,
      { method: 'DELETE' }
    ),

  restoreSample: () =>
    request<DatasetSummary>('/api/datasets/restore-sample', { method: 'POST' }),
};
