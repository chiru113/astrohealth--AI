import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import multer from 'multer';
import os from 'os';
import path from 'path';
import {
  db,
  deleteVideoAnalysis,
  getActiveAlerts,
  getDailyHealthReport,
  getMeasurements,
  getProfile,
  getRecentBodyDetections,
  getRecentVideoAnalyses,
  getRoutines,
  getThresholds,
  initializeDatabase,
  recordMeasurement,
  saveBodyDetection,
  saveVideoAnalysis,
} from './server/db.ts';
import { DEFAULT_DEMO_THRESHOLDS } from './server/thresholds.ts';
import {
  analyzeBodyRegionsWithGemini,
  analyzeVideoWithGemini,
  generateWellnessResponse,
} from './server/gemini.ts';
import type { ExtractedVideoFrameInput } from './server/gemini.ts';
import type {
  AppMode,
  AssistantMessage,
  HealthMeasurement,
  MeasurementSource,
  MissionEnvironmentId,
} from './src/types/astrohealth.ts';

dotenv.config();

initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '6mb' }));

const VIDEO_UPLOAD_DIR = path.join(os.tmpdir(), 'astrohealth-video-uploads');
fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });

const ALLOWED_VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.webm']);
const ALLOWED_FRAME_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const frameUpload = multer({
  dest: VIDEO_UPLOAD_DIR,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB max per extracted frame image
    files: 20,
    fieldSize: 16 * 1024 * 1024, // allow base64 framesJson fallback up to 16 MB
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    if (ALLOWED_FRAME_IMAGE_MIMES.has(mime)) {
      cb(null, true);
    } else {
      cb(new Error('Extracted frames must be JPEG, PNG, or WEBP images.'));
    }
  },
});

const VALID_ENVS: MissionEnvironmentId[] = ['spacecraft', 'iss', 'moon', 'mars'];
const VALID_MODES: AppMode[] = ['earth', 'space'];

function clampNumber(val: unknown, min: number, max: number, field: string): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new Error(`${field} must be a valid number between ${min} and ${max}.`);
  }
  return n;
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'AstroHealth AI API', timestamp: new Date().toISOString() });
});

