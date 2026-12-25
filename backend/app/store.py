from __future__ import annotations

import os
import tempfile
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd

from .analytics import (
    compute_overview_payload,
    compute_rfm_payload,
    compute_rfm_table,
    run_kmeans_clustering,
)
from .data_loader import read_dataframe, standardize_transactions
from .schemas import AnalysisOptions, ColumnMapping, DatasetSummary

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
SAMPLE_DIR = ROOT_DIR / "sample_data"
UPLOAD_DIR = (
    Path(tempfile.gettempdir()) / "customer-behaviour-analysis" / "uploads"
    if os.environ.get("VERCEL") == "1"
    else ROOT_DIR / "backend" / "uploads"
)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@dataclass
class PendingUpload:
    upload_id: str
    filename: str
    file_path: Path
    file_size_bytes: int
    df: pd.DataFrame
    created_at: str


@dataclass
class DatasetRecord:
    dataset_id: str
    name: str
    filename: str
    is_sample: bool
    raw_row_count: int
    columns: List[str]
    mapping: ColumnMapping
    options: AnalysisOptions
    created_at: str
    warnings: List[str]
    transactions: pd.DataFrame
    rfm_df: pd.DataFrame
    snapshot_date: pd.Timestamp
    overview: Dict[str, Any]
    rfm_payload: Dict[str, Any]
    clustering: Dict[str, Any]
    summary: DatasetSummary = field(init=False)

    def __post_init__(self) -> None:
        self.summary = DatasetSummary(
            dataset_id=self.dataset_id,
            name=self.name,
            filename=self.filename,
            is_sample=self.is_sample,
            row_count=self.raw_row_count,
            valid_row_count=int(len(self.transactions)),
            customer_count=int(self.rfm_df["customer_id"].nunique()),
            order_count=int(self.transactions["order_id"].nunique()),
            total_revenue=round(float(self.transactions["amount"].sum()), 2),
            date_min=self.transactions["transaction_date"].min().strftime("%Y-%m-%d"),
            date_max=self.transactions["transaction_date"].max().strftime("%Y-%m-%d"),
            columns=self.columns,
            mapping=self.mapping.model_dump(),
            options=self.options,
            created_at=self.created_at,
            warnings=self.warnings,
        )


class DatasetStore:
    def __init__(self) -> None:
        self.pending_uploads: Dict[str, PendingUpload] = {}
        self.datasets: Dict[str, DatasetRecord] = {}
        self.active_dataset_id: Optional[str] = None

    def register_upload(self, filename: str, file_path: Path, size_bytes: int) -> PendingUpload:
        df = read_dataframe(file_path)
        upload_id = uuid.uuid4().hex[:12]
        pending = PendingUpload(
            upload_id=upload_id,
            filename=filename,
            file_path=file_path,
            file_size_bytes=size_bytes,
            df=df,
            created_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        )
        self.pending_uploads[upload_id] = pending
        return pending

    def build_dataset(
        self,
        raw_df: pd.DataFrame,
        name: str,
        filename: str,
        mapping: ColumnMapping,
        options: AnalysisOptions,
        is_sample: bool = False,
        dataset_id: Optional[str] = None,
    ) -> DatasetRecord:
        tx, warnings = standardize_transactions(raw_df, mapping, options)
        rfm_df, snapshot_date = compute_rfm_table(tx)
        rfm_clustered, clustering_payload = run_kmeans_clustering(
            rfm_df,
            n_clusters=options.n_clusters,
            clip_outliers=options.clip_outliers,
            use_aov=options.use_aov,
        )
        options_resolved = options.model_copy(update={"n_clusters": clustering_payload["selected_k"]})
        overview_payload = compute_overview_payload(tx, rfm_clustered)
        rfm_payload = compute_rfm_payload(rfm_clustered, snapshot_date)

        ds_id = dataset_id or uuid.uuid4().hex[:10]
        record = DatasetRecord(
            dataset_id=ds_id,
            name=name,
            filename=filename,
            is_sample=is_sample,
            raw_row_count=int(len(raw_df)),
            columns=[str(c) for c in raw_df.columns],
            mapping=mapping,
            options=options_resolved,
            created_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            warnings=warnings,
            transactions=tx,
            rfm_df=rfm_clustered,
            snapshot_date=snapshot_date,
            overview=overview_payload,
            rfm_payload=rfm_payload,
            clustering=clustering_payload,
        )
        self.datasets[ds_id] = record
        self.active_dataset_id = ds_id
        return record

    def recompute_clustering(
        self,
        dataset_id: str,
        n_clusters: Optional[int],
        clip_outliers: bool,
        use_aov: bool,
    ) -> DatasetRecord:
        rec = self.get_dataset(dataset_id)
        rfm_clustered, clustering_payload = run_kmeans_clustering(
            rec.rfm_df.drop(columns=["cluster_id", "cluster_name", "pca_x", "pca_y"], errors="ignore"),
            n_clusters=n_clusters,
            clip_outliers=clip_outliers,
            use_aov=use_aov,
        )
        rec.rfm_df = rfm_clustered
        rec.clustering = clustering_payload
        rec.options = rec.options.model_copy(
            update={
                "n_clusters": clustering_payload["selected_k"],
                "clip_outliers": clip_outliers,
                "use_aov": use_aov,
            }
        )
        rec.summary.options = rec.options
        return rec

    def get_dataset(self, dataset_id: str) -> DatasetRecord:
        if dataset_id not in self.datasets:
            raise KeyError(f"Dataset '{dataset_id}' not found.")
        return self.datasets[dataset_id]

    def load_sample_datasets(self) -> None:
        ecom_path = SAMPLE_DIR / "ecommerce_transactions.csv"
        if ecom_path.exists() and "sample-ecommerce" not in self.datasets:
            df = read_dataframe(ecom_path)
            mapping = ColumnMapping(
                customer_id="customer_id",
                transaction_date="transaction_date",
                amount="amount",
                quantity="quantity",
                unit_price="unit_price",
                order_id="order_id",
                category="category",
                channel="channel",
                region="state",
            )
            self.build_dataset(
                raw_df=df,
                name="India Omnichannel Retail (Sample)",
                filename=ecom_path.name,
                mapping=mapping,
                options=AnalysisOptions(exclude_returns=True, n_clusters=None, clip_outliers=True, use_aov=False),
                is_sample=True,
                dataset_id="sample-ecommerce",
            )


store = DatasetStore()
