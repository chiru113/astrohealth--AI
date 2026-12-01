import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { DEFAULT_DEMO_THRESHOLDS, evaluateMeasurementThresholds } from './thresholds.ts';
import type {
  AppMode,
  AstronautProfile,
  BodyAnalysisResult,
  DailyHealthReport,
  DetectedBodyRegion,
  HealthAlert,
  HealthMeasurement,
  HealthRoutine,
  MeasurementSource,
  MissionEnvironmentId,
  ThresholdConfig,
  VideoAnalysisReport,
  VideoTimestampObservation,
} from '../src/types/astrohealth.ts';

function resolveDatabasePath(): string {
  if (process.env.ASTROHEALTH_DB_PATH) {
    return process.env.ASTROHEALTH_DB_PATH;
  }
  const cwdDb = path.resolve(process.cwd(), 'astrohealth.db');
  try {
    fs.accessSync(path.dirname(cwdDb), fs.constants.W_OK);
    return cwdDb;
  } catch {
    return '/tmp/astrohealth.db';
  }
}

const dbPath = resolveDatabasePath();
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS astronaut_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      mission_name TEXT NOT NULL,
      mission_day INTEGER NOT NULL,
      active_environment TEXT NOT NULL,
      app_mode TEXT NOT NULL DEFAULT 'space',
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
      respiratory_rate REAL DEFAULT 16,
      blood_glucose REAL,
      sleep_hours REAL NOT NULL,
      mood_score INTEGER NOT NULL,
      activity_minutes INTEGER NOT NULL DEFAULT 45,
      status_level TEXT NOT NULL CHECK (status_level IN ('green', 'yellow', 'red')),
      notes TEXT,
      recorded_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_measurements_recorded_at ON measurements(recorded_at);
    CREATE INDEX IF NOT EXISTS idx_measurements_source ON measurements(source);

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

    CREATE TABLE IF NOT EXISTS routines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      schedule_time TEXT NOT NULL,
      guidance TEXT NOT NULL,
      completed_today INTEGER NOT NULL DEFAULT 0,
      last_completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS assistant_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS body_detections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL CHECK (mode IN ('earth', 'space')),
      source_type TEXT NOT NULL,
      lighting_quality TEXT NOT NULL,
      summary TEXT NOT NULL,
      disclaimer TEXT NOT NULL,
      model_used TEXT NOT NULL,
      detections_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS video_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL CHECK (mode IN ('earth', 'space')),
      file_name TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      duration_seconds REAL NOT NULL,
      analyzed_frames_count INTEGER NOT NULL,
      processing_mode TEXT NOT NULL CHECK (processing_mode IN ('direct_video', 'extracted_frames')),
      model_used TEXT NOT NULL,
      summary TEXT NOT NULL,
      objects_json TEXT NOT NULL,
      activities_json TEXT NOT NULL,
      environmental_conditions TEXT NOT NULL,
      health_observations_json TEXT NOT NULL,
      unusual_events_json TEXT NOT NULL,
      insights_json TEXT NOT NULL,
      recommendations_json TEXT NOT NULL,
      timestamps_json TEXT NOT NULL,
      overall_confidence REAL NOT NULL,
      disclaimer TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe schema migrations for existing astrohealth.db files
  ensureColumn('astronaut_profile', 'app_mode', "TEXT NOT NULL DEFAULT 'space'");
  ensureColumn('measurements', 'respiratory_rate', 'REAL DEFAULT 16');

  // Backfill respiratory_rate on older seeded rows if null
  db.prepare('UPDATE measurements SET respiratory_rate = 16 WHERE respiratory_rate IS NULL').run();

  seedInitialData();
}

