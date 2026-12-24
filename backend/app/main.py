from __future__ import annotations

import io
import re
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from .data_loader import inspect_dataframe
from .schemas import (
    ClusterUpdateRequest,
    ConfigureDatasetRequest,
    InspectUploadResponse,
)
from .store import SAMPLE_DIR, UPLOAD_DIR, store

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB
ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}


@asynccontextmanager
async def lifespan(app: FastAPI):
    del app
    store.load_sample_datasets()
    yield


app = FastAPI(
    title="Customer Behaviour Analysis API",
    description="RFM Segmentation & K-Means Customer Clustering API supporting custom CSV/Excel datasets.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _safe_filename(name: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9._-]+", "_", Path(name).name)
    return clean or "dataset.csv"


def _human_dataset_name(filename: str) -> str:
    stem = Path(filename).stem
    stem = re.sub(r"[_-]+", " ", stem).strip()
    return stem.title() if stem else "Uploaded Dataset"


@app.get("/api/health")
def health():
    return {"status": "ok", "datasets_loaded": len(store.datasets)}


@app.get("/api/datasets")
def list_datasets():
    items = [rec.summary.model_dump() for rec in store.datasets.values()]
    # Keep sample dataset last or first consistently: most recent custom first, sample available
    items.sort(key=lambda x: (x["is_sample"], x["created_at"]), reverse=False)
    # Put active first logically via active_dataset_id
    return {
        "active_dataset_id": store.active_dataset_id,
        "datasets": items,
    }


@app.get("/api/sample-files")
def list_sample_files():
    files = []
    if SAMPLE_DIR.exists():
        for p in sorted(SAMPLE_DIR.glob("*.csv")):
            files.append({"filename": p.name, "size_bytes": p.stat().st_size})
    return {"files": files}


@app.post("/api/datasets/inspect", response_model=InspectUploadResponse)
async def inspect_upload(file: UploadFile = File(...)):
    filename = file.filename or "dataset.csv"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Please upload a .csv, .xlsx, or .xls file.",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds the 50 MB size limit.")

    safe_name = _safe_filename(filename)
    dest_path = UPLOAD_DIR / f"upload_{len(store.pending_uploads) + 1}_{safe_name}"
    dest_path.write_bytes(content)

    try:
        pending = store.register_upload(filename=filename, file_path=dest_path, size_bytes=len(content))
        info = inspect_dataframe(pending.df)
    except Exception as exc:
        if dest_path.exists():
            dest_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc))

    return InspectUploadResponse(
        upload_id=pending.upload_id,
        filename=filename,
        row_count=info["row_count"],
        columns=info["columns"],
        dtypes=info["dtypes"],
        missing_counts=info["missing_counts"],
        sample_rows=info["sample_rows"],
        detected_mapping=info["detected_mapping"],
        duplicate_rows=info["duplicate_rows"],
        file_size_bytes=len(content),
    )


@app.post("/api/datasets/inspect-sample/{filename}", response_model=InspectUploadResponse)
def inspect_sample_file(filename: str):
    safe = Path(filename).name
    target = SAMPLE_DIR / safe
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail=f"Sample file '{safe}' not found.")
    try:
        pending = store.register_upload(filename=safe, file_path=target, size_bytes=target.stat().st_size)
        info = inspect_dataframe(pending.df)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    return InspectUploadResponse(
        upload_id=pending.upload_id,
        filename=safe,
        row_count=info["row_count"],
        columns=info["columns"],
        dtypes=info["dtypes"],
        missing_counts=info["missing_counts"],
        sample_rows=info["sample_rows"],
        detected_mapping=info["detected_mapping"],
        duplicate_rows=info["duplicate_rows"],
        file_size_bytes=target.stat().st_size,
    )


