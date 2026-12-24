from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

SEGMENT_META: Dict[str, Dict[str, str]] = {
    "Champions": {
        "color": "#059669",
        "description": "Bought recently, buy often, and spend the most.",
        "action": "Reward with VIP perks, early access, and referral incentives.",
    },
    "Loyal Customers": {
        "color": "#2563EB",
        "description": "Consistent repeat buyers who respond well to promotions.",
        "action": "Upsell higher-value bundles and invite to loyalty tiers.",
    },
    "Potential Loyalists": {
        "color": "#4F46E5",
        "description": "Recent shoppers with promising frequency or spend.",
        "action": "Offer membership benefits and personalized recommendations.",
    },
    "New Customers": {
        "color": "#06B6D4",
        "description": "Made their first purchase very recently.",
        "action": "Send onboarding sequences and a second-purchase incentive.",
    },
    "Promising": {
        "color": "#0EA5E9",
        "description": "Recent buyers who have not yet built repeat habits.",
        "action": "Build brand awareness with curated product guides and trial offers.",
    },
    "Need Attention": {
        "color": "#D97706",
        "description": "Above-average history, but recency is starting to slip.",
        "action": "Run time-limited win-back offers based on past categories.",
    },
    "About to Sleep": {
        "color": "#F59E0B",
        "description": "Below-average recency and frequency; drifting away.",
        "action": "Share popular items and gentle re-engagement reminders.",
    },
    "At Risk": {
        "color": "#EA580C",
        "description": "Spent heavily and often before, but haven't returned in a while.",
        "action": "Trigger personalized reactivation emails and satisfaction surveys.",
    },
    "Cannot Lose Them": {
        "color": "#DC2626",
        "description": "Former top spenders who have not purchased recently.",
        "action": "Prioritize high-touch outreach and exclusive recovery offers.",
    },
    "Hibernating": {
        "color": "#64748B",
        "description": "Low recency, low frequency, and low monetary value.",
        "action": "Keep on low-cost automated campaigns or suppress from paid retargeting.",
    },
}

def _fmt_inr_compact(value: float) -> str:
    abs_v = abs(value)
    sign = "-" if value < 0 else ""
    if abs_v >= 1_00_00_000:
        return f"{sign}₹{abs_v / 1_00_00_000:.2f} Cr"
    if abs_v >= 1_00_000:
        return f"{sign}₹{abs_v / 1_00_000:.2f} L"
    if abs_v >= 1_000:
        return f"{sign}₹{abs_v / 1_000:.1f}K"
    return f"{sign}₹{abs_v:,.0f}"


def _format_bin_edge(val: float, is_currency: bool) -> str:
    if is_currency:
        if val >= 1_00_00_000:
            return f"{val / 1_00_00_000:.1f}Cr"
        if val >= 1_00_000:
            return f"{val / 1_00_000:.1f}L"
        if val >= 1_000:
            return f"{val / 1_000:.0f}K"
        return f"{val:.0f}"
    if val >= 1_000:
        return f"{val / 1_000:.1f}K"
    return f"{val:.0f}"


CLUSTER_PALETTE = [
    "#4F46E5",  # indigo
    "#059669",  # emerald
    "#D97706",  # amber
    "#DC2626",  # rose/red
    "#0891B2",  # cyan
    "#7C3AED",  # violet
    "#EA580C",  # orange
    "#2563EB",  # blue
]


def _quantile_score(series: pd.Series, ascending: bool = True) -> pd.Series:
    """Assign 1..5 quantile scores safely even when there are heavy ties."""
    if len(series) == 0:
        return pd.Series(dtype=int)
    if series.nunique() <= 1:
        return pd.Series(3, index=series.index, dtype=int)

    ranked = series.rank(method="first", ascending=True)
    n_bins = min(5, int(ranked.nunique()))
    try:
        bins = pd.qcut(ranked, q=n_bins, labels=False, duplicates="drop")
    except ValueError:
        return pd.Series(3, index=series.index, dtype=int)

    # Scale to 1..5 if fewer than 5 unique bins exist
    max_bin = int(bins.max()) if len(bins) else 0
    if max_bin == 0:
        return pd.Series(3, index=series.index, dtype=int)
    scaled = np.rint((bins.astype(float) / max_bin) * 4.0).astype(int) + 1
    if not ascending:
        scaled = 6 - scaled
    return pd.Series(scaled, index=series.index, dtype=int)


