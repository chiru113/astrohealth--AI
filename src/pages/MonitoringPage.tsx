import { useState } from 'react';
import { Check, Radio } from 'lucide-react';
import type {
  AppMode,
  BodyAnalysisResult,
  HealthMeasurement,
  MeasurementSource,
  MissionEnvironmentId,
  ThresholdConfig,
} from '../types/astrohealth.ts';
import { MISSION_ENVIRONMENTS } from '../data/missions.ts';
import { TelemetryChart } from '../components/TelemetryChart.tsx';
import { SourceLabel, StatusIndicator } from '../components/StatusBadge.tsx';
import { CameraAnalysisPanel } from '../components/CameraAnalysisPanel.tsx';

interface MonitoringPageProps {
  appMode: AppMode;
  measurements: HealthMeasurement[];
  activeEnvironment: MissionEnvironmentId;
  thresholds: ThresholdConfig[];
  demoRunning: boolean;
  onToggleDemo: () => void;
  onSubmitManual: (payload: {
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
    notes: string;
  }) => Promise<void>;
  onSimulateOnce: () => Promise<void>;
  onVisionComplete?: (result: BodyAnalysisResult) => void;
}

export function MonitoringPage({
  appMode,
  measurements,
  activeEnvironment,
  demoRunning,
  onToggleDemo,
  onSubmitManual,
  onSimulateOnce,
  onVisionComplete,
}: MonitoringPageProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | MeasurementSource>('all');
  const [heartRate, setHeartRate] = useState('70');
  const [systolicBp, setSystolicBp] = useState('118');
  const [diastolicBp, setDiastolicBp] = useState('76');
  const [spo2, setSpo2] = useState('98.1');
  const [temperatureC, setTemperatureC] = useState('36.7');
  const [respiratoryRate, setRespiratoryRate] = useState('16');
  const [bloodGlucose, setBloodGlucose] = useState('95');
  const [sleepHours, setSleepHours] = useState('7.4');
  const [moodScore, setMoodScore] = useState('8');
  const [activityMinutes, setActivityMinutes] = useState('90');
  const [environment, setEnvironment] = useState<MissionEnvironmentId>(activeEnvironment);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await onSubmitManual({
        environment,
        heart_rate: Number(heartRate),
        systolic_bp: Number(systolicBp),
        diastolic_bp: Number(diastolicBp),
        spo2: Number(spo2),
        temperature_c: Number(temperatureC),
        respiratory_rate: respiratoryRate.trim() === '' ? null : Number(respiratoryRate),
        blood_glucose: bloodGlucose.trim() === '' ? null : Number(bloodGlucose),
        sleep_hours: Number(sleepHours),
        mood_score: Number(moodScore),
        activity_minutes: Number(activityMinutes),
        notes,
      });
      setFeedback({
        type: 'ok',
        text: 'Validated measurement saved to SQLite and evaluated against reference ranges.',
      });
      setNotes('');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save measurement.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = measurements
    .filter((m) => (sourceFilter === 'all' ? true : m.source === sourceFilter))
    .slice(0, 30);

  const orderedForChart = [...filtered].reverse();
  const labels = orderedForChart.map((m) =>
    new Date(m.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="glass-panel rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-white">
            Live Camera, AI Body Detection & Sensor Monitoring
          </h1>
          <p className="text-xs text-slate-400">
            Use your laptop webcam or phone front/rear camera for AI body-region detection, and log
            or simulate vital measurements below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleDemo}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
              demoRunning
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-amber-400/50'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>{demoRunning ? 'DEMO Stream Active (5s)' : 'Start DEMO Stream'}</span>
          </button>
          <button
            type="button"
            onClick={onSimulateOnce}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-500/50"
          >
            Generate DEMO Sample
          </button>
        </div>
      </div>

      {/* Live Camera & AI Body Region Detection Studio */}
      <CameraAnalysisPanel appMode={appMode} onAnalysisComplete={onVisionComplete} />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Manual / Validated Sensor Measurement Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-5 glass-panel rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-white">Validated Sensor / Manual Entry</h2>
            <p className="text-xs text-slate-400">
              Recorded strictly as{' '}
              <span className="text-cyan-300 font-mono">Validated Sensor / Manual</span> (separate
              from DEMO data)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Heart Rate (BPM)</span>
              <input
                type="number"
                step="1"
                required
                value={heartRate}
                onChange={(e) => setHeartRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Blood Oxygen SpO2 (%)</span>
              <input
                type="number"
                step="0.1"
                required
                value={spo2}
                onChange={(e) => setSpo2(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Systolic BP (mmHg)</span>
              <input
                type="number"
                step="1"
                required
                value={systolicBp}
                onChange={(e) => setSystolicBp(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Diastolic BP (mmHg)</span>
              <input
                type="number"
                step="1"
                required
                value={diastolicBp}
                onChange={(e) => setDiastolicBp(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Body Temp (°C)</span>
              <input
                type="number"
                step="0.1"
                required
                value={temperatureC}
                onChange={(e) => setTemperatureC(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Respiratory Rate (breaths/min)</span>
              <input
                type="number"
                step="1"
                required
                value={respiratoryRate}
                onChange={(e) => setRespiratoryRate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Physical Activity (min/day)</span>
              <input
                type="number"
                min="0"
                max="600"
                step="5"
                value={activityMinutes}
                onChange={(e) => setActivityMinutes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Blood Glucose (mg/dL, optional)</span>
              <input
                type="number"
                step="1"
                value={bloodGlucose}
                onChange={(e) => setBloodGlucose(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Daily Sleep (hrs)</span>
              <input
                type="number"
                step="0.1"
                required
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Mood & Wellbeing (1–10)</span>
              <input
                type="number"
                min="1"
                max="10"
                step="1"
                required
                value={moodScore}
                onChange={(e) => setMoodScore(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-slate-300">Habitat / Context</span>
            <select
              value={environment}
              onChange={(e) => setEnvironment(e.target.value as MissionEnvironmentId)}
              className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              {Object.values(MISSION_ENVIRONMENTS).map((env) => (
                <option key={env.id} value={env.id}>
                  {env.shortName}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-slate-300">Observation Notes (optional)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Validated pulse oximeter & BP cuff check"
              className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </label>

          {feedback && (
            <div
              className={`p-3 rounded-lg text-xs border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                  : 'bg-rose-950/30 border-rose-500/40 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            <span>{submitting ? 'Saving Measurement...' : 'Save Validated Measurement'}</span>
          </button>
        </form>

        {/* Live Charts + Filtered Log */}
        <div className="lg:col-span-7 space-y-6">
          <div className="glass-panel rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">Live Multi-Vital Stream</h2>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080B13] border border-slate-800">
                {(['all', 'manual', 'simulated'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setSourceFilter(tab)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                      sourceFilter === tab
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                        : 'text-slate-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {tab === 'all' ? 'All Readings' : tab === 'manual' ? 'Validated Only' : 'DEMO Only'}
                  </button>
                ))}
              </div>
            </div>

            <TelemetryChart
              labels={labels}
              height={220}
              leftUnit="mmHg / BPM"
              series={[
                {
                  label: 'Heart Rate (BPM)',
                  data: orderedForChart.map((m) => m.heart_rate),
                  borderColor: '#06B6D4',
                },
                {
                  label: 'Systolic BP (mmHg)',
                  data: orderedForChart.map((m) => m.systolic_bp),
                  borderColor: '#3B82F6',
                },
                {
                  label: 'Respiratory Rate (bpm)',
                  data: orderedForChart.map((m) => m.respiratory_rate ?? 16),
                  borderColor: '#38BDF8',
                  dashed: true,
                },
              ]}
            />

            <TelemetryChart
              labels={labels}
              height={190}
              dualAxis
              leftUnit="%"
              rightUnit="°C"
              series={[
                {
                  label: 'SpO2 (%)',
                  data: orderedForChart.map((m) => m.spo2),
                  borderColor: '#34D399',
                  yAxisID: 'y',
                },
                {
                  label: 'Core Temp (°C)',
                  data: orderedForChart.map((m) => m.temperature_c),
                  borderColor: '#F59E0B',
                  yAxisID: 'y1',
                },
              ]}
            />
          </div>

          <div className="glass-panel rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-3">
              Recent Stream Log ({filtered.length} entries shown)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Timestamp</th>
                    <th className="py-2 pr-3 font-medium">Source</th>
                    <th className="py-2 pr-3 font-medium">HR / BP / Resp</th>
                    <th className="py-2 pr-3 font-medium">SpO2 / Temp</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filtered.slice(0, 10).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {new Date(row.recorded_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-2.5 pr-3">
                        <SourceLabel source={row.source} />
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-white whitespace-nowrap">
                        {Math.round(row.heart_rate)} BPM · {Math.round(row.systolic_bp)}/
                        {Math.round(row.diastolic_bp)} · {Math.round(row.respiratory_rate ?? 16)} rr
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                        {row.spo2.toFixed(1)}% · {row.temperature_c.toFixed(1)}°C
                      </td>
                      <td className="py-2.5 pr-3">
                        <StatusIndicator level={row.status_level} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
