import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileVideo,
  FolderOpen,
  Globe2,
  Images,
  Orbit,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import type { AppMode, VideoAnalysisReport } from '../types/astrohealth.ts';
import {
  buildMarkdownReport,
  extractVideoFramesFromFile,
  formatFileSize,
  formatVideoDuration,
  MAX_SELECTED_AI_FRAMES,
  validateVideoFile,
  type ExtractedFrame,
} from '../utils/videoFrames.ts';

interface VideoUploadPanelProps {
  mode: AppMode;
  externalReport?: VideoAnalysisReport | null;
  onReportCreated?: (report: VideoAnalysisReport) => void;
}

type WorkflowStage = 'idle' | 'extracting' | 'extracted' | 'analyzing' | 'done' | 'error';

export function VideoUploadPanel({
  mode,
  externalReport,
  onReportCreated,
}: VideoUploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [normalizedMime, setNormalizedMime] = useState<string>('video/mp4');
  const [durationSec, setDurationSec] = useState<number>(0);
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(null);
  const [intervalSec, setIntervalSec] = useState<number>(2.5);

  const [extractProgress, setExtractProgress] = useState<number>(0);
  const [extractStatusText, setExtractStatusText] = useState<string>('');
  const [extractedFrames, setExtractedFrames] = useState<ExtractedFrame[]>([]);
  const [selectedFrameIds, setSelectedFrameIds] = useState<string[]>([]);
  const [showPreviewModal, setShowPreviewModal] = useState<boolean>(false);
  const [previewFrameId, setPreviewFrameId] = useState<string | null>(null);

  const [stage, setStage] = useState<WorkflowStage>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<VideoAnalysisReport | null>(null);

  useEffect(() => {
    if (externalReport && externalReport.mode === mode) {
      setReport(externalReport);
    }
  }, [externalReport, mode]);

  const isEarth = mode === 'earth';
  const inputId = `astrohealth-video-browse-${mode}`;

  const selectedFrames = useMemo(
    () => extractedFrames.filter((f) => selectedFrameIds.includes(f.id)),
    [extractedFrames, selectedFrameIds]
  );

  const activePreviewFrame = useMemo(() => {
    if (selectedFrames.length === 0 && extractedFrames.length === 0) return null;
    if (previewFrameId) {
      const found =
        selectedFrames.find((f) => f.id === previewFrameId) ??
        extractedFrames.find((f) => f.id === previewFrameId);
      if (found) return found;
    }
    return selectedFrames[0] ?? extractedFrames[0] ?? null;
  }, [previewFrameId, selectedFrames, extractedFrames]);

  const clearAll = () => {
    setSelectedFile(null);
    setDurationSec(0);
    setVideoDims(null);
    setExtractProgress(0);
    setExtractStatusText('');
    setExtractedFrames([]);
    setSelectedFrameIds([]);
    setShowPreviewModal(false);
    setPreviewFrameId(null);
    setStage('idle');
    setErrorMsg(null);
    setReport(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const runFrameExtraction = async (file: File, stepSec: number) => {
    setErrorMsg(null);
    setStage('extracting');
    setExtractProgress(5);
    setExtractStatusText('Loading video metadata and initializing Canvas frame extractor...');
    setExtractedFrames([]);
    setSelectedFrameIds([]);
    setShowPreviewModal(false);
    setReport(null);

    try {
      const result = await extractVideoFramesFromFile(file, {
        intervalSeconds: stepSec,
        maxFrames: 24,
        onProgress: (pct, count, total) => {
          setExtractProgress(pct);
          setExtractStatusText(`Extracting video frames (${count} of ~${total})...`);
        },
      });

      setDurationSec(result.durationSeconds);
      setVideoDims({ w: result.videoWidth, h: result.videoHeight });
      setExtractedFrames(result.frames);
      // Pre-select up to MAX_SELECTED_AI_FRAMES chronologically
      const defaultSelected = result.frames
        .slice(0, MAX_SELECTED_AI_FRAMES)
        .map((f) => f.id);
      setSelectedFrameIds(defaultSelected);
      setPreviewFrameId(result.frames[0]?.id ?? null);
      setExtractProgress(100);
      setExtractStatusText(`Extracted ${result.frames.length} visible frames.`);
      setStage('extracted');
    } catch (err) {
      setStage('error');
      setExtractProgress(0);
      setExtractStatusText('');
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to extract frames from this video file.'
      );
    }
  };

  const handleFileChosen = async (file: File) => {
    setErrorMsg(null);
    const validation = validateVideoFile(file);
    if (!validation.valid) {
      setStage('error');
      setErrorMsg(validation.error ?? 'Invalid video file.');
      return;
    }
    setSelectedFile(file);
    setNormalizedMime(validation.normalizedMime);
    await runFrameExtraction(file, intervalSec);
  };

  const handleBrowseChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileChosen(file).catch(() => {});
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileChosen(file).catch(() => {});
    }
  };

  const handleUploadButtonClick = () => {
    if (selectedFile) {
      runFrameExtraction(selectedFile, intervalSec).catch(() => {});
    } else {
      fileInputRef.current?.click();
    }
  };

  const toggleFrameSelection = (id: string) => {
    setErrorMsg(null);
    setSelectedFrameIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_SELECTED_AI_FRAMES) {
        setErrorMsg(
          `Up to ${MAX_SELECTED_AI_FRAMES} frames can be sent per AI analysis request. Clear a frame to select another.`
        );
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleSelectAll = () => {
    setErrorMsg(null);
    const toSelect = extractedFrames.slice(0, MAX_SELECTED_AI_FRAMES).map((f) => f.id);
    setSelectedFrameIds(toSelect);
    if (extractedFrames.length > MAX_SELECTED_AI_FRAMES) {
      setErrorMsg(
        `Selected the first ${MAX_SELECTED_AI_FRAMES} frames (maximum per AI vision batch).`
      );
    }
  };

  const handleClearSelection = () => {
    setErrorMsg(null);
    setSelectedFrameIds([]);
  };

  const handleOpenSelectedPreview = (focusId?: string) => {
    if (focusId) {
      setPreviewFrameId(focusId);
    } else if (selectedFrames.length > 0) {
      setPreviewFrameId(selectedFrames[0].id);
    } else if (extractedFrames.length > 0) {
      setPreviewFrameId(extractedFrames[0].id);
    }
    setShowPreviewModal(true);
  };

  const stepPreview = (dir: -1 | 1) => {
    const list = selectedFrames.length > 0 ? selectedFrames : extractedFrames;
    if (list.length === 0 || !activePreviewFrame) return;
    const idx = list.findIndex((f) => f.id === activePreviewFrame.id);
    const nextIdx = (idx + dir + list.length) % list.length;
    setPreviewFrameId(list[nextIdx].id);
  };

  const handleAnalyzeSelectedFrames = async () => {
    if (!selectedFile) {
      setErrorMsg('Please upload a video and extract frames first.');
      return;
    }
    if (selectedFrames.length === 0) {
      setErrorMsg('Select at least one extracted frame using the checkboxes before running AI analysis.');
      return;
    }

    setErrorMsg(null);
    setStage('analyzing');

    try {
      const formData = new FormData();
      formData.append('mode', mode);
      formData.append('fileName', selectedFile.name);
      formData.append('fileSizeBytes', String(selectedFile.size));
      formData.append('mimeType', normalizedMime);
      formData.append('durationSeconds', String(durationSec));

      const metaList = selectedFrames.map((f) => ({
        frameIndex: f.frameIndex,
        timestampSec: f.timestampSec,
        timestampFormatted: f.timestampFormatted,
      }));
      formData.append('frameMetaJson', JSON.stringify(metaList));

      for (const frame of selectedFrames) {
        formData.append(
          'frameFiles',
          frame.blob,
          `frame_${String(frame.frameIndex).padStart(3, '0')}.jpg`
        );
      }

      const res = await fetch('/api/video/analyze', {
        method: 'POST',
        body: formData,
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.error || 'AI vision analysis of extracted frames failed.');
      }

      const savedReport = payload.report as VideoAnalysisReport;

      // Pair each observation back to its exact extracted thumbnail image
      const enrichedObservations = savedReport.timestampedObservations.map((obs) => {
        const byIndex =
          typeof obs.frameIndex === 'number'
            ? selectedFrames.find((f) => f.frameIndex === obs.frameIndex)
            : undefined;
        let matched = byIndex;
        if (!matched && selectedFrames.length > 0) {
          matched = selectedFrames.reduce((best, cur) =>
            Math.abs(cur.timestampSec - obs.timestampSec) <
            Math.abs(best.timestampSec - obs.timestampSec)
              ? cur
              : best
          );
        }
        return {
          ...obs,
          frameDataUrl: matched?.dataUrl,
        };
      });

      const finalReport: VideoAnalysisReport = {
        ...savedReport,
        timestampedObservations: enrichedObservations,
      };

      setReport(finalReport);
      setStage('done');
      onReportCreated?.(finalReport);
    } catch (err) {
      setStage('error');
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to analyze selected video frames.'
      );
    }
  };

  const handleDownloadMarkdown = () => {
    if (!report) return;
    const md = buildMarkdownReport(report);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astrohealth-${report.mode}-frames-report-${new Date(report.createdAt)
      .toISOString()
      .slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const cleanReport: VideoAnalysisReport = {
      ...report,
      timestampedObservations: report.timestampedObservations.map(
        ({ frameDataUrl: _omit, ...rest }) => rest
      ),
    };
    const blob = new Blob([JSON.stringify(cleanReport, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `astrohealth-${report.mode}-frames-report-${new Date(report.createdAt)
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const isBusy = stage === 'extracting' || stage === 'analyzing';

  return (
    <section
      aria-label={isEarth ? 'Earth Video Analysis' : 'Space Video Analysis'}
      className="glass-panel rounded-xl p-5 sm:p-6 space-y-6"
    >
      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            {isEarth ? (
              <Globe2 className="h-5 w-5 text-cyan-400 shrink-0" />
            ) : (
              <Orbit className="h-5 w-5 text-blue-400 shrink-0" />
            )}
            <h2 className="text-lg font-bold text-white">
              {isEarth ? 'Earth Video Analysis' : 'Space Video Analysis'}
            </h2>
          </div>
          <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
            {isEarth
              ? 'Upload an Earth video (MP4, MOV, WEBM). AstroHealth automatically extracts timestamped image frames in your browser so you can inspect them and run AI vision analysis for landscapes, weather observations, environmental scenes, and visible objects.'
              : 'Upload a Space video (MP4, MOV, WEBM). AstroHealth automatically extracts timestamped image frames in your browser so you can inspect them and run AI vision analysis for planets, astronauts, spacecraft, satellites, and space phenomena.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label htmlFor={`interval-${mode}`} className="text-slate-400">
            Frame interval:
          </label>
          <select
            id={`interval-${mode}`}
            value={intervalSec}
            disabled={isBusy}
            onChange={(e) => {
              const next = Number(e.target.value);
              setIntervalSec(next);
              if (selectedFile) {
                runFrameExtraction(selectedFile, next).catch(() => {});
              }
            }}
            className="px-2.5 py-1 rounded-lg bg-[#080B13] border border-slate-700 text-slate-200 font-mono text-xs focus:outline-none focus:border-cyan-500"
          >
            <option value={2}>Every 2.0s</option>
            <option value={2.5}>Every 2.5s</option>
            <option value={3}>Every 3.0s</option>
          </select>
        </div>
      </div>

      {/* 1. Drag-and-Drop Video Upload Area + Browse Video & Upload Video Buttons */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-6 transition-colors ${
          dragActive
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-slate-700 bg-[#070B14]/80 hover:border-slate-600'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl bg-[#0C1324] border border-slate-800 shrink-0">
              <UploadCloud
                className={`h-7 w-7 ${isEarth ? 'text-cyan-400' : 'text-blue-400'}`}
              />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-white">
                {selectedFile
                  ? `Loaded: ${selectedFile.name}`
                  : isEarth
                    ? 'Drag & drop an Earth video here, or browse from your device'
                    : 'Drag & drop a Space video here, or browse from your device'}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Supported formats: MP4, MOV, WEBM (up to 200 MB). Frames are extracted locally in
                your browser using HTML5 Video &amp; Canvas before AI vision inspection.
              </p>

              {selectedFile && (
                <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-cyan-300 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <FileVideo className="h-3.5 w-3.5" />
                    {formatFileSize(selectedFile.size)}
                  </span>
                  <span>·</span>
                  <span>
                    Duration:{' '}
                    {durationSec > 0 ? formatVideoDuration(durationSec) : 'Reading...'}
                  </span>
                  {videoDims && (
                    <>
                      <span>·</span>
                      <span>
                        {videoDims.w}×{videoDims.h}
                      </span>
                    </>
                  )}
                  {extractedFrames.length > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-emerald-400">
                        {extractedFrames.length} frames extracted
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              id={inputId}
              type="file"
              accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
              onChange={handleBrowseChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-100 hover:border-cyan-400/60 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <FolderOpen className="h-3.5 w-3.5 text-cyan-400" />
              <span>Browse Video</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleUploadButtonClick}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-45 transition-colors whitespace-nowrap ${
                isEarth
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  : 'bg-blue-600 text-white hover:bg-blue-500'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{selectedFile ? 'Re-Extract Frames' : 'Upload Video'}</span>
            </button>

            {selectedFile && (
              <button
                type="button"
                disabled={isBusy}
                onClick={clearAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:border-rose-400/60 hover:text-rose-200 disabled:opacity-45 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>

        {/* Upload / Frame Extraction Progress Bar */}
        {stage === 'extracting' && (
          <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-cyan-200 font-medium">{extractStatusText}</span>
              <span className="font-mono text-cyan-300 tabular-nums">{extractProgress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-200"
                style={{ width: `${extractProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* AI Analysis Progress Bar */}
        {stage === 'analyzing' && (
          <div className="mt-4 pt-4 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 text-cyan-200 font-medium">
                <span className="h-2 w-2 rounded-full bg-cyan-400 animate-ping" />
                <span>
                  Sending {selectedFrames.length} selected frame images to AstroHealth AI Vision...
                </span>
              </span>
              <span className="font-mono text-cyan-300">PROCESSING</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 animate-pulse" />
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-950/35 border border-rose-500/45 text-xs text-rose-200 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">{errorMsg}</div>
        </div>
      )}

      {/* 2. Interactive Extracted Frames Gallery */}
      {extractedFrames.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#070B14]/85 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Images className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">
                  Extracted Video Frames Gallery ({extractedFrames.length} frames)
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                <span className="font-mono text-cyan-300 tabular-nums">
                  {selectedFrameIds.length}
                </span>{' '}
                of {extractedFrames.length} frames selected for AI vision analysis (max{' '}
                {MAX_SELECTED_AI_FRAMES} per batch)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSelectAll}
                disabled={isBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50 disabled:opacity-45"
              >
                <CheckSquare className="h-3.5 w-3.5 text-cyan-400" />
                <span>Select All</span>
              </button>

              <button
                type="button"
                onClick={handleClearSelection}
                disabled={isBusy || selectedFrameIds.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:border-slate-500 disabled:opacity-45"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Clear Selection</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenSelectedPreview()}
                disabled={extractedFrames.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50 disabled:opacity-45"
              >
                <Eye className="h-3.5 w-3.5 text-cyan-400" />
                <span>
                  Preview Selected Images ({selectedFrameIds.length})
                </span>
              </button>

              <button
                type="button"
                onClick={handleAnalyzeSelectedFrames}
                disabled={isBusy || selectedFrameIds.length === 0}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-45 transition-colors ${
                  isEarth
                    ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                    : 'bg-blue-600 text-white hover:bg-blue-500'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {stage === 'analyzing'
                    ? 'Analyzing Frames...'
                    : `Analyze Selected Frames (${selectedFrameIds.length})`}
                </span>
              </button>
            </div>
          </div>

          {/* Visible Thumbnail Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {extractedFrames.map((frame) => {
              const isSelected = selectedFrameIds.includes(frame.id);
              return (
                <div
                  key={frame.id}
                  className={`group rounded-lg overflow-hidden border transition-all bg-[#0A0F1D] ${
                    isSelected
                      ? 'border-cyan-400 ring-1 ring-cyan-400/40'
                      : 'border-slate-800 hover:border-slate-600 opacity-80'
                  }`}
                >
                  <div className="relative aspect-video bg-black overflow-hidden">
                    <img
                      src={frame.dataUrl}
                      alt={`Extracted frame #${frame.frameIndex} at ${frame.timestampFormatted}`}
                      onClick={() => handleOpenSelectedPreview(frame.id)}
                      className="h-full w-full object-cover cursor-pointer group-hover:scale-[1.03] transition-transform"
                    />
                    <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white tabular-nums">
                      {frame.timestampFormatted}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenSelectedPreview(frame.id)}
                      aria-label={`Preview frame ${frame.frameIndex}`}
                      className="absolute top-1.5 right-1.5 p-1 rounded bg-black/75 text-slate-200 hover:text-cyan-300 opacity-90"
                    >
                      <Eye className="h-3 w-3" />
                    </button>
                  </div>

                  <label className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs cursor-pointer select-none">
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleFrameSelection(frame.id)}
                        className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-cyan-400"
                      />
                      <span className="font-mono text-[11px] text-slate-200 truncate">
                        Frame #{frame.frameIndex}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                      {formatFileSize(frame.sizeBytes)}
                    </span>
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Images Preview Lightbox / Inspector */}
      {showPreviewModal && activePreviewFrame && (
        <div
          className="rounded-xl border border-cyan-500/40 bg-[#070C18] p-4 sm:p-5 space-y-4"
          role="region"
          aria-label="Selected extracted frame preview"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2 text-xs">
              <Eye className="h-4 w-4 text-cyan-400" />
              <span className="font-semibold text-white">
                Frame #{activePreviewFrame.frameIndex} Preview
              </span>
              <span className="font-mono text-cyan-300 tabular-nums">
                ({activePreviewFrame.timestampFormatted} · {activePreviewFrame.width}×
                {activePreviewFrame.height})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepPreview(-1)}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50"
                aria-label="Previous frame"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => stepPreview(1)}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50"
                aria-label="Next frame"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowPreviewModal(false)}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                aria-label="Close frame preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="aspect-video max-h-[380px] w-full rounded-lg overflow-hidden bg-black border border-slate-800 flex items-center justify-center">
            <img
              src={activePreviewFrame.dataUrl}
              alt={`Selected video frame #${activePreviewFrame.frameIndex} at ${activePreviewFrame.timestampFormatted}`}
              className="max-h-full max-w-full object-contain"
            />
          </div>

          {selectedFrames.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {selectedFrames.map((sf) => (
                <button
                  key={sf.id}
                  type="button"
                  onClick={() => setPreviewFrameId(sf.id)}
                  className={`shrink-0 rounded-md overflow-hidden border ${
                    sf.id === activePreviewFrame.id
                      ? 'border-cyan-400'
                      : 'border-slate-800 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={sf.dataUrl}
                    alt={`Thumbnail ${sf.timestampFormatted}`}
                    className="h-12 w-20 object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. AI Vision Analysis Report Dashboard */}
      {report && (
        <div className="rounded-xl border border-slate-800 bg-[#070B14]/90 p-5 sm:p-6 space-y-5">
          {/* Report Header + Downloads */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>AI FRAME VISION REPORT · {report.mode.toUpperCase()} MODULE</span>
              </div>
              <h3 className="text-base font-bold text-white truncate">{report.fileName}</h3>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                Video Duration: {formatVideoDuration(report.durationSeconds)} · Frames Analyzed:{' '}
                {report.analyzedFramesCount} · Model: {report.modelUsed}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Report</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/60 transition-colors"
              >
                <span>JSON</span>
              </button>
            </div>
          </div>

          {/* Metrics Summary Strip (Confidence only shown when returned by the model) */}
          <div
            className={`grid gap-3 text-xs ${
              typeof report.overallConfidence === 'number'
                ? 'grid-cols-2 sm:grid-cols-4'
                : 'grid-cols-3'
            }`}
          >
            <div className="p-3 rounded-lg bg-[#0A0F1D] border border-slate-800">
              <div className="text-slate-400">Video Duration</div>
              <div className="text-base font-mono font-bold text-white tabular-nums mt-0.5">
                {formatVideoDuration(report.durationSeconds)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#0A0F1D] border border-slate-800">
              <div className="text-slate-400">Frames Analyzed</div>
              <div className="text-base font-mono font-bold text-cyan-300 tabular-nums mt-0.5">
                {report.analyzedFramesCount}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#0A0F1D] border border-slate-800">
              <div className="text-slate-400">Frame Findings</div>
              <div className="text-base font-mono font-bold text-white tabular-nums mt-0.5">
                {report.timestampedObservations.length}
              </div>
            </div>
            {typeof report.overallConfidence === 'number' && (
              <div className="p-3 rounded-lg bg-[#0A0F1D] border border-slate-800">
                <div className="text-slate-400">Model Confidence</div>
                <div className="text-base font-mono font-bold text-emerald-400 tabular-nums mt-0.5">
                  {Math.round(report.overallConfidence * 100)}%
                </div>
              </div>
            )}
          </div>

          {/* Overall Video Summary */}
          <div className="p-4 rounded-lg bg-[#0B1222] border border-slate-800 space-y-1.5">
            <div className="text-xs font-semibold text-cyan-300">Overall Video Summary</div>
            <p className="text-xs text-slate-200 leading-relaxed">{report.summary}</p>
          </div>

          {/* Earth vs Space Structured Findings */}
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-[#090D18] border border-slate-800 space-y-2">
              <div className="font-semibold text-white">
                {isEarth
                  ? 'Visible Objects, Landscapes & Subjects'
                  : 'Planets, Astronauts, Spacecraft & Satellites'}
              </div>
              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                {report.objectsOrEntities.length > 0 ? (
                  report.objectsOrEntities.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li className="text-slate-500">None identified</li>
                )}
              </ul>
            </div>

            <div className="p-3.5 rounded-lg bg-[#090D18] border border-slate-800 space-y-2">
              <div className="font-semibold text-white">
                {isEarth ? 'Environmental Scenes & Activities' : 'Space Operations & Scene Events'}
              </div>
              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                {report.activitiesOrEvents.length > 0 ? (
                  report.activitiesOrEvents.map((item, idx) => <li key={idx}>{item}</li>)
                ) : (
                  <li className="text-slate-500">None identified</li>
                )}
              </ul>
            </div>

            <div className="p-3.5 rounded-lg bg-[#090D18] border border-slate-800 space-y-1.5">
              <div className="font-semibold text-white">
                {isEarth
                  ? 'Weather & Environmental Conditions'
                  : 'Space Environment & Lighting Conditions'}
              </div>
              <p className="text-slate-300 leading-relaxed">{report.environmentalConditions}</p>
            </div>

            <div className="p-3.5 rounded-lg bg-[#090D18] border border-slate-800 space-y-2">
              <div className="font-semibold text-white">
                {isEarth
                  ? 'Safety & Wellness Observations'
                  : 'Environmental Changes & Unusual Events'}
              </div>
              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                {(isEarth ? report.healthOrMissionObservations : report.unusualEvents).length >
                0 ? (
                  (isEarth ? report.healthOrMissionObservations : report.unusualEvents).map(
                    (item, idx) => <li key={idx}>{item}</li>
                  )
                ) : (
                  <li className="text-slate-500">None reported</li>
                )}
              </ul>
            </div>
          </div>

          {/* Frame-Specific Descriptions & Timestamps */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-white">
              Frame-by-Frame AI Descriptions &amp; Timestamps
            </h4>
            <div className="grid md:grid-cols-2 gap-3">
              {report.timestampedObservations.length === 0 ? (
                <div className="text-xs text-slate-400 py-3">
                  No frame-specific observations returned.
                </div>
              ) : (
                report.timestampedObservations.map((obs, idx) => (
                  <div
                    key={`${obs.timestampFormatted}-${idx}`}
                    className="p-3.5 rounded-lg bg-[#090D18] border border-slate-800 flex items-start gap-3"
                  >
                    {obs.frameDataUrl && (
                      <img
                        src={obs.frameDataUrl}
                        alt={`Analyzed frame #${obs.frameIndex ?? idx + 1} at ${obs.timestampFormatted}`}
                        className="w-24 h-16 rounded object-cover border border-slate-700 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                          <Clock className="h-3 w-3" />
                          <span>
                            Frame #{obs.frameIndex ?? idx + 1} · {obs.timestampFormatted}
                          </span>
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {obs.category}
                          {typeof obs.confidence === 'number' && (
                            <span className="ml-1.5 font-mono text-emerald-400 tabular-nums">
                              {Math.round(obs.confidence * 100)}%
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">{obs.observation}</p>
                      {obs.visibleObjects && obs.visibleObjects.length > 0 && (
                        <div className="text-[11px] font-mono text-slate-400">
                          Objects: {obs.visibleObjects.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Insights & Recommendations */}
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-lg bg-[#090D18] border border-slate-800 space-y-2">
              <div className="font-semibold text-cyan-300">Key Insights</div>
              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                {report.insights.length > 0 ? (
                  report.insights.map((ins, i) => <li key={i}>{ins}</li>)
                ) : (
                  <li className="text-slate-500">No additional insights</li>
                )}
              </ul>
            </div>

            <div className="p-3.5 rounded-lg bg-[#090D18] border border-slate-800 space-y-2">
              <div className="font-semibold text-emerald-300">
                {isEarth ? 'Recommendations' : 'Educational Recommendations'}
              </div>
              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                {report.recommendations.length > 0 ? (
                  report.recommendations.map((rec, i) => <li key={i}>{rec}</li>)
                ) : (
                  <li className="text-slate-500">No recommendations</li>
                )}
              </ul>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#080C15] border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
            <strong className="text-slate-200">Educational Notice:</strong> {report.disclaimer}
          </div>
        </div>
      )}
    </section>
  );
}