def _assign_rfm_segment(r: int, f: int, m: int) -> str:
    if r >= 4 and f >= 4 and m >= 4:
        return "Champions"
    if r >= 3 and f >= 4:
        return "Loyal Customers"
    if r <= 2 and f >= 4 and m >= 4:
        return "Cannot Lose Them"
    if r <= 2 and f >= 3:
        return "At Risk"
    if r >= 4 and f == 1:
        return "New Customers"
    if r >= 4 and f in (2, 3):
        return "Potential Loyalists"
    if r == 3 and f in (2, 3):
        return "Need Attention"
    if r == 3 and f == 1:
        return "Promising"
    if r == 2 and f <= 2:
        return "About to Sleep"
    return "Hibernating"


def compute_rfm_table(tx: pd.DataFrame) -> Tuple[pd.DataFrame, pd.Timestamp]:
    snapshot_date = tx["transaction_date"].max() + pd.Timedelta(days=1)

    grouped = tx.groupby("customer_id", as_index=False).agg(
        last_purchase=("transaction_date", "max"),
        first_purchase=("transaction_date", "min"),
        frequency=("order_id", "nunique"),
        monetary=("amount", "sum"),
        total_items=("quantity", "sum"),
        row_count=("amount", "count"),
        primary_category=("category", lambda s: s.mode().iloc[0] if len(s.mode()) else "General"),
        primary_channel=("channel", lambda s: s.mode().iloc[0] if len(s.mode()) else "Direct"),
        primary_region=("region", lambda s: s.mode().iloc[0] if len(s.mode()) else "Unknown"),
    )

    grouped["recency"] = (snapshot_date - grouped["last_purchase"]).dt.days.astype(int).clip(lower=0)
    grouped["tenure_days"] = (snapshot_date - grouped["first_purchase"]).dt.days.astype(int).clip(lower=1)
    grouped["aov"] = (grouped["monetary"] / grouped["frequency"].clip(lower=1)).round(2)
    grouped["monetary"] = grouped["monetary"].round(2)

    # For Recency, lower days = higher score (5)
    grouped["r_score"] = _quantile_score(grouped["recency"], ascending=False)
    grouped["f_score"] = _quantile_score(grouped["frequency"], ascending=True)
    grouped["m_score"] = _quantile_score(grouped["monetary"], ascending=True)
    grouped["rfm_score"] = (
        grouped["r_score"].astype(str) + grouped["f_score"].astype(str) + grouped["m_score"].astype(str)
    )
    grouped["rfm_sum"] = grouped["r_score"] + grouped["f_score"] + grouped["m_score"]

    grouped["rfm_segment"] = [
        _assign_rfm_segment(int(r), int(f), int(m))
        for r, f, m in zip(grouped["r_score"], grouped["f_score"], grouped["m_score"])
    ]

    # Store percentiles for customer detail gauges
    grouped["recency_pct"] = (
        (1.0 - grouped["recency"].rank(pct=True, method="average")) * 100.0
    ).round(1)
    grouped["frequency_pct"] = (grouped["frequency"].rank(pct=True, method="average") * 100.0).round(1)
    grouped["monetary_pct"] = (grouped["monetary"].rank(pct=True, method="average") * 100.0).round(1)

    return grouped, snapshot_date


