export type MissionEnvironmentId = 'spacecraft' | 'iss' | 'moon' | 'mars';
export type AppMode = 'earth' | 'space';
export type MeasurementSource = 'manual' | 'simulated';
export type StatusLevel = 'green' | 'yellow' | 'red';
export type VitalConditionLabel = 'Normal' | 'High' | 'Low' | 'Unavailable';
export type PageId =
  | 'landing'
  | 'dashboard'
  | 'monitoring'
  | 'video'
  | 'body'
  | 'analytics'
  | 'assistant'
  | 'missions'
  | 'settings';

export type BodyRegionName =
  | 'Face'
  | 'Eyes'
  | 'Nose'
  | 'Mouth'
  | 'Shoulders'
  | 'Arms'
  | 'Hands'
  | 'Legs'
  | 'Knees';

export interface DetectedBodyRegion {
  region: BodyRegionName;
  confidence: number;
  box_2d: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0..1000
  center: [number, number]; // [y, x] normalized 0..1000
  note: string;
}

export interface BodyAnalysisResult {
  id?: number;
  mode: AppMode;
  sourceType: 'camera_frame' | 'captured_photo' | 'uploaded_image';
  lightingQuality: string;
  summary: string;
  disclaimer: string;
  modelUsed: string;
  detections: DetectedBodyRegion[];
  createdAt: string;
}

export interface VideoTimestampObservation {
  frameIndex?: number;
  timestampSec: number;
  timestampFormatted: string;
  category: string;
  observation: string;
  visibleObjects?: string[];
  confidence?: number | null;
  frameDataUrl?: string;
}

export interface VideoAnalysisReport {
  id?: number;
  mode: AppMode;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  durationSeconds: number;
  analyzedFramesCount: number;
  processingMode: 'direct_video' | 'extracted_frames';
  modelUsed: string;
  summary: string;
  objectsOrEntities: string[];
  activitiesOrEvents: string[];
  environmentalConditions: string;
  healthOrMissionObservations: string[];
  unusualEvents: string[];
  insights: string[];
  recommendations: string[];
  timestampedObservations: VideoTimestampObservation[];
  overallConfidence?: number | null;
  disclaimer: string;
  createdAt: string;
}

export interface AstronautProfile {
  id: number;
  name: string;
  role: string;
  mission_name: string;
  mission_day: number;
  active_environment: MissionEnvironmentId;
  app_mode: AppMode;
  avatar_url: string;
  updated_at: string;
}

export interface ThresholdConfig {
  metric_key: string;
  label: string;
  unit: string;
  normal_min: number;
  normal_max: number;
  attention_min: number;
  attention_max: number;
  updated_at: string;
}

export interface HealthMeasurement {
  id: number;
  astronaut_id: number;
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
  status_level: StatusLevel;
  notes: string | null;
  recorded_at: string;
}

export interface HealthAlert {
  id: number;
  measurement_id: number;
  metric_key: string;
  severity: 'yellow' | 'red';
  message: string;
  value_display: string;
  threshold_display: string;
  acknowledged: number;
  source: MeasurementSource;
  created_at: string;
}

export interface HealthRoutine {
  id: number;
  category: 'sleep' | 'exercise' | 'hydration' | 'measurements' | 'wellbeing';
  title: string;
  schedule_time: string;
  guidance: string;
  completed_today: number;
  last_completed_at: string | null;
}

export interface AssistantMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

export interface DailyHealthReport {
  date: string;
  totalEntries: number;
  manualEntries: number;
  simulatedDemoEntries: number;
  normalReadings: number;
  warningOrOutReadings: number;
  routinesCompleted: number;
  routinesTotal: number;
  bodyScansToday: number;
  activeAlertsCount: number;
  averages: {
    heart_rate: number | null;
    spo2: number | null;
    temperature_c: number | null;
    respiratory_rate: number | null;
    systolic_bp: number | null;
    activity_minutes: number | null;
  };
}

export interface DashboardPayload {
  profile: AstronautProfile;
  latestMeasurement: HealthMeasurement | null;
  latestManual: HealthMeasurement | null;
  latestSimulated: HealthMeasurement | null;
  recentMeasurements: HealthMeasurement[];
  activeAlerts: HealthAlert[];
  thresholds: ThresholdConfig[];
  routines: HealthRoutine[];
  recentBodyScans: BodyAnalysisResult[];
  recentVideoReports?: VideoAnalysisReport[];
  dailyReport: DailyHealthReport;
  counts: {
    total: number;
    manual: number;
    simulated: number;
    unacknowledgedAlerts: number;
  };
}

export interface AnalyticsResponse {
  range: 'daily' | 'weekly' | 'monthly';
  source: 'all' | MeasurementSource;
  measurements: HealthMeasurement[];
  anomalies: HealthMeasurement[];
  comparison: {
    currentAvg: {
      heart_rate: number;
      systolic_bp: number;
      spo2: number;
      temperature_c: number;
      respiratory_rate: number;
      sleep_hours: number;
      mood_score: number;
    };
    previousAvg: {
      heart_rate: number;
      systolic_bp: number;
      spo2: number;
      temperature_c: number;
      respiratory_rate: number;
      sleep_hours: number;
      mood_score: number;
    };
    currentCount: number;
    previousCount: number;
  };
}
