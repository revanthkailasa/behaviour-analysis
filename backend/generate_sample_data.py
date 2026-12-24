"""Generate realistic Indian customer transaction datasets (INR) for immediate exploration."""
from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "sample_data"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def generate_ecommerce_dataset(seed: int = 42) -> Path:
    rng = np.random.default_rng(seed)
    end_date = datetime(2026, 12, 15)
    start_date = end_date - timedelta(days=540)  # 18 months

    categories = [
        "Electronics",
        "Ethnic & Apparel",
        "Home & Kitchen",
        "Beauty & Personal Care",
        "Groceries & FMCG",
        "Sports & Fitness",
    ]
    # Realistic INR unit price ranges
    cat_price_ranges = {
        "Electronics": (1499, 24999),
        "Ethnic & Apparel": (699, 4499),
        "Home & Kitchen": (899, 7999),
        "Beauty & Personal Care": (299, 2199),
        "Groceries & FMCG": (249, 1499),
        "Sports & Fitness": (799, 5999),
    }
    channels = ["Mobile App", "Website", "UPI / WhatsApp", "Retail Store"]
    regions = [
        "Maharashtra",
        "Karnataka",
        "Delhi NCR",
        "Tamil Nadu",
        "Telangana",
        "Gujarat",
        "West Bengal",
        "Uttar Pradesh",
    ]
    region_weights = [0.22, 0.17, 0.16, 0.12, 0.10, 0.09, 0.08, 0.06]

    # Distinct behavioral personas so RFM + K-Means discover crisp, realistic segments
    personas = [
        # (name, count, orders_range, recency_days_range, spend_mult, preferred_channels)
        ("champions", 220, (14, 28), (1, 28), 1.65, [0.46, 0.28, 0.14, 0.12]),
        ("loyal", 300, (7, 15), (10, 65), 1.15, [0.42, 0.30, 0.13, 0.15]),
        ("new_promising", 240, (1, 3), (1, 45), 0.95, [0.50, 0.22, 0.18, 0.10]),
        ("big_ticket_occasional", 140, (2, 5), (25, 130), 2.20, [0.30, 0.36, 0.09, 0.25]),
        ("at_risk", 260, (5, 12), (110, 290), 1.15, [0.34, 0.32, 0.12, 0.22]),
        ("hibernating", 340, (1, 4), (170, 500), 0.68, [0.30, 0.30, 0.12, 0.28]),
    ]

    rows = []
    order_seq = 100001
    cust_seq = 1001

    for persona, n_cust, (o_lo, o_hi), (r_lo, r_hi), spend_mult, ch_w in personas:
        for _ in range(n_cust):
            cid = f"IND-{cust_seq:04d}"
            cust_seq += 1

            region = str(rng.choice(regions, p=region_weights))
            pref_cat = str(rng.choice(categories))
            n_orders = int(rng.integers(o_lo, o_hi + 1))

            last_days_ago = int(rng.integers(r_lo, r_hi + 1))
            last_dt = end_date - timedelta(days=last_days_ago)

            if persona == "new_promising":
                earliest_dt = max(start_date, last_dt - timedelta(days=int(rng.integers(15, 75))))
            elif persona == "hibernating":
                earliest_dt = max(start_date, last_dt - timedelta(days=int(rng.integers(40, 200))))
            else:
                earliest_dt = max(start_date, last_dt - timedelta(days=int(rng.integers(120, 480))))

            span_days = max(1, (last_dt - earliest_dt).days)
            order_offsets = sorted(rng.integers(0, span_days + 1, size=n_orders))
            order_offsets[-1] = span_days  # ensure exact last purchase matches recency

            for offset in order_offsets:
                dt = earliest_dt + timedelta(days=int(offset))
                hour = int(rng.integers(9, 22))
                minute = int(rng.integers(0, 60))
                tx_dt = dt.replace(hour=hour, minute=minute)

                # Festive season uplift (Oct-Nov: Navratri / Diwali / Big Billion style sales)
                festive_mult = 1.28 if tx_dt.month in (10, 11) else 1.0

                cat = pref_cat if rng.random() < 0.55 else str(rng.choice(categories))
                p_lo, p_hi = cat_price_ranges[cat]
                unit_price = round(float(rng.uniform(p_lo, p_hi) * spend_mult * festive_mult), 2)
                qty = int(rng.choice([1, 1, 1, 2, 2, 3, 4], p=[0.42, 0.14, 0.10, 0.14, 0.08, 0.07, 0.05]))
                channel = str(rng.choice(channels, p=ch_w))

                # Realistic return / RTO rate (~2.5%)
                if rng.random() < 0.025:
                    qty = -1
                    oid = f"C-ORD-{order_seq}"
                else:
                    oid = f"ORD-{order_seq}"
                order_seq += 1

                amount = round(unit_price * qty, 2)
                rows.append(
                    {
                        "order_id": oid,
                        "customer_id": cid,
                        "transaction_date": tx_dt.strftime("%Y-%m-%d %H:%M"),
                        "category": cat,
                        "quantity": qty,
                        "unit_price": unit_price,
                        "amount": amount,
                        "channel": channel,
                        "state": region,
                    }
                )

    df = pd.DataFrame(rows).sort_values("transaction_date").reset_index(drop=True)
    out_path = OUT_DIR / "ecommerce_transactions.csv"
    df.to_csv(out_path, index=False)
    print(f"Generated {out_path} -> {len(df):,} rows, {df['customer_id'].nunique():,} customers, INR total={df['amount'].sum():,.0f}")
    return out_path