def _build_cluster_name(z_r: float, z_f: float, z_m: float, rank_idx: int) -> Tuple[str, str]:
    """Generate an intuitive business label from standardized log-RFM centroids.
    Note: z_r is negative for recent buyers (good), positive for stale buyers (bad).
    """
    value_score = (-z_r) + z_f + z_m

    if z_r <= -0.35 and z_f >= 0.45 and z_m >= 0.45:
        return "Best Regular Buyers", "Bought recently, order often, and spend the most."
    if z_r <= -0.45 and z_f <= -0.25 and z_m <= 0.15:
        return "New & Rising Buyers", "Bought recently with a few orders — good chance to grow them."
    if z_r <= -0.2 and z_f >= 0.25 and z_m < 0.45:
        return "Frequent Everyday Buyers", "Order regularly with smaller or medium bills."
    if z_m >= 0.5 and z_f < 0.25 and z_r <= 0.3:
        return "Big-Bill Buyers", "Order less often, but spend a lot each time."
    if z_r >= 0.55 and z_m >= 0.25:
        return "Good Buyers Going Quiet", "Spent well before, but haven't ordered in a long time."
    if z_r >= 0.5 and z_f <= -0.2 and z_m <= -0.2:
        return "Inactive Small Buyers", "Haven't ordered in a long time and spent very little."
    if z_r >= 0.2 and z_f < 0.1:
        return "Slowing Down", "Average spenders who are ordering less often lately."
    if value_score >= 0.8:
        return "Steady Good Buyers", "Strong repeat buyers who contribute solid sales."
    if value_score <= -0.8:
        return "Low Activity Buyers", "Order rarely and spend less than average."

    fallback_names = ["Regular Buyers", "Average Shoppers", "Growth Buyers", "Balanced Group"]
    return (
        fallback_names[rank_idx % len(fallback_names)],
        "Right around your store's average across recency, orders, and spend.",
    )


