"""
AstroHealth — Optional Python Flask + SQLite Reference Backend
Mirrors the live TypeScript/Express API in /server.ts for teams running
the hackathon stack with Flask in VS Code.
"""

import csv
import io
import os
import random
import sqlite3
from datetime import datetime, timedelta, timezone
from flask import Flask, Response, jsonify, request
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "astrohealth.db")

DEFAULT_THRESHOLDS = [
    ("heart_rate", "Heart Rate", "BPM", 55, 95, 48, 115),
    ("systolic_bp", "Systolic Blood Pressure", "mmHg", 95, 130, 88, 145),
    ("diastolic_bp", "Diastolic Blood Pressure", "mmHg", 60, 85, 54, 95),
    ("spo2", "Blood Oxygen (SpO2)", "%", 95, 100, 91, 100),
    ("temperature_c", "Body Temperature", "°C", 36.2, 37.4, 35.6, 38.1),
    ("blood_glucose", "Blood Glucose", "mg/dL", 75, 130, 65, 165),
    ("sleep_hours", "Daily Sleep Duration", "hrs", 6.5, 9.0, 5.0, 10.5),
    ("mood_score", "Mood & Wellbeing", "/ 10", 6, 10, 4, 10),
]


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    conn = get_db()
    now_iso = datetime.now(timezone.utc).isoformat()
    with conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS astronaut_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                name TEXT NOT NULL,
                role TEXT NOT NULL,
                mission_name TEXT NOT NULL,
                mission_day INTEGER NOT NULL,
                active_environment TEXT NOT NULL,
                avatar_url TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS threshold_configs (
                metric_key TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                unit TEXT NOT NULL,
                normal_min REAL NOT NULL,
                normal_max REAL NOT NULL,
                attention_min REAL NOT NULL,
                attention_max REAL NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS measurements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                astronaut_id INTEGER NOT NULL DEFAULT 1,
                source TEXT NOT NULL CHECK (source IN ('manual', 'simulated')),
                environment TEXT NOT NULL CHECK (environment IN ('spacecraft', 'iss', 'moon', 'mars')),
                heart_rate REAL NOT NULL,
                systolic_bp REAL NOT NULL,
                diastolic_bp REAL NOT NULL,
                spo2 REAL NOT NULL,
                temperature_c REAL NOT NULL,
                blood_glucose REAL,
                sleep_hours REAL NOT NULL,
                mood_score INTEGER NOT NULL,
                activity_minutes INTEGER NOT NULL DEFAULT 45,
                status_level TEXT NOT NULL CHECK (status_level IN ('green', 'yellow', 'red')),
                notes TEXT,
                recorded_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                measurement_id INTEGER NOT NULL,
                metric_key TEXT NOT NULL,
                severity TEXT NOT NULL CHECK (severity IN ('yellow', 'red')),
                message TEXT NOT NULL,
                value_display TEXT NOT NULL,
                threshold_display TEXT NOT NULL,
                acknowledged INTEGER NOT NULL DEFAULT 0,
                source TEXT NOT NULL CHECK (source IN ('manual', 'simulated')),
                created_at TEXT NOT NULL,
                FOREIGN KEY (measurement_id) REFERENCES measurements(id) ON DELETE CASCADE
            );
            """
        )

        if not conn.execute("SELECT 1 FROM astronaut_profile WHERE id = 1").fetchone():
            conn.execute(
                """
                INSERT INTO astronaut_profile
                (id, name, role, mission_name, mission_day, active_environment, avatar_url, updated_at)
                VALUES (1, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "Cmdr. Elena Vance",
                    "Mission Commander & Biomedical Lead",
                    "Artemis-Orbital Endurance 04",
                    47,
                    "iss",
                    "/src/assets/images/astronaut_avatar_cmdr_1794679361952.jpg",
                    now_iso,
                ),
            )

        if conn.execute("SELECT COUNT(*) FROM threshold_configs").fetchone()[0] == 0:
            for item in DEFAULT_THRESHOLDS:
                conn.execute(
                    """
                    INSERT INTO threshold_configs
                    (metric_key, label, unit, normal_min, normal_max, attention_min, attention_max, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (*item, now_iso),
                )
    conn.close()


def evaluate_thresholds(conn: sqlite3.Connection, payload: dict) -> tuple[str, list[dict]]:
    rows = conn.execute("SELECT * FROM threshold_configs").fetchall()
    cfg_map = {r["metric_key"]: dict(r) for r in rows}
    alerts = []
    worst = "green"

    for key in [
        "heart_rate",
        "systolic_bp",
        "diastolic_bp",
        "spo2",
        "temperature_c",
        "blood_glucose",
        "sleep_hours",
        "mood_score",
    ]:
        val = payload.get(key)
        if val is None or key not in cfg_map:
            continue
        cfg = cfg_map[key]
        if val < cfg["attention_min"] or val > cfg["attention_max"]:
            worst = "red"
            alerts.append(
                {
                    "metric_key": key,
                    "severity": "red",
                    "message": f"{cfg['label']} ({val} {cfg['unit']}) crossed configured review limits. Consult the mission medical team.",
                    "value_display": f"{val} {cfg['unit']}",
                    "threshold_display": f"Configured range: {cfg['normal_min']}–{cfg['normal_max']} {cfg['unit']}",
                }
            )
        elif val < cfg["normal_min"] or val > cfg["normal_max"]:
            if worst == "green":
                worst = "yellow"
            alerts.append(
                {
                    "metric_key": key,
                    "severity": "yellow",
                    "message": f"{cfg['label']} ({val} {cfg['unit']}) is outside the nominal reference range.",
                    "value_display": f"{val} {cfg['unit']}",
                    "threshold_display": f"Configured range: {cfg['normal_min']}–{cfg['normal_max']} {cfg['unit']}",
                }
            )
    return worst, alerts


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "AstroHealth Flask API"})


@app.get("/api/measurements")
def list_measurements():
    source = request.args.get("source", "all")
    limit = min(500, max(1, int(request.args.get("limit", 100))))
    conn = get_db()
    if source in ("manual", "simulated"):
        rows = conn.execute(
            "SELECT * FROM measurements WHERE source = ? ORDER BY recorded_at DESC LIMIT ?",
            (source, limit),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM measurements ORDER BY recorded_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    conn.close()
    return jsonify({"measurements": [dict(r) for r in rows]})


@app.post("/api/measurements")
def add_measurement():
    data = request.get_json(silent=True) or {}
    conn = get_db()
    try:
        profile = conn.execute("SELECT * FROM astronaut_profile WHERE id = 1").fetchone()
        env = data.get("environment") or profile["active_environment"]
        status_level, alerts = evaluate_thresholds(conn, data)
        now_iso = datetime.now(timezone.utc).isoformat()
        with conn:
            cur = conn.execute(
                """
                INSERT INTO measurements (
                    astronaut_id, source, environment, heart_rate, systolic_bp, diastolic_bp,
                    spo2, temperature_c, blood_glucose, sleep_hours, mood_score, activity_minutes,
                    status_level, notes, recorded_at
                ) VALUES (1, 'manual', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    env,
                    float(data["heart_rate"]),
                    float(data["systolic_bp"]),
                    float(data["diastolic_bp"]),
                    float(data["spo2"]),
                    float(data["temperature_c"]),
                    float(data["blood_glucose"]) if data.get("blood_glucose") is not None else None,
                    float(data["sleep_hours"]),
                    int(data["mood_score"]),
                    int(data.get("activity_minutes", 60)),
                    status_level,
                    data.get("notes") or "Manual astronaut entry.",
                    now_iso,
                ),
            )
            measurement_id = cur.lastrowid
            for a in alerts:
                conn.execute(
                    """
                    INSERT INTO alerts (
                        measurement_id, metric_key, severity, message, value_display,
                        threshold_display, acknowledged, source, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, 0, 'manual', ?)
                    """,
                    (
                        measurement_id,
                        a["metric_key"],
                        a["severity"],
                        a["message"],
                        a["value_display"],
                        a["threshold_display"],
                        now_iso,
                    ),
                )
        row = conn.execute("SELECT * FROM measurements WHERE id = ?", (measurement_id,)).fetchone()
        return jsonify({"measurement": dict(row), "alertsCreated": alerts}), 201
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400
    finally:
        conn.close()


