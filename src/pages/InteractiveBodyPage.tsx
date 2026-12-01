import { useState } from 'react';
import { Bot } from 'lucide-react';
import type { HealthMeasurement } from '../types/astrohealth.ts';
import { BODY_ZONE_INFO, type BodyZoneId } from '../data/missions.ts';
import { SourceLabel } from '../components/StatusBadge.tsx';

interface InteractiveBodyPageProps {
  latestMeasurement: HealthMeasurement | null;
  onAskAssistant: (prompt: string) => void;
}

const ZONE_BUTTONS: { id: BodyZoneId; label: string }[] = [
  { id: 'heart', label: 'Heart' },
  { id: 'lungs', label: 'Lungs' },
  { id: 'brain', label: 'Brain' },
  { id: 'muscles_bones', label: 'Muscles & Bones' },
  { id: 'eyes_vestibular', label: 'Eyes & Balance' },
  { id: 'metabolic_core', label: 'Metabolic Core' },
];

export function InteractiveBodyPage({
  latestMeasurement,
  onAskAssistant,
}: InteractiveBodyPageProps) {
  const [selectedZone, setSelectedZone] = useState<BodyZoneId>('heart');
  const zoneInfo = BODY_ZONE_INFO[selectedZone];

  const isSelected = (id: BodyZoneId) => selectedZone === id;

  const renderMetricSnapshots = () => {
    if (!latestMeasurement) {
      return (
        <div className="text-xs text-slate-400">
          No telemetry measurements recorded yet. Log a reading or start Demo Mode.
        </div>
      );
    }

    const cards: { label: string; value: string; unit: string }[] = [];
    if (zoneInfo.relatedMetrics.includes('heart_rate')) {
      cards.push({
        label: 'Resting Heart Rate',
        value: `${Math.round(latestMeasurement.heart_rate)}`,
        unit: 'BPM',
      });
    }
    if (zoneInfo.relatedMetrics.includes('blood_pressure')) {
      cards.push({
        label: 'Arterial Blood Pressure',
        value: `${Math.round(latestMeasurement.systolic_bp)}/${Math.round(latestMeasurement.diastolic_bp)}`,
        unit: 'mmHg',
      });
    }
    if (zoneInfo.relatedMetrics.includes('spo2')) {
      cards.push({
        label: 'Blood Oxygen (SpO2)',
        value: latestMeasurement.spo2.toFixed(1),
        unit: '%',
      });
    }
    if (zoneInfo.relatedMetrics.includes('sleep')) {
      cards.push({
        label: 'Daily Sleep Duration',
        value: latestMeasurement.sleep_hours.toFixed(1),
        unit: 'hrs',
      });
    }
    if (zoneInfo.relatedMetrics.includes('mood')) {
      cards.push({
        label: 'Mood & Wellbeing',
        value: `${latestMeasurement.mood_score}`,
        unit: '/ 10',
      });
    }
    if (zoneInfo.relatedMetrics.includes('activity')) {
      cards.push({
        label: 'Countermeasure Activity',
        value: `${latestMeasurement.activity_minutes}`,
        unit: 'min/day',
      });
    }
    if (zoneInfo.relatedMetrics.includes('temperature')) {
      cards.push({
        label: 'Core Body Temperature',
        value: latestMeasurement.temperature_c.toFixed(1),
        unit: '°C',
      });
    }
    if (zoneInfo.relatedMetrics.includes('glucose')) {
      cards.push({
        label: 'Blood Glucose',
        value:
          latestMeasurement.blood_glucose !== null
            ? `${Math.round(latestMeasurement.blood_glucose)}`
            : '—',
        unit: latestMeasurement.blood_glucose !== null ? 'mg/dL' : 'Optional',
      });
    }

    return (
      <div className="grid sm:grid-cols-2 gap-3">
        {cards.map((c) => (
          <div
            key={c.label}
            className="p-3.5 rounded-lg bg-[#090E1A] border border-slate-800 flex items-baseline justify-between gap-2"
          >
            <span className="text-xs text-slate-400">{c.label}</span>
            <span>
              <span className="text-xl font-bold font-mono tabular-nums text-white">
                {c.value}
              </span>
              <span className="text-xs font-mono text-slate-400 ml-1">{c.unit}</span>
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-white">Interactive Astronaut Anatomy Explorer</h1>
          <p className="text-xs text-slate-400">
            Select any body system on the interactive illustration to inspect live telemetry and
            spaceflight adaptation education.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ZONE_BUTTONS.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setSelectedZone(btn.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                selectedZone === btn.id
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-[#090E1A] border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Clickable Human Body SVG */}
        <div className="lg:col-span-5 glass-panel rounded-xl p-6 flex flex-col items-center justify-center">
          <div className="w-full max-w-[340px] relative">
            <svg
              viewBox="0 0 320 560"
              className="w-full h-auto select-none"
              role="img"
              aria-label="Interactive human body illustration with clickable physiological zones"
            >
              <defs>
                <radialGradient id="bodyGlow" cx="50%" cy="40%" r="55%">
                  <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#07090E" stopOpacity="0" />
                </radialGradient>
              </defs>

              <rect x="0" y="0" width="320" height="560" rx="16" fill="url(#bodyGlow)" />

              {/* Calibration Grid */}
              <g stroke="#1E293B" strokeWidth="0.7" strokeDasharray="3 4">
                <line x1="160" y1="20" x2="160" y2="540" />
                <line x1="30" y1="130" x2="290" y2="130" />
                <line x1="30" y1="260" x2="290" y2="260" />
                <line x1="30" y1="390" x2="290" y2="390" />
              </g>

              {/* Human Silhouette */}
              <g fill="#0F172A" stroke="#334155" strokeWidth="2">
                {/* Head */}
                <circle cx="160" cy="64" r="34" />
                {/* Neck */}
                <rect x="147" y="96" width="26" height="22" rx="8" />
                {/* Torso */}
                <path d="M108 124 Q160 112 212 124 L224 238 Q224 272 204 294 L116 294 Q96 272 96 238 Z" />
                {/* Left Arm */}
                <path d="M106 128 L72 220 L58 302 Q54 316 68 318 Q80 320 84 304 L98 228 L112 172" />
                {/* Right Arm */}
                <path d="M214 128 L248 220 L262 302 Q266 316 252 318 Q240 320 236 304 L222 228 L208 172" />
                {/* Left Leg */}
                <path d="M118 292 L114 404 L112 516 Q112 532 128 532 Q142 532 142 516 L146 404 L154 318" />
                {/* Right Leg */}
                <path d="M202 292 L206 404 L208 516 Q208 532 192 532 Q178 532 178 516 L174 404 L166 318" />
              </g>

              {/* Brain Hotspot */}
              <g
                onClick={() => setSelectedZone('brain')}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label="Inspect Brain, Sleep and Wellbeing"
                onKeyDown={(e) => e.key === 'Enter' && setSelectedZone('brain')}
              >
                <ellipse
                  cx="160"
                  cy="54"
                  rx="22"
                  ry="16"
                  fill={isSelected('brain') ? '#8B5CF6' : '#334155'}
                  fillOpacity={isSelected('brain') ? 0.55 : 0.45}
                  stroke={isSelected('brain') ? '#C4B5FD' : '#64748B'}
                  strokeWidth="2"
                />
              </g>

              {/* Eyes & Vestibular Hotspot */}
              <g
                onClick={() => setSelectedZone('eyes_vestibular')}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label="Inspect Eyes and Vestibular System"
                onKeyDown={(e) => e.key === 'Enter' && setSelectedZone('eyes_vestibular')}
              >
                <circle
                  cx="148"
                  cy="68"
                  r="5.5"
                  fill={isSelected('eyes_vestibular') ? '#22D3EE' : '#475569'}
                  stroke={isSelected('eyes_vestibular') ? '#A5F3FC' : '#94A3B8'}
                  strokeWidth="1.5"
                />
                <circle
                  cx="172"
                  cy="68"
                  r="5.5"
                  fill={isSelected('eyes_vestibular') ? '#22D3EE' : '#475569'}
                  stroke={isSelected('eyes_vestibular') ? '#A5F3FC' : '#94A3B8'}
                  strokeWidth="1.5"
                />
              </g>

              {/* Lungs Hotspot */}
              <g
                onClick={() => setSelectedZone('lungs')}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label="Inspect Lungs and Blood Oxygen"
                onKeyDown={(e) => e.key === 'Enter' && setSelectedZone('lungs')}
              >
                <path
                  d="M148 140 C125 142 114 174 118 206 C122 222 142 222 152 212 L152 142 Z"
                  fill={isSelected('lungs') ? '#06B6D4' : '#1E293B'}
                  fillOpacity={isSelected('lungs') ? 0.5 : 0.75}
                  stroke={isSelected('lungs') ? '#67E8F9' : '#475569'}
                  strokeWidth="2"
                />
                <path
                  d="M172 140 C195 142 206 174 202 206 C198 222 178 222 168 212 L168 142 Z"
                  fill={isSelected('lungs') ? '#06B6D4' : '#1E293B'}
                  fillOpacity={isSelected('lungs') ? 0.5 : 0.75}
                  stroke={isSelected('lungs') ? '#67E8F9' : '#475569'}
                  strokeWidth="2"
                />
              </g>

              {/* Heart Hotspot */}
              <g
                onClick={() => setSelectedZone('heart')}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label="Inspect Heart and Cardiovascular Measurements"
                onKeyDown={(e) => e.key === 'Enter' && setSelectedZone('heart')}
              >
                <path
                  d="M162 168 C162 158 178 156 180 168 C182 182 162 196 162 196 C162 196 144 182 146 168 C148 156 162 158 162 168 Z"
                  fill={isSelected('heart') ? '#F43F5E' : '#881337'}
                  fillOpacity={isSelected('heart') ? 0.85 : 0.75}
                  stroke={isSelected('heart') ? '#FDA4AF' : '#E11D48'}
                  strokeWidth="2"
                />
              </g>

              {/* Metabolic / Core Hotspot */}
              <g
                onClick={() => setSelectedZone('metabolic_core')}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label="Inspect Metabolic Core Temperature and Glucose"
                onKeyDown={(e) => e.key === 'Enter' && setSelectedZone('metabolic_core')}
              >
                <rect
                  x="130"
                  y="230"
                  width="60"
                  height="42"
                  rx="14"
                  fill={isSelected('metabolic_core') ? '#F59E0B' : '#1E293B'}
                  fillOpacity={isSelected('metabolic_core') ? 0.45 : 0.75}
                  stroke={isSelected('metabolic_core') ? '#FCD34D' : '#475569'}
                  strokeWidth="2"
                />
              </g>

              {/* Muscles & Bones Hotspots (Arms & Legs) */}
              <g
                onClick={() => setSelectedZone('muscles_bones')}
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label="Inspect Muscles and Bones Countermeasures"
                onKeyDown={(e) => e.key === 'Enter' && setSelectedZone('muscles_bones')}
              >
                <line
                  x1="130"
                  y1="322"
                  x2="128"
                  y2="495"
                  stroke={isSelected('muscles_bones') ? '#34D399' : '#64748B'}
                  strokeWidth={isSelected('muscles_bones') ? '7' : '4'}
                  strokeLinecap="round"
                />
                <line
                  x1="190"
                  y1="322"
                  x2="192"
                  y2="495"
                  stroke={isSelected('muscles_bones') ? '#34D399' : '#64748B'}
                  strokeWidth={isSelected('muscles_bones') ? '7' : '4'}
                  strokeLinecap="round"
                />
                <line
                  x1="88"
                  y1="158"
                  x2="70"
                  y2="290"
                  stroke={isSelected('muscles_bones') ? '#34D399' : '#64748B'}
                  strokeWidth={isSelected('muscles_bones') ? '5' : '3'}
                  strokeLinecap="round"
                />
                <line
                  x1="232"
                  y1="158"
                  x2="250"
                  y2="290"
                  stroke={isSelected('muscles_bones') ? '#34D399' : '#64748B'}
                  strokeWidth={isSelected('muscles_bones') ? '5' : '3'}
                  strokeLinecap="round"
                />
              </g>

              {/* Interactive Target Callout Label */}
              <text
                x="160"
                y="548"
                textAnchor="middle"
                fill="#94A3B8"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                Selected: {zoneInfo.title}
              </text>
            </svg>
          </div>
        </div>

        {/* Selected Body System Telemetry & Education Panel */}
        <div className="lg:col-span-7 glass-panel rounded-xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">
                  {zoneInfo.systemName}
                </div>
                <h2 className="mt-1 text-2xl font-bold text-white">{zoneInfo.title}</h2>
              </div>
              {latestMeasurement && <SourceLabel source={latestMeasurement.source} />}
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{zoneInfo.summary}</p>

            {/* Live Measurements for This Zone */}
            <div>
              <h3 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-2.5">
                Current System Measurements
              </h3>
              {renderMetricSnapshots()}
            </div>

            {/* Spaceflight Physiology & Wellness Guidance */}
            <div className="grid sm:grid-cols-2 gap-5 pt-2">
              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-violet-300">
                  Spaceflight Adaptation Effects
                </h3>
                <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                  {zoneInfo.spaceEffects.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-emerald-300">
                  Daily Wellness Guidance
                </h3>
                <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
                  {zoneInfo.wellnessGuidance.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#090E1A] border border-slate-800 space-y-1">
              <div className="text-xs font-semibold text-amber-300">
                When to Contact the Mission Medical Team
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {zoneInfo.whenToContactMedical}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              Educational reference only — never a substitute for Flight Surgeon evaluation.
            </span>
            <button
              type="button"
              onClick={() =>
                onAskAssistant(
                  `Explain how spaceflight affects the ${zoneInfo.title} and what my latest readings show.`
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Ask AI Assistant</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
