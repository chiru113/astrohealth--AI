import { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Download,
  Film,
  Globe2,
  Orbit,
  Trash2,
} from 'lucide-react';
import type { AppMode, VideoAnalysisReport } from '../types/astrohealth.ts';
import { VideoUploadPanel } from '../components/VideoUploadPanel.tsx';
import {
  buildMarkdownReport,
  formatFileSize,
  formatVideoDuration,
} from '../utils/videoFrames.ts';

interface VideoAnalysisPageProps {
  appMode: AppMode;
  onRefreshDashboard?: () => Promise<void>;
}

export function VideoAnalysisPage({
  appMode,
  onRefreshDashboard,
}: VideoAnalysisPageProps) {
  const [viewFilter, setViewFilter] = useState<'both' | 'earth' | 'space'>('both');
  const [history, setHistory] = useState<VideoAnalysisReport[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [selectedEarthReport, setSelectedEarthReport] = useState<VideoAnalysisReport | null>(null);
  const [selectedSpaceReport, setSelectedSpaceReport] = useState<VideoAnalysisReport | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/video/history');
      if (!res.ok) return;
      const json = await res.json();
      setHistory(Array.isArray(json.reports) ? json.reports : []);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    loadHistory().catch(() => {});
  }, [loadHistory]);

  const handleReportCreated = async (report: VideoAnalysisReport) => {
    if (report.mode === 'earth') {
      setSelectedEarthReport(report);
    } else {
      setSelectedSpaceReport(report);
    }
    await loadHistory();
    await onRefreshDashboard?.();
  };

  const handleInspectSaved = (item: VideoAnalysisReport) => {
    if (item.mode === 'earth') {
      setSelectedEarthReport(item);
      if (viewFilter === 'space') setViewFilter('both');
    } else {
      setSelectedSpaceReport(item);
      if (viewFilter === 'earth') setViewFilter('both');
    }
  };

  const handleDeleteSaved = async (id?: number) => {
    if (!id) return;
    const res = await fetch(`/api/video/${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (selectedEarthReport?.id === id) setSelectedEarthReport(null);
      if (selectedSpaceReport?.id === id) setSelectedSpaceReport(null);
      await loadHistory();
      await onRefreshDashboard?.();
    }
  };

  const handleDownloadSaved = (item: VideoAnalysisReport) => {
    const md = buildMarkdownReport(item);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astrohealth-${item.mode}-video-report-${new Date(item.createdAt)
      .toISOString()
      .slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header + Module Switcher */}
      <section className="glass-panel rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-400">
              <Film className="h-4 w-4" />
              <span>AI-Powered Video Upload & Analysis</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">
              Earth & Space Video-to-Frames AI Analysis
            </h1>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Upload MP4, MOV, or WEBM videos for either Earth or Space modules. AstroHealth
              extracts timestamped image frames locally via HTML5 Video &amp; Canvas, displays an
              interactive thumbnail gallery with selection checkboxes, and sends your selected
              frames to Gemini AI Vision for scene, object, and timestamped analysis.
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1 rounded-lg bg-[#080B13] border border-slate-800 self-start md:self-auto"
            role="group"
            aria-label="Filter video analysis sections"
          >
            <button
              type="button"
              onClick={() => setViewFilter('both')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewFilter === 'both'
                  ? 'bg-slate-800 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Earth & Space
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('earth')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewFilter === 'earth'
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              <span>Earth Video</span>
            </button>
            <button
              type="button"
              onClick={() => setViewFilter('space')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                viewFilter === 'space'
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Orbit className="h-3.5 w-3.5" />
              <span>Space Video</span>
            </button>
          </div>
        </div>
      </section>

      {/* Order sections based on active appMode when showing both, so active context is immediately on top */}
      {viewFilter === 'both' ? (
        appMode === 'earth' ? (
          <>
            <VideoUploadPanel
              mode="earth"
              externalReport={selectedEarthReport}
              onReportCreated={handleReportCreated}
            />
            <VideoUploadPanel
              mode="space"
              externalReport={selectedSpaceReport}
              onReportCreated={handleReportCreated}
            />
          </>
        ) : (
          <>
            <VideoUploadPanel
              mode="space"
              externalReport={selectedSpaceReport}
              onReportCreated={handleReportCreated}
            />
            <VideoUploadPanel
              mode="earth"
              externalReport={selectedEarthReport}
              onReportCreated={handleReportCreated}
            />
          </>
        )
      ) : viewFilter === 'earth' ? (
        <VideoUploadPanel
          mode="earth"
          externalReport={selectedEarthReport}
          onReportCreated={handleReportCreated}
        />
      ) : (
        <VideoUploadPanel
          mode="space"
          externalReport={selectedSpaceReport}
          onReportCreated={handleReportCreated}
        />
      )}

      {/* Saved Video Analysis Reports History */}
      <section className="glass-panel rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Saved Video Analysis Reports ({history.length})
            </h2>
            <p className="text-xs text-slate-400">
              Persisted in SQLite — click Load Report to inspect timestamped findings or download
            </p>
          </div>
        </div>

        {loadingHistory ? (
          <div className="py-6 text-center text-xs text-slate-400">
            Loading saved video analysis reports...
          </div>
        ) : history.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No video analysis reports saved yet. Upload an MP4, MOV, or WEBM video above to
            generate your first Earth or Space AI analysis report.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {history.map((item) => (
              <div
                key={item.id ?? `${item.fileName}-${item.createdAt}`}
                className="p-4 rounded-xl bg-[#080C15] border border-slate-800 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs font-mono">
                      {item.mode === 'earth' ? (
                        <span className="inline-flex items-center gap-1 text-cyan-300 font-semibold">
                          <Globe2 className="h-3.5 w-3.5" />
                          EARTH VIDEO
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-blue-300 font-semibold">
                          <Orbit className="h-3.5 w-3.5" />
                          SPACE VIDEO
                        </span>
                      )}
                      {typeof item.overallConfidence === 'number' && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span className="text-emerald-400 tabular-nums">
                            {Math.round(item.overallConfidence * 100)}% conf
                          </span>
                        </>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-white truncate">{item.fileName}</div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatVideoDuration(item.durationSeconds)}
                      </span>
                      <span>·</span>
                      <span>{formatFileSize(item.fileSizeBytes)}</span>
                      <span>·</span>
                      <span>{item.analyzedFramesCount} frames</span>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                  {item.summary}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleInspectSaved(item)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/25"
                    >
                      Load Report
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSaved(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50"
                    >
                      <Download className="h-3 w-3" />
                      <span>Download</span>
                    </button>
                  </div>

                  {item.id && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(item.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-950/30"
                      aria-label={`Delete report ${item.fileName}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