@app.post("/api/measurements/simulate")
def simulate_measurement():
    conn = get_db()
    profile = conn.execute("SELECT * FROM astronaut_profile WHERE id = 1").fetchone()
    payload = {
        "environment": profile["active_environment"],
        "heart_rate": round(random.uniform(62, 82)),
        "systolic_bp": round(random.uniform(110, 126)),
        "diastolic_bp": round(random.uniform(70, 82)),
        "spo2": round(random.uniform(96.8, 99.2), 1),
        "temperature_c": round(random.uniform(36.4, 37.1), 1),
        "blood_glucose": round(random.uniform(85, 112)),
        "sleep_hours": round(random.uniform(6.8, 8.2), 1),
        "mood_score": random.randint(7, 9),
        "activity_minutes": 85,
    }
    status_level, alerts = evaluate_thresholds(conn, payload)
    now_iso = datetime.now(timezone.utc).isoformat()
    with conn:
        cur = conn.execute(
            """
            INSERT INTO measurements (
                astronaut_id, source, environment, heart_rate, systolic_bp, diastolic_bp,
                spo2, temperature_c, blood_glucose, sleep_hours, mood_score, activity_minutes,
                status_level, notes, recorded_at
            ) VALUES (1, 'simulated', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload["environment"],
                payload["heart_rate"],
                payload["systolic_bp"],
                payload["diastolic_bp"],
                payload["spo2"],
                payload["temperature_c"],
                payload["blood_glucose"],
                payload["sleep_hours"],
                payload["mood_score"],
                payload["activity_minutes"],
                status_level,
                "Simulated Flask demonstration sample.",
                now_iso,
            ),
        )
        measurement_id = cur.lastrowid
    row = conn.execute("SELECT * FROM measurements WHERE id = ?", (measurement_id,)).fetchone()
    conn.close()
    return jsonify({"measurement": dict(row), "alertsCreated": alerts}), 201


@app.get("/api/export/csv")
def export_csv():
    conn = get_db()
    rows = conn.execute("SELECT * FROM measurements ORDER BY recorded_at DESC LIMIT 1000").fetchall()
    conn.close()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "id",
            "recorded_at",
            "source",
            "environment",
            "status_level",
            "heart_rate",
            "systolic_bp",
            "diastolic_bp",
            "spo2",
            "temperature_c",
            "blood_glucose",
            "sleep_hours",
            "mood_score",
            "activity_minutes",
            "notes",
        ]
    )
    for r in rows:
        writer.writerow([r[k] for k in r.keys() if k != "astronaut_id"])
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=astrohealth-records.csv"},
    )


if __name__ == "__main__":
    init_db()
    app.run(host="0.0.0.0", port=5000, debug=True)