@app.post("/api/datasets/{upload_id}/configure")
def configure_dataset(upload_id: str, payload: ConfigureDatasetRequest, name: Optional[str] = Query(default=None)):
    if upload_id not in store.pending_uploads:
        raise HTTPException(status_code=404, detail="Upload session expired or not found. Please upload the file again.")
    pending = store.pending_uploads[upload_id]
    dataset_name = (name or "").strip() or _human_dataset_name(pending.filename)
    try:
        record = store.build_dataset(
            raw_df=pending.df,
            name=dataset_name,
            filename=pending.filename,
            mapping=payload.mapping,
            options=payload.options,
            is_sample=False,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {exc}")

    # Free raw DataFrame from pending uploads once processed
    del store.pending_uploads[upload_id]
    return record.summary.model_dump()


@app.get("/api/datasets/{dataset_id}/summary")
def get_dataset_summary(dataset_id: str):
    try:
        return store.get_dataset(dataset_id).summary.model_dump()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/api/datasets/{dataset_id}/overview")
def get_overview(dataset_id: str):
    try:
        rec = store.get_dataset(dataset_id)
        return {"summary": rec.summary.model_dump(), **rec.overview}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/api/datasets/{dataset_id}/rfm")
def get_rfm(dataset_id: str):
    try:
        rec = store.get_dataset(dataset_id)
        return {"summary": rec.summary.model_dump(), **rec.rfm_payload}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/api/datasets/{dataset_id}/clustering")
def get_clustering(dataset_id: str):
    try:
        rec = store.get_dataset(dataset_id)
        return rec.clustering
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/datasets/{dataset_id}/clustering/run")
def rerun_clustering(dataset_id: str, payload: ClusterUpdateRequest):
    try:
        rec = store.recompute_clustering(
            dataset_id=dataset_id,
            n_clusters=payload.n_clusters,
            clip_outliers=payload.clip_outliers,
            use_aov=payload.use_aov,
        )
        return rec.clustering
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/datasets/{dataset_id}/customers")
def list_customers(
    dataset_id: str,
    search: str = Query(default=""),
    segment: str = Query(default=""),
    cluster_id: Optional[int] = Query(default=None),
    sort_by: str = Query(default="monetary"),
    sort_dir: str = Query(default="desc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=5, le=100),
):
    try:
        rec = store.get_dataset(dataset_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    df = rec.rfm_df
    if search.strip():
        q = search.strip().lower()
        mask = (
            df["customer_id"].astype(str).str.lower().str.contains(q, regex=False)
            | df["rfm_segment"].astype(str).str.lower().str.contains(q, regex=False)
            | df["cluster_name"].astype(str).str.lower().str.contains(q, regex=False)
            | df["primary_category"].astype(str).str.lower().str.contains(q, regex=False)
            | df["primary_region"].astype(str).str.lower().str.contains(q, regex=False)
        )
        df = df[mask]

    if segment.strip():
        df = df[df["rfm_segment"] == segment.strip()]

    if cluster_id is not None:
        df = df[df["cluster_id"] == int(cluster_id)]

    allowed_sorts = {
        "customer_id",
        "recency",
        "frequency",
        "monetary",
        "aov",
        "rfm_sum",
        "rfm_segment",
        "cluster_id",
    }
    col = sort_by if sort_by in allowed_sorts else "monetary"
    ascending = sort_dir.lower() == "asc"
    df = df.sort_values(col, ascending=ascending, kind="mergesort")

    total = int(len(df))
    start = (page - 1) * page_size
    end = start + page_size
    page_df = df.iloc[start:end]

    items = [
        {
            "customer_id": str(r.customer_id),
            "recency": int(r.recency),
            "frequency": int(r.frequency),
            "monetary": round(float(r.monetary), 2),
            "aov": round(float(r.aov), 2),
            "r_score": int(r.r_score),
            "f_score": int(r.f_score),
            "m_score": int(r.m_score),
            "rfm_score": str(r.rfm_score),
            "rfm_sum": int(r.rfm_sum),
            "rfm_segment": str(r.rfm_segment),
            "cluster_id": int(r.cluster_id),
            "cluster_name": str(r.cluster_name),
            "primary_category": str(r.primary_category),
            "primary_channel": str(r.primary_channel),
            "primary_region": str(r.primary_region),
            "last_purchase": r.last_purchase.strftime("%Y-%m-%d"),
            "first_purchase": r.first_purchase.strftime("%Y-%m-%d"),
        }
        for r in page_df.itertuples(index=False)
    ]

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
        "items": items,
    }


@app.get("/api/datasets/{dataset_id}/customers/{customer_id}")
def get_customer_detail(dataset_id: str, customer_id: str):
    try:
        rec = store.get_dataset(dataset_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    match = rec.rfm_df[rec.rfm_df["customer_id"].astype(str) == str(customer_id)]
    if match.empty:
        raise HTTPException(status_code=404, detail=f"Customer '{customer_id}' not found.")
    r = match.iloc[0]

    tx = rec.transactions[rec.transactions["customer_id"].astype(str) == str(customer_id)].sort_values(
        "transaction_date", ascending=False
    )
    history = [
        {
            "order_id": str(row.order_id),
            "date": row.transaction_date.strftime("%Y-%m-%d"),
            "category": str(row.category),
            "channel": str(row.channel),
            "region": str(row.region),
            "quantity": round(float(row.quantity), 2),
            "amount": round(float(row.amount), 2),
        }
        for row in tx.head(25).itertuples(index=False)
    ]

    return {
        "customer_id": str(r["customer_id"]),
        "recency": int(r["recency"]),
        "frequency": int(r["frequency"]),
        "monetary": round(float(r["monetary"]), 2),
        "aov": round(float(r["aov"]), 2),
        "tenure_days": int(r["tenure_days"]),
        "total_items": round(float(r["total_items"]), 1),
        "r_score": int(r["r_score"]),
        "f_score": int(r["f_score"]),
        "m_score": int(r["m_score"]),
        "rfm_score": str(r["rfm_score"]),
        "rfm_segment": str(r["rfm_segment"]),
        "cluster_id": int(r["cluster_id"]),
        "cluster_name": str(r["cluster_name"]),
        "primary_category": str(r["primary_category"]),
        "primary_channel": str(r["primary_channel"]),
        "primary_region": str(r["primary_region"]),
        "last_purchase": r["last_purchase"].strftime("%Y-%m-%d"),
        "first_purchase": r["first_purchase"].strftime("%Y-%m-%d"),
        "percentiles": {
            "recency": float(r["recency_pct"]),
            "frequency": float(r["frequency_pct"]),
            "monetary": float(r["monetary_pct"]),
        },
        "total_transactions": int(len(tx)),
        "recent_transactions": history,
    }


@app.get("/api/datasets/{dataset_id}/export")
def export_segmented_customers(
    dataset_id: str,
    segment: str = Query(default=""),
    cluster_id: Optional[int] = Query(default=None),
):
    try:
        rec = store.get_dataset(dataset_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    df = rec.rfm_df.copy()
    if segment.strip():
        df = df[df["rfm_segment"] == segment.strip()]
    if cluster_id is not None:
        df = df[df["cluster_id"] == int(cluster_id)]

    export_cols = [
        "customer_id",
        "recency",
        "frequency",
        "monetary",
        "aov",
        "r_score",
        "f_score",
        "m_score",
        "rfm_score",
        "rfm_segment",
        "cluster_id",
        "cluster_name",
        "primary_category",
        "primary_channel",
        "primary_region",
        "first_purchase",
        "last_purchase",
    ]
    out_df = df[export_cols].copy()
    out_df["first_purchase"] = out_df["first_purchase"].dt.strftime("%Y-%m-%d")
    out_df["last_purchase"] = out_df["last_purchase"].dt.strftime("%Y-%m-%d")

    buf = io.StringIO()
    out_df.to_csv(buf, index=False)
    buf.seek(0)

    slug = re.sub(r"[^a-zA-Z0-9]+", "_", rec.name).strip("_").lower()
    headers = {"Content-Disposition": f'attachment; filename="{slug}_segmented_customers.csv"'}
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers=headers)


@app.delete("/api/datasets/{dataset_id}")
def delete_dataset(dataset_id: str):
    if dataset_id not in store.datasets:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    del store.datasets[dataset_id]
    if store.active_dataset_id == dataset_id:
        store.active_dataset_id = next(iter(store.datasets.keys()), None)
    return {"deleted": dataset_id, "active_dataset_id": store.active_dataset_id}


@app.post("/api/datasets/restore-sample")
def restore_sample_dataset():
    store.load_sample_datasets()
    if "sample-ecommerce" in store.datasets:
        store.active_dataset_id = "sample-ecommerce"
        return store.datasets["sample-ecommerce"].summary.model_dump()
    raise HTTPException(status_code=404, detail="Sample dataset file not found on disk.")
