import { useState } from 'react';
import {
  ArrowRight,
  Activity,
  BarChart3,
  Bot,
  Camera,
  Film,
  Globe2,
  Orbit,
  PersonStanding,
} from 'lucide-react';
import type { AppMode, PageId } from '../types/astrohealth.ts';
import { MEDIA_ASSETS } from '../assets/media.ts';
import { SafeImage } from '../components/SafeImage.tsx';

interface LandingPageProps {
  appMode: AppMode;
  onSelectMode: (mode: AppMode) => void;
  onNavigate: (page: PageId) => void;
  onStartDemoAndOpen: () => void;
}

export function LandingPage({
  appMode,
  onSelectMode,
  onNavigate,
  onStartDemoAndOpen,
}: LandingPageProps) {
  const [heroMode, setHeroMode] = useState<AppMode>(appMode);

  const handleModeSwitch = (mode: AppMode) => {
    setHeroMode(mode);
    onSelectMode(mode);
  };

  return (
    <div className="relative z-10 min-h-screen flex flex-col text-slate-100">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800/80 bg-[#07090E]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            AstroHealth AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a
              href="#capabilities"
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Camera & Vision
            </button>
            <button
              type="button"
              onClick={() => onNavigate('video')}
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Video Analysis
            </button>
            <button
              type="button"
              onClick={() => onNavigate('body')}
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Interactive Body
            </button>
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              Earth vs Space
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
            >
              Open Console
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-[1240px] mx-auto px-6 pt-12 pb-14 lg:pt-16 lg:pb-16">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-mono tracking-wider uppercase text-cyan-400">
                  Earth & Space Human Health Monitoring
                </span>
              </div>

              <h1
                className="text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.1]"
                style={{ textWrap: 'balance' }}
              >
                Unified Health Telemetry from Earth Orbit to Deep Space
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                Switch seamlessly between Earth Mode and Space Mode. Connect your laptop webcam or
                mobile camera for AI body-region detection, monitor validated or DEMO vital signs,
                and explore interactive Earth vs. Space physiology guidance.
              </p>

              {/* Mode Selector */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('earth')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    heroMode === 'earth'
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  <Globe2 className="h-4 w-4" />
                  <span>Earth Mode</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('space')}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                    heroMode === 'space'
                      ? 'bg-blue-600 text-white border-blue-500'
                      : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  <Orbit className="h-4 w-4" />
                  <span>Space Mode</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
                >
                  <span>Open Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('monitoring')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium border border-slate-700 bg-slate-900/80 text-slate-100 hover:border-cyan-400/60 hover:text-cyan-200 transition-colors whitespace-nowrap"
                >
                  <Camera className="h-4 w-4" />
                  <span>Camera & AI Scan</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('video')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium border border-blue-500/40 bg-blue-600/15 text-blue-200 hover:bg-blue-600/25 transition-colors whitespace-nowrap"
                >
                  <Film className="h-4 w-4" />
                  <span>Video Upload AI</span>
                </button>
                <button
                  type="button"
                  onClick={onStartDemoAndOpen}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg text-sm font-medium border border-slate-800 bg-[#0A0E17] text-amber-200 hover:border-amber-400/50 transition-colors whitespace-nowrap"
                >
                  <span>Start DEMO Stream</span>
                </button>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed max-w-xl pt-2 border-t border-slate-800/80">
                Non-diagnostic educational system: camera vision identifies visible body regions
                only and never estimates blood pressure, SpO2, or body temperature. Simulated
                telemetry is labeled DEMO.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
                <SafeImage
                  src={
                    heroMode === 'earth'
                      ? MEDIA_ASSETS.earthModeBackdrop
                      : MEDIA_ASSETS.heroOrbitalStation
                  }
                  alt={
                    heroMode === 'earth'
                      ? 'Earth atmosphere and ocean horizon view from low orbit'
                      : 'Orbital research spacecraft above Earth horizon at sunrise'
                  }
                  fallbackLabel={heroMode === 'earth' ? 'Earth Monitoring' : 'Space Monitoring'}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#07090E]/90 via-[#07090E]/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-cyan-300">
                      {heroMode === 'earth' ? 'EARTH MODE · 1.0 G' : 'SPACE MODE · ORBITAL'}
                    </div>
                    <div className="text-base font-semibold text-white">
                      {heroMode === 'earth'
                        ? 'Laptop & Mobile Camera Monitoring'
                        : 'ISS · Moon · Mars Astronaut Telemetry'}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-slate-300 tabular-nums">
                    AI Vision · 6 Core Vitals · SQLite
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Capability Strip */}
          <div
            id="capabilities"
            className="mt-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-10 border-t border-slate-800/80"
          >
            <button
              type="button"
              onClick={() => onNavigate('monitoring')}
              className="text-left p-5 rounded-xl glass-panel hover:border-cyan-500/40 transition-colors group"
            >
              <Camera className="h-5 w-5 text-cyan-400 mb-3" />
              <div className="text-sm font-semibold text-white group-hover:text-cyan-300 transition-colors">
                Webcam & Mobile AI Vision
              </div>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Detect Face, Eyes, Nose, Mouth, Shoulders, Arms, Hands, Legs, and Knees with front
                and rear camera switching.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="text-left p-5 rounded-xl glass-panel hover:border-cyan-500/40 transition-colors group"
            >
              <Activity className="h-5 w-5 text-cyan-400 mb-3" />
              <div className="text-sm font-semibold text-white group-hover:text-cyan-300 transition-colors">
                Body Health Status Matrix
              </div>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Track Heart Rate, SpO2, Temp, Blood Pressure, Respiratory Rate, and Physical
                Activity with Normal/High/Low/Unavailable indicators.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('body')}
              className="text-left p-5 rounded-xl glass-panel hover:border-cyan-500/40 transition-colors group"
            >
              <PersonStanding className="h-5 w-5 text-blue-400 mb-3" />
              <div className="text-sm font-semibold text-white group-hover:text-blue-300 transition-colors">
                Interactive Human Anatomy
              </div>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Inspect Heart, Lungs, Brain, Muscles, Eyes, and Metabolic Core alongside Earth vs.
                Space physiological comparisons.
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="text-left p-5 rounded-xl glass-panel hover:border-cyan-500/40 transition-colors group"
            >
              <Bot className="h-5 w-5 text-blue-400 mb-3" />
              <div className="text-sm font-semibold text-white group-hover:text-blue-300 transition-colors">
                AI Health & Mission Assistant
              </div>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Plain-language explanations of camera scans, vital thresholds, daily reports, and
                Earth vs. Space monitoring.
              </p>
            </button>
          </div>
        </section>

        {/* Mission Environments Section */}
        <section id="environments" className="border-t border-slate-800/80 bg-[#090D16]/70 py-14">
          <div className="max-w-[1240px] mx-auto px-6">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
              <div>
                <div className="text-xs font-mono uppercase tracking-wider text-cyan-300">
                  Earth & Space Environments
                </div>
                <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-white">
                  Compare Terrestrial and Deep-Space Health Monitoring
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="inline-flex items-center gap-2 text-sm font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
              >
                <BarChart3 className="h-4 w-4" />
                <span>View Analytics & Daily Reports</span>
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="rounded-xl overflow-hidden glass-panel flex flex-col">
                <div className="h-52 overflow-hidden bg-slate-900">
                  <SafeImage
                    src={MEDIA_ASSETS.missionIssModule}
                    alt="International Space Station biomedical research laboratory interior"
                    fallbackLabel="ISS Biomedical Module"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="text-xs font-mono text-cyan-300">
                      Low Earth Orbit · ISS & Spacecraft
                    </div>
                    <h3 className="mt-1 text-lg font-semibold text-white">
                      Microgravity Adaptation & Sleep Telemetry
                    </h3>
                    <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                      Monitor circadian alignment across 16 orbital sunrises per day, cephalic fluid
                      shifts, respiratory exchange, and daily exercise countermeasures.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('missions')}
                    className="self-start text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    Compare Earth vs Space →
                  </button>
                </div>
              </div>

              <div className="rounded-xl overflow-hidden glass-panel flex flex-col">
                <div className="h-52 overflow-hidden bg-slate-900">
                  <SafeImage
                    src={MEDIA_ASSETS.missionMarsHabitat}
                    alt="Mars pressurized biomedical surface habitat dome at twilight"
                    fallbackLabel="Mars Surface Habitat"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <div className="text-xs font-mono text-blue-300">
                      Deep Space & Surface · Moon & Mars
                    </div>
                    <h3 className="mt-1 text-lg font-semibold text-white">
                      Autonomous Habitat Health & Alert Systems
                    </h3>
                    <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                      Designed for long-duration missions where signal delays require onboard health
                      status dashboards, daily reports, and educational AI guidance.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('missions')}
                    className="self-start text-xs font-semibold text-blue-300 hover:text-blue-200"
                  >
                    Explore Mission Habitats →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6 px-6 bg-[#07090E]">
        <div className="max-w-[1240px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>AstroHealth AI · Earth & Space Human Health Monitoring</span>
          <span>Non-diagnostic educational software · Simulated readings labeled DEMO</span>
        </div>
      </footer>
    </div>
  );
}
