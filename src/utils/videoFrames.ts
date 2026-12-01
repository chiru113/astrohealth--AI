import type { VideoAnalysisReport } from '../types/astrohealth.ts';

export const MAX_VIDEO_SIZE_BYTES = 200 * 1024 * 1024; // 200 MB client-side extraction limit
export const MAX_SELECTED_AI_FRAMES = 16;

const ALLOWED_EXTENSIONS = ['.mp4', '.mov', '.webm'];
const ALLOWED_MIME_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'application/octet-stream',
]);

export interface ExtractedFrame {
  id: string;
  frameIndex: number;
  timestampSec: number;
  timestampFormatted: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  dataUrl: string;
  blob: Blob;
}

export function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateVideoFile(file: File): {
  valid: boolean;
  error?: string;
  normalizedMime: string;
} {
  const lowerName = (file.name || '').toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const mime = (file.type || '').toLowerCase();

  if (!hasValidExt) {
    return {
      valid: false,
      error: 'Unsupported video format. Please choose an MP4, MOV, or WEBM file.',
      normalizedMime: mime || 'video/mp4',
    };
  }

  if (mime && !ALLOWED_MIME_TYPES.has(mime)) {
    return {
      valid: false,
      error: `Unsupported video MIME type (${mime}). Only MP4, MOV, and WEBM videos are supported.`,
      normalizedMime: mime,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'The selected video file is empty (0 bytes).',
      normalizedMime: mime || 'video/mp4',
    };
  }

  if (file.size > MAX_VIDEO_SIZE_BYTES) {
    return {
      valid: false,
      error: `Video file (${formatFileSize(file.size)}) exceeds the 200 MB maximum limit.`,
      normalizedMime: mime || 'video/mp4',
    };
  }

  const normalizedMime = lowerName.endsWith('.mov')
    ? 'video/quicktime'
    : lowerName.endsWith('.webm')
      ? 'video/webm'
      : 'video/mp4';

  return { valid: true, normalizedMime };
}

function isCanvasBlank(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const sampleW = Math.min(32, width);
    const sampleH = Math.min(32, height);
    const stepX = Math.max(1, Math.floor(width / sampleW));
    const stepY = Math.max(1, Math.floor(height / sampleH));
    const data = ctx.getImageData(0, 0, width, height).data;
    let nonZeroAlpha = 0;
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        const idx = (y * width + x) * 4;
        if (data[idx + 3] > 0) {
          nonZeroAlpha++;
          if (nonZeroAlpha > 4) return false;
        }
      }
    }
    return nonZeroAlpha === 0;
  } catch {
    return false;
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality = 0.84): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
        } else {
          reject(new Error('Canvas failed to encode extracted frame image.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

function waitAnimationFrame(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => resolve());
  });
}

