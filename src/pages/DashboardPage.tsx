import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Film,
  Globe2,
  Orbit,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type {
  AppMode,
  DashboardPayload,
  MissionEnvironmentId,
  PageId,
  StatusLevel,
  ThresholdConfig,
  VitalConditionLabel,
} from '../types/astrohealth.ts';
import { MISSION_ENVIRONMENTS } from '../data/missions.ts';
import { MEDIA_ASSETS } from '../assets/media.ts';
import { SafeImage } from '../components/SafeImage.tsx';
import {
  SourceLabel,
  StatusIndicator,
  VitalConditionIndicator,
} from '../components/StatusBadge.tsx';
import { TelemetryChart } from '../components/TelemetryChart.tsx';
import { EarthSpaceComparison } from '../components/EarthSpaceComparison.tsx';

interface DashboardPageProps {
  data: DashboardPayload;
  appMode: AppMode;
  onSelectAppMode: (mode: AppMode) => void;
  demoRunning: boolean;
  onToggleDemo: () => void;
  onSimulateOnce: (injectAnomaly?: boolean) => Promise<void>;
  onSwitchEnvironment: (env: MissionEnvironmentId) => Promise<void>;
  onAcknowledgeAlert: (id: number) => Promise<void>;
  onAcknowledgeAllAlerts: () => Promise<void>;
  onToggleRoutine: (id: number) => Promise<void>;
  onAddRoutine: (payload: { title: string; category: string; schedule_time: string }) => Promise<void>;
  onRefresh: () => Promise<void>;
  onNavigate: (page: PageId) => void;
}

function evaluateVital(
  value: number | null | undefined,
  cfg?: ThresholdConfig
): { status: StatusLevel; condition: VitalConditionLabel } {
  if (value === null || value === undefined || Number.isNaN(value) || !cfg) {
    return { status: 'green', condition: 'Unavailable' };
  }
  if (value < cfg.attention_min) return { status: 'red', condition: 'Low' };
  if (value > cfg.attention_max) return { status: 'red', condition: 'High' };
  if (value < cfg.normal_min) return { status: 'yellow', condition: 'Low' };
  if (value > cfg.normal_max) return { status: 'yellow', condition: 'High' };
  return { status: 'green', condition: 'Normal' };
}

