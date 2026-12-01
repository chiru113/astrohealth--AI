import { useCallback, useEffect, useState } from 'react';
import type {
  AppMode,
  AstronautProfile,
  DashboardPayload,
  HealthMeasurement,
  MeasurementSource,
  MissionEnvironmentId,
  PageId,
  ThresholdConfig,
} from './types/astrohealth.ts';
import { StarfieldBackground } from './components/StarfieldBackground.tsx';
import { NavigationShell } from './components/NavigationShell.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { MonitoringPage } from './pages/MonitoringPage.tsx';
import { InteractiveBodyPage } from './pages/InteractiveBodyPage.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { MissionsPage } from './pages/MissionsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { VideoAnalysisPage } from './pages/VideoAnalysisPage.tsx';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('landing');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [allMeasurements, setAllMeasurements] = useState<HealthMeasurement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoIntervalSec, setDemoIntervalSec] = useState(5);
  const [refreshToken, setRefreshToken] = useState(0);
  const [assistantPrefill, setAssistantPrefill] = useState<string | null>(null);
  const [appMode, setAppMode] = useState<AppMode>('space');

  const loadData = useCallback(async () => {
    try {
      const [dashRes, measRes] = await Promise.all([
        fetch('/api/dashboard'),
        fetch('/api/measurements?limit=150'),
      ]);
      if (!dashRes.ok || !measRes.ok) {
        throw new Error('Failed to load AstroHealth telemetry from backend.');
      }
      const dashJson: DashboardPayload = await dashRes.json();
      const measJson: { measurements: HealthMeasurement[] } = await measRes.json();
      setDashboard(dashJson);
      setAllMeasurements(measJson.measurements);
      if (dashJson.profile?.app_mode) {
        setAppMode(dashJson.profile.app_mode);
      }
      setError(null);
      setRefreshToken((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AstroHealth API.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const simulateOnce = useCallback(
    async (injectAnomaly = false) => {
      const res = await fetch('/api/measurements/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ injectAnomaly }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error ?? 'Simulation request failed.');
      }
      await loadData();
    },
    [loadData]
  );

  // Real-time background polling for Demo Mode without page refresh
  useEffect(() => {
    if (!demoRunning) return;
    const timer = window.setInterval(() => {
      simulateOnce(false).catch(() => {});
    }, demoIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [demoRunning, demoIntervalSec, simulateOnce]);

  const handleSubmitManual = async (payload: {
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
  }) => {
    const res = await fetch('/api/measurements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error ?? 'Manual measurement failed validation.');
    }
    await loadData();
  };

  const handleSaveProfile = async (payload: Partial<AstronautProfile>) => {
    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? 'Profile update failed.');
    await loadData();
  };

  const handleSelectAppMode = async (mode: AppMode) => {
    setAppMode(mode);
    await handleSaveProfile({ app_mode: mode }).catch(() => {});
  };

  const handleSwitchEnvironment = async (env: MissionEnvironmentId) => {
    await handleSaveProfile({ active_environment: env });
  };

  const handleAcknowledgeAlert = async (id: number) => {
    await fetch(`/api/alerts/${id}/acknowledge`, { method: 'POST' });
    await loadData();
  };

  const handleAcknowledgeAllAlerts = async () => {
    await fetch('/api/alerts/acknowledge-all', { method: 'POST' });
    await loadData();
  };

  const handleToggleRoutine = async (id: number) => {
    await fetch(`/api/routines/${id}/toggle`, { method: 'PATCH' });
    await loadData();
  };

  const handleAddRoutine = async (payload: {
    title: string;
    category: string;
    schedule_time: string;
  }) => {
    await fetch('/api/routines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await loadData();
  };

  const handleSaveThresholds = async (thresholds: ThresholdConfig[]) => {
    const res = await fetch('/api/thresholds', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ thresholds }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? 'Failed to save thresholds.');
    await loadData();
  };

  const handleResetThresholds = async () => {
    await fetch('/api/thresholds/reset', { method: 'POST' });
    await loadData();
  };

  const handleExportCsv = async (source: 'all' | MeasurementSource = 'all') => {
    try {
      const res = await fetch(`/api/export/csv?source=${source}`);
      if (!res.ok) throw new Error('Failed to export CSV records.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `astrohealth-records-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export CSV.');
    }
  };

  const handleAskAssistantFromBody = (prompt: string) => {
    setAssistantPrefill(prompt);
    setActivePage('assistant');
  };

  const handleStartDemoAndOpen = () => {
    setDemoRunning(true);
    setActivePage('dashboard');
    simulateOnce(false).catch(() => {});
  };

  if (activePage === 'landing') {
    return (
      <>
        <StarfieldBackground appMode={appMode} />
        <LandingPage
          appMode={appMode}
          onSelectMode={handleSelectAppMode}
          onNavigate={setActivePage}
          onStartDemoAndOpen={handleStartDemoAndOpen}
        />
      </>
    );
  }

  return (
    <>
      <StarfieldBackground appMode={appMode} />
      <NavigationShell
        activePage={activePage}
        onNavigate={setActivePage}
        profile={dashboard?.profile ?? null}
        appMode={appMode}
        onToggleAppMode={handleSelectAppMode}
        unacknowledgedAlerts={dashboard?.counts.unacknowledgedAlerts ?? 0}
        demoRunning={demoRunning}
        onToggleDemo={() => setDemoRunning((v) => !v)}
        onExportCsv={() => handleExportCsv('all')}
      >
        {loading && !dashboard ? (
          <div className="glass-panel rounded-xl p-10 text-center text-sm text-slate-300">
            Loading AstroHealth SQLite telemetry...
          </div>
        ) : error && !dashboard ? (
          <div className="glass-panel rounded-xl p-8 text-center space-y-3">
            <div className="text-sm font-semibold text-rose-300">{error}</div>
            <button
              type="button"
              onClick={loadData}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950"
            >
              Retry Connection
            </button>
          </div>
        ) : dashboard ? (
          <>
            {activePage === 'dashboard' && (
              <DashboardPage
                data={dashboard}
                appMode={appMode}
                onSelectAppMode={handleSelectAppMode}
                demoRunning={demoRunning}
                onToggleDemo={() => setDemoRunning((v) => !v)}
                onSimulateOnce={simulateOnce}
                onSwitchEnvironment={handleSwitchEnvironment}
                onAcknowledgeAlert={handleAcknowledgeAlert}
                onAcknowledgeAllAlerts={handleAcknowledgeAllAlerts}
                onToggleRoutine={handleToggleRoutine}
                onAddRoutine={handleAddRoutine}
                onRefresh={loadData}
                onNavigate={setActivePage}
              />
            )}

            {activePage === 'monitoring' && (
              <MonitoringPage
                appMode={appMode}
                measurements={allMeasurements}
                activeEnvironment={dashboard.profile.active_environment}
                thresholds={dashboard.thresholds}
                demoRunning={demoRunning}
                onToggleDemo={() => setDemoRunning((v) => !v)}
                onSubmitManual={handleSubmitManual}
                onSimulateOnce={() => simulateOnce(false)}
                onVisionComplete={() => {
                  loadData().catch(() => {});
                }}
              />
            )}

            {activePage === 'video' && (
              <VideoAnalysisPage
                appMode={appMode}
                onRefreshDashboard={loadData}
              />
            )}

            {activePage === 'body' && (
              <InteractiveBodyPage
                latestMeasurement={dashboard.latestMeasurement}
                onAskAssistant={handleAskAssistantFromBody}
              />
            )}

            {activePage === 'analytics' && (
              <AnalyticsPage
                refreshToken={refreshToken}
                dailyReport={dashboard.dailyReport}
                onExportCsv={handleExportCsv}
              />
            )}

            {activePage === 'assistant' && (
              <AssistantPage
                appMode={appMode}
                latestMeasurement={dashboard.latestMeasurement}
                latestBodyScan={dashboard.recentBodyScans[0] ?? null}
                prefillPrompt={assistantPrefill}
                onConsumePrefill={() => setAssistantPrefill(null)}
              />
            )}

            {activePage === 'missions' && (
              <MissionsPage
                appMode={appMode}
                onSelectAppMode={handleSelectAppMode}
                activeEnvironment={dashboard.profile.active_environment}
                latestMeasurement={dashboard.latestMeasurement}
                unacknowledgedAlerts={dashboard.counts.unacknowledgedAlerts}
                onSelectEnvironment={handleSwitchEnvironment}
              />
            )}

            {activePage === 'settings' && (
              <SettingsPage
                profile={dashboard.profile}
                thresholds={dashboard.thresholds}
                demoIntervalSec={demoIntervalSec}
                onChangeDemoInterval={setDemoIntervalSec}
                onSaveProfile={handleSaveProfile}
                onSaveThresholds={handleSaveThresholds}
                onResetThresholds={handleResetThresholds}
              />
            )}
          </>
        ) : null}
      </NavigationShell>
    </>
  );
}