export async function extractVideoFramesFromFile(
  file: File,
  options?: {
    intervalSeconds?: number;
    maxFrames?: number;
    onProgress?: (percent: number, extractedCount: number, totalCount: number) => void;
  }
): Promise<{
  durationSeconds: number;
  videoWidth: number;
  videoHeight: number;
  frames: ExtractedFrame[];
}> {
  const intervalSec = Math.max(1, Math.min(10, options?.intervalSeconds ?? 2.5));
  const maxFrames = options?.maxFrames ?? 24;

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.style.position = 'fixed';
  video.style.left = '-9999px';
  video.style.top = '0';
  video.style.width = '2px';
  video.style.height = '2px';
  video.style.opacity = '0';
  video.style.pointerEvents = 'none';

  document.body.appendChild(video);
  video.src = objectUrl;

  try {
    options?.onProgress?.(5, 0, 1);

    // Wait for BOTH metadata AND first decoded frame (loadeddata / readyState >= 2)
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        window.clearTimeout(timeout);
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('canplay', onReady);
        video.removeEventListener('error', onError);
      };
      const onReady = () => {
        if (settled) return;
        if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          settled = true;
          cleanup();
          resolve();
        }
      };
      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        const mediaErr = video.error;
        const detail =
          mediaErr?.code === 4
            ? 'Unsupported video codec or format (try H.264 MP4 or VP8/VP9 WEBM).'
            : mediaErr?.code === 3
              ? 'Video decoding failed due to corrupted or unsupported stream.'
              : 'Browser could not load this video file.';
        reject(new Error(detail));
      };
      const timeout = window.setTimeout(() => {
        if (settled) return;
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          settled = true;
          cleanup();
          resolve();
        } else {
          settled = true;
          cleanup();
          reject(
            new Error(
              'Timed out waiting for video metadata and frame decoder. Ensure the file uses a browser-supported MP4, MOV, or WEBM codec.'
            )
          );
        }
      }, 15000);

      video.addEventListener('loadeddata', onReady);
      video.addEventListener('canplay', onReady);
      video.addEventListener('error', onError);
      video.load();
    });

    const rawDuration = video.duration;
    const durationSeconds =
      Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 0;

    if (video.videoWidth === 0 || video.videoHeight === 0) {
      throw new Error('Video contains no visual video track (0×0 dimensions).');
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('HTML5 Canvas 2D context is unavailable in this browser.');
    }

    const maxWidth = 720;
    const scale = Math.min(1, maxWidth / Math.max(video.videoWidth, 1));
    canvas.width = Math.max(160, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(90, Math.round(video.videoHeight * scale));

    // Build chronological timestamps every 2–3 seconds by default, capped safely for large videos
    const timestamps: number[] = [];
    if (durationSeconds <= 0.4) {
      timestamps.push(0);
    } else if (durationSeconds <= intervalSec) {
      const count = durationSeconds >= 1.2 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const ts = (durationSeconds * (i + 0.5)) / count;
        timestamps.push(Number(ts.toFixed(2)));
      }
    } else {
      const estimatedCount = Math.floor(durationSeconds / intervalSec) + 1;
      const effectiveStep =
        estimatedCount > maxFrames
          ? durationSeconds / maxFrames
          : intervalSec;

      for (let t = 0.25; t < durationSeconds - 0.1; t += effectiveStep) {
        timestamps.push(Number(t.toFixed(2)));
        if (timestamps.length >= maxFrames) break;
      }
      // Ensure final tail frame is included if far from last captured timestamp
      const tail = Number(Math.max(0.1, durationSeconds - 0.25).toFixed(2));
      if (
        timestamps.length < maxFrames &&
        (timestamps.length === 0 || tail - timestamps[timestamps.length - 1] >= 1.0)
      ) {
        timestamps.push(tail);
      }
    }

    const total = Math.max(1, timestamps.length);
    const frames: ExtractedFrame[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const targetTs = timestamps[i];
      const clampedTs =
        durationSeconds > 0
          ? Math.max(0.02, Math.min(targetTs, Math.max(0.02, durationSeconds - 0.05)))
          : 0;

      const seekOk = await new Promise<boolean>((resolve) => {
        if (Math.abs(video.currentTime - clampedTs) < 0.02 && video.readyState >= 2) {
          resolve(true);
          return;
        }
        let finished = false;
        const timeout = window.setTimeout(() => {
          if (finished) return;
          finished = true;
          video.removeEventListener('seeked', onSeeked);
          resolve(video.readyState >= 2);
        }, 4500);

        const onSeeked = () => {
          if (finished) return;
          finished = true;
          window.clearTimeout(timeout);
          resolve(true);
        };

        video.addEventListener('seeked', onSeeked, { once: true });
        try {
          video.currentTime = clampedTs;
        } catch {
          if (!finished) {
            finished = true;
            window.clearTimeout(timeout);
            video.removeEventListener('seeked', onSeeked);
            resolve(false);
          }
        }
      });

      if (!seekOk) continue;

      // Allow browser compositor/decoder a frame tick after seeked
      await waitAnimationFrame();

      try {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        if (isCanvasBlank(ctx, canvas.width, canvas.height)) {
          continue;
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const blob = await canvasToJpegBlob(canvas, 0.84);

        if (!dataUrl || dataUrl.length < 100 || blob.size < 200) {
          continue;
        }

        const frameIdx = frames.length + 1;
        frames.push({
          id: `frame-${frameIdx}-${Math.round(clampedTs * 1000)}`,
          frameIndex: frameIdx,
          timestampSec: Number(clampedTs.toFixed(1)),
          timestampFormatted: formatVideoDuration(clampedTs),
          width: canvas.width,
          height: canvas.height,
          sizeBytes: blob.size,
          mimeType: 'image/jpeg',
          dataUrl,
          blob,
        });
      } catch (drawErr) {
        const msg = drawErr instanceof Error ? drawErr.message : String(drawErr);
        if (msg.toLowerCase().includes('tainted') || msg.toLowerCase().includes('security')) {
          throw new Error('Browser CORS/security restriction prevented reading video pixels onto Canvas.');
        }
      }

      const pct = Math.min(99, Math.round(15 + ((i + 1) / total) * 84));
      options?.onProgress?.(pct, frames.length, total);
    }

    if (frames.length === 0) {
      throw new Error(
        'No non-empty video frames could be decoded from this file. Check that the video uses H.264 (MP4) or VP8/VP9 (WEBM).'
      );
    }

    options?.onProgress?.(100, frames.length, frames.length);

    return {
      durationSeconds,
      videoWidth: video.videoWidth,
      videoHeight: video.videoHeight,
      frames,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (video.parentNode) {
      video.parentNode.removeChild(video);
    }
    URL.revokeObjectURL(objectUrl);
  }
}

