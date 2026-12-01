# AstroHealth — Real-Time Astronaut Health Monitoring System

**NASA Space Apps Challenge 2026 — Health Monitoring Software Prototype**

AstroHealth is an educational, non-diagnostic crew health monitoring dashboard designed for long-duration space missions across **Transit Spacecraft**, **International Space Station (ISS)**, **Lunar**, and **Mars** habitats.

> **Non-Diagnostic Disclaimer:** AstroHealth is a hackathon demonstration and wellness education tool. Threshold ranges are configurable demonstration reference bands—never clinical diagnostic rules. Simulated readings are explicitly separated from manual entries, and the system does not connect to live NASA spacecraft sensors or private medical records.

---

## Key Features & Pages

1. **Home / Landing Page** — Mission overview, system capabilities, and quick launch into live demo telemetry.
2. **Astronaut Dashboard** — Crew profile, mission day, environment switcher (`Spacecraft`, `ISS`, `Moon`, `Mars`), 7 live vital indicators, real-time Chart.js trend graph, active threshold alerts, and persistent daily health routines (sleep, exercise, hydration, vitals, wellbeing).
3. **Health Monitoring** — Manual measurement entry form with validation, continuously updating multi-vital Chart.js plots, and source-filtered stream logs (`All` / `Manual Only` / `Simulated Only`).
4. **Interactive Human Body** — Clickable anatomical SVG explorer (`Heart`, `Lungs`, `Brain`, `Muscles & Bones`, `Eyes & Balance`, `Metabolic Core`) linked to live telemetry and spaceflight physiology education.
5. **Health Analytics** — Daily, weekly, and monthly Chart.js views, period-over-period comparisons, flagged unusual reading highlights, searchable measurement history, and RFC-4180 **CSV export**.
6. **AI Health Assistant** — Educational wellness guide powered by Gemini (`@google/genai` `gemini-4-hydrogen` on the server) explaining vital signs in plain language and advising when to contact the Flight Surgeon without issuing medical diagnoses or medication recommendations.
7. **Mission Information** — Detailed orbital/habitat parameters (gravity, cabin pressure, O2 percentage, comms latency, radiation context) with one-click active environment switching.
8. **Settings** — Edit astronaut profile, configure demo stream cadence, and customize/reset demonstration reference thresholds.

---

## Project Architecture

```
├── server.ts                  # Primary full-stack Express + Vite + SQLite REST server (port 3000)
├── server/
│   ├── db.ts                  # SQLite schema, 30-day sample data seeding, and queries
│   ├── thresholds.ts          # Configurable 3-tier (Green / Yellow / Red) evaluator
│   └── gemini.ts              # Server-side @google/genai educational wellness assistant
├── flask_backend/
│   ├── app.py                 # Optional Python Flask + SQLite reference backend (port 5000)
│   └── requirements.txt       # Python dependencies
├── src/
│   ├── App.tsx                # 8-page workspace orchestrator & real-time demo polling
│   ├── types/astrohealth.ts   # Shared TypeScript domain interfaces
│   ├── data/missions.ts       # Mission environment & interactive body education data
│   ├── components/            # StarfieldBackground, NavigationShell, TelemetryChart, StatusBadge
│   └── pages/                 # Landing, Dashboard, Monitoring, InteractiveBody, Analytics, Assistant, Missions, Settings
└── astrohealth.db             # Auto-generated SQLite database (seeded on first run)
```

---

## Installation & Running in VS Code

### Option A: Primary Full-Stack Runtime (Node.js + Express + React + SQLite + Chart.js)

1. **Prerequisites:** Node.js `>= 20` and npm.
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables (optional for Gemini AI Assistant):**
   Copy `.env.example` to `.env` and set `GEMINI_API_KEY` if running outside AI Studio. (Without a key, the assistant gracefully provides built-in educational fallback explanations.)
4. **Start the development server on port 3000:**
   ```bash
   npm run dev
   ```
5. Open `http://localhost:3000` in your browser or VS Code Simple Browser.

### Option B: Optional Python Flask Reference Backend

If you want to run the Python Flask API (`flask_backend/app.py`) separately:

```bash
python3 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r flask_backend/requirements.txt
python flask_backend/app.py
```

---

## Testing Instructions

1. **Type Check & Production Build:**
   ```bash
   npm run lint
   npm run build
   ```
2. **API Verification:**
   - Health check: `curl http://localhost:3000/api/health`
   - Generate simulated reading: `curl -X POST http://localhost:3000/api/measurements/simulate -H "Content-Type: application/json" -d '{"injectAnomaly":true}'`
   - Submit manual reading:
     ```bash
     curl -X POST http://localhost:3000/api/measurements \
       -H "Content-Type: application/json" \
       -d '{"heart_rate":72,"systolic_bp":118,"diastolic_bp":76,"spo2":98.2,"temperature_c":36.7,"sleep_hours":7.5,"mood_score":8}'
     ```
   - Export CSV: `curl http://localhost:3000/api/export/csv -o records.csv`
3. **Interactive UI Verification:**
   - Toggle **Start Auto-Demo (5s)** on the Dashboard and confirm charts and timestamps update automatically without page reload.
   - Click **Test Alert Sample** to verify Yellow/Red notifications appear and can be acknowledged.
   - Switch between **Manual Only** and **Simulated Only** in Health Monitoring and Analytics.

---

## Deployment Instructions

1. Build the production frontend bundle:
   ```bash
   npm run build
   ```
2. Start the production server (`NODE_ENV=production` serves the compiled `dist/` bundle alongside the Express REST API and SQLite persistence):
   ```bash
   NODE_ENV=production npm start
   ```
3. Ensure `GEMINI_API_KEY` is configured as a server secret in your hosting environment.