def run_kmeans_clustering(
    rfm_df: pd.DataFrame,
    n_clusters: Optional[int] = None,
    clip_outliers: bool = True,
    use_aov: bool = False,
) -> Tuple[pd.DataFrame, Dict[str, Any]]:
    df = rfm_df.copy()
    n_samples = len(df)
    features = ["recency", "frequency", "monetary"] + (["aov"] if use_aov else [])

    raw_matrix = df[features].astype(float).clip(lower=0.0).copy()
    if clip_outliers and n_samples >= 20:
        for col in features:
            low = raw_matrix[col].quantile(0.01)
            high = raw_matrix[col].quantile(0.99)
            raw_matrix[col] = raw_matrix[col].clip(lower=low, upper=high)

    # Log transform to tame heavy skew typical of retail RFM distributions
    log_matrix = np.log1p(raw_matrix.values)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(log_matrix)

    max_k = min(8, n_samples - 1)
    if max_k < 2:
        raise ValueError("Need at least 3 customers to run K-Means clustering.")

    # Use a deterministic subsample for silhouette calculation on very large datasets
    sil_idx: Optional[np.ndarray] = None
    if n_samples > 2500:
        rng = np.random.default_rng(42)
        sil_idx = rng.choice(n_samples, size=2500, replace=False)

    evaluation: List[Dict[str, Any]] = []
    models: Dict[int, KMeans] = {}
    for k in range(2, max_k + 1):
        km = KMeans(n_clusters=k, n_init=10, random_state=42)
        labels = km.fit_predict(X_scaled)
        models[k] = km
        unique_labels = len(set(labels))
        if unique_labels >= 2:
            if sil_idx is not None:
                sil = float(silhouette_score(X_scaled[sil_idx], labels[sil_idx]))
            else:
                sil = float(silhouette_score(X_scaled, labels))
        else:
            sil = 0.0
        evaluation.append(
            {
                "k": k,
                "inertia": round(float(km.inertia_), 2),
                "silhouette": round(sil, 4),
            }
        )

    # Recommended k = highest silhouette score
    best_eval = max(evaluation, key=lambda x: x["silhouette"])
    recommended_k = int(best_eval["k"])
    selected_k = recommended_k if n_clusters is None else max(2, min(int(n_clusters), max_k))

    chosen_model = models[selected_k]
    raw_labels = chosen_model.labels_

    # Order clusters by composite business value (high spend, high freq, low recency first)
    z_df = pd.DataFrame(X_scaled, columns=features)
    z_df["raw_label"] = raw_labels
    z_means = z_df.groupby("raw_label").mean()

    value_order = (
        (-z_means["recency"] + z_means["frequency"] + z_means["monetary"])
        .sort_values(ascending=False)
        .index.tolist()
    )
    remap = {old: new for new, old in enumerate(value_order)}
    ordered_labels = np.array([remap[l] for l in raw_labels], dtype=int)
    df["cluster_id"] = ordered_labels

    # Generate readable, unique names
    used_names: Dict[str, int] = {}
    cluster_names: Dict[int, str] = {}
    cluster_descs: Dict[int, str] = {}
    for new_id, old_id in enumerate(value_order):
        zm = z_means.loc[old_id]
        base_name, desc = _build_cluster_name(
            float(zm["recency"]), float(zm["frequency"]), float(zm["monetary"]), new_id
        )
        if base_name in used_names:
            used_names[base_name] += 1
            final_name = f"{base_name} {used_names[base_name]}"
        else:
            used_names[base_name] = 1
            final_name = base_name
        cluster_names[new_id] = final_name
        cluster_descs[new_id] = desc

    df["cluster_name"] = df["cluster_id"].map(cluster_names)

    # PCA 2D projection for visualization
    n_components = min(2, X_scaled.shape[1])
    pca = PCA(n_components=n_components, random_state=42)
    coords = pca.fit_transform(X_scaled)
    df["pca_x"] = np.round(coords[:, 0], 4)
    df["pca_y"] = np.round(coords[:, 1], 4) if n_components > 1 else 0.0
    explained = [round(float(v) * 100.0, 1) for v in pca.explained_variance_ratio_]

    total_customers = len(df)
    total_revenue = float(df["monetary"].sum()) or 1.0

    # Cluster profiles & normalized radar/comparison metrics (0..100 scale)
    global_means = df[["recency", "frequency", "monetary", "aov"]].mean()
    global_stds = df[["recency", "frequency", "monetary", "aov"]].std().replace(0, 1.0)

    profiles: List[Dict[str, Any]] = []
    for cid in range(selected_k):
        sub = df[df["cluster_id"] == cid]
        old_id = value_order[cid]
        zm = z_means.loc[old_id]
        rev = float(sub["monetary"].sum())

        # Convert z-score to intuitive 0..100 score (recency inverted so higher = fresher)
        recency_health = int(round(max(5, min(98, 50 + (-float(zm["recency"])) * 22))))
        freq_score = int(round(max(5, min(98, 50 + float(zm["frequency"]) * 22))))
        mon_score = int(round(max(5, min(98, 50 + float(zm["monetary"]) * 22))))
        aov_z = float(zm["aov"]) if "aov" in zm.index else float(
            (sub["aov"].mean() - global_means["aov"]) / global_stds["aov"]
        )
        aov_score = int(round(max(5, min(98, 50 + aov_z * 22))))

        top_seg = sub["rfm_segment"].mode().iloc[0] if len(sub) else "Hibernating"

        profiles.append(
            {
                "cluster_id": cid,
                "name": cluster_names[cid],
                "description": cluster_descs[cid],
                "color": CLUSTER_PALETTE[cid % len(CLUSTER_PALETTE)],
                "customer_count": int(len(sub)),
                "customer_share": round(len(sub) / total_customers * 100.0, 1),
                "total_revenue": round(rev, 2),
                "revenue_share": round(rev / total_revenue * 100.0, 1),
                "avg_recency": round(float(sub["recency"].mean()), 1),
                "avg_frequency": round(float(sub["frequency"].mean()), 2),
                "avg_monetary": round(float(sub["monetary"].mean()), 2),
                "avg_aov": round(float(sub["aov"].mean()), 2),
                "median_monetary": round(float(sub["monetary"].median()), 2),
                "dominant_segment": top_seg,
                "scores": {
                    "recency_health": recency_health,
                    "frequency": freq_score,
                    "monetary": mon_score,
                    "aov": aov_score,
                },
                "z_scores": {
                    "recency": round(float(zm["recency"]), 2),
                    "frequency": round(float(zm["frequency"]), 2),
                    "monetary": round(float(zm["monetary"]), 2),
                },
            }
        )

    # Sample scatter points (keep up to 1,200 stratified points for smooth browser rendering)
    if n_samples > 1200:
        parts = []
        for _, grp in df.groupby("cluster_id", sort=True):
            take = max(1, int(round(len(grp) / n_samples * 1200)))
            parts.append(grp.sample(n=min(take, len(grp)), random_state=42))
        scatter_df = pd.concat(parts, ignore_index=True).head(1200)
    else:
        scatter_df = df

    scatter_points = [
        {
            "customer_id": str(r.customer_id),
            "x": float(r.pca_x),
            "y": float(r.pca_y),
            "cluster_id": int(r.cluster_id),
            "cluster_name": str(r.cluster_name),
            "rfm_segment": str(r.rfm_segment),
            "recency": int(r.recency),
            "frequency": int(r.frequency),
            "monetary": float(r.monetary),
            "aov": float(r.aov),
        }
        for r in scatter_df.itertuples(index=False)
    ]

    selected_eval = next((e for e in evaluation if e["k"] == selected_k), best_eval)

    clustering_payload = {
        "selected_k": selected_k,
        "recommended_k": recommended_k,
        "silhouette_score": selected_eval["silhouette"],
        "inertia": selected_eval["inertia"],
        "features": features,
        "clip_outliers": clip_outliers,
        "use_aov": use_aov,
        "pca_variance_explained": explained,
        "total_points": int(n_samples),
        "plotted_points": int(len(scatter_points)),
        "evaluation": evaluation,
        "profiles": profiles,
        "scatter_points": scatter_points,
    }
    return df, clustering_payload


