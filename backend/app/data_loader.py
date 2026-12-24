from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from .schemas import AnalysisOptions, ColumnMapping

# Ordered alias lists for automatic column detection (normalized lowercase alphanumeric)
COLUMN_ALIASES: Dict[str, List[str]] = {
    "customer_id": [
        "customerid",
        "custid",
        "userid",
        "clientid",
        "buyerid",
        "memberid",
        "accountid",
        "customer",
        "client",
        "email",
        "customeremail",
        "mobile",
        "phone",
        "customermobile",
        "gstin",
    ],
    "transaction_date": [
        "transactiondate",
        "invoicedate",
        "orderdate",
        "billdate",
        "purchasedate",
        "saledate",
        "txndate",
        "createdat",
        "timestamp",
        "datetime",
        "date",
    ],
    "amount": [
        "totalamount",
        "totalprice",
        "orderamount",
        "billamount",
        "invoiceamount",
        "netpayable",
        "netamount",
        "amount",
        "revenue",
        "sales",
        "spend",
        "total",
        "totalsales",
        "monetary",
        "grandtotal",
        "mrp",
        "price",
    ],
    "quantity": ["quantity", "qty", "units", "count", "itemcount", "numitems"],
    "unit_price": ["unitprice", "itemprice", "priceperunit", "unitcost", "rate"],
    "order_id": [
        "orderid",
        "invoiceno",
        "invoicenumber",
        "billno",
        "billnumber",
        "transactionid",
        "txnid",
        "receiptid",
        "receiptno",
        "basketid",
        "invoice",
        "orderno",
    ],
    "category": [
        "productcategory",
        "category",
        "subcategory",
        "department",
        "producttype",
        "productline",
        "productgroup",
        "productname",
        "description",
        "item",
    ],
    "channel": [
        "channel",
        "saleschannel",
        "platform",
        "source",
        "purchasechannel",
        "storetype",
        "medium",
        "device",
    ],
    "region": [
        "state",
        "city",
        "region",
        "zone",
        "district",
        "pincode",
        "pin",
        "territory",
        "location",
        "market",
        "area",
        "country",
    ],
}


def _normalize_col(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(name).strip().lower())


def read_dataframe(file_path: Path) -> pd.DataFrame:
    ext = file_path.suffix.lower()
    if ext == ".csv":
        last_err: Optional[Exception] = None
        for enc in ("utf-8", "utf-8-sig", "latin-1", "cp1252"):
            try:
                return pd.read_csv(file_path, encoding=enc, low_memory=False)
            except Exception as exc:
                last_err = exc
        raise ValueError(f"Could not read CSV file: {last_err}")
    elif ext in (".xlsx", ".xls"):
        try:
            return pd.read_excel(file_path)
        except Exception as exc:
            raise ValueError(f"Could not read Excel file: {exc}")
    else:
        raise ValueError(f"Unsupported file format '{ext}'. Upload a CSV or Excel (.xlsx/.xls) file.")


def detect_column_mapping(df: pd.DataFrame) -> Dict[str, Optional[str]]:
    norm_to_orig: Dict[str, str] = {}
    for col in df.columns:
        norm = _normalize_col(col)
        if norm and norm not in norm_to_orig:
            norm_to_orig[norm] = str(col)

    used: set[str] = set()
    mapping: Dict[str, Optional[str]] = {k: None for k in COLUMN_ALIASES}

    # First pass: exact normalized match
    for field, aliases in COLUMN_ALIASES.items():
        for alias in aliases:
            if alias in norm_to_orig and norm_to_orig[alias] not in used:
                mapping[field] = norm_to_orig[alias]
                used.add(norm_to_orig[alias])
                break

    # Second pass: substring match for unmapped fields
    for field, aliases in COLUMN_ALIASES.items():
        if mapping[field] is not None:
            continue
        for alias in aliases:
            if len(alias) < 4:
                continue
            for norm, orig in norm_to_orig.items():
                if orig in used:
                    continue
                if alias in norm:
                    mapping[field] = orig
                    used.add(orig)
                    break
            if mapping[field] is not None:
                break

    # Avoid assigning 'price' to amount if unit_price is unmapped and quantity is mapped
    if (
        mapping["amount"] is not None
        and mapping["quantity"] is not None
        and mapping["unit_price"] is None
        and _normalize_col(mapping["amount"]) in ("price", "unitprice", "itemprice")
    ):
        mapping["unit_price"] = mapping["amount"]
        mapping["amount"] = None

    return mapping


