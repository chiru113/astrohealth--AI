import { useEffect, useState } from 'react';
import { Download, FileText, Search } from 'lucide-react';
import type {
  AnalyticsResponse,
  DailyHealthReport,
  MeasurementSource,
} from '../types/astrohealth.ts';
import { TelemetryChart } from '../components/TelemetryChart.tsx';
import { SourceLabel, StatusIndicator } from '../components/StatusBadge.tsx';

interface AnalyticsPageProps {
  refreshToken: number;
  dailyReport: DailyHealthReport;
  onExportCsv: (source: 'all' | MeasurementSource) => void;
}

export function AnalyticsPage({
  refreshToken,
  dailyReport,
  onExportCsv,
}: AnalyticsPageProps) {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [source, setSource] = useState<'all' | MeasurementSource>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/analytics?range=${range}&source=${source}`);
        if (!res.ok) throw new Error('Failed to load analytics');
        const data: AnalyticsResponse = await res.json();
        if (active) setAnalytics(data);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Analytics error');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [range, source, refreshToken]);

  const formatDelta = (curr: number, prev: number, unit: string) => {
    if (!prev) return 'No prior period baseline';
    const diff = curr - prev;
    const sign = diff > 0 ? '+' : '';
    return `${sign}${diff.toFixed(1)} ${unit} vs prior ${range}`;
  };

  const handleDownloadDailyReport = () => {
    const blob = new Blob([JSON.stringify(dailyReport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astrohealth-daily-report-${dailyReport.date}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const measurements = analytics?.measurements ?? [];
  const anomalies = analytics?.anomalies ?? [];

  const labels = measurements.map((m) =>
    range === 'daily'
      ? new Date(m.recorded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : new Date(m.recorded_at).toLocaleDateString([], { month: 'short', day: 'numeric' })
  );

  const filteredHistory = [...measurements]
    .reverse()
    .filter((m) => {
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        m.environment.toLowerCase().includes(q) ||
        m.source.toLowerCase().includes(q) ||
        m.status_level.toLowerCase().includes(q) ||
        (m.notes ?? '').toLowerCase().includes(q)
      );
    });

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="glass-panel rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-white">
            Health Analytics, Daily Reports & History
          </h1>
          <p className="text-xs text-slate-400">
            Inspect daily, weekly, and monthly trends, review daily reports, and export CSV
            records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080B13] border border-slate-800">
            {(['daily', 'weekly', 'monthly'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                  range === r
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080B13] border border-slate-800">
            {(['all', 'manual', 'simulated'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSource(s)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  source === s
                    ? 'bg-blue-500/20 text-blue-200 border border-blue-400/35'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {s === 'all' ? 'All Sources' : s === 'manual' ? 'Validated' : 'DEMO'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onExportCsv(source)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Daily Health Report Card */}
      <section className="glass-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-white">
              Daily Health Report ({dailyReport.date})
            </h2>
          </div>
          <button
            type="button"
            onClick={handleDownloadDailyReport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Report JSON</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-[#080B13] border border-slate-800">
            <div className="text-slate-400">24h Measurements</div>
            <div className="text-lg font-mono font-bold text-white tabular-nums mt-0.5">
              {dailyReport.totalEntries}
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              {dailyReport.manualEntries} validated · {dailyReport.simulatedDemoEntries} DEMO
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#080B13] border border-slate-800">
            <div className="text-slate-400">Avg Heart Rate</div>
            <div className="text-lg font-mono font-bold text-white tabular-nums mt-0.5">
              {dailyReport.averages.heart_rate ?? 'Unavailable'}{' '}
              {dailyReport.averages.heart_rate !== null && (
                <span className="text-xs text-slate-400">BPM</span>
              )}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#080B13] border border-slate-800">
            <div className="text-slate-400">Avg SpO2</div>
            <div className="text-lg font-mono font-bold text-white tabular-nums mt-0.5">
              {dailyReport.averages.spo2 !== null ? `${dailyReport.averages.spo2}%` : 'Unavailable'}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#080B13] border border-slate-800">
            <div className="text-slate-400">Avg Resp Rate</div>
            <div className="text-lg font-mono font-bold text-white tabular-nums mt-0.5">
              {dailyReport.averages.respiratory_rate ?? 'Unavailable'}{' '}
              {dailyReport.averages.respiratory_rate !== null && (
                <span className="text-xs text-slate-400">bpm</span>
              )}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#080B13] border border-slate-800">
            <div className="text-slate-400">Daily Routines</div>
            <div className="text-lg font-mono font-bold text-emerald-400 tabular-nums mt-0.5">
              {dailyReport.routinesCompleted}/{dailyReport.routinesTotal}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#080B13] border border-slate-800">
            <div className="text-slate-400">AI Body Scans</div>
            <div className="text-lg font-mono font-bold text-cyan-300 tabular-nums mt-0.5">
              {dailyReport.bodyScansToday}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-xl border border-rose-500/40 bg-rose-950/30 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Period Comparison Cards */}
      {analytics && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-panel rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-400">Average Heart Rate</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white">
              {analytics.comparison.currentAvg.heart_rate}{' '}
              <span className="text-xs text-slate-400">BPM</span>
            </div>
            <div className="text-[11px] font-mono text-cyan-300">
              {formatDelta(
                analytics.comparison.currentAvg.heart_rate,
                analytics.comparison.previousAvg.heart_rate,
                'BPM'
              )}
            </div>
          </div>

          <div className="glass-panel rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-400">Average Blood Oxygen</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white">
              {analytics.comparison.currentAvg.spo2}{' '}
              <span className="text-xs text-slate-400">%</span>
            </div>
            <div className="text-[11px] font-mono text-emerald-300">
              {formatDelta(
                analytics.comparison.currentAvg.spo2,
                analytics.comparison.previousAvg.spo2,
                '%'
              )}
            </div>
          </div>

          <div className="glass-panel rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-400">Average Respiratory Rate</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white">
              {analytics.comparison.currentAvg.respiratory_rate}{' '}
              <span className="text-xs text-slate-400">breaths/min</span>
            </div>
            <div className="text-[11px] font-mono text-blue-300">
              {formatDelta(
                analytics.comparison.currentAvg.respiratory_rate,
                analytics.comparison.previousAvg.respiratory_rate,
                'bpm'
              )}
            </div>
          </div>

          <div className="glass-panel rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-400">Out-of-Range Readings</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-white">
              {anomalies.length}{' '}
              <span className="text-xs text-slate-400">of {measurements.length}</span>
            </div>
            <div className="text-[11px] font-mono text-amber-300">
              Crossed configured reference limits
            </div>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">
            Cardiovascular & Oxygen Trend ({range})
          </h2>
          {loading ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
              Loading telemetry series...
            </div>
          ) : measurements.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
              No measurements match the selected period and source filter.
            </div>
          ) : (
            <TelemetryChart
              labels={labels}
              height={260}
              dualAxis
              leftUnit="BPM"
              rightUnit="%"
              series={[
                {
                  label: 'Heart Rate (BPM)',
                  data: measurements.map((m) => m.heart_rate),
                  borderColor: '#06B6D4',
                  yAxisID: 'y',
                },
                {
                  label: 'Systolic BP (mmHg)',
                  data: measurements.map((m) => m.systolic_bp),
                  borderColor: '#3B82F6',
                  yAxisID: 'y',
                  dashed: true,
                },
                {
                  label: 'SpO2 (%)',
                  data: measurements.map((m) => m.spo2),
                  borderColor: '#34D399',
                  yAxisID: 'y1',
                },
              ]}
            />
          )}
        </div>

        <div className="glass-panel rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">
            Sleep Duration & Mood Wellbeing ({range})
          </h2>
          {loading ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
              Loading sleep & mood series...
            </div>
          ) : measurements.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
              No sleep or mood entries found for this filter.
            </div>
          ) : (
            <TelemetryChart
              labels={labels}
              type="bar"
              height={260}
              dualAxis
              leftUnit="hrs"
              rightUnit="/10"
              series={[
                {
                  label: 'Sleep (hrs)',
                  data: measurements.map((m) => m.sleep_hours),
                  borderColor: '#38BDF8',
                  backgroundColor: 'rgba(56, 189, 248, 0.35)',
                  yAxisID: 'y',
                },
                {
                  label: 'Mood Score (/10)',
                  data: measurements.map((m) => m.mood_score),
                  borderColor: '#60A5FA',
                  backgroundColor: 'rgba(96, 165, 250, 0.35)',
                  yAxisID: 'y1',
                },
              ]}
            />
          )}
        </div>
      </div>

      {/* Unusual Changes Highlight */}
      <div className="glass-panel rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">
          Highlighted Out-of-Range Readings ({anomalies.length})
        </h2>
        {anomalies.length === 0 ? (
          <p className="text-xs text-slate-400">
            No unusual deviations detected in the selected window.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Timestamp</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium">Source</th>
                  <th className="py-2 pr-4 font-medium">Vitals Snapshot</th>
                  <th className="py-2 pr-4 font-medium">Context Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {anomalies.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {new Date(a.recorded_at).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusIndicator level={a.status_level} compact />
                    </td>
                    <td className="py-2.5 pr-4">
                      <SourceLabel source={a.source} />
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-white whitespace-nowrap">
                      {Math.round(a.heart_rate)} BPM · {Math.round(a.systolic_bp)}/
                      {Math.round(a.diastolic_bp)} · {a.spo2.toFixed(1)}% ·{' '}
                      {Math.round(a.respiratory_rate ?? 16)} rr · {a.temperature_c.toFixed(1)}°C
                    </td>
                    <td className="py-2.5 pr-4 text-slate-300">{a.notes ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Full Searchable History */}
      <div className="glass-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">
            Measurement History ({filteredHistory.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter notes, env, or source..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#080B13] border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-[#0D1320]">
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-3 font-medium">Recorded</th>
                <th className="py-2 pr-3 font-medium">Source</th>
                <th className="py-2 pr-3 font-medium">Env</th>
                <th className="py-2 pr-3 font-medium text-right">HR</th>
                <th className="py-2 pr-3 font-medium text-right">BP</th>
                <th className="py-2 pr-3 font-medium text-right">SpO2</th>
                <th className="py-2 pr-3 font-medium text-right">Resp</th>
                <th className="py-2 pr-3 font-medium text-right">Temp</th>
                <th className="py-2 pr-3 font-medium text-right">Activity</th>
                <th className="py-2 pl-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredHistory.map((row) => (
                <tr key={row.id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {new Date(row.recorded_at).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-2 pr-3">
                    <SourceLabel source={row.source} />
                  </td>
                  <td className="py-2 pr-3 font-mono uppercase text-slate-400">{row.environment}</td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-right text-white">
                    {Math.round(row.heart_rate)}
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-right text-slate-200">
                    {Math.round(row.systolic_bp)}/{Math.round(row.diastolic_bp)}
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-right text-slate-200">
                    {row.spo2.toFixed(1)}%
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-right text-slate-200">
                    {Math.round(row.respiratory_rate ?? 16)}
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-right text-slate-200">
                    {row.temperature_c.toFixed(1)}°C
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-right text-slate-200">
                    {row.activity_minutes}m
                  </td>
                  <td className="py-2 pl-3">
                    <StatusIndicator level={row.status_level} compact />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