export function buildMarkdownReport(report: VideoAnalysisReport): string {
  const modeTitle =
    report.mode === 'earth' ? 'Earth Video Frame Analysis Report' : 'Space Video Frame Analysis Report';
  const lines: string[] = [
    `# AstroHealth AI — ${modeTitle}`,
    '',
    `- **File Name:** ${report.fileName}`,
    `- **Mode:** ${report.mode === 'earth' ? 'Earth Mode' : 'Space Mode'}`,
    `- **Duration:** ${formatVideoDuration(report.durationSeconds)} (${report.durationSeconds}s)`,
    `- **File Size:** ${formatFileSize(report.fileSizeBytes)}`,
    `- **Frames Analyzed:** ${report.analyzedFramesCount}`,
    ...(typeof report.overallConfidence === 'number'
      ? [`- **Model Confidence:** ${Math.round(report.overallConfidence * 100)}%`]
      : []),
    `- **Vision Model:** ${report.modelUsed}`,
    `- **Generated At:** ${new Date(report.createdAt).toLocaleString()}`,
    '',
    '## Overall Video Summary',
    report.summary,
    '',
    '## Visible Objects & Entities',
    ...(report.objectsOrEntities.length ? report.objectsOrEntities.map((o) => `- ${o}`) : ['- None specified']),
    '',
    '## Activities & Observed Scenes',
    ...(report.activitiesOrEvents.length ? report.activitiesOrEvents.map((a) => `- ${a}`) : ['- None specified']),
    '',
    '## Environmental Conditions',
    report.environmentalConditions,
    '',
    `## ${report.mode === 'earth' ? 'Earth Environmental & Wellness Observations' : 'Space Mission & Crew Observations'}`,
    ...(report.healthOrMissionObservations.length
      ? report.healthOrMissionObservations.map((h) => `- ${h}`)
      : ['- None specified']),
    '',
    '## Environmental Changes & Unusual Events',
    ...(report.unusualEvents.length ? report.unusualEvents.map((u) => `- ${u}`) : ['- None observed']),
    '',
    '## Frame-by-Frame Observations',
    ...(report.timestampedObservations.length
      ? report.timestampedObservations.map((t) => {
          const confPart =
            typeof t.confidence === 'number'
              ? `, ${Math.round(t.confidence * 100)}% confidence`
              : '';
          const objectsPart =
            t.visibleObjects && t.visibleObjects.length > 0
              ? ` | Objects: ${t.visibleObjects.join(', ')}`
              : '';
          return `- **Frame #${t.frameIndex ?? '?'} [${t.timestampFormatted}] (${t.category}${confPart}):** ${t.observation}${objectsPart}`;
        })
      : ['- No frame observations recorded']),
    '',
    '## AI Insights',
    ...(report.insights.length ? report.insights.map((i) => `- ${i}`) : ['- None']),
    '',
    `## ${report.mode === 'earth' ? 'Recommendations' : 'Educational & Mission Recommendations'}`,
    ...(report.recommendations.length ? report.recommendations.map((r) => `- ${r}`) : ['- None']),
    '',
    '---',
    `**Non-Diagnostic Notice:** ${report.disclaimer}`,
    '',
  ];
  return lines.join('\n');
}