def sanitize_value(val: Any) -> Any:
    if val is None or (isinstance(val, float) and (np.isnan(val) or np.isinf(val))):
        return None
    if pd.isna(val):
        return None
    if isinstance(val, (pd.Timestamp,)):
        return val.isoformat()
    if isinstance(val, (np.integer,)):
        return int(val)
    if isinstance(val, (np.floating,)):
        return round(float(val), 4)
    if isinstance(val, (np.bool_,)):
        return bool(val)
    return val


def inspect_dataframe(df: pd.DataFrame) -> Dict[str, Any]:
    columns = [str(c) for c in df.columns]
    dtypes = {str(c): str(df[c].dtype) for c in df.columns}
    missing_counts = {str(c): int(df[c].isna().sum()) for c in df.columns}
    duplicate_rows = int(df.duplicated().sum())
    sample_df = df.head(8)
    sample_rows = [
        {str(c): sanitize_value(row[c]) for c in df.columns}
        for _, row in sample_df.iterrows()
    ]
    detected = detect_column_mapping(df)
    return {
        "row_count": int(len(df)),
        "columns": columns,
        "dtypes": dtypes,
        "missing_counts": missing_counts,
        "sample_rows": sample_rows,
        "detected_mapping": detected,
        "duplicate_rows": duplicate_rows,
    }


