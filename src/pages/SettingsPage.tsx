import { useEffect, useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import type {
  AstronautProfile,
  MissionEnvironmentId,
  ThresholdConfig,
} from '../types/astrohealth.ts';
import { MISSION_ENVIRONMENTS } from '../data/missions.ts';

interface SettingsPageProps {
  profile: AstronautProfile;
  thresholds: ThresholdConfig[];
  demoIntervalSec: number;
  onChangeDemoInterval: (sec: number) => void;
  onSaveProfile: (payload: Partial<AstronautProfile>) => Promise<void>;
  onSaveThresholds: (thresholds: ThresholdConfig[]) => Promise<void>;
  onResetThresholds: () => Promise<void>;
}

export function SettingsPage({
  profile,
  thresholds,
  demoIntervalSec,
  onChangeDemoInterval,
  onSaveProfile,
  onSaveThresholds,
  onResetThresholds,
}: SettingsPageProps) {
  const [name, setName] = useState(profile.name);
  const [role, setRole] = useState(profile.role);
  const [missionName, setMissionName] = useState(profile.mission_name);
  const [missionDay, setMissionDay] = useState(String(profile.mission_day));
  const [activeEnv, setActiveEnv] = useState<MissionEnvironmentId>(profile.active_environment);
  const [editableThresholds, setEditableThresholds] = useState<ThresholdConfig[]>(thresholds);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [thresholdMsg, setThresholdMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setName(profile.name);
    setRole(profile.role);
    setMissionName(profile.mission_name);
    setMissionDay(String(profile.mission_day));
    setActiveEnv(profile.active_environment);
  }, [profile]);

  useEffect(() => {
    setEditableThresholds(thresholds);
  }, [thresholds]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setProfileMsg(null);
    try {
      await onSaveProfile({
        name,
        role,
        mission_name: missionName,
        mission_day: Number(missionDay),
        active_environment: activeEnv,
      });
      setProfileMsg('Astronaut profile updated in SQLite.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Profile update failed.');
    }
  };

  const handleThresholdField = (
    metricKey: string,
    field: 'normal_min' | 'normal_max' | 'attention_min' | 'attention_max',
    val: string
  ) => {
    setEditableThresholds((prev) =>
      prev.map((t) => (t.metric_key === metricKey ? { ...t, [field]: Number(val) } : t))
    );
  };

  const handleThresholdsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setThresholdMsg(null);
    try {
      await onSaveThresholds(editableThresholds);
      setThresholdMsg('Demonstration reference thresholds saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Threshold update failed.');
    }
  };

  const handleReset = async () => {
    setErrorMsg(null);
    setThresholdMsg(null);
    await onResetThresholds();
    setThresholdMsg('Thresholds restored to default demonstration bands.');
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-xl p-5">
        <h1 className="text-lg font-bold text-white">Mission & Threshold Settings</h1>
        <p className="text-xs text-slate-400 mt-1">
          Configure astronaut crew profile, demo stream cadence, and authorized demonstration
          reference bands. These ranges are configurable non-diagnostic thresholds.
        </p>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Astronaut Profile Form */}
        <form onSubmit={handleProfileSubmit} className="lg:col-span-5 glass-panel rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-white border-b border-slate-800 pb-3">
            Astronaut Profile
          </h2>

          <label className="block space-y-1">
            <span className="text-xs text-slate-300">Astronaut Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-slate-300">Crew Role</span>
            <input
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs text-slate-300">Mission Name</span>
            <input
              type="text"
              required
              value={missionName}
              onChange={(e) => setMissionName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Mission Day</span>
              <input
                type="number"
                min="1"
                max="2000"
                required
                value={missionDay}
                onChange={(e) => setMissionDay(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-300">Active Environment</span>
              <select
                value={activeEnv}
                onChange={(e) => setActiveEnv(e.target.value as MissionEnvironmentId)}
                className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm text-white focus:outline-none focus:border-cyan-500"
              >
                {Object.values(MISSION_ENVIRONMENTS).map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.shortName}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1 pt-2 border-t border-slate-800">
            <span className="text-xs text-slate-300">Live Demo Stream Interval (seconds)</span>
            <select
              value={demoIntervalSec}
              onChange={(e) => onChangeDemoInterval(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg bg-[#080B13] border border-slate-700 text-sm font-mono text-white focus:outline-none focus:border-cyan-500"
            >
              <option value={3}>Every 3 seconds</option>
              <option value={5}>Every 5 seconds</option>
              <option value={10}>Every 10 seconds</option>
              <option value={15}>Every 15 seconds</option>
            </select>
          </label>

          {profileMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/40 text-xs text-emerald-200">
              {profileMsg}
            </div>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            <Save className="h-4 w-4" />
            <span>Save Profile Settings</span>
          </button>
        </form>

        {/* Demonstration Threshold Configuration */}
        <form onSubmit={handleThresholdsSubmit} className="lg:col-span-7 glass-panel rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Demonstration Reference Thresholds
              </h2>
              <p className="text-xs text-slate-400">
                Green = within Nominal Min–Max · Yellow = within Attention Min–Max · Red = outside Attention limits
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Defaults</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Indicator</th>
                  <th className="py-2 px-2 font-medium">Red Below</th>
                  <th className="py-2 px-2 font-medium">Green Min</th>
                  <th className="py-2 px-2 font-medium">Green Max</th>
                  <th className="py-2 pl-2 font-medium">Red Above</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {editableThresholds.map((t) => (
                  <tr key={t.metric_key}>
                    <td className="py-2.5 pr-3 font-medium text-slate-200 whitespace-nowrap">
                      {t.label} <span className="text-slate-500 font-mono">({t.unit})</span>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={t.attention_min}
                        onChange={(e) =>
                          handleThresholdField(t.metric_key, 'attention_min', e.target.value)
                        }
                        className="w-20 px-2 py-1 rounded bg-[#080B13] border border-slate-700 font-mono tabular-nums text-white"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={t.normal_min}
                        onChange={(e) =>
                          handleThresholdField(t.metric_key, 'normal_min', e.target.value)
                        }
                        className="w-20 px-2 py-1 rounded bg-[#080B13] border border-slate-700 font-mono tabular-nums text-emerald-300"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="number"
                        step="0.1"
                        value={t.normal_max}
                        onChange={(e) =>
                          handleThresholdField(t.metric_key, 'normal_max', e.target.value)
                        }
                        className="w-20 px-2 py-1 rounded bg-[#080B13] border border-slate-700 font-mono tabular-nums text-emerald-300"
                      />
                    </td>
                    <td className="py-2 pl-2">
                      <input
                        type="number"
                        step="0.1"
                        value={t.attention_max}
                        onChange={(e) =>
                          handleThresholdField(t.metric_key, 'attention_max', e.target.value)
                        }
                        className="w-20 px-2 py-1 rounded bg-[#080B13] border border-slate-700 font-mono tabular-nums text-white"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {thresholdMsg && (
            <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/40 text-xs text-emerald-200">
              {thresholdMsg}
            </div>
          )}

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            <Save className="h-4 w-4" />
            <span>Save Threshold Ranges</span>
          </button>
        </form>
      </div>
    </div>
  );
}
