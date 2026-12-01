import type {
  HealthMeasurement,
  StatusLevel,
  ThresholdConfig,
  VitalConditionLabel,
} from '../src/types/astrohealth.ts';

export interface DefaultThresholdSeed {
  metric_key: string;
  label: string;
  unit: string;
  normal_min: number;
  normal_max: number;
  attention_min: number;
  attention_max: number;
}

// Non-diagnostic configurable demonstration reference bands.
// Intended strictly for prototype visualization and configurable wellness tracking.
export const DEFAULT_DEMO_THRESHOLDS: DefaultThresholdSeed[] = [
  {
    metric_key: 'heart_rate',
    label: 'Heart Rate',
    unit: 'BPM',
    normal_min: 55,
    normal_max: 95,
    attention_min: 48,
    attention_max: 115,
  },
  {
    metric_key: 'systolic_bp',
    label: 'Systolic Blood Pressure',
    unit: 'mmHg',
    normal_min: 95,
    normal_max: 130,
    attention_min: 88,
    attention_max: 145,
  },
  {
    metric_key: 'diastolic_bp',
    label: 'Diastolic Blood Pressure',
    unit: 'mmHg',
    normal_min: 60,
    normal_max: 85,
    attention_min: 54,
    attention_max: 95,
  },
  {
    metric_key: 'spo2',
    label: 'Blood Oxygen (SpO2)',
    unit: '%',
    normal_min: 95,
    normal_max: 100,
    attention_min: 91,
    attention_max: 100,
  },
  {
    metric_key: 'temperature_c',
    label: 'Body Temperature',
    unit: '°C',
    normal_min: 36.2,
    normal_max: 37.4,
    attention_min: 35.6,
    attention_max: 38.1,
  },
  {
    metric_key: 'respiratory_rate',
    label: 'Respiratory Rate',
    unit: 'breaths/min',
    normal_min: 12,
    normal_max: 20,
    attention_min: 10,
    attention_max: 26,
  },
  {
    metric_key: 'activity_minutes',
    label: 'Physical Activity',
    unit: 'min/day',
    normal_min: 30,
    normal_max: 180,
    attention_min: 15,
    attention_max: 240,
  },
  {
    metric_key: 'blood_glucose',
    label: 'Blood Glucose',
    unit: 'mg/dL',
    normal_min: 75,
    normal_max: 130,
    attention_min: 65,
    attention_max: 165,
  },
  {
    metric_key: 'sleep_hours',
    label: 'Daily Sleep Duration',
    unit: 'hrs',
    normal_min: 6.5,
    normal_max: 9.0,
    attention_min: 5.0,
    attention_max: 10.5,
  },
  {
    metric_key: 'mood_score',
    label: 'Mood & Wellbeing',
    unit: '/ 10',
    normal_min: 6,
    normal_max: 10,
    attention_min: 4,
    attention_max: 10,
  },
];

export interface EvaluatedAlertCandidate {
  metric_key: string;
  severity: 'yellow' | 'red';
  message: string;
  value_display: string;
  threshold_display: string;
}

export function evaluateMetricCondition(
  value: number | null | undefined,
  cfg?: Pick<ThresholdConfig, 'normal_min' | 'normal_max' | 'attention_min' | 'attention_max'>
): { status: StatusLevel; condition: VitalConditionLabel } {
  if (value === null || value === undefined || Number.isNaN(value) || !cfg) {
    return { status: 'green', condition: 'Unavailable' };
  }
  if (value < cfg.attention_min) {
    return { status: 'red', condition: 'Low' };
  }
  if (value > cfg.attention_max) {
    return { status: 'red', condition: 'High' };
  }
  if (value < cfg.normal_min) {
    return { status: 'yellow', condition: 'Low' };
  }
  if (value > cfg.normal_max) {
    return { status: 'yellow', condition: 'High' };
  }
  return { status: 'green', condition: 'Normal' };
}

export function evaluateMeasurementThresholds(
  measurement: Pick<
    HealthMeasurement,
    | 'heart_rate'
    | 'systolic_bp'
    | 'diastolic_bp'
    | 'spo2'
    | 'temperature_c'
    | 'respiratory_rate'
    | 'blood_glucose'
    | 'sleep_hours'
    | 'mood_score'
    | 'activity_minutes'
  >,
  thresholds: ThresholdConfig[]
): { status_level: StatusLevel; alerts: EvaluatedAlertCandidate[] } {
  const byKey = new Map<string, ThresholdConfig>(thresholds.map((t) => [t.metric_key, t]));
  const alerts: EvaluatedAlertCandidate[] = [];
  let worstStatus: StatusLevel = 'green';

  const checkMetric = (key: string, value: number | null | undefined, decimals = 0) => {
    if (value === null || value === undefined || Number.isNaN(value)) return;
    const cfg = byKey.get(key);
    if (!cfg) return;

    const formatted = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
    const normalRange = `${cfg.normal_min}–${cfg.normal_max} ${cfg.unit}`;

    if (value < cfg.attention_min || value > cfg.attention_max) {
      worstStatus = 'red';
      alerts.push({
        metric_key: key,
        severity: 'red',
        message: `${cfg.label} (${formatted} ${cfg.unit}) is outside the configured reference range. Crew should consult the mission medical officer.`,
        value_display: `${formatted} ${cfg.unit}`,
        threshold_display: `Configured range: ${normalRange}`,
      });
    } else if (value < cfg.normal_min || value > cfg.normal_max) {
      if (worstStatus === 'green') worstStatus = 'yellow';
      alerts.push({
        metric_key: key,
        severity: 'yellow',
        message: `${cfg.label} (${formatted} ${cfg.unit}) is outside the nominal reference range (${normalRange}) and warrants follow-up observation.`,
        value_display: `${formatted} ${cfg.unit}`,
        threshold_display: `Configured range: ${normalRange}`,
      });
    }
  };

  checkMetric('heart_rate', measurement.heart_rate, 0);
  checkMetric('systolic_bp', measurement.systolic_bp, 0);
  checkMetric('diastolic_bp', measurement.diastolic_bp, 0);
  checkMetric('spo2', measurement.spo2, 1);
  checkMetric('temperature_c', measurement.temperature_c, 1);
  checkMetric('respiratory_rate', measurement.respiratory_rate, 0);
  checkMetric('activity_minutes', measurement.activity_minutes, 0);
  checkMetric('blood_glucose', measurement.blood_glucose, 0);
  checkMetric('sleep_hours', measurement.sleep_hours, 1);
  checkMetric('mood_score', measurement.mood_score, 0);

  return { status_level: worstStatus, alerts };
}