def standardize_transactions(
    raw_df: pd.DataFrame,
    mapping: ColumnMapping,
    options: AnalysisOptions,
) -> Tuple[pd.DataFrame, List[str]]:
    warnings: List[str] = []
    cols = set(str(c) for c in raw_df.columns)

    if mapping.customer_id not in cols:
        raise ValueError(f"Customer ID column '{mapping.customer_id}' not found in dataset.")
    if mapping.transaction_date not in cols:
        raise ValueError(f"Transaction date column '{mapping.transaction_date}' not found in dataset.")

    has_amount = bool(mapping.amount and mapping.amount in cols)
    has_qty_price = bool(
        mapping.quantity and mapping.quantity in cols and mapping.unit_price and mapping.unit_price in cols
    )
    if not has_amount and not has_qty_price:
        raise ValueError(
            "Provide either an Amount/Revenue column, or both Quantity and Unit Price columns."
        )

    df = pd.DataFrame()
    raw_cid = raw_df[mapping.customer_id]
    df["customer_id"] = raw_cid.apply(
        lambda x: np.nan
        if pd.isna(x)
        else (str(int(x)) if isinstance(x, (float, np.floating)) and float(x).is_integer() else str(x).strip())
    )
    df["transaction_date"] = pd.to_datetime(raw_df[mapping.transaction_date], errors="coerce")

    if has_qty_price:
        qty = pd.to_numeric(raw_df[mapping.quantity], errors="coerce")
        uprice = pd.to_numeric(raw_df[mapping.unit_price], errors="coerce")
        df["quantity"] = qty
        df["unit_price"] = uprice
    elif mapping.quantity and mapping.quantity in cols:
        df["quantity"] = pd.to_numeric(raw_df[mapping.quantity], errors="coerce").fillna(1)
    else:
        df["quantity"] = 1.0

    if has_amount:
        # Clean currency symbols/commas (supports ₹, Rs., INR, $, etc. across pandas 2.x & 3.x)
        amt_series = raw_df[mapping.amount]
        if not pd.api.types.is_numeric_dtype(amt_series):
            amt_series = (
                amt_series.astype(str)
                .str.replace(r"(?i)(?:\binr\b|\brs\.?)", "", regex=True)
                .str.replace(r"[₹\$,£€,\s]", "", regex=True)
            )
        df["amount"] = pd.to_numeric(amt_series, errors="coerce")
        if has_qty_price:
            missing_amt = df["amount"].isna()
            df.loc[missing_amt, "amount"] = df.loc[missing_amt, "quantity"] * df.loc[missing_amt, "unit_price"]
    else:
        df["amount"] = df["quantity"] * df["unit_price"]

    if mapping.order_id and mapping.order_id in cols:
        df["order_id"] = raw_df[mapping.order_id].astype(str).str.strip()
        df.loc[raw_df[mapping.order_id].isna(), "order_id"] = np.nan
    else:
        # Fallback: treat each customer+date as a distinct order if no order_id exists
        df["order_id"] = (
            df["customer_id"].fillna("") + "_" + df["transaction_date"].dt.strftime("%Y-%m-%d").fillna("")
        )

    for opt_field, default_val in (("category", "General"), ("channel", "Direct"), ("region", "Unknown")):
        src_col = getattr(mapping, opt_field)
        if src_col and src_col in cols:
            s = raw_df[src_col].astype(str).str.strip()
            s = s.where(~raw_df[src_col].isna() & (s != "") & (s.str.lower() != "nan"), default_val)
            df[opt_field] = s
        else:
            df[opt_field] = default_val

    initial_len = len(df)
    missing_cid = int(df["customer_id"].isna().sum())
    if missing_cid > 0:
        warnings.append(f"Dropped {missing_cid:,} rows with missing Customer ID.")
        df = df[df["customer_id"].notna()]

    missing_date = int(df["transaction_date"].isna().sum())
    if missing_date > 0:
        warnings.append(f"Dropped {missing_date:,} rows with invalid or missing dates.")
        df = df[df["transaction_date"].notna()]

    missing_amt = int(df["amount"].isna().sum())
    if missing_amt > 0:
        warnings.append(f"Dropped {missing_amt:,} rows with invalid or missing amounts.")
        df = df[df["amount"].notna()]

    if options.exclude_returns:
        returns_mask = (df["amount"] <= 0) | (df["quantity"] <= 0)
        return_count = int(returns_mask.sum())
        if return_count > 0:
            warnings.append(f"Excluded {return_count:,} return/cancellation/zero-value rows.")
            df = df[~returns_mask]

    if mapping.order_id and mapping.order_id in cols:
        # Drop orders explicitly marked cancelled with leading 'C' if returns excluded
        if options.exclude_returns:
            cancel_mask = df["order_id"].fillna("").str.upper().str.startswith("C") & (df["amount"] <= 0)
            if int(cancel_mask.sum()) > 0:
                df = df[~cancel_mask]

    # Ensure non-null order_id
    df["order_id"] = df["order_id"].fillna(df["customer_id"] + "_" + df["transaction_date"].astype(str))

    # Remove timezone if present for consistent calculations
    if getattr(df["transaction_date"].dt, "tz", None) is not None:
        df["transaction_date"] = df["transaction_date"].dt.tz_localize(None)

    df = df.reset_index(drop=True)

    if len(df) == 0:
        raise ValueError(
            "No valid transactions remained after cleaning. Check your column mapping and date/amount formats."
        )

    if df["customer_id"].nunique() < 3:
        raise ValueError(
            f"Only {df['customer_id'].nunique()} unique customer(s) found. At least 3 are required for segmentation and clustering."
        )

    if len(df) < initial_len * 0.5:
        warnings.append(
            f"Note: {initial_len - len(df):,} of {initial_len:,} rows were filtered out during cleaning."
        )

    return df, warnings