function seedInitialData(): void {
  const now = new Date();
  const nowIso = now.toISOString();

  const existingProfile = db.prepare('SELECT id FROM astronaut_profile WHERE id = 1').get();
  if (!existingProfile) {
    db.prepare(`
      INSERT INTO astronaut_profile (id, name, role, mission_name, mission_day, active_environment, app_mode, avatar_url, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Cmdr. Elena Vance',
      'Mission Commander & Biomedical Lead',
      'Artemis-Orbital Endurance 04',
      47,
      'iss',
      'space',
      '/src/assets/images/astronaut_avatar_cmdr_1794679361952.jpg',
      nowIso
    );
  }

  // Upsert any newly added default thresholds (e.g. respiratory_rate, activity_minutes) cleanly
  const insertThreshold = db.prepare(`
    INSERT OR IGNORE INTO threshold_configs (metric_key, label, unit, normal_min, normal_max, attention_min, attention_max, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const thresholdTx = db.transaction(() => {
    for (const t of DEFAULT_DEMO_THRESHOLDS) {
      insertThreshold.run(
        t.metric_key,
        t.label,
        t.unit,
        t.normal_min,
        t.normal_max,
        t.attention_min,
        t.attention_max,
        nowIso
      );
    }
  });
  thresholdTx();

  const routineCount = (db.prepare('SELECT COUNT(*) as cnt FROM routines').get() as { cnt: number }).cnt;
  if (routineCount === 0) {
    const insertRoutine = db.prepare(`
      INSERT INTO routines (category, title, schedule_time, guidance, completed_today, last_completed_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const initialRoutines = [
      ['sleep', 'Orbital Sleep Log & Circadian Check', '06:30 UTC', 'Record total rest hours and sleep quality after waking to monitor circadian alignment.', 1, nowIso],
      ['measurements', 'Morning Resting Vitals Entry', '07:15 UTC', 'Log resting heart rate, blood pressure, SpO2, respiratory rate, and temperature before daily operations.', 1, nowIso],
      ['hydration', 'Electrolyte & Fluid Intake Check (2.5L Target)', '12:00 UTC', 'Fluid shifts alter thirst perception; maintain scheduled water and electrolyte intake.', 0, null],
      ['exercise', 'ARED / Cardio Countermeasure Session (90 min)', '15:30 UTC', 'Complete resistive and aerobic training to protect bone density and cardiovascular conditioning.', 0, null],
      ['wellbeing', 'Evening Mood & Camera Alignment Check-in', '20:45 UTC', 'Log subjective mood score and brief notes for crew behavioral health and ground support.', 0, null],
    ];
    for (const r of initialRoutines) {
      insertRoutine.run(...r);
    }
  }

  const measurementCount = (db.prepare('SELECT COUNT(*) as cnt FROM measurements').get() as { cnt: number }).cnt;
  if (measurementCount === 0) {
    const thresholds = db.prepare('SELECT * FROM threshold_configs').all() as ThresholdConfig[];
    const insertMeasurement = db.prepare(`
      INSERT INTO measurements (
        astronaut_id, source, environment, heart_rate, systolic_bp, diastolic_bp,
        spo2, temperature_c, respiratory_rate, blood_glucose, sleep_hours, mood_score, activity_minutes,
        status_level, notes, recorded_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertAlert = db.prepare(`
      INSERT INTO alerts (
        measurement_id, metric_key, severity, message, value_display, threshold_display,
        acknowledged, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const environments: MissionEnvironmentId[] = ['spacecraft', 'iss', 'iss', 'moon', 'mars'];

    const tx = db.transaction(() => {
      for (let i = 41; i >= 0; i--) {
        const isRecent24h = i < 12;
        const offsetMs = isRecent24h
          ? i * 2 * 60 * 60 * 1000
          : (1 + (i - 12)) * 24 * 60 * 60 * 1000;
        const ts = new Date(now.getTime() - offsetMs).toISOString();

        const isManual = i % 5 === 0 || i === 1;
        const source: MeasurementSource = isManual ? 'manual' : 'simulated';
        const env: MissionEnvironmentId = i < 16 ? 'iss' : environments[i % environments.length];

        const wave = Math.sin(i * 0.65);
        let hr = Math.round(68 + wave * 7 + (i % 3));
        let sys = Math.round(116 + wave * 6);
        let dia = Math.round(74 + wave * 4);
        let spo2 = Number((97.8 + Math.cos(i * 0.4) * 0.8).toFixed(1));
        let temp = Number((36.7 + Math.sin(i * 0.3) * 0.2).toFixed(1));
        let respRate = Math.round(15 + Math.sin(i * 0.5) * 2);
        let glucose = Math.round(94 + Math.cos(i * 0.5) * 10);
        let sleep = Number((7.2 + Math.sin(i * 0.45) * 0.6).toFixed(1));
        let mood = Math.min(10, Math.max(6, Math.round(8 + Math.sin(i * 0.35))));
        const activity = isManual ? 90 : 75 + (i % 4) * 10;

        let notes = isManual
          ? 'Manual validated entry logged during scheduled biomedical check.'
          : 'DEMO: Simulated demonstration telemetry sample.';

        if (i === 4) {
          hr = 104;
          respRate = 22;
          sleep = 5.4;
          notes = 'DEMO: Simulated post-EVA recovery check showing elevated heart and respiratory rate.';
        } else if (i === 18) {
          spo2 = 93.2;
          mood = 5;
          notes = 'DEMO: Simulated cabin CO2 scrubber maintenance drill sample (elevated exertion).';
        }

        const evalResult = evaluateMeasurementThresholds(
          {
            heart_rate: hr,
            systolic_bp: sys,
            diastolic_bp: dia,
            spo2,
            temperature_c: temp,
            respiratory_rate: respRate,
            blood_glucose: glucose,
            sleep_hours: sleep,
            mood_score: mood,
            activity_minutes: activity,
          },
          thresholds
        );

        const info = insertMeasurement.run(
          source,
          env,
          hr,
          sys,
          dia,
          spo2,
          temp,
          respRate,
          glucose,
          sleep,
          mood,
          activity,
          evalResult.status_level,
          notes,
          ts
        );

        const measurementId = Number(info.lastInsertRowid);
        for (const alert of evalResult.alerts) {
          insertAlert.run(
            measurementId,
            alert.metric_key,
            alert.severity,
            alert.message,
            alert.value_display,
            alert.threshold_display,
            i > 6 ? 1 : 0,
            source,
            ts
          );
        }
      }
    });
    tx();
  }

  const msgCount = (db.prepare('SELECT COUNT(*) as cnt FROM assistant_messages').get() as { cnt: number }).cnt;
  if (msgCount === 0) {
    db.prepare(`
      INSERT INTO assistant_messages (role, content, created_at)
      VALUES (?, ?, ?)
    `).run(
      'assistant',
      'Welcome to the AstroHealth AI Educational Assistant. I can explain body-region detection results, vital sign ranges (Normal, High, Low, Unavailable), differences between Earth and Space health monitoring, and general astronaut wellness. Note: I never provide medical diagnoses or claim body parts are medically normal from camera images.',
      nowIso
    );
  }
}

export function getProfile(): AstronautProfile {
  return db.prepare('SELECT * FROM astronaut_profile WHERE id = 1').get() as AstronautProfile;
}

export function getThresholds(): ThresholdConfig[] {
  return db.prepare('SELECT * FROM threshold_configs ORDER BY metric_key ASC').all() as ThresholdConfig[];
}

export function getRoutines(): HealthRoutine[] {
  return db.prepare('SELECT * FROM routines ORDER BY id ASC').all() as HealthRoutine[];
}

export function getActiveAlerts(limit = 20): HealthAlert[] {
  return db
    .prepare('SELECT * FROM alerts ORDER BY acknowledged ASC, created_at DESC LIMIT ?')
    .all(limit) as HealthAlert[];
}

export function getMeasurements(options?: {
  source?: 'all' | MeasurementSource;
  environment?: string;
  limit?: number;
}): HealthMeasurement[] {
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (options?.source && options.source !== 'all') {
    clauses.push('source = ?');
    params.push(options.source);
  }
  if (options?.environment && options.environment !== 'all') {
    clauses.push('environment = ?');
    params.push(options.environment);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = options?.limit ?? 100;
  params.push(limit);

  return db
    .prepare(`SELECT * FROM measurements ${where} ORDER BY recorded_at DESC LIMIT ?`)
    .all(...params) as HealthMeasurement[];
}

export function recordMeasurement(input: {
  source: MeasurementSource;
  environment: MissionEnvironmentId;
  heart_rate: number;
  systolic_bp: number;
  diastolic_bp: number;
  spo2: number;
  temperature_c: number;
  respiratory_rate: number | null;
  blood_glucose: number | null;
  sleep_hours: number;
  mood_score: number;
  activity_minutes: number;
  notes?: string;
  recorded_at?: string;
}): { measurement: HealthMeasurement; alertsCreated: HealthAlert[] } {
  const thresholds = getThresholds();
  const evaluated = evaluateMeasurementThresholds(input, thresholds);
  const ts = input.recorded_at ?? new Date().toISOString();

  const tx = db.transaction(() => {
    const info = db
      .prepare(`
        INSERT INTO measurements (
          astronaut_id, source, environment, heart_rate, systolic_bp, diastolic_bp,
          spo2, temperature_c, respiratory_rate, blood_glucose, sleep_hours, mood_score, activity_minutes,
          status_level, notes, recorded_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.source,
        input.environment,
        input.heart_rate,
        input.systolic_bp,
        input.diastolic_bp,
        input.spo2,
        input.temperature_c,
        input.respiratory_rate,
        input.blood_glucose,
        input.sleep_hours,
        input.mood_score,
        input.activity_minutes,
        evaluated.status_level,
        input.notes ?? null,
        ts
      );

    const measurementId = Number(info.lastInsertRowid);
    const createdAlerts: HealthAlert[] = [];

    const insertAlert = db.prepare(`
      INSERT INTO alerts (
        measurement_id, metric_key, severity, message, value_display, threshold_display,
        acknowledged, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);

    for (const a of evaluated.alerts) {
      const alertInfo = insertAlert.run(
        measurementId,
        a.metric_key,
        a.severity,
        a.message,
        a.value_display,
        a.threshold_display,
        input.source,
        ts
      );
      createdAlerts.push(
        db.prepare('SELECT * FROM alerts WHERE id = ?').get(Number(alertInfo.lastInsertRowid)) as HealthAlert
      );
    }

    const measurement = db.prepare('SELECT * FROM measurements WHERE id = ?').get(measurementId) as HealthMeasurement;
    return { measurement, alertsCreated: createdAlerts };
  });

  return tx();
}

export function saveBodyDetection(result: BodyAnalysisResult): BodyAnalysisResult {
  const info = db
    .prepare(`
      INSERT INTO body_detections (
        mode, source_type, lighting_quality, summary, disclaimer, model_used, detections_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      result.mode,
      result.sourceType,
      result.lightingQuality,
      result.summary,
      result.disclaimer,
      result.modelUsed,
      JSON.stringify(result.detections),
      result.createdAt
    );

  return {
    ...result,
    id: Number(info.lastInsertRowid),
  };
}

export function getRecentBodyDetections(limit = 10): BodyAnalysisResult[] {
  const rows = db
    .prepare('SELECT * FROM body_detections ORDER BY created_at DESC LIMIT ?')
    .all(limit) as {
      id: number;
      mode: AppMode;
      source_type: 'camera_frame' | 'captured_photo' | 'uploaded_image';
      lighting_quality: string;
      summary: string;
      disclaimer: string;
      model_used: string;
      detections_json: string;
      created_at: string;
    }[];

  return rows.map((r) => ({
    id: r.id,
    mode: r.mode,
    sourceType: r.source_type,
    lightingQuality: r.lighting_quality,
    summary: r.summary,
    disclaimer: r.disclaimer,
    modelUsed: r.model_used,
    detections: JSON.parse(r.detections_json) as DetectedBodyRegion[],
    createdAt: r.created_at,
  }));
}

export function getDailyHealthReport(): DailyHealthReport {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const rows = db
    .prepare('SELECT * FROM measurements WHERE recorded_at >= ? ORDER BY recorded_at DESC')
    .all(since) as HealthMeasurement[];

  const routines = getRoutines();
  const activeAlertsCount = (
    db.prepare('SELECT COUNT(*) as cnt FROM alerts WHERE acknowledged = 0').get() as { cnt: number }
  ).cnt;
  const bodyScansToday = (
    db.prepare('SELECT COUNT(*) as cnt FROM body_detections WHERE created_at >= ?').get(since) as {
      cnt: number;
    }
  ).cnt;

  const avg = (vals: (number | null | undefined)[]) => {
    const clean = vals.filter((v): v is number => v !== null && v !== undefined && Number.isFinite(v));
    if (clean.length === 0) return null;
    return Number((clean.reduce((a, b) => a + b, 0) / clean.length).toFixed(1));
  };

  return {
    date: new Date().toISOString().slice(0, 10),
    totalEntries: rows.length,
    manualEntries: rows.filter((r) => r.source === 'manual').length,
    simulatedDemoEntries: rows.filter((r) => r.source === 'simulated').length,
    normalReadings: rows.filter((r) => r.status_level === 'green').length,
    warningOrOutReadings: rows.filter((r) => r.status_level !== 'green').length,
    routinesCompleted: routines.filter((r) => r.completed_today === 1).length,
    routinesTotal: routines.length,
    bodyScansToday,
    activeAlertsCount,
    averages: {
      heart_rate: avg(rows.map((r) => r.heart_rate)),
      spo2: avg(rows.map((r) => r.spo2)),
      temperature_c: avg(rows.map((r) => r.temperature_c)),
      respiratory_rate: avg(rows.map((r) => r.respiratory_rate)),
      systolic_bp: avg(rows.map((r) => r.systolic_bp)),
      activity_minutes: avg(rows.map((r) => r.activity_minutes)),
    },
  };
}

export function saveVideoAnalysis(report: VideoAnalysisReport): VideoAnalysisReport {
  const sanitizedTimestamps = report.timestampedObservations.map((t) => ({
    frameIndex: t.frameIndex,
    timestampSec: t.timestampSec,
    timestampFormatted: t.timestampFormatted,
    category: t.category,
    observation: t.observation,
    visibleObjects: t.visibleObjects ?? [],
    confidence: typeof t.confidence === 'number' ? t.confidence : null,
  }));

  const storedOverallConf =
    typeof report.overallConfidence === 'number' && Number.isFinite(report.overallConfidence)
      ? report.overallConfidence
      : -1;

  const info = db
    .prepare(`
      INSERT INTO video_analyses (
        mode, file_name, file_size_bytes, mime_type, duration_seconds,
        analyzed_frames_count, processing_mode, model_used, summary,
        objects_json, activities_json, environmental_conditions,
        health_observations_json, unusual_events_json, insights_json,
        recommendations_json, timestamps_json, overall_confidence, disclaimer, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      report.mode,
      report.fileName,
      report.fileSizeBytes,
      report.mimeType,
      report.durationSeconds,
      report.analyzedFramesCount,
      report.processingMode,
      report.modelUsed,
      report.summary,
      JSON.stringify(report.objectsOrEntities),
      JSON.stringify(report.activitiesOrEvents),
      report.environmentalConditions,
      JSON.stringify(report.healthOrMissionObservations),
      JSON.stringify(report.unusualEvents),
      JSON.stringify(report.insights),
      JSON.stringify(report.recommendations),
      JSON.stringify(sanitizedTimestamps),
      storedOverallConf,
      report.disclaimer,
      report.createdAt
    );

  return {
    ...report,
    id: Number(info.lastInsertRowid),
  };
}

export function getRecentVideoAnalyses(mode?: AppMode, limit = 15): VideoAnalysisReport[] {
  const sql = mode
    ? 'SELECT * FROM video_analyses WHERE mode = ? ORDER BY created_at DESC LIMIT ?'
    : 'SELECT * FROM video_analyses ORDER BY created_at DESC LIMIT ?';

  const rows = (mode ? db.prepare(sql).all(mode, limit) : db.prepare(sql).all(limit)) as {
    id: number;
    mode: AppMode;
    file_name: string;
    file_size_bytes: number;
    mime_type: string;
    duration_seconds: number;
    analyzed_frames_count: number;
    processing_mode: 'direct_video' | 'extracted_frames';
    model_used: string;
    summary: string;
    objects_json: string;
    activities_json: string;
    environmental_conditions: string;
    health_observations_json: string;
    unusual_events_json: string;
    insights_json: string;
    recommendations_json: string;
    timestamps_json: string;
    overall_confidence: number;
    disclaimer: string;
    created_at: string;
  }[];

  return rows.map((r) => ({
    id: r.id,
    mode: r.mode,
    fileName: r.file_name,
    fileSizeBytes: r.file_size_bytes,
    mimeType: r.mime_type,
    durationSeconds: r.duration_seconds,
    analyzedFramesCount: r.analyzed_frames_count,
    processingMode: r.processing_mode,
    modelUsed: r.model_used,
    summary: r.summary,
    objectsOrEntities: JSON.parse(r.objects_json) as string[],
    activitiesOrEvents: JSON.parse(r.activities_json) as string[],
    environmentalConditions: r.environmental_conditions,
    healthOrMissionObservations: JSON.parse(r.health_observations_json) as string[],
    unusualEvents: JSON.parse(r.unusual_events_json) as string[],
    insights: JSON.parse(r.insights_json) as string[],
    recommendations: JSON.parse(r.recommendations_json) as string[],
    timestampedObservations: JSON.parse(r.timestamps_json) as VideoTimestampObservation[],
    overallConfidence:
      typeof r.overall_confidence === 'number' && r.overall_confidence >= 0
        ? r.overall_confidence
        : null,
    disclaimer: r.disclaimer,
    createdAt: r.created_at,
  }));
}

export function deleteVideoAnalysis(id: number): boolean {
  const info = db.prepare('DELETE FROM video_analyses WHERE id = ?').run(id);
  return info.changes > 0;
}