def compute_overview_payload(tx: pd.DataFrame, rfm_df: pd.DataFrame) -> Dict[str, Any]:
    total_revenue = float(tx["amount"].sum())
    order_count = int(tx["order_id"].nunique())
    customer_count = int(rfm_df["customer_id"].nunique())
    aov = total_revenue / max(order_count, 1)
    repeat_customers = int((rfm_df["frequency"] > 1).sum())
    repeat_rate = repeat_customers / max(customer_count, 1) * 100.0
    avg_ltv = float(rfm_df["monetary"].mean())

    # Monthly trend
    monthly_df = (
        tx.assign(month=tx["transaction_date"].dt.to_period("M").astype(str))
        .groupby("month", as_index=False)
        .agg(
            revenue=("amount", "sum"),
            orders=("order_id", "nunique"),
            customers=("customer_id", "nunique"),
        )
        .sort_values("month")
    )
    monthly_trend = [
        {
            "month": str(r.month),
            "revenue": round(float(r.revenue), 2),
            "orders": int(r.orders),
            "customers": int(r.customers),
        }
        for r in monthly_df.itertuples(index=False)
    ]

    # Breakdowns
    def _top_breakdown(col: str, limit: int = 7) -> List[Dict[str, Any]]:
        if col not in tx.columns:
            return []
        grp = (
            tx.groupby(col, as_index=False)
            .agg(revenue=("amount", "sum"), orders=("order_id", "nunique"), customers=("customer_id", "nunique"))
            .sort_values("revenue", ascending=False)
        )
        if grp[col].nunique() == 1 and str(grp[col].iloc[0]) in ("General", "Direct", "Unknown"):
            return []
        grp = grp.head(limit)
        return [
            {
                "name": str(getattr(r, col)),
                "revenue": round(float(r.revenue), 2),
                "share": round(float(r.revenue) / max(total_revenue, 1.0) * 100.0, 1),
                "orders": int(r.orders),
                "customers": int(r.customers),
            }
            for r in grp.itertuples(index=False)
        ]

    # Weekday order pattern
    weekday_order = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    wk_df = (
        tx.assign(weekday=tx["transaction_date"].dt.day_name())
        .groupby("weekday", as_index=False)
        .agg(revenue=("amount", "sum"), orders=("order_id", "nunique"))
    )
    wk_map = {str(r.weekday): {"revenue": round(float(r.revenue), 2), "orders": int(r.orders)} for r in wk_df.itertuples(index=False)}
    weekday_pattern = [
        {"day": d[:3], "full_day": d, "revenue": wk_map.get(d, {}).get("revenue", 0.0), "orders": wk_map.get(d, {}).get("orders", 0)}
        for d in weekday_order
    ]

    # Revenue concentration (Pareto)
    sorted_m = rfm_df.sort_values("monetary", ascending=False)["monetary"].values
    top_20_n = max(1, int(round(len(sorted_m) * 0.2)))
    top_20_share = float(sorted_m[:top_20_n].sum()) / max(total_revenue, 1.0) * 100.0

    # Segment quick highlights
    seg_grp = rfm_df.groupby("rfm_segment").agg(count=("customer_id", "count"), rev=("monetary", "sum"))
    champ_pct = float(seg_grp.loc["Champions", "rev"] / max(total_revenue, 1.0) * 100.0) if "Champions" in seg_grp.index else 0.0
    at_risk_n = int(
        sum(seg_grp.loc[s, "count"] for s in ("At Risk", "Cannot Lose Them") if s in seg_grp.index)
    )
    at_risk_rev = float(
        sum(seg_grp.loc[s, "rev"] for s in ("At Risk", "Cannot Lose Them") if s in seg_grp.index)
    )

    insights = [
        {
            "title": "Top 20% Buyers",
            "value": f"{top_20_share:.1f}%",
            "detail": f"Your top {top_20_n:,} customers bring in {top_20_share:.1f}% of all sales.",
            "tone": "indigo",
        },
        {
            "title": "Best Buyers Share",
            "value": f"{champ_pct:.1f}%",
            "detail": f"Your top-rated 'Champions' group drives {champ_pct:.1f}% of total sales.",
            "tone": "emerald",
        },
        {
            "title": "Sales We Could Lose",
            "value": _fmt_inr_compact(at_risk_rev),
            "detail": f"{at_risk_n:,} past good buyers haven't ordered in a while — worth reaching out.",
            "tone": "amber" if at_risk_n > 0 else "slate",
        },
    ]

    return {
        "kpis": {
            "total_revenue": round(total_revenue, 2),
            "order_count": order_count,
            "customer_count": customer_count,
            "aov": round(aov, 2),
            "repeat_rate": round(repeat_rate, 1),
            "repeat_customers": repeat_customers,
            "avg_ltv": round(avg_ltv, 2),
            "date_min": tx["transaction_date"].min().strftime("%Y-%m-%d"),
            "date_max": tx["transaction_date"].max().strftime("%Y-%m-%d"),
        },
        "monthly_trend": monthly_trend,
        "categories": _top_breakdown("category", 8),
        "channels": _top_breakdown("channel", 6),
        "regions": _top_breakdown("region", 8),
        "weekday_pattern": weekday_pattern,
        "insights": insights,
    }