export function DashboardPage({
  data,
  appMode,
  onSelectAppMode,
  demoRunning,
  onToggleDemo,
  onSimulateOnce,
  onSwitchEnvironment,
  onAcknowledgeAlert,
  onAcknowledgeAllAlerts,
  onToggleRoutine,
  onAddRoutine,
  onRefresh,
  onNavigate,
}: DashboardPageProps) {
  const [simBusy, setSimBusy] = useState(false);
  const [sensorViewMode, setSensorViewMode] = useState<'all' | 'validated_only' | 'demo_only'>('all');
  const [newRoutineTitle, setNewRoutineTitle] = useState('');
  const [newRoutineTime, setNewRoutineTime] = useState('18:00 UTC');
  const [newRoutineCategory, setNewRoutineCategory] = useState('hydration');

  const {
    profile,
    latestMeasurement,
    latestManual,
    latestSimulated,
    recentMeasurements,
    activeAlerts,
    thresholds,
    routines,
    recentBodyScans,
    dailyReport,
  } = data;

  const activeEnv = MISSION_ENVIRONMENTS[profile.active_environment];
  const thresholdMap = new Map(thresholds.map((t) => [t.metric_key, t]));

  // Strict separation: show actual validated manual sensor data OR clearly labeled DEMO data, or Unavailable
  const displayedReading =
    sensorViewMode === 'validated_only'
      ? latestManual
      : sensorViewMode === 'demo_only'
        ? latestSimulated
        : latestMeasurement;

  const isDemoReading = displayedReading?.source === 'simulated';

  const handleSim = async (anomaly = false) => {
    setSimBusy(true);
    try {
      await onSimulateOnce(anomaly);
    } finally {
      setSimBusy(false);
    }
  };

  const handleCreateRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoutineTitle.trim()) return;
    await onAddRoutine({
      title: newRoutineTitle.trim(),
      category: newRoutineCategory,
      schedule_time: newRoutineTime.trim() || '18:00 UTC',
    });
    setNewRoutineTitle('');
  };

  const labels = recentMeasurements.map((m) =>
    new Date(m.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  const unackedAlerts = activeAlerts.filter((a) => !a.acknowledged);
  const completedRoutines = routines.filter((r) => r.completed_today).length;
  const latestScan = recentBodyScans[0] ?? null;

  const hrCfg = thresholdMap.get('heart_rate');
  const spo2Cfg = thresholdMap.get('spo2');
  const tempCfg = thresholdMap.get('temperature_c');
  const sysCfg = thresholdMap.get('systolic_bp');
  const respCfg = thresholdMap.get('respiratory_rate');
  const actCfg = thresholdMap.get('activity_minutes');
  const gluCfg = thresholdMap.get('blood_glucose');
  const sleepCfg = thresholdMap.get('sleep_hours');
  const moodCfg = thresholdMap.get('mood_score');

  const vitalCards = [
    {
      label: 'Heart Rate',
      value: displayedReading ? `${Math.round(displayedReading.heart_rate)}` : 'Unavailable',
      unit: displayedReading ? 'BPM' : '',
      range: hrCfg ? `Ref: ${hrCfg.normal_min}–${hrCfg.normal_max} BPM` : '',
      eval: evaluateVital(displayedReading?.heart_rate, hrCfg),
    },
    {
      label: 'Blood Oxygen (SpO2)',
      value: displayedReading ? displayedReading.spo2.toFixed(1) : 'Unavailable',
      unit: displayedReading ? '%' : '',
      range: spo2Cfg ? `Ref: ${spo2Cfg.normal_min}–${spo2Cfg.normal_max}%` : '',
      eval: evaluateVital(displayedReading?.spo2, spo2Cfg),
    },
    {
      label: 'Body Temperature',
      value: displayedReading ? displayedReading.temperature_c.toFixed(1) : 'Unavailable',
      unit: displayedReading ? '°C' : '',
      range: tempCfg ? `Ref: ${tempCfg.normal_min}–${tempCfg.normal_max} °C` : '',
      eval: evaluateVital(displayedReading?.temperature_c, tempCfg),
    },
    {
      label: 'Blood Pressure',
      value: displayedReading
        ? `${Math.round(displayedReading.systolic_bp)}/${Math.round(displayedReading.diastolic_bp)}`
        : 'Unavailable',
      unit: displayedReading ? 'mmHg' : '',
      range: sysCfg ? `Sys ref: ${sysCfg.normal_min}–${sysCfg.normal_max}` : '',
      eval: evaluateVital(displayedReading?.systolic_bp, sysCfg),
    },
    {
      label: 'Respiratory Rate',
      value:
        displayedReading && displayedReading.respiratory_rate !== null
          ? `${Math.round(displayedReading.respiratory_rate)}`
          : 'Unavailable',
      unit: displayedReading && displayedReading.respiratory_rate !== null ? 'breaths/min' : '',
      range: respCfg ? `Ref: ${respCfg.normal_min}–${respCfg.normal_max} breaths/min` : '',
      eval: evaluateVital(displayedReading?.respiratory_rate, respCfg),
    },
    {
      label: 'Physical Activity',
      value: displayedReading ? `${displayedReading.activity_minutes}` : 'Unavailable',
      unit: displayedReading ? 'min/day' : '',
      range: actCfg ? `Target: ${actCfg.normal_min}–${actCfg.normal_max} min` : '',
      eval: evaluateVital(displayedReading?.activity_minutes, actCfg),
    },
    {
      label: 'Blood Glucose',
      value:
        displayedReading && displayedReading.blood_glucose !== null
          ? `${Math.round(displayedReading.blood_glucose)}`
          : 'Unavailable',
      unit: displayedReading && displayedReading.blood_glucose !== null ? 'mg/dL' : '',
      range: gluCfg ? `Ref: ${gluCfg.normal_min}–${gluCfg.normal_max} mg/dL` : '',
      eval: evaluateVital(displayedReading?.blood_glucose, gluCfg),
    },
    {
      label: 'Daily Sleep',
      value: displayedReading ? displayedReading.sleep_hours.toFixed(1) : 'Unavailable',
      unit: displayedReading ? 'hrs' : '',
      range: sleepCfg ? `Ref: ${sleepCfg.normal_min}–${sleepCfg.normal_max} hrs` : '',
      eval: evaluateVital(displayedReading?.sleep_hours, sleepCfg),
    },
    {
      label: 'Mood & Wellbeing',
      value: displayedReading ? `${displayedReading.mood_score}` : 'Unavailable',
      unit: displayedReading ? '/ 10' : '',
      range: moodCfg ? `Ref: ${moodCfg.normal_min}–${moodCfg.normal_max}` : '',
      eval: evaluateVital(displayedReading?.mood_score, moodCfg),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Mode + Crew Header */}
      <section className="glass-panel rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <SafeImage
              src={
                profile.avatar_url.includes('astronaut_avatar_cmdr')
                  ? MEDIA_ASSETS.astronautAvatarCmdr
                  : profile.avatar_url
              }
              alt={profile.name}
              fallbackLabel={profile.name}
              className="h-16 w-16 rounded-xl object-cover border border-slate-700 shrink-0"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl font-bold text-white truncate">{profile.name}</h1>
                {displayedReading && <StatusIndicator level={displayedReading.status_level} />}
              </div>
              <div className="text-xs text-slate-400">
                {profile.role} ·{' '}
                {appMode === 'earth'
                  ? 'Earth Surface Monitoring (1.0 g)'
                  : `${profile.mission_name} · Day ${profile.mission_day}`}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span>
                  {appMode === 'earth'
                    ? 'Environment: Earth Surface · 101.3 kPa'
                    : `Habitat: ${activeEnv.shortName} (${activeEnv.gravity})`}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Updated:{' '}
                  <span className="font-mono text-slate-300 tabular-nums">
                    {displayedReading
                      ? new Date(displayedReading.recorded_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })
                      : 'Unavailable'}
                  </span>
                </span>
                {displayedReading && (
                  <>
                    <span aria-hidden="true">·</span>
                    <SourceLabel source={displayedReading.source} />
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3">
            {/* Earth Mode vs Space Mode + Environment Switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080B13] border border-slate-800">
                <button
                  type="button"
                  onClick={() => onSelectAppMode('earth')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    appMode === 'earth'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Globe2 className="h-3.5 w-3.5" />
                  <span>Earth Mode</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectAppMode('space')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    appMode === 'space'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Orbit className="h-3.5 w-3.5" />
                  <span>Space Mode</span>
                </button>
              </div>

              {appMode === 'space' && (
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080B13] border border-slate-800">
                  {(['spacecraft', 'iss', 'moon', 'mars'] as MissionEnvironmentId[]).map((envId) => (
                    <button
                      key={envId}
                      type="button"
                      onClick={() => onSwitchEnvironment(envId)}
                      className={`px-2 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        profile.active_environment === envId
                          ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-400 hover:text-white border border-transparent'
                      }`}
                    >
                      {MISSION_ENVIRONMENTS[envId].shortName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleDemo}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  demoRunning
                    ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                    : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-amber-400/50'
                }`}
              >
                {demoRunning ? 'Pause DEMO (5s)' : 'Start DEMO Stream'}
              </button>
              <button
                type="button"
                disabled={simBusy}
                onClick={() => handleSim(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50 disabled:opacity-50 whitespace-nowrap"
              >
                Generate DEMO Sample
              </button>
              <button
                type="button"
                disabled={simBusy}
                onClick={() => handleSim(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/15 border border-amber-500/35 text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap"
              >
                Test Alert Sample
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                aria-label="Refresh dashboard"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Body Health Status Dashboard */}
      <section aria-label="Body health status measurements" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Body Health Status Dashboard
            </h2>
            <p className="text-xs text-slate-400">
              Showing actual validated entries or clearly labeled DEMO readings. Webcam images never
              estimate vitals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080B13] border border-slate-800">
              {(
                [
                  { id: 'all', label: 'Latest Available' },
                  { id: 'validated_only', label: 'Validated Sensor Only' },
                  { id: 'demo_only', label: 'DEMO Only' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSensorViewMode(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    sensorViewMode === opt.id
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Log Sensor Reading</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {vitalCards.map((card) => (
            <div key={card.label} className="glass-panel rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">{card.label}</span>
                <VitalConditionIndicator
                  condition={card.eval.condition}
                  status={card.eval.status}
                />
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      card.value === 'Unavailable' ? 'text-slate-500 text-lg' : 'text-white'
                    }`}
                  >
                    {card.value}
                  </span>
                  {card.unit && (
                    <span className="text-xs font-mono text-slate-400 ml-1.5">{card.unit}</span>
                  )}
                </div>
                {card.value !== 'Unavailable' && isDemoReading && (
                  <span className="text-[11px] font-mono font-semibold text-amber-300">DEMO</span>
                )}
              </div>

              <div className="text-[11px] font-mono text-slate-500">{card.range}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Camera Scan Quick Card + Daily Health Report Summary */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 glass-panel rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Camera & AI Body-Region Detection
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {latestScan
                  ? `Last scan (${latestScan.mode.toUpperCase()} mode): ${latestScan.detections
                      .map((d) => `${d.region} ${Math.round(d.confidence * 100)}%`)
                      .join(', ') || 'No regions detected'}`
                  : 'Connect your laptop webcam or mobile front/rear camera to detect Face, Eyes, Nose, Mouth, Shoulders, Arms, Hands, Legs, and Knees.'}
              </p>
            </div>
            <Camera className="h-5 w-5 text-cyan-400 shrink-0" />
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400"
            >
              Open Live Camera & Analysis
            </button>
            <button
              type="button"
              onClick={() => onNavigate('video')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500"
            >
              <Film className="h-3.5 w-3.5" />
              <span>
                Earth & Space Video AI
                {data.recentVideoReports && data.recentVideoReports.length > 0
                  ? ` (${data.recentVideoReports.length})`
                  : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('body')}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50"
            >
              Interactive Body Map
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 glass-panel rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Daily Health Report ({dailyReport.date})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                24-hour summary across validated entries, DEMO samples, alerts, and camera scans
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
            >
              Full Reports →
            </button>
          </div>
          <div className="grid grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
              <div className="text-slate-400">24h Logs</div>
              <div className="text-lg font-mono font-bold text-white tabular-nums">
                {dailyReport.totalEntries}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
              <div className="text-slate-400">Normal</div>
              <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums">
                {dailyReport.normalReadings}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
              <div className="text-slate-400">Alerts</div>
              <div className="text-lg font-mono font-bold text-amber-300 tabular-nums">
                {dailyReport.warningOrOutReadings}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
              <div className="text-slate-400">AI Scans</div>
              <div className="text-lg font-mono font-bold text-cyan-300 tabular-nums">
                {dailyReport.bodyScansToday}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Chart + Alerts */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 glass-panel rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Real-Time Cardiovascular & Oxygen Trend
              </h2>
              <p className="text-xs text-slate-400">
                Latest 20 recorded samples · Updates live without page reload
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              Full Analytics →
            </button>
          </div>
          <TelemetryChart
            labels={labels}
            dualAxis
            leftUnit="BPM"
            rightUnit="%"
            height={265}
            series={[
              {
                label: 'Heart Rate (BPM)',
                data: recentMeasurements.map((m) => m.heart_rate),
                borderColor: '#06B6D4',
                yAxisID: 'y',
              },
              {
                label: 'SpO2 (%)',
                data: recentMeasurements.map((m) => m.spo2),
                borderColor: '#60A5FA',
                yAxisID: 'y1',
              },
            ]}
          />
        </section>

        {/* Alerts & Threshold Notifications */}
        <section className="lg:col-span-5 glass-panel rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <h2 className="text-base font-semibold text-white">
                Health & Mission Alerts ({unackedAlerts.length})
              </h2>
            </div>
            {unackedAlerts.length > 0 && (
              <button
                type="button"
                onClick={onAcknowledgeAllAlerts}
                className="text-xs font-medium text-slate-300 hover:text-white"
              >
                Acknowledge all
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto max-h-[275px] space-y-2.5 pr-1">
            {activeAlerts.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No threshold alerts recorded. All readings are within configured reference ranges.
              </div>
            ) : (
              activeAlerts.slice(0, 8).map((alert) => (
                <div
                  key={alert.id}
                  className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                    alert.acknowledged
                      ? 'bg-[#090D16]/60 border-slate-800/80 opacity-65'
                      : alert.severity === 'red'
                        ? 'bg-rose-950/25 border-rose-500/35'
                        : 'bg-amber-950/25 border-amber-500/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusIndicator level={alert.severity} compact />
                    <div className="flex items-center gap-2">
                      <SourceLabel source={alert.source} />
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {new Date(alert.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-200 leading-relaxed">{alert.message}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-[11px] text-slate-400">
                      {alert.threshold_display}
                    </span>
                    {!alert.acknowledged && (
                      <button
                        type="button"
                        onClick={() => onAcknowledgeAlert(alert.id)}
                        className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Earth vs Space Comparison */}
      <EarthSpaceComparison
        appMode={appMode}
        latestMeasurement={displayedReading}
        unacknowledgedAlerts={unackedAlerts.length}
        onSelectMode={onSelectAppMode}
      />

      {/* Daily Health Routine Reminders */}
      <section className="glass-panel rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Daily Health Routine ({completedRoutines}/{routines.length} Completed)
            </h2>
            <p className="text-xs text-slate-400">
              Scheduled reminders for sleep tracking, exercise, hydration, vitals, and wellbeing
              check-ins
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Ask AI Assistant →</span>
          </button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
          {routines.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onToggleRoutine(r.id)}
              className={`text-left p-3.5 rounded-lg border transition-colors flex items-start gap-3 ${
                r.completed_today
                  ? 'bg-emerald-950/15 border-emerald-500/30'
                  : 'bg-[#090E19]/80 border-slate-800 hover:border-slate-700'
              }`}
            >
              <CheckCircle2
                className={`h-4 w-4 mt-0.5 shrink-0 ${
                  r.completed_today ? 'text-emerald-400' : 'text-slate-600'
                }`}
              />
              <div className="min-w-0 space-y-1">
                <div
                  className={`text-xs font-semibold ${
                    r.completed_today ? 'text-emerald-200 line-through' : 'text-white'
                  }`}
                >
                  {r.title}
                </div>
                <div className="text-[11px] font-mono text-cyan-400/90">
                  {r.schedule_time} · {r.category}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{r.guidance}</p>
              </div>
            </button>
          ))}
        </div>

        <form
          onSubmit={handleCreateRoutine}
          className="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-2.5"
        >
          <input
            type="text"
            value={newRoutineTitle}
            onChange={(e) => setNewRoutineTitle(e.target.value)}
            placeholder="Add daily reminder (e.g., Post-EVA Hydration Check)"
            className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
          <select
            value={newRoutineCategory}
            onChange={(e) => setNewRoutineCategory(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
          >
            <option value="hydration">Hydration</option>
            <option value="exercise">Exercise</option>
            <option value="sleep">Sleep</option>
            <option value="measurements">Measurements</option>
            <option value="wellbeing">Wellbeing</option>
          </select>
          <input
            type="text"
            value={newRoutineTime}
            onChange={(e) => setNewRoutineTime(e.target.value)}
            placeholder="18:00 UTC"
            className="w-28 px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            Add Reminder
          </button>
        </form>
      </section>
    </div>
  );
}