// Aggregated dashboard payload
app.get('/api/dashboard', (_req, res) => {
  try {
    const profile = getProfile();
    const thresholds = getThresholds();
    const routines = getRoutines();
    const activeAlerts = getActiveAlerts(25);
    const recentBodyScans = getRecentBodyDetections(8);
    const recentVideoReports = getRecentVideoAnalyses(undefined, 8);
    const dailyReport = getDailyHealthReport();

    const latestMeasurement =
      (db.prepare('SELECT * FROM measurements ORDER BY recorded_at DESC LIMIT 1').get() as
        | HealthMeasurement
        | undefined) ?? null;
    const latestManual =
      (db
        .prepare("SELECT * FROM measurements WHERE source = 'manual' ORDER BY recorded_at DESC LIMIT 1")
        .get() as HealthMeasurement | undefined) ?? null;
    const latestSimulated =
      (db
        .prepare("SELECT * FROM measurements WHERE source = 'simulated' ORDER BY recorded_at DESC LIMIT 1")
        .get() as HealthMeasurement | undefined) ?? null;

    const recentMeasurements = db
      .prepare('SELECT * FROM measurements ORDER BY recorded_at DESC LIMIT 20')
      .all() as HealthMeasurement[];

    const countsRow = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN source = 'manual' THEN 1 ELSE 0 END) as manual,
          SUM(CASE WHEN source = 'simulated' THEN 1 ELSE 0 END) as simulated
        FROM measurements
      `)
      .get() as { total: number; manual: number | null; simulated: number | null };

    const unackedRow = db
      .prepare('SELECT COUNT(*) as cnt FROM alerts WHERE acknowledged = 0')
      .get() as { cnt: number };

    res.json({
      profile,
      latestMeasurement,
      latestManual,
      latestSimulated,
      recentMeasurements: recentMeasurements.reverse(),
      activeAlerts,
      thresholds,
      routines,
      recentBodyScans,
      recentVideoReports,
      dailyReport,
      counts: {
        total: countsRow.total ?? 0,
        manual: countsRow.manual ?? 0,
        simulated: countsRow.simulated ?? 0,
        unacknowledgedAlerts: unackedRow.cnt ?? 0,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load dashboard data.' });
  }
});

// List historical measurements
app.get('/api/measurements', (req, res) => {
  try {
    const sourceParam = String(req.query.source ?? 'all');
    const source: 'all' | MeasurementSource =
      sourceParam === 'manual' || sourceParam === 'simulated' ? sourceParam : 'all';
    const environment = String(req.query.environment ?? 'all');
    const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 100) || 100));

    const rows = getMeasurements({ source, environment, limit });
    res.json({ measurements: rows });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch measurements.' });
  }
});

// Add manual health measurement
app.post('/api/measurements', (req, res) => {
  try {
    const profile = getProfile();
    const body = req.body ?? {};
    const env: MissionEnvironmentId = VALID_ENVS.includes(body.environment)
      ? body.environment
      : profile.active_environment;

    const heart_rate = clampNumber(body.heart_rate, 25, 220, 'Heart Rate');
    const systolic_bp = clampNumber(body.systolic_bp, 60, 240, 'Systolic Blood Pressure');
    const diastolic_bp = clampNumber(body.diastolic_bp, 35, 150, 'Diastolic Blood Pressure');
    const spo2 = clampNumber(body.spo2, 65, 100, 'Blood Oxygen (SpO2)');
    const temperature_c = clampNumber(body.temperature_c, 32, 42, 'Body Temperature');
    const respiratory_rate =
      body.respiratory_rate === null || body.respiratory_rate === undefined || body.respiratory_rate === ''
        ? 16
        : clampNumber(body.respiratory_rate, 6, 45, 'Respiratory Rate');
    const blood_glucose =
      body.blood_glucose === null || body.blood_glucose === undefined || body.blood_glucose === ''
        ? null
        : clampNumber(body.blood_glucose, 30, 500, 'Blood Glucose');
    const sleep_hours = clampNumber(body.sleep_hours, 0, 24, 'Daily Sleep Hours');
    const mood_score = Math.round(clampNumber(body.mood_score, 1, 10, 'Mood & Wellbeing'));
    const activity_minutes =
      body.activity_minutes === undefined || body.activity_minutes === ''
        ? 60
        : Math.round(clampNumber(body.activity_minutes, 0, 600, 'Physical Activity Minutes'));
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

    const result = recordMeasurement({
      source: 'manual',
      environment: env,
      heart_rate,
      systolic_bp,
      diastolic_bp,
      spo2,
      temperature_c,
      respiratory_rate,
      blood_glucose,
      sleep_hours,
      mood_score,
      activity_minutes,
      notes: notes || 'Validated manual sensor/crew entry.',
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid measurement payload.' });
  }
});

// Generate simulated demonstration sample (strictly tagged source='simulated')
app.post('/api/measurements/simulate', (req, res) => {
  try {
    const profile = getProfile();
    const env: MissionEnvironmentId = VALID_ENVS.includes(req.body?.environment)
      ? req.body.environment
      : profile.active_environment;
    const injectAnomaly = Boolean(req.body?.injectAnomaly);

    const last = db
      .prepare('SELECT * FROM measurements ORDER BY recorded_at DESC LIMIT 1')
      .get() as HealthMeasurement | undefined;

    const jitter = (base: number, span: number) => base + (Math.random() * 2 - 1) * span;

    const envHrBias = env === 'mars' ? 2 : env === 'moon' ? 1 : 0;
    let heart_rate = Math.round(
      Math.min(105, Math.max(54, jitter((last?.heart_rate ?? 68) + envHrBias * 0.2, 3.5)))
    );
    let systolic_bp = Math.round(Math.min(138, Math.max(96, jitter(last?.systolic_bp ?? 116, 3))));
    let diastolic_bp = Math.round(Math.min(88, Math.max(60, jitter(last?.diastolic_bp ?? 74, 2))));
    let spo2 = Number(Math.min(99.5, Math.max(94.5, jitter(last?.spo2 ?? 97.9, 0.4))).toFixed(1));
    let temperature_c = Number(
      Math.min(37.5, Math.max(36.2, jitter(last?.temperature_c ?? 36.7, 0.12))).toFixed(1)
    );
    let respiratory_rate = Math.round(
      Math.min(24, Math.max(12, jitter(last?.respiratory_rate ?? 16, 1.4)))
    );
    let blood_glucose = Math.round(Math.min(135, Math.max(78, jitter(last?.blood_glucose ?? 95, 5))));
    let sleep_hours = Number(
      Math.min(8.8, Math.max(6.2, jitter(last?.sleep_hours ?? 7.3, 0.25))).toFixed(1)
    );
    let mood_score = Math.min(10, Math.max(6, Math.round(jitter(last?.mood_score ?? 8, 1))));
    const activity_minutes = last?.activity_minutes ?? 85;
    let notes = `DEMO: Simulated demonstration sample (${profile.app_mode.toUpperCase()} mode · ${env.toUpperCase()}). Not live hardware.`;

    if (injectAnomaly) {
      const scenario = Math.floor(Math.random() * 3);
      if (scenario === 0) {
        heart_rate = 119;
        systolic_bp = 148;
        respiratory_rate = 25;
        notes = 'DEMO: Simulated anomaly drill — elevated cardiovascular & respiratory load.';
      } else if (scenario === 1) {
        spo2 = 90.4;
        respiratory_rate = 27;
        notes = 'DEMO: Simulated anomaly drill — reduced SpO2 and elevated respiratory rate.';
      } else {
        temperature_c = 38.3;
        sleep_hours = 4.6;
        mood_score = 4;
        notes = 'DEMO: Simulated anomaly drill — elevated body temperature and acute sleep deficit.';
      }
    }

    const result = recordMeasurement({
      source: 'simulated',
      environment: env,
      heart_rate,
      systolic_bp,
      diastolic_bp,
      spo2,
      temperature_c,
      respiratory_rate,
      blood_glucose,
      sleep_hours,
      mood_score,
      activity_minutes,
      notes,
    });

    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Simulation failed.' });
  }
});

// AI Body Part Detection endpoint
app.get('/api/vision/history', (_req, res) => {
  try {
    res.json({ scans: getRecentBodyDetections(12) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch vision history.' });
  }
});

app.post('/api/vision/analyze-body', async (req, res) => {
  try {
    const profile = getProfile();
    const imageBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64 : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'image/jpeg';
    const mode: AppMode = VALID_MODES.includes(req.body?.mode) ? req.body.mode : profile.app_mode;
    const sourceType =
      req.body?.sourceType === 'captured_photo' || req.body?.sourceType === 'uploaded_image'
        ? req.body.sourceType
        : 'camera_frame';

    if (!imageBase64 || imageBase64.length < 100) {
      return res.status(400).json({ error: 'A valid image frame is required for body-region detection.' });
    }

    const analysis = await analyzeBodyRegionsWithGemini({
      imageBase64,
      mimeType,
      mode,
      sourceType,
    });

    const saved = saveBodyDetection(analysis);
    res.status(201).json({ analysis: saved });
  } catch (err) {
    const statusCode =
      typeof (err as Error & { statusCode?: number })?.statusCode === 'number'
        ? (err as Error & { statusCode: number }).statusCode
        : 500;
    res.status(statusCode).json({
      error: err instanceof Error ? err.message : 'Failed to analyze body regions in image.',
    });
  }
});

// AI Video Upload & Analysis endpoints (Earth & Space)
app.get('/api/video/history', (req, res) => {
  try {
    const modeParam = req.query.mode;
    const mode: AppMode | undefined =
      modeParam === 'earth' || modeParam === 'space' ? modeParam : undefined;
    res.json({ reports: getRecentVideoAnalyses(mode, 20) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load video reports.' });
  }
});

app.delete('/api/video/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: 'Invalid video report ID.' });
    }
    const deleted = deleteVideoAnalysis(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Video report not found.' });
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete video report.' });
  }
});

app.post('/api/video/analyze', (req, res) => {
  frameUpload.array('frameFiles', 20)(req, res, async (uploadErr) => {
    if (uploadErr) {
      const msg =
        uploadErr instanceof multer.MulterError && uploadErr.code === 'LIMIT_FILE_SIZE'
          ? 'An extracted frame image exceeded the 8 MB limit.'
          : uploadErr instanceof Error
            ? uploadErr.message
            : 'Frame upload failed.';
      return res.status(400).json({ error: msg });
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    try {
      const profile = getProfile();
      const body = req.body ?? {};
      const mode: AppMode = VALID_MODES.includes(body.mode) ? body.mode : profile.app_mode;
      const fileName =
        typeof body.fileName === 'string' && body.fileName.trim() ? body.fileName.trim() : '';

      if (!fileName) {
        return res.status(400).json({ error: 'Video fileName is required.' });
      }

      const ext = path.extname(fileName).toLowerCase();
      if (!ALLOWED_VIDEO_EXTENSIONS.has(ext)) {
        return res
          .status(400)
          .json({ error: 'Unsupported video format. Only MP4, MOV, and WEBM are allowed.' });
      }

      const rawMime = String(body.mimeType ?? '').toLowerCase();
      const mimeType =
        ext === '.mov'
          ? 'video/quicktime'
          : ext === '.webm'
            ? 'video/webm'
            : rawMime === 'video/mp4' || rawMime === 'video/webm' || rawMime === 'video/quicktime'
              ? rawMime
              : 'video/mp4';

      const fileSizeBytes = Number(body.fileSizeBytes) || 0;
      const durationSeconds = Math.max(0, Number(body.durationSeconds) || 0);

      let frames: ExtractedVideoFrameInput[] = [];

      // Path 1: Multipart image files + frameMetaJson (preferred binary image transport)
      if (uploadedFiles.length > 0) {
        let metaList: Array<{
          frameIndex?: number;
          timestampSec?: number;
          timestampFormatted?: string;
        }> = [];
        if (typeof body.frameMetaJson === 'string' && body.frameMetaJson.trim()) {
          try {
            const parsedMeta = JSON.parse(body.frameMetaJson) as unknown;
            if (Array.isArray(parsedMeta)) {
              metaList = parsedMeta;
            }
          } catch {
            return res.status(400).json({ error: 'Invalid frameMetaJson payload.' });
          }
        }

        for (let i = 0; i < uploadedFiles.length; i++) {
          const f = uploadedFiles[i];
          const buf = await fs.promises.readFile(f.path);
          if (buf.length === 0) continue;
          const meta = metaList[i] ?? {};
          const frameMime = ALLOWED_FRAME_IMAGE_MIMES.has(f.mimetype) ? f.mimetype : 'image/jpeg';
          const tsSec = Number(meta.timestampSec) || 0;
          frames.push({
            frameIndex: typeof meta.frameIndex === 'number' ? meta.frameIndex : i + 1,
            timestampSec: tsSec,
            timestampFormatted:
              typeof meta.timestampFormatted === 'string' && meta.timestampFormatted.trim()
                ? meta.timestampFormatted.trim()
                : '00:00',
            mimeType: frameMime,
            dataUrl: `data:${frameMime};base64,${buf.toString('base64')}`,
          });
        }
      }

      // Path 2: JSON / framesJson fallback
      if (frames.length === 0 && typeof body.framesJson === 'string' && body.framesJson.trim()) {
        try {
          const parsedFrames = JSON.parse(body.framesJson) as unknown;
          if (Array.isArray(parsedFrames)) {
            frames = parsedFrames
              .filter(
                (f): f is ExtractedVideoFrameInput =>
                  Boolean(
                    f &&
                      typeof f === 'object' &&
                      typeof (f as ExtractedVideoFrameInput).dataUrl === 'string'
                  )
              )
              .slice(0, 16);
          }
        } catch {
          return res.status(400).json({ error: 'Invalid framesJson payload.' });
        }
      }

      if (frames.length === 0) {
        return res.status(400).json({
          error: 'No extracted video frames were received. Please select at least one frame to analyze.',
        });
      }

      const report = await analyzeVideoWithGemini({
        mode,
        fileName,
        fileSizeBytes,
        mimeType,
        durationSeconds,
        frames,
      });

      const saved = saveVideoAnalysis(report);
      res.status(201).json({ report: saved });
    } catch (err) {
      const statusCode =
        typeof (err as Error & { statusCode?: number })?.statusCode === 'number'
          ? (err as Error & { statusCode?: number }).statusCode!
          : 500;
      res.status(statusCode).json({
        error: err instanceof Error ? err.message : 'Failed to analyze extracted video frames.',
      });
    } finally {
      await Promise.all(
        uploadedFiles.map((f) => fs.promises.unlink(f.path).catch(() => {}))
      );
    }
  });
});

// Daily Health Reports endpoint
app.get('/api/reports/daily', (_req, res) => {
  try {
    res.json({ report: getDailyHealthReport() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate daily report.' });
  }
});

// Analytics endpoint (daily / weekly / monthly + previous period comparison)
app.get('/api/analytics', (req, res) => {
  try {
    const rangeParam = String(req.query.range ?? 'weekly');
    const range: 'daily' | 'weekly' | 'monthly' =
      rangeParam === 'daily' || rangeParam === 'monthly' ? rangeParam : 'weekly';

    const sourceParam = String(req.query.source ?? 'all');
    const source: 'all' | MeasurementSource =
      sourceParam === 'manual' || sourceParam === 'simulated' ? sourceParam : 'all';

    const now = Date.now();
    const windowMs =
      range === 'daily'
        ? 24 * 60 * 60 * 1000
        : range === 'weekly'
          ? 7 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000;

    const currentStart = new Date(now - windowMs).toISOString();
    const prevStart = new Date(now - windowMs * 2).toISOString();

    const sourceFilter = source === 'all' ? '' : 'AND source = ?';
    const currentParams: unknown[] = source === 'all' ? [currentStart] : [currentStart, source];
    const prevParams: unknown[] =
      source === 'all' ? [prevStart, currentStart] : [prevStart, currentStart, source];

    const measurements = db
      .prepare(
        `SELECT * FROM measurements WHERE recorded_at >= ? ${sourceFilter} ORDER BY recorded_at ASC`
      )
      .all(...currentParams) as HealthMeasurement[];

    const previousRows = db
      .prepare(
        `SELECT * FROM measurements WHERE recorded_at >= ? AND recorded_at < ? ${sourceFilter} ORDER BY recorded_at ASC`
      )
      .all(...prevParams) as HealthMeasurement[];

    const computeAvg = (rows: HealthMeasurement[]) => {
      if (rows.length === 0) {
        return {
          heart_rate: 0,
          systolic_bp: 0,
          spo2: 0,
          temperature_c: 0,
          respiratory_rate: 0,
          sleep_hours: 0,
          mood_score: 0,
        };
      }
      const sum = rows.reduce(
        (acc, r) => {
          acc.heart_rate += r.heart_rate;
          acc.systolic_bp += r.systolic_bp;
          acc.spo2 += r.spo2;
          acc.temperature_c += r.temperature_c;
          acc.respiratory_rate += r.respiratory_rate ?? 16;
          acc.sleep_hours += r.sleep_hours;
          acc.mood_score += r.mood_score;
          return acc;
        },
        {
          heart_rate: 0,
          systolic_bp: 0,
          spo2: 0,
          temperature_c: 0,
          respiratory_rate: 0,
          sleep_hours: 0,
          mood_score: 0,
        }
      );
      const n = rows.length;
      return {
        heart_rate: Number((sum.heart_rate / n).toFixed(1)),
        systolic_bp: Number((sum.systolic_bp / n).toFixed(1)),
        spo2: Number((sum.spo2 / n).toFixed(1)),
        temperature_c: Number((sum.temperature_c / n).toFixed(2)),
        respiratory_rate: Number((sum.respiratory_rate / n).toFixed(1)),
        sleep_hours: Number((sum.sleep_hours / n).toFixed(1)),
        mood_score: Number((sum.mood_score / n).toFixed(1)),
      };
    };

    const anomalies = measurements.filter((m) => m.status_level !== 'green').reverse();

    res.json({
      range,
      source,
      measurements,
      anomalies,
      comparison: {
        currentAvg: computeAvg(measurements),
        previousAvg: computeAvg(previousRows),
        currentCount: measurements.length,
        previousCount: previousRows.length,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Analytics query failed.' });
  }
});

// CSV Export
app.get('/api/export/csv', (req, res) => {
  try {
    const sourceParam = String(req.query.source ?? 'all');
    const source: 'all' | MeasurementSource =
      sourceParam === 'manual' || sourceParam === 'simulated' ? sourceParam : 'all';

    const rows = getMeasurements({ source, limit: 1000 });
    const headers = [
      'id',
      'recorded_at',
      'source',
      'environment',
      'status_level',
      'heart_rate_bpm',
      'systolic_bp_mmhg',
      'diastolic_bp_mmhg',
      'spo2_percent',
      'temperature_c',
      'respiratory_rate_bpm',
      'blood_glucose_mg_dl',
      'sleep_hours',
      'mood_score_1_to_10',
      'activity_minutes',
      'notes',
    ];

    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.id,
          r.recorded_at,
          r.source,
          r.environment,
          r.status_level,
          r.heart_rate,
          r.systolic_bp,
          r.diastolic_bp,
          r.spo2,
          r.temperature_c,
          r.respiratory_rate ?? '',
          r.blood_glucose ?? '',
          r.sleep_hours,
          r.mood_score,
          r.activity_minutes,
          r.notes ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="astrohealth-records-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send(lines.join('\n'));
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'CSV export failed.' });
  }
});

// Profile endpoints
app.get('/api/profile', (_req, res) => {
  try {
    res.json({ profile: getProfile() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load profile.' });
  }
});

app.put('/api/profile', (req, res) => {
  try {
    const current = getProfile();
    const body = req.body ?? {};
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : current.name;
    const role = typeof body.role === 'string' && body.role.trim() ? body.role.trim() : current.role;
    const mission_name =
      typeof body.mission_name === 'string' && body.mission_name.trim()
        ? body.mission_name.trim()
        : current.mission_name;
    const mission_day =
      body.mission_day !== undefined
        ? Math.max(1, Math.min(2000, Math.round(Number(body.mission_day) || current.mission_day)))
        : current.mission_day;
    const active_environment: MissionEnvironmentId = VALID_ENVS.includes(body.active_environment)
      ? body.active_environment
      : current.active_environment;
    const app_mode: AppMode = VALID_MODES.includes(body.app_mode) ? body.app_mode : current.app_mode;

    const updated_at = new Date().toISOString();
    db.prepare(`
      UPDATE astronaut_profile
      SET name = ?, role = ?, mission_name = ?, mission_day = ?, active_environment = ?, app_mode = ?, updated_at = ?
      WHERE id = 1
    `).run(name, role, mission_name, mission_day, active_environment, app_mode, updated_at);

    res.json({ profile: getProfile() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Profile update failed.' });
  }
});

// Thresholds configuration endpoints
app.get('/api/thresholds', (_req, res) => {
  try {
    res.json({ thresholds: getThresholds() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load thresholds.' });
  }
});

app.put('/api/thresholds', (req, res) => {
  try {
    const updates = Array.isArray(req.body?.thresholds) ? req.body.thresholds : [];
    if (updates.length === 0) {
      return res.status(400).json({ error: 'thresholds array is required.' });
    }

    const stmt = db.prepare(`
      UPDATE threshold_configs
      SET normal_min = ?, normal_max = ?, attention_min = ?, attention_max = ?, updated_at = ?
      WHERE metric_key = ?
    `);
    const nowIso = new Date().toISOString();

    const tx = db.transaction(() => {
      for (const item of updates) {
        const normalMin = Number(item.normal_min);
        const normalMax = Number(item.normal_max);
        const attentionMin = Number(item.attention_min);
        const attentionMax = Number(item.attention_max);
        if (
          !Number.isFinite(normalMin) ||
          !Number.isFinite(normalMax) ||
          !Number.isFinite(attentionMin) ||
          !Number.isFinite(attentionMax) ||
          attentionMin > normalMin ||
          normalMin >= normalMax ||
          normalMax > attentionMax
        ) {
          throw new Error(
            `Invalid range ordering for ${item.metric_key}: require attention_min <= normal_min < normal_max <= attention_max.`
          );
        }
        stmt.run(normalMin, normalMax, attentionMin, attentionMax, nowIso, item.metric_key);
      }
    });
    tx();

    res.json({ thresholds: getThresholds() });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update thresholds.' });
  }
});

app.post('/api/thresholds/reset', (_req, res) => {
  try {
    const stmt = db.prepare(`
      UPDATE threshold_configs
      SET normal_min = ?, normal_max = ?, attention_min = ?, attention_max = ?, updated_at = ?
      WHERE metric_key = ?
    `);
    const nowIso = new Date().toISOString();
    const tx = db.transaction(() => {
      for (const d of DEFAULT_DEMO_THRESHOLDS) {
        stmt.run(d.normal_min, d.normal_max, d.attention_min, d.attention_max, nowIso, d.metric_key);
      }
    });
    tx();
    res.json({ thresholds: getThresholds() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reset thresholds.' });
  }
});

// Alerts endpoints
app.get('/api/alerts', (_req, res) => {
  try {
    res.json({ alerts: getActiveAlerts(50) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load alerts.' });
  }
});

app.post('/api/alerts/:id/acknowledge', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('UPDATE alerts SET acknowledged = 1 WHERE id = ?').run(id);
    res.json({ alerts: getActiveAlerts(50) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to acknowledge alert.' });
  }
});

app.post('/api/alerts/acknowledge-all', (_req, res) => {
  try {
    db.prepare('UPDATE alerts SET acknowledged = 1 WHERE acknowledged = 0').run();
    res.json({ alerts: getActiveAlerts(50) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to acknowledge alerts.' });
  }
});

// Routines endpoints
app.get('/api/routines', (_req, res) => {
  try {
    res.json({ routines: getRoutines() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load routines.' });
  }
});

app.patch('/api/routines/:id/toggle', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM routines WHERE id = ?').get() as
      | { completed_today: number }
      | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Routine item not found.' });
    }
    const nextVal = existing.completed_today ? 0 : 1;
    const completedAt = nextVal ? new Date().toISOString() : null;
    db.prepare('UPDATE routines SET completed_today = ?, last_completed_at = ? WHERE id = ?').run(
      nextVal,
      completedAt,
      id
    );
    res.json({ routines: getRoutines() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to toggle routine.' });
  }
});

app.post('/api/routines', (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category : 'wellbeing';
    const schedule_time =
      typeof req.body?.schedule_time === 'string' && req.body.schedule_time.trim()
        ? req.body.schedule_time.trim()
        : '14:00 UTC';
    const guidance =
      typeof req.body?.guidance === 'string' && req.body.guidance.trim()
        ? req.body.guidance.trim()
        : 'Custom mission wellness reminder.';

    if (!title) {
      return res.status(400).json({ error: 'Routine title is required.' });
    }

    db.prepare(
      'INSERT INTO routines (category, title, schedule_time, guidance, completed_today, last_completed_at) VALUES (?, ?, ?, ?, 0, NULL)'
    ).run(category, title, schedule_time, guidance);

    res.status(201).json({ routines: getRoutines() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create routine.' });
  }
});

// Educational AI Assistant endpoints
app.get('/api/assistant/history', (_req, res) => {
  try {
    const messages = db
      .prepare('SELECT * FROM assistant_messages ORDER BY id ASC LIMIT 60')
      .all() as AssistantMessage[];
    res.json({ messages });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch chat history.' });
  }
});

app.post('/api/assistant/chat', async (req, res) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }

    const nowIso = new Date().toISOString();
    db.prepare('INSERT INTO assistant_messages (role, content, created_at) VALUES (?, ?, ?)').run(
      'user',
      message,
      nowIso
    );

    const profile = getProfile();
    const thresholds = getThresholds();
    const activeAlerts = getActiveAlerts(10);
    const latestDetection = getRecentBodyDetections(1)[0] ?? null;
    const latestMeasurement =
      (db.prepare('SELECT * FROM measurements ORDER BY recorded_at DESC LIMIT 1').get() as
        | HealthMeasurement
        | undefined) ?? null;

    const aiResult = await generateWellnessResponse({
      userMessage: message,
      profile,
      latestMeasurement,
      latestDetection,
      activeAlerts,
      thresholds,
    });

    const replyIso = new Date().toISOString();
    db.prepare('INSERT INTO assistant_messages (role, content, created_at) VALUES (?, ?, ?)').run(
      'assistant',
      aiResult.reply,
      replyIso
    );

    const messages = db
      .prepare('SELECT * FROM assistant_messages ORDER BY id ASC LIMIT 60')
      .all() as AssistantMessage[];

    res.json({ messages, modelUsed: aiResult.modelUsed });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Assistant could not process the request.',
    });
  }
});

app.delete('/api/assistant/history', (_req, res) => {
  try {
    db.prepare('DELETE FROM assistant_messages').run();
    const nowIso = new Date().toISOString();
    db.prepare('INSERT INTO assistant_messages (role, content, created_at) VALUES (?, ?, ?)').run(
      'assistant',
      'Conversation cleared. Ask any question about your vital signs, camera body-region scans, Earth vs. Space monitoring, or when to consult a medical team.',
      nowIso
    );
    const messages = db
      .prepare('SELECT * FROM assistant_messages ORDER BY id ASC')
      .all() as AssistantMessage[];
    res.json({ messages });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clear history.' });
  }
});

// Unmatched /api/* routes return JSON 404 instead of SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Express JSON error handler
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[AstroHealth Server Error]:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// Dev vs Production Vite mounting
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const assetsPath = path.resolve(process.cwd(), 'src/assets');
    app.use('/src/assets', express.static(assetsPath));
    app.use(express.static(distPath, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AstroHealth server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