def _histogram(
    series: pd.Series, bins: int = 12, clip_q: float = 0.98, is_currency: bool = False
) -> List[Dict[str, Any]]:
    if len(series) == 0:
        return []
    vals = series.astype(float)
    upper = vals.quantile(clip_q) if len(vals) >= 20 else vals.max()
    lower = vals.min()
    if upper <= lower:
        return [{"label": _format_bin_edge(float(lower), is_currency), "min": float(lower), "max": float(upper), "count": int(len(vals))}]
    clipped = vals.clip(upper=upper)
    counts, edges = np.histogram(clipped, bins=bins)
    out = []
    for i in range(len(counts)):
        lo, hi = float(edges[i]), float(edges[i + 1])
        is_last = i == len(counts) - 1
        suffix = "+" if is_last and vals.max() > upper else ""
        lbl = f"{_format_bin_edge(lo, is_currency)}-{_format_bin_edge(hi, is_currency)}{suffix}"
        out.append({"label": lbl, "min": round(lo, 2), "max": round(hi, 2), "count": int(counts[i])})
    return out


def compute_rfm_payload(rfm_df: pd.DataFrame, snapshot_date: pd.Timestamp) -> Dict[str, Any]:
    total_customers = len(rfm_df)
    total_revenue = float(rfm_df["monetary"].sum()) or 1.0

    # Segment breakdown
    seg_rows: List[Dict[str, Any]] = []
    for seg_name, grp in rfm_df.groupby("rfm_segment"):
        meta = SEGMENT_META.get(
            str(seg_name),
            {"color": "#64748B", "description": "", "action": ""},
        )
        rev = float(grp["monetary"].sum())
        seg_rows.append(
            {
                "segment": str(seg_name),
                "color": meta["color"],
                "description": meta["description"],
                "action": meta["action"],
                "customer_count": int(len(grp)),
                "customer_share": round(len(grp) / total_customers * 100.0, 1),
                "total_revenue": round(rev, 2),
                "revenue_share": round(rev / total_revenue * 100.0, 1),
                "avg_recency": round(float(grp["recency"].mean()), 1),
                "avg_frequency": round(float(grp["frequency"].mean()), 2),
                "avg_monetary": round(float(grp["monetary"].mean()), 2),
                "avg_r_score": round(float(grp["r_score"].mean()), 2),
                "avg_f_score": round(float(grp["f_score"].mean()), 2),
                "avg_m_score": round(float(grp["m_score"].mean()), 2),
            }
        )
    seg_rows.sort(key=lambda x: x["total_revenue"], reverse=True)

    # 5x5 R vs F heatmap matrix
    matrix: List[Dict[str, Any]] = []
    rf_grp = rfm_df.groupby(["r_score", "f_score"]).agg(
        count=("customer_id", "count"),
        revenue=("monetary", "sum"),
        avg_monetary=("monetary", "mean"),
    )
    for r in range(1, 6):
        for f in range(1, 6):
            if (r, f) in rf_grp.index:
                row = rf_grp.loc[(r, f)]
                # Approximate dominant segment for the cell
                seg = _assign_rfm_segment(r, f, 3)
                matrix.append(
                    {
                        "r": r,
                        "f": f,
                        "count": int(row["count"]),
                        "revenue": round(float(row["revenue"]), 2),
                        "avg_monetary": round(float(row["avg_monetary"]), 2),
                        "segment": seg,
                    }
                )
            else:
                matrix.append(
                    {
                        "r": r,
                        "f": f,
                        "count": 0,
                        "revenue": 0.0,
                        "avg_monetary": 0.0,
                        "segment": _assign_rfm_segment(r, f, 3),
                    }
                )

    return {
        "snapshot_date": snapshot_date.strftime("%Y-%m-%d"),
        "summary": {
            "median_recency": round(float(rfm_df["recency"].median()), 1),
            "avg_recency": round(float(rfm_df["recency"].mean()), 1),
            "median_frequency": round(float(rfm_df["frequency"].median()), 1),
            "avg_frequency": round(float(rfm_df["frequency"].mean()), 2),
            "median_monetary": round(float(rfm_df["monetary"].median()), 2),
            "avg_monetary": round(float(rfm_df["monetary"].mean()), 2),
        },
        "segments": seg_rows,
        "matrix": matrix,
        "distributions": {
            "recency": _histogram(rfm_df["recency"], bins=12, clip_q=0.99),
            "frequency": _histogram(rfm_df["frequency"], bins=12, clip_q=0.98),
            "monetary": _histogram(rfm_df["monetary"], bins=12, clip_q=0.97, is_currency=True),
        },
    }
