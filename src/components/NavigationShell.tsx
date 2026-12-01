import { useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Compass,
  Download,
  Film,
  Globe2,
  Home,
  LayoutDashboard,
  Menu,
  Orbit,
  PersonStanding,
  Settings,
  X,
} from 'lucide-react';
import type { AppMode, AstronautProfile, PageId } from '../types/astrohealth.ts';
import { MISSION_ENVIRONMENTS } from '../data/missions.ts';

interface NavigationShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  profile: AstronautProfile | null;
  appMode: AppMode;
  onToggleAppMode: (mode: AppMode) => void;
  unacknowledgedAlerts: number;
  demoRunning: boolean;
  onToggleDemo: () => void;
  onExportCsv: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Astronaut Dashboard', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Camera & Monitoring', icon: Activity },
  { id: 'video', label: 'Video Analysis', icon: Film },
  { id: 'body', label: 'Interactive Body', icon: PersonStanding },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'assistant', label: 'AI Health Assistant', icon: Bot },
  { id: 'missions', label: 'Earth vs Space', icon: Compass },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function NavigationShell({
  activePage,
  onNavigate,
  profile,
  appMode,
  onToggleAppMode,
  unacknowledgedAlerts,
  demoRunning,
  onToggleDemo,
  onExportCsv,
  children,
}: NavigationShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeEnv = profile ? MISSION_ENVIRONMENTS[profile.active_environment] : MISSION_ENVIRONMENTS.iss;
  const currentTitle =
    NAV_ITEMS.find((n) => n.id === activePage)?.label ?? 'AstroHealth Workspace';

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="relative z-10 flex min-h-screen bg-transparent text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/90 bg-[#0A0E17]/92 backdrop-blur-md">
        <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className="text-left text-lg font-bold tracking-tight text-white hover:text-cyan-300 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 rounded"
          >
            AstroHealth AI
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  isActive
                    ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'dashboard' && unacknowledgedAlerts > 0 && (
                  <span className="font-mono text-xs tabular-nums text-amber-300">
                    {unacknowledgedAlerts}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => handleNav('landing')}
              className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-slate-400 hover:bg-slate-800/60 hover:text-white transition-colors whitespace-nowrap"
            >
              <Home className="h-4 w-4 shrink-0" />
              <span>Home / Landing</span>
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="text-xs text-slate-400 space-y-1">
            <div className="font-medium text-slate-200 truncate">{profile?.name ?? 'Crew Member'}</div>
            <div className="font-mono text-[11px] text-slate-400 truncate">
              {appMode === 'earth' ? 'Earth Mode (1.0 g)' : `${activeEnv.shortName} · Day ${profile?.mission_day ?? 1}`}
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleDemo}
            className={`w-full px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap flex items-center justify-center gap-2 ${
              demoRunning
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-200 hover:bg-amber-500/25'
                : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-500/50 hover:text-cyan-200'
            }`}
          >
            {demoRunning && (
              <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden="true" />
            )}
            <span>{demoRunning ? 'Pause DEMO Stream' : 'Start DEMO Stream'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Workspace Top Bar */}
        <header className="sticky top-0 z-30 h-14 border-b border-slate-800/80 bg-[#07090E]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5 text-sm min-w-0">
              <span className="font-semibold text-white truncate">{currentTitle}</span>
              <span className="hidden md:inline text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="hidden md:inline text-xs font-mono text-slate-400 truncate">
                {appMode === 'earth' ? 'Earth Surface Monitoring' : `${profile?.mission_name ?? 'Artemis'} · ${activeEnv.shortName}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Earth Mode / Space Mode Toggle */}
            <div
              className="flex items-center p-0.5 rounded-lg bg-[#0B101B] border border-slate-800"
              role="group"
              aria-label="Switch monitoring mode"
            >
              <button
                type="button"
                onClick={() => onToggleAppMode('earth')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  appMode === 'earth'
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Globe2 className="h-3.5 w-3.5" />
                <span>Earth</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleAppMode('space')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  appMode === 'space'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Orbit className="h-3.5 w-3.5" />
                <span>Space</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onExportCsv}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-100 hover:border-cyan-400/60 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/70"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative w-72 max-w-[85vw] bg-[#0A0E17] border-r border-slate-800 flex flex-col h-full p-4">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <span className="text-lg font-bold text-white">AstroHealth AI</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
                  aria-label="Close navigation menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto py-4 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium ${
                        isActive
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleNav('landing')}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium text-slate-400 hover:bg-slate-800"
                >
                  <Home className="h-4 w-4 shrink-0" />
                  <span>Home / Landing</span>
                </button>
              </nav>
              <button
                type="button"
                onClick={onToggleDemo}
                className="mt-2 w-full px-3 py-2.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200"
              >
                {demoRunning ? 'Pause DEMO Stream' : 'Start DEMO Stream'}
              </button>
            </div>
          </div>
        )}

        {/* Non-Diagnostic Prototype Notice Bar */}
        <div className="border-b border-slate-800/60 bg-[#0B101B]/80 px-4 sm:px-6 py-2 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            {appMode === 'earth'
              ? 'Earth Mode Active · Webcam & mobile camera body-region detection · Never estimates BP, SpO2, or temp from video.'
              : 'Space Mode Active · Orbital/deep-space mission monitoring · Simulated readings labeled DEMO.'}
          </span>
        </div>

        {/* Main Workspace Page */}
        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1320px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
