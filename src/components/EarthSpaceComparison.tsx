import { Globe2, Orbit } from 'lucide-react';
import type { AppMode, HealthMeasurement } from '../types/astrohealth.ts';

interface EarthSpaceComparisonProps {
  appMode: AppMode;
  latestMeasurement: HealthMeasurement | null;
  unacknowledgedAlerts: number;
  onSelectMode: (mode: AppMode) => void;
}

export function EarthSpaceComparison({
  appMode,
  latestMeasurement,
  unacknowledgedAlerts,
  onSelectMode,
}: EarthSpaceComparisonProps) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Earth Mode vs. Space Mode Comparison
          </h2>
          <p className="text-xs text-slate-400">
            Side-by-side comparison of terrestrial monitoring vs. orbital/deep-space mission
            monitoring
          </p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {/* Earth Monitoring Column */}
        <div
          className={`glass-panel rounded-xl p-5 space-y-4 transition-colors ${
            appMode === 'earth' ? 'border-cyan-400/60' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <Globe2 className="h-5 w-5 text-cyan-400" />
              <div>
                <h3 className="text-sm font-bold text-white">Earth Mode Monitoring</h3>
                <div className="text-[11px] font-mono text-cyan-300">
                  1.0 g Gravity · 101.3 kPa Ambient Atmosphere
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectMode('earth')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                appMode === 'earth'
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'bg-slate-900 border border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {appMode === 'earth' ? 'Active Mode' : 'Switch to Earth'}
            </button>
          </div>

          <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <li>
              <strong className="text-white">Environmental Conditions:</strong> Standard sea-level
              pressure, natural 24-hour sunlight cycle, normal convective heat dissipation.
            </li>
            <li>
              <strong className="text-white">Human Activity Monitoring:</strong> Daily steps,
              cardio/mobility training ({latestMeasurement?.activity_minutes ?? '—'} min logged),
              and webcam/mobile posture alignment.
            </li>
            <li>
              <strong className="text-white">General Health Measurements:</strong> Baseline resting
              HR ({latestMeasurement ? `${Math.round(latestMeasurement.heart_rate)} BPM` : '—'}),
              SpO2 ({latestMeasurement ? `${latestMeasurement.spo2.toFixed(1)}%` : '—'}),
              respiratory rate (
              {latestMeasurement?.respiratory_rate
                ? `${Math.round(latestMeasurement.respiratory_rate)} breaths/min`
                : 'Unavailable'}
              ), and blood pressure.
            </li>
          </ul>
        </div>

        {/* Space Monitoring Column */}
        <div
          className={`glass-panel rounded-xl p-5 space-y-4 transition-colors ${
            appMode === 'space' ? 'border-blue-400/60' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <Orbit className="h-5 w-5 text-blue-400" />
              <div>
                <h3 className="text-sm font-bold text-white">Space Mode Monitoring</h3>
                <div className="text-[11px] font-mono text-blue-300">
                  0 g – 0.38 g Microgravity · Closed-Loop Habitat
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectMode('space')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                appMode === 'space'
                  ? 'bg-blue-500 text-white font-semibold'
                  : 'bg-slate-900 border border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {appMode === 'space' ? 'Active Mode' : 'Switch to Space'}
            </button>
          </div>

          <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <li>
              <strong className="text-white">Microgravity Environment:</strong> Cephalic fluid shift,
              bone/muscle unloading, and closed cabin O2/CO2 scrubbing checks.
            </li>
            <li>
              <strong className="text-white">Astronaut Physical Activity:</strong> Mandatory 90-min
              resistive + aerobic countermeasures to prevent deconditioning.
            </li>
            <li>
              <strong className="text-white">Sleep & Mission Alerts:</strong> Circadian tracking (
              {latestMeasurement ? `${latestMeasurement.sleep_hours.toFixed(1)} hrs` : '—'} logged)
              across 16 orbital sunrises/day, plus{' '}
              <span className="font-mono text-amber-300">{unacknowledgedAlerts}</span> active mission
              alert(s).
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