def generate_alt_schema_dataset(seed: int = 99) -> Path:
    """Create an alternate Indian retail CSV (no pre-computed amount column) to test flexible mapping."""
    rng = np.random.default_rng(seed)
    end_date = datetime(2026, 11, 30)
    cities = ["Mumbai", "Bengaluru", "New Delhi", "Chennai", "Hyderabad", "Pune", "Ahmedabad", "Kolkata"]
    items = [
        ("boAt Style Wireless Earbuds", 1499.0),
        ("Handcrafted Brass Diya Set", 799.0),
        ("Cotton Kurta Set", 1899.0),
        ("Stainless Steel Tiffin Box", 649.0),
        ("Ayurvedic Skincare Gift Box", 1299.0),
        ("Insulated Copper Bottle", 949.0),
        ("Filter Coffee Brass Maker", 1199.0),
        ("Yoga Mat Pro 6mm", 1399.0),
    ]

    rows = []
    inv = 536365
    for c_idx in range(420):
        cust_id = f"C{21000 + c_idx}"
        city = str(rng.choice(cities, p=[0.20, 0.17, 0.16, 0.11, 0.11, 0.09, 0.08, 0.08]))
        tier = rng.choice(["high", "mid", "low"], p=[0.2, 0.4, 0.4])
        n_inv = int(rng.integers(8, 20) if tier == "high" else (rng.integers(3, 9) if tier == "mid" else rng.integers(1, 4)))
        last_ago = int(rng.integers(1, 35) if tier == "high" else (rng.integers(20, 120) if tier == "mid" else rng.integers(90, 320)))

        for _ in range(n_inv):
            days_ago = last_ago + int(rng.integers(0, 220))
            inv_dt = end_date - timedelta(days=min(365, days_ago))
            n_lines = int(rng.integers(1, 4))
            inv_no = f"INV-{inv}"
            inv += 1
            for _ in range(n_lines):
                desc, base_p = items[int(rng.integers(0, len(items)))]
                qty = int(rng.integers(1, 6 if tier == "high" else 3))
                price = round(base_p * float(rng.uniform(0.92, 1.12)), 2)
                rows.append(
                    {
                        "InvoiceNo": inv_no,
                        "CustomerID": cust_id,
                        "InvoiceDate": inv_dt.strftime("%Y-%m-%d %H:%M"),
                        "Description": desc,
                        "Quantity": qty,
                        "UnitPrice": price,
                        "City": city,
                    }
                )

    df = pd.DataFrame(rows)
    out_path = OUT_DIR / "retail_alt_schema.csv"
    df.to_csv(out_path, index=False)
    print(f"Generated {out_path} -> {len(df):,} rows, {df['CustomerID'].nunique():,} customers")
    return out_path


if __name__ == "__main__":
    generate_ecommerce_dataset()
    generate_alt_schema_dataset()
