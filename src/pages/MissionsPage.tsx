import { useState } from 'react';
import { Check } from 'lucide-react';
import type {
  AppMode,
  HealthMeasurement,
  MissionEnvironmentId,
} from '../types/astrohealth.ts';
import { MISSION_ENVIRONMENTS } from '../data/missions.ts';
import { SafeImage } from '../components/SafeImage.tsx';
import { EarthSpaceComparison } from '../components/EarthSpaceComparison.tsx';

interface MissionsPageProps {
  appMode: AppMode;
  onSelectAppMode: (mode: AppMode) => void;
  activeEnvironment: MissionEnvironmentId;
  latestMeasurement: HealthMeasurement | null;
  unacknowledgedAlerts: number;
  onSelectEnvironment: (env: MissionEnvironmentId) => Promise<void>;
}

export function MissionsPage({
  appMode,
  onSelectAppMode,
  activeEnvironment,
  latestMeasurement,
  unacknowledgedAlerts,
  onSelectEnvironment,
}: MissionsPageProps) {
  const environments = Object.values(MISSION_ENVIRONMENTS);
  const [switchingEnv, setSwitchingEnv] = useState<MissionEnvironmentId | null>(null);

  const handleSelect = async (envId: MissionEnvironmentId) => {
    setSwitchingEnv(envId);
    try {
      await onSelectEnvironment(envId);
    } finally {
      setSwitchingEnv(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-xl p-5">
        <h1 className="text-lg font-bold text-white">
          Earth vs. Space Comparison & Mission Habitats
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Compare Earth monitoring with long-duration Space monitoring and switch active mission
          habitats below.
        </p>
      </div>

      <EarthSpaceComparison
        appMode={appMode}
        latestMeasurement={latestMeasurement}
        unacknowledgedAlerts={unacknowledgedAlerts}
        onSelectMode={onSelectAppMode}
      />

      <div className="grid md:grid-cols-2 gap-6">
        {environments.map((env) => {
          const isActive = env.id === activeEnvironment;
          return (
            <article
              key={env.id}
              className={`glass-panel rounded-xl overflow-hidden flex flex-col ${
                isActive ? 'border-cyan-400/60' : ''
              }`}
            >
              <div className="h-44 overflow-hidden bg-slate-900 relative">
                <SafeImage
                  src={env.imageUrl}
                  alt={env.name}
                  fallbackLabel={env.shortName}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B101B] via-[#0B101B]/30 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between">
                  <span className="text-xs font-mono text-cyan-300">{env.orbitOrLocation}</span>
                  {isActive && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                      <span>Active Habitat</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <h2 className="text-lg font-bold text-white">{env.name}</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">{env.summary}</p>

                  <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs font-mono">
                    <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
                      <div className="text-[10px] text-slate-500">Gravity</div>
                      <div className="text-slate-200 mt-0.5">{env.gravity}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
                      <div className="text-[10px] text-slate-500">Cabin Pressure / O2</div>
                      <div className="text-slate-200 mt-0.5">
                        {env.cabinPressure.split(' ')[0]} kPa · {env.oxygenPercent.split(' ')[0]}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
                      <div className="text-[10px] text-slate-500">Comms Delay</div>
                      <div className="text-slate-200 mt-0.5">{env.commsDelay}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#080B13] border border-slate-800">
                      <div className="text-[10px] text-slate-500">Mission Duration</div>
                      <div className="text-slate-200 mt-0.5">{env.durationTypical}</div>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="text-xs font-semibold text-blue-300">
                      Key Physiological Focus
                    </div>
                    <ul className="space-y-1 text-xs text-slate-400 list-disc pl-4">
                      {env.physiologicalFocus.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelect(env.id)}
                  disabled={isActive || switchingEnv !== null}
                  className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 cursor-default'
                      : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-60'
                  }`}
                >
                  {isActive
                    ? 'Currently Active Habitat'
                    : switchingEnv === env.id
                      ? `Switching to ${env.shortName}...`
                      : `Switch to ${env.shortName}`}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
