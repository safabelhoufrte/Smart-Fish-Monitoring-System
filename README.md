
# Smart Fish Monitoring System

## Project Summary

A professional smart cold-chain and fish-quality monitoring dashboard for **Agadir Port, Morocco**. The system tracks seafood batches in real-time using ESP32 sensors, Firebase Realtime Database, and an AI prediction module.

### Data Flow

```text
ESP32 -> Firebase Realtime Database -> Frontend Dashboard (Live Monitoring)
                                    -> AI Module (Python Analytics)
```

---

## Current Architecture

### Firebase Configuration

- **Base URL:** `https://smart-fish-monitoring-default-rtdb.firebaseio.com/`
- **Data Path:** `readings`

### Sensor Data Fields

| Field | Description |
|-------|-------------|
| `Batch_ID` | Unique shipment identifier |
| `Timestamp` | ISO 8601 datetime |
| `Temperature_C` | Cold chain temperature |
| `Humidity_Percent` | Storage humidity |
| `Gas_ADC_Value` | Gas sensor reading (0-4095) |
| `Gas_Voltage_V` | Gas sensor voltage |
| `Latitude` / `Longitude` | GPS tracking |
| `Cold_Chain_Alert` | YES/NO alert flag |
| `Quality_Label` | Human-readable grade |
| `Quality_Code` | 0=A, 1=B, 2=C, 3=Rejected |

---

## Folder Structure

```text
smart-fish-monitoring/
|-- README.md
|-- index.html              # Entry point (redirects to frontend/)
|-- frontend/
|   |-- index.html          # Dashboard structure
|   |-- styles.css          # Light ocean theme styling
|   `-- app.js              # Firebase sync + charts + AI integration
`-- ai-module/
    |-- app_streamlit.py    # Streamlit analytics dashboard
    `-- predictor.py        # AI model logic (placeholder)
```

---

## Frontend Dashboard

### Design Theme

The dashboard uses a **light, professional ocean theme** inspired by maritime and seafood freshness:

- Clean white cards with subtle shadows
- Ocean blue (`#0ea5e9`) and seafoam teal (`#14b8a6`) accents
- Coral orange (`#f97316`) for warnings
- Modern typography: **Outfit** (headings) + **Inter** (body)
- Font Awesome icons throughout (fish, anchor, temperature, wind, etc.)

### Dashboard Sections

1. **Alert Banner** — Dynamic status with color-coded alerts (normal / warning / rejected)
2. **KPI Cards** — 6 live metric cards with icons and color-coded glow borders:
   - Temperature, Humidity, Gas ADC, Quality Grade, Cold Chain Alert, Batch ID
3. **Temperature Chart** — Line chart with color-coded segments (last 20 readings)
4. **Gas Chart** — Line chart with danger threshold line at 2800 ADC
5. **Live GPS Map** — Leaflet map centered on Agadir Port with color-coded marker
6. **Grade Distribution** — Doughnut chart showing batch quality breakdown
7. **Alert Log Table** — 10 most recent readings with export to CSV button

### Realtime Behavior

- Firebase listeners for live updates (`child_added`, `child_changed`)
- Fallback REST polling every 2 seconds for resilience
- Smart duplicate detection using Firebase push keys (not just timestamps)
- Live status indicator with animated pulse dot

---

## AI Integration

### Frontend AI Hook

The dashboard now includes a **working AI prediction hook** that calls a local Python API:

```js
async function getAIPrediction(data) {
    const response = await fetch("http://127.0.0.1:8000/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
    });
    const result = await response.json();
    return result.prediction;
}
```

This is called inside `updateKpis()` and displays the AI prediction directly on the **Quality Grade** card when the API is available.

### Fallback Behavior

If the AI server is offline, the dashboard gracefully falls back to the Firebase `Quality_Label` without breaking the UI.

### AI Module (`ai-module/`)

| File | Purpose |
|------|---------|
| `app_streamlit.py` | Streamlit analytics dashboard with charts and placeholder prediction |
| `predictor.py` | Reserved for trained model loading and inference logic |

### Recommended Future Architecture

```text
Frontend (app.js) -> FastAPI Backend -> predictor.py -> Trained Model
```

---

## Key Features

### Export to CSV

The alert log table includes an **Export CSV** button that downloads the last 50 readings as a timestamped CSV file.

### Responsive Design

- Desktop: 6 KPI cards in a row, 2-column chart layout
- Tablet: 3 KPI cards per row, stacked charts
- Mobile: 1-2 KPI cards per row, full-width panels

### Data Normalization

The frontend handles flexible Firebase structures:

```js
// Supports both flat and nested data
const reading = item.data ? item.data : item;
```

All numeric fields are coerced with safe defaults (`?? 0`).

---

## How To Run

### Frontend Dashboard

Serve with a local HTTP server (required for Firebase):

```powershell
# PowerShell
python -m http.server 4173
```

Open:
```text
http://127.0.0.1:4173/frontend/index.html
```

> **Note:** Do not open `index.html` directly via `file://` — Firebase realtime features require `http://localhost`.

### AI API (Optional)

If you have a prediction API running locally:

```powershell
# Example with FastAPI/Flask
uvicorn main:app --host 127.0.0.1 --port 8000
```

The frontend will automatically detect it and show AI predictions on the dashboard.

### Streamlit Analytics

```powershell
streamlit run ai-module/app_streamlit.py
```

---

## What Teammates Can Work On Next

### 1. Integrate the Trained AI Model

- Add model loading logic to `ai-module/predictor.py`
- Implement `predict(data)` in `ai-module/app_streamlit.py`
- Create a FastAPI backend to serve predictions to the frontend

### 2. Improve the Dashboard

- Add trend arrows (↑↓) on KPI cards
- Add filtering by date range or batch ID
- Add PDF report generation
- Add historical analytics views
- Add multi-batch comparison

### 3. Backend API

Create a `backend/` folder:

```text
backend/
  main.py          # FastAPI app
  routes/
    predict.py     # /predict endpoint
  services/
    model.py       # Model wrapper
```

### 4. Data Quality

- Ensure ESP32 sends unique timestamps per reading
- Add data validation on the ESP32 side
- Implement batch grouping logic

---

## Design Decisions

### Why Light Theme?

A light, clean interface is more readable in bright port/warehouse environments and feels more professional for industrial monitoring dashboards.

### Why Separate Frontend and AI?

- **Frontend** = visualization, real-time monitoring, user interaction
- **AI Module** = experimentation, model training, internal analytics
- **Future Backend** = production API bridge between them

### Why Not Call Streamlit from JavaScript?

Streamlit is designed for Python analytics dashboards, not as a production API backend. The frontend uses a lightweight REST API pattern (`fetch` to `127.0.0.1:8000`) which can be replaced with FastAPI later.

---

## Current Status

| Component | Status |
|-----------|--------|
| Firebase Realtime Sync | Working |
| Live Charts (Temp, Gas, Grade) | Working |
| GPS Map Tracking | Working |
| Alert Log Table | Working |
| Export to CSV | Working |
| AI Prediction Hook | Working (requires local API) |
| Light Ocean Theme | Working |
| Responsive Design | Working |

---

## Quick Handoff Message

> The dashboard was refactored into a clean modular structure with a light ocean theme. It reads Firebase in real-time, displays 6 KPIs, 3 charts, a GPS map, and an alert log table with CSV export. The frontend includes a working `getAIPrediction()` hook that calls a local API at `127.0.0.1:8000/predict` and falls back gracefully if offline. The `ai-module/` folder contains Streamlit analytics and placeholder model logic. Ready for teammates to integrate the trained model via FastAPI and add more dashboard features.

