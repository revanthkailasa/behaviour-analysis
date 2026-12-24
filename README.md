# PulseRFM India — Customer Behaviour Analysis System

An interactive full-stack analytics application built with **FastAPI** (Python) and **React + Vite + TypeScript + Recharts** for **RFM Segmentation** and **K-Means Customer Clustering**, localized for **India (INR ₹, Lakhs/Crores)** with built-in Indian retail sample datasets and custom CSV/Excel uploads.

## Features

- **India-First Localization**
  - Currency formatted in **INR (`₹`)** using the Indian numbering system (`en-IN`: Lakhs `L` and Crores `Cr`)
  - Automatic parsing of `₹`, `Rs.`, `Rs`, and `INR` symbols in uploaded CSV/Excel files
  - Indian column alias detection (`state`, `city`, `pincode`, `district`, `bill_no`, `bill_amount`, `mrp`, `net_payable`, `mobile`, `gstin`)
  - Indian omnichannel sample datasets spanning Maharashtra, Karnataka, Delhi NCR, Tamil Nadu, Telangana, Gujarat, West Bengal, and Uttar Pradesh across Mobile App, Website, UPI / WhatsApp, and Retail Store channels with Oct–Nov festive uplift

- **Flexible Dataset Ingestion (CSV / Excel)**
  - Drag-and-drop upload (`.csv`, `.xlsx`, `.xls`, up to 50 MB)
  - Automatic column alias detection (handles standard schemas as well as UCI Online Retail-style files with `Quantity × UnitPrice` calculation)
  - Interactive schema mapping wizard, missing value & duplicate counts, and first-8-rows preview
  - Built-in options to exclude returns/cancellations and clip outliers
- **Behaviour Overview**
  - KPI cards (Total Revenue, Active Customers, Repeat Purchase Rate, Average Order Value, Avg LTV)
  - Monthly revenue trend, weekday shopping patterns, revenue by category, channel, and region
  - Automated concentration & recovery insights (Top-20% Pareto share, Champions contribution, At-Risk revenue)
- **RFM Segmentation**
  - Safe 1–5 quintile scoring (handles heavy ties and small datasets)
  - Named segments (Champions, Loyal Customers, Potential Loyalists, New Customers, Promising, Need Attention, About to Sleep, At Risk, Cannot Lose Them, Hibernating)
  - Interactive 5×5 Recency × Frequency heatmap matrix, distribution histograms, and recommended action playbooks
- **K-Means Customer Clustering**
  - Log-transformed (`log1p`) and standardized feature pipeline (`StandardScaler`)
  - Interactive `K` slider (2–8), outlier clipping toggle, optional Average Order Value feature, and **Auto-K** (peak Silhouette Score)
  - Elbow (Inertia) and Silhouette Score diagnostic curves
  - 2D PCA scatter projection with rich customer hover tooltips
  - Radar behavioral DNA comparison & auto-named cluster profile cards
- **Customer Explorer & Export**
  - Searchable, filterable, sortable, paginated customer directory
  - Slide-out Customer Profile drawer with percentile gauges and recent transaction history
  - One-click CSV export of segmented & clustered customers

## Project Structure

```
customer-behaviour-analysis/
├── sample_data/
│   ├── ecommerce_transactions.csv   # Pre-loaded 1,500-customer omnichannel dataset
│   └── retail_alt_schema.csv        # Alternate UCI-style CSV (Quantity * UnitPrice)
├── backend/
│   ├── requirements.txt
│   ├── generate_sample_data.py      # Deterministic synthetic data generator
│   └── app/
│       ├── main.py                  # FastAPI routes
│       ├── analytics.py             # RFM scoring + K-Means + PCA engine
│       ├── data_loader.py           # CSV/Excel reader + smart column mapping
│       ├── schemas.py               # Pydantic models
│       └── store.py                 # Dataset registry & sample loader
├── frontend/
│   ├── package.json
│   └── src/
│       ├── App.tsx
│       ├── api.ts
│       ├── types.ts
│       └── components/
└── start.ps1                        # Launch backend + frontend together (Windows)
```

## Quick Start

### 1. One-command launch (Windows PowerShell)
```powershell
.\start.ps1
```
This starts:
- FastAPI backend at `http://127.0.0.1:8000` (API docs at `/docs`)
- React Vite dashboard at `http://localhost:5173`

### 2. Manual launch

**Backend**
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python generate_sample_data.py   # optional; sample CSVs are already included
uvicorn app.main:app --reload --port 8000
```

**Frontend**
```powershell
cd frontend
npm install
npm run dev
```

## Custom Dataset Tips
Your CSV or Excel file only needs:
- **Customer ID** (e.g., `customer_id`, `CustomerID`, `user_id`, `email`)
- **Transaction Date** (e.g., `transaction_date`, `InvoiceDate`, `order_date`, `date`)
- **Revenue source**: either an **Amount** column (`amount`, `revenue`, `sales`, `total`) OR both **Quantity** and **Unit Price** columns.

Optional columns (`order_id`, `category`, `channel`, `region`) unlock richer breakdowns and exact distinct-order frequency counts.
