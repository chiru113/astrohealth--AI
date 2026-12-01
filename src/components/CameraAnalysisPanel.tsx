import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  FlipHorizontal2,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AppMode, BodyAnalysisResult } from '../types/astrohealth.ts';
import { MEDIA_ASSETS } from '../assets/media.ts';
import {
  checkCameraEnvironment,
  classifyCameraError,
  queryCameraPermission,
  requestCameraStream,
  type BrowserPermissionState,
  type CameraSupportStatus,
  type ClassifiedCameraError,
} from '../utils/cameraPermissions.ts';

interface CameraAnalysisPanelProps {
  appMode: AppMode;
  onAnalysisComplete?: (result: BodyAnalysisResult) => void;
}

type CameraSessionState = 'idle' | 'requesting' | 'active' | 'error';

export function CameraAnalysisPanel({
  appMode,
  onAnalysisComplete,
}: CameraAnalysisPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [envSupport, setEnvSupport] = useState<CameraSupportStatus>('supported');
  const [browserPermission, setBrowserPermission] = useState<BrowserPermissionState>('prompt');
  const [cameraState, setCameraState] = useState<CameraSessionState>('idle');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<ClassifiedCameraError | null>(null);

  const [capturedImageUrl, setCapturedImageUrl] = useState<string | null>(null);
  const [capturedSourceType, setCapturedSourceType] = useState<
    'camera_frame' | 'captured_photo' | 'uploaded_image'
  >('captured_photo');
  const [analyzing, setAnalyzing] = useState(false);
  const [autoScan, setAutoScan] = useState(false);
  const [analysis, setAnalysis] = useState<BodyAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [deviceCount, setDeviceCount] = useState<number>(0);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    setAutoScan(false);
    stopCameraTracks();
    setCameraState('idle');
  }, [stopCameraTracks]);

  // Passive environment & Permissions API check (never calls getUserMedia automatically)
  useEffect(() => {
    let active = true;
    let permStatusObj: PermissionStatus | null = null;

    const env = checkCameraEnvironment();
    setEnvSupport(env.support);
    if (env.support !== 'supported') {
      setCameraState('error');
      setCameraError(classifyCameraError(new Error(env.support)));
    }

    const handlePermChange = () => {
      if (!active || !permStatusObj) return;
      const nextState: BrowserPermissionState =
        permStatusObj.state === 'granted' ||
        permStatusObj.state === 'denied' ||
        permStatusObj.state === 'prompt'
          ? permStatusObj.state
          : 'unsupported';
      setBrowserPermission(nextState);
      if (nextState === 'denied') {
        setCameraError(classifyCameraError(new DOMException('Permission denied', 'NotAllowedError')));
      } else {
        setCameraError((prev) => (prev?.kind === 'permission_denied' ? null : prev));
        setCameraState((prev) => (prev === 'error' ? 'idle' : prev));
      }
    };

    queryCameraPermission().then(({ state, statusObj }) => {
      if (!active) return;
      setBrowserPermission(state);
      if (state === 'denied') {
        setCameraError(classifyCameraError(new DOMException('Permission denied', 'NotAllowedError')));
      }
      if (statusObj) {
        permStatusObj = statusObj;
        statusObj.addEventListener('change', handlePermChange);
      }
    });

    // Check device count passively if already available
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          if (active) {
            setDeviceCount(devices.filter((d) => d.kind === 'videoinput').length);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      if (permStatusObj) {
        permStatusObj.removeEventListener('change', handlePermChange);
      }
    };
  }, []);

  // Ensure tracks always stop when navigating away or closing tab
  useEffect(() => {
    const handlePageHide = () => {
      stopCameraTracks();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      stopCameraTracks();
    };
  }, [stopCameraTracks]);

  // Attach active MediaStream reliably when video element is active
  useEffect(() => {
    const videoEl = videoRef.current;
    if (cameraState === 'active' && streamRef.current && videoEl) {
      if (videoEl.srcObject !== streamRef.current) {
        videoEl.srcObject = streamRef.current;
      }
      videoEl.play().catch(() => {});
    }
  }, [cameraState, capturedImageUrl]);

  const startCamera = useCallback(
    async (requestedFacing: 'user' | 'environment' = facingMode) => {
      const env = checkCameraEnvironment();
      setEnvSupport(env.support);

      if (env.support !== 'supported') {
        setCameraState('error');
        setCameraError(classifyCameraError(new Error(env.support)));
        return;
      }

      setCameraError(null);
      setCameraState('requesting');
      stopCameraTracks();

      try {
        const stream = await requestCameraStream(requestedFacing);
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        setCapturedImageUrl(null);
        setCameraState('active');
        setBrowserPermission('granted');

        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        setDeviceCount(devices.filter((d) => d.kind === 'videoinput').length);
      } catch (err) {
        const classified = classifyCameraError(err);
        setCameraError(classified);
        setCameraState('error');
        if (classified.kind === 'permission_denied') {
          setBrowserPermission('denied');
        }
      }
    },
    [facingMode, stopCameraTracks]
  );

  const handleSwitchCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    if (cameraState === 'active') {
      await startCamera(nextFacing);
    }
  };

  const grabVideoFrameDataUrl = (): string | null => {
    const video = videoRef.current;
    const canvas = captureCanvasRef.current;
    if (!video || !canvas || video.videoWidth === 0 || video.videoHeight === 0) return null;

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.86);
  };

  const handleCaptureImage = () => {
    const dataUrl = grabVideoFrameDataUrl();
    if (!dataUrl) {
      setAnalysisError('Start the camera and wait for video frames before capturing an image.');
      return;
    }
    setCapturedImageUrl(dataUrl);
    setCapturedSourceType('captured_photo');
    setAnalysis(null);
    setAnalysisError(null);
  };

  const handleRetakeImage = () => {
    setCapturedImageUrl(null);
    setAnalysis(null);
    setAnalysisError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (cameraState !== 'active' && envSupport === 'supported' && browserPermission !== 'denied') {
      startCamera(facingMode).catch(() => {});
    }
  };

  const runAnalysis = useCallback(
    async (
      imageDataUrl: string,
      sourceType: 'camera_frame' | 'captured_photo' | 'uploaded_image'
    ) => {
      setAnalyzing(true);
      setAnalysisError(null);
      try {
        const mimeMatch = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

        const res = await fetch('/api/vision/analyze-body', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: imageDataUrl,
            mimeType,
            mode: appMode,
            sourceType,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error ?? 'Body-region analysis failed.');
        }
        setAnalysis(data.analysis);
        onAnalysisComplete?.(data.analysis);
      } catch (err) {
        setAnalysisError(
          err instanceof Error ? err.message : 'Unable to analyze image for body regions.'
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [appMode, onAnalysisComplete]
  );

  const handleAnalyzeImage = async () => {
    if (capturedImageUrl) {
      await runAnalysis(capturedImageUrl, capturedSourceType);
      return;
    }
    if (cameraState === 'active') {
      const frame = grabVideoFrameDataUrl();
      if (frame) {
        await runAnalysis(frame, 'camera_frame');
        return;
      }
    }
    setAnalysisError(
      'Start the camera, capture an image, or upload a photo before running body-region analysis.'
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedImageUrl(reader.result);
        setCapturedSourceType('uploaded_image');
        setAnalysis(null);
        setAnalysisError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadSampleAstronautImage = async () => {
    setAnalysisError(null);
    const sampleUrl =
      appMode === 'space' ? MEDIA_ASSETS.astronautAvatarCmdr : MEDIA_ASSETS.missionIssModule;
    try {
      const res = await fetch(sampleUrl);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          setCapturedImageUrl(reader.result);
          setCapturedSourceType('uploaded_image');
          await runAnalysis(reader.result, 'uploaded_image');
        }
      };
      reader.readAsDataURL(blob);
    } catch {
      setAnalysisError('Unable to load sample image.');
    }
  };

  const handleResetAnalysis = () => {
    setAutoScan(false);
    setCapturedImageUrl(null);
    setAnalysis(null);
    setAnalysisError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Optional live camera auto-scan every 4.5s while active
  useEffect(() => {
    if (!autoScan || cameraState !== 'active' || capturedImageUrl) return;
    const timer = window.setInterval(() => {
      if (!analyzing) {
        const frame = grabVideoFrameDataUrl();
        if (frame) {
          runAnalysis(frame, 'camera_frame').catch(() => {});
        }
      }
    }, 4500);
    return () => window.clearInterval(timer);
  }, [autoScan, cameraState, capturedImageUrl, analyzing, runAnalysis]);

  const showLivePreview = cameraState === 'active' && !capturedImageUrl;

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Camera Feed / Image Viewport */}
      <div className="lg:col-span-7 glass-panel rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              {appMode === 'earth'
                ? 'Earth Mode · Live Webcam & Mobile Camera'
                : 'Space Mode · Astronaut Camera & Image Analysis'}
            </h2>
            <p className="text-xs text-slate-400">
              {cameraState === 'active'
                ? `Camera active (${facingMode === 'user' ? 'Front / Webcam' : 'Rear Camera'}${
                    deviceCount > 1 ? ` · ${deviceCount} cameras available` : ''
                  })`
                : browserPermission === 'denied'
                  ? 'Browser camera access is currently blocked — enable permission or upload an image below'
                  : 'Camera permission is requested only when you click Start Camera'}
            </p>
          </div>

          {showLivePreview && (
            <button
              type="button"
              onClick={() => setAutoScan((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                autoScan
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-[#080B13] border-slate-700 text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              {autoScan ? 'Auto-Scan Active (4.5s)' : 'Enable Live Auto-Scan'}
            </button>
          )}
        </div>

        {/* Video + Captured Preview + Bounding Box Overlay Stage */}
        <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#060911] border border-slate-800 flex items-center justify-center">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-contain ${showLivePreview ? 'block' : 'hidden'}`}
          />

          {capturedImageUrl && (
            <img
              src={capturedImageUrl}
              alt="Captured or uploaded frame for body-region detection"
              className="h-full w-full object-contain"
            />
          )}

          {!showLivePreview && !capturedImageUrl && (
            <div className="text-center px-6 py-6 space-y-3 max-w-lg">
              <div className="mx-auto h-11 w-11 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
                {cameraState === 'error' ? (
                  <AlertTriangle className="h-5 w-5 text-amber-400" />
                ) : (
                  <ShieldCheck className="h-5 w-5 text-cyan-400" />
                )}
              </div>

              <div className="text-sm font-semibold text-white">
                {cameraState === 'requesting'
                  ? 'Waiting for Browser Camera Permission...'
                  : cameraState === 'error' && cameraError
                    ? cameraError.title
                    : 'Camera Access Explanation'}
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {cameraState === 'requesting'
                  ? 'Confirm the browser prompt in the address bar to stream your local camera feed.'
                  : cameraState === 'error' && cameraError
                    ? cameraError.message
                    : 'AstroHealth uses your camera strictly for live local preview and optional AI body-region framing when you click Analyze Image. No video is recorded or stored automatically, and all camera tracks stop when you turn the camera off.'}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[11px] font-mono text-slate-400">
                <span>
                  Context:{' '}
                  <span
                    className={
                      envSupport === 'supported' ? 'text-emerald-400' : 'text-amber-300'
                    }
                  >
                    {envSupport === 'supported'
                      ? 'Secure (HTTPS / Localhost)'
                      : envSupport === 'insecure_context'
                        ? 'Insecure HTTP'
                        : 'Unsupported Browser'}
                  </span>
                </span>
                <span>·</span>
                <span>
                  Permission:{' '}
                  <span
                    className={
                      browserPermission === 'granted'
                        ? 'text-emerald-400'
                        : browserPermission === 'denied'
                          ? 'text-rose-400'
                          : 'text-cyan-300'
                    }
                  >
                    {browserPermission === 'unsupported'
                      ? 'Prompt on Start'
                      : browserPermission.toUpperCase()}
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* SVG Bounding Box & Landmark Overlay */}
          {analysis && analysis.detections.length > 0 && (
            <svg
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-label="AI body-region detection bounding boxes"
            >
              {analysis.detections.map((det, idx) => {
                const [ymin, xmin, ymax, xmax] = det.box_2d;
                const [cy, cx] = det.center;
                const w = Math.max(12, xmax - xmin);
                const h = Math.max(12, ymax - ymin);
                const confPct = Math.round(det.confidence * 100);
                return (
                  <g key={`${det.region}-${idx}`}>
                    <rect
                      x={xmin}
                      y={ymin}
                      width={w}
                      height={h}
                      fill="rgba(6, 182, 212, 0.08)"
                      stroke="#22D3EE"
                      strokeWidth="3"
                      rx="6"
                    />
                    <circle cx={cx} cy={cy} r="6" fill="#38BDF8" stroke="#082F49" strokeWidth="2" />
                    <rect
                      x={xmin}
                      y={Math.max(4, ymin - 28)}
                      width={Math.min(260, det.region.length * 13 + 64)}
                      height="24"
                      rx="4"
                      fill="#0B1221"
                      fillOpacity="0.92"
                      stroke="#22D3EE"
                      strokeWidth="1.5"
                    />
                    <text
                      x={xmin + 8}
                      y={Math.max(20, ymin - 11)}
                      fill="#F8FAFC"
                      fontSize="15"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {det.region} {confPct}%
                    </text>
                  </g>
                );
              })}
            </svg>
          )}

          {analyzing && (
            <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-[#070B14]/90 border border-cyan-500/40 text-xs font-mono text-cyan-200">
              Detecting body regions...
            </div>
          )}
        </div>

        <canvas ref={captureCanvasRef} className="hidden" />

        {/* Detailed Actionable Camera Error Guidance + Fallback */}
        {cameraError && (
          <div className="p-4 rounded-xl bg-amber-950/25 border border-amber-500/40 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                <span>{cameraError.title}</span>
              </div>
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-amber-500/20 border border-amber-400/40 text-amber-100 hover:bg-amber-500/30"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry Camera</span>
              </button>
            </div>
            <p className="text-slate-200 leading-relaxed">{cameraError.message}</p>
            <ul className="space-y-1 text-slate-300 list-disc pl-4">
              {cameraError.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ul>
          </div>
        )}

        {analysisError && (
          <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 leading-relaxed">
            {analysisError}
          </div>
        )}

        {/* Camera Controls Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => startCamera(facingMode)}
            disabled={
              cameraState === 'active' ||
              cameraState === 'requesting' ||
              envSupport !== 'supported'
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>
              {cameraState === 'requesting' ? 'Requesting...' : 'Start Camera'}
            </span>
          </button>

          <button
            type="button"
            onClick={stopCamera}
            disabled={cameraState !== 'active'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-rose-400/50 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <CameraOff className="h-3.5 w-3.5" />
            <span>Stop Camera</span>
          </button>

          {!capturedImageUrl ? (
            <button
              type="button"
              onClick={handleCaptureImage}
              disabled={cameraState !== 'active'}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Capture Image</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRetakeImage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-slate-900 border border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/15 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retake Image</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleAnalyzeImage}
            disabled={analyzing || (cameraState !== 'active' && !capturedImageUrl)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <ScanFace className="h-3.5 w-3.5" />
            <span>{analyzing ? 'Analyzing...' : 'Analyze Image'}</span>
          </button>

          <button
            type="button"
            onClick={handleSwitchCamera}
            disabled={envSupport !== 'supported' || (deviceCount === 1 && cameraState === 'active')}
            title={
              deviceCount === 1
                ? 'Only 1 camera detected on this device'
                : 'Switch between front and rear camera on mobile or multi-camera devices'
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400/50 disabled:opacity-45 transition-colors whitespace-nowrap"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            <span>Switch Camera ({facingMode === 'user' ? 'Front' : 'Rear'})</span>
          </button>

          <button
            type="button"
            onClick={handleResetAnalysis}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:text-white transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Analysis</span>
          </button>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
              id="astrohealth-image-upload"
            />
            <label
              htmlFor="astrohealth-image-upload"
              className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#090E1A] border border-slate-700 text-slate-200 hover:border-cyan-400/50"
            >
              <ImagePlus className="h-3.5 w-3.5 text-cyan-400" />
              <span>Upload Photo Fallback</span>
            </label>
            <button
              type="button"
              disabled={analyzing}
              onClick={handleLoadSampleAstronautImage}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#090E1A] border border-slate-700 text-slate-200 hover:border-blue-400/50 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-400" />
              <span>Test Sample Astronaut Image</span>
            </button>
          </div>
          <span className="text-[11px] text-slate-500">
            All camera tracks stop automatically when turned off or leaving this page.
          </span>
        </div>
      </div>

      {/* Separate Detected Body Regions Panel */}
      <div className="lg:col-span-5 glass-panel rounded-xl p-5 flex flex-col justify-between space-y-4">
        <div className="space-y-4">
          <div className="border-b border-slate-800 pb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-white">Detected Body Regions</h3>
              <p className="text-xs text-slate-400">
                Targets: Face, Eyes, Nose, Mouth, Shoulders, Arms, Hands, Legs, Knees
              </p>
            </div>
            {analysis && (
              <span className="font-mono text-xs tabular-nums text-cyan-300">
                {analysis.detections.length} found
              </span>
            )}
          </div>

          {!analysis ? (
            <div className="py-10 text-center space-y-2 text-xs text-slate-400">
              <p>No body-region scan run yet in this session.</p>
              <p>
                Click <strong>Start Camera</strong> to grant permission, capture or frame a view,
                then click <strong>Analyze Image</strong> (or use <strong>Upload Photo Fallback</strong>).
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-[#080B13] border border-slate-800 text-xs space-y-1">
                <div className="text-slate-200 font-medium">{analysis.summary}</div>
                <div className="text-slate-400">
                  Framing / Lighting: {analysis.lightingQuality} · Model:{' '}
                  <span className="font-mono text-cyan-300">{analysis.modelUsed}</span>
                </div>
              </div>

              {analysis.detections.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center">
                  No target anatomical regions detected with sufficient visibility. Improve lighting
                  or framing and retry.
                </div>
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {analysis.detections.map((d, i) => {
                    const pct = Math.round(d.confidence * 100);
                    return (
                      <div
                        key={`${d.region}-${i}`}
                        className="p-3 rounded-lg bg-[#090E1A] border border-slate-800 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{d.region}</span>
                          <span className="text-xs font-mono tabular-nums text-cyan-300">
                            {pct}% confidence
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-cyan-400 rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-400">{d.note}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-lg bg-[#080C15] border border-slate-800 text-[11px] text-slate-400 leading-relaxed">
          <strong className="text-slate-200">Non-Diagnostic Notice:</strong> Body-region detection
          only identifies visible anatomical locations and framing. AstroHealth never diagnoses
          medical conditions and never estimates blood pressure, SpO2, or body temperature from
          webcam images.
        </div>
      </div>
    </div>
  );
}
