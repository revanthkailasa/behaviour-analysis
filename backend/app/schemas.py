from __future__ import annotations

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ColumnMapping(BaseModel):
    customer_id: str
    transaction_date: str
    amount: Optional[str] = None
    quantity: Optional[str] = None
    unit_price: Optional[str] = None
    order_id: Optional[str] = None
    category: Optional[str] = None
    channel: Optional[str] = None
    region: Optional[str] = None


class AnalysisOptions(BaseModel):
    exclude_returns: bool = True
    n_clusters: Optional[int] = Field(default=None, ge=2, le=8)
    clip_outliers: bool = True
    use_aov: bool = False


class ConfigureDatasetRequest(BaseModel):
    mapping: ColumnMapping
    options: AnalysisOptions = Field(default_factory=AnalysisOptions)


class ClusterUpdateRequest(BaseModel):
    n_clusters: Optional[int] = Field(default=None, ge=2, le=8)
    clip_outliers: bool = True
    use_aov: bool = False


class DatasetSummary(BaseModel):
    dataset_id: str
    name: str
    filename: str
    is_sample: bool = False
    row_count: int
    valid_row_count: int
    customer_count: int
    order_count: int
    total_revenue: float
    date_min: Optional[str] = None
    date_max: Optional[str] = None
    columns: List[str]
    mapping: Dict[str, Optional[str]]
    options: AnalysisOptions
    created_at: str
    warnings: List[str] = Field(default_factory=list)


class InspectUploadResponse(BaseModel):
    upload_id: str
    filename: str
    row_count: int
    columns: List[str]
    dtypes: Dict[str, str]
    missing_counts: Dict[str, int]
    sample_rows: List[Dict[str, Any]]
    detected_mapping: Dict[str, Optional[str]]
    duplicate_rows: int
    file_size_bytes: int
