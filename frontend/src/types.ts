export interface ColumnMapping {
  customer_id: string;
  transaction_date: string;
  amount?: string | null;
  quantity?: string | null;
  unit_price?: string | null;
  order_id?: string | null;
  category?: string | null;
  channel?: string | null;
  region?: string | null;
}

export interface AnalysisOptions {
  exclude_returns: boolean;
  n_clusters?: number | null;
  clip_outliers: boolean;
  use_aov: boolean;
}

export interface DatasetSummary {
  dataset_id: string;
  name: string;
  filename: string;
  is_sample: boolean;
  row_count: number;
  valid_row_count: number;
  customer_count: number;
  order_count: number;
  total_revenue: number;
  date_min?: string | null;
  date_max?: string | null;
  columns: string[];
  mapping: Record<string, string | null>;
  options: AnalysisOptions;
  created_at: string;
  warnings: string[];
}

export interface InspectUploadResponse {
  upload_id: string;
  filename: string;
  row_count: number;
  columns: string[];
  dtypes: Record<string, string>;
  missing_counts: Record<string, number>;
  sample_rows: Record<string, unknown>[];
  detected_mapping: Record<string, string | null>;
  duplicate_rows: number;
  file_size_bytes: number;
}

export interface OverviewPayload {
  summary: DatasetSummary;
  kpis: {
    total_revenue: number;
    order_count: number;
    customer_count: number;
    aov: number;
    repeat_rate: number;
    repeat_customers: number;
    avg_ltv: number;
    date_min: string;
    date_max: string;
  };
  monthly_trend: Array<{
    month: string;
    revenue: number;
    orders: number;
    customers: number;
  }>;
  categories: Array<{
    name: string;
    revenue: number;
    share: number;
    orders: number;
    customers: number;
  }>;
  channels: Array<{
    name: string;
    revenue: number;
    share: number;
    orders: number;
    customers: number;
  }>;
  regions: Array<{
    name: string;
    revenue: number;
    share: number;
    orders: number;
    customers: number;
  }>;
  weekday_pattern: Array<{
    day: string;
    full_day: string;
    revenue: number;
    orders: number;
  }>;
  insights: Array<{
    title: string;
    value: string;
    detail: string;
    tone: string;
  }>;
}

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface RfmSegmentRow {
  segment: string;
  color: string;
  description: string;
  action: string;
  customer_count: number;
  customer_share: number;
  total_revenue: number;
  revenue_share: number;
  avg_recency: number;
  avg_frequency: number;
  avg_monetary: number;
  avg_r_score: number;
  avg_f_score: number;
  avg_m_score: number;
}

export interface RfmPayload {
  summary: DatasetSummary;
  snapshot_date: string;
  summary_stats?: unknown;
  segments: RfmSegmentRow[];
  matrix: Array<{
    r: number;
    f: number;
    count: number;
    revenue: number;
    avg_monetary: number;
    segment: string;
  }>;
  distributions: {
    recency: HistogramBin[];
    frequency: HistogramBin[];
    monetary: HistogramBin[];
  };
  summary_metrics?: unknown;
}

export interface RfmApiResponse {
  summary: DatasetSummary;
  snapshot_date: string;
  segments: RfmSegmentRow[];
  matrix: Array<{
    r: number;
    f: number;
    count: number;
    revenue: number;
    avg_monetary: number;
    segment: string;
  }>;
  distributions: {
    recency: HistogramBin[];
    frequency: HistogramBin[];
    monetary: HistogramBin[];
  };
}

export interface ClusterEvaluation {
  k: number;
  inertia: number;
  silhouette: number;
}

export interface ClusterProfile {
  cluster_id: number;
  name: string;
  description: string;
  color: string;
  customer_count: number;
  customer_share: number;
  total_revenue: number;
  revenue_share: number;
  avg_recency: number;
  avg_frequency: number;
  avg_monetary: number;
  avg_aov: number;
  median_monetary: number;
  dominant_segment: string;
  scores: {
    recency_health: number;
    frequency: number;
    monetary: number;
    aov: number;
  };
  z_scores: {
    recency: number;
    frequency: number;
    monetary: number;
  };
}

export interface ScatterPoint {
  customer_id: string;
  x: number;
  y: number;
  cluster_id: number;
  cluster_name: string;
  rfm_segment: string;
  recency: number;
  frequency: number;
  monetary: number;
  aov: number;
}

export interface ClusteringPayload {
  selected_k: number;
  recommended_k: number;
  silhouette_score: number;
  inertia: number;
  features: string[];
  clip_outliers: boolean;
  use_aov: boolean;
  pca_variance_explained: number[];
  total_points: number;
  plotted_points: number;
  evaluation: ClusterEvaluation[];
  profiles: ClusterProfile[];
  scatter_points: ScatterPoint[];
}

export interface CustomerRow {
  customer_id: string;
  recency: number;
  frequency: number;
  monetary: number;
  aov: number;
  r_score: number;
  f_score: number;
  m_score: number;
  rfm_score: string;
  rfm_sum: number;
  rfm_segment: string;
  cluster_id: number;
  cluster_name: string;
  primary_category: string;
  primary_channel: string;
  primary_region: string;
  last_purchase: string;
  first_purchase: string;
}

export interface CustomersPageResponse {
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  items: CustomerRow[];
}

export interface CustomerDetail extends CustomerRow {
  tenure_days: number;
  total_items: number;
  percentiles: {
    recency: number;
    frequency: number;
    monetary: number;
  };
  total_transactions: number;
  recent_transactions: Array<{
    order_id: string;
    date: string;
    category: string;
    channel: string;
    region: string;
    quantity: number;
    amount: number;
  }>;
}

export type TabKey = 'overview' | 'rfm' | 'clustering' | 'customers';
