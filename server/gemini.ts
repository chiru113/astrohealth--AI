import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AppMode,
  AstronautProfile,
  BodyAnalysisResult,
  BodyRegionName,
  DetectedBodyRegion,
  HealthAlert,
  HealthMeasurement,
  ThresholdConfig,
  VideoAnalysisReport,
  VideoTimestampObservation,
} from '../src/types/astrohealth.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_BODY_REGIONS: BodyRegionName[] = [
  'Face',
  'Eyes',
  'Nose',
  'Mouth',
  'Shoulders',
  'Arms',
  'Hands',
  'Legs',
  'Knees',
];

const VISION_DISCLAIMER =
  'Computer vision identifies visible body regions for monitoring alignment only. It cannot measure heart rate, blood pressure, SpO2, or body temperature and never provides a medical diagnosis.';

export async function analyzeBodyRegionsWithGemini(params: {
  imageBase64: string;
  mimeType: string;
  mode: AppMode;
  sourceType: 'camera_frame' | 'captured_photo' | 'uploaded_image';
}): Promise<BodyAnalysisResult> {
  const ai = getGeminiClient();
  const createdAt = new Date().toISOString();

  if (!ai) {
    return {
      mode: params.mode,
      sourceType: params.sourceType,
      lightingQuality: 'Standard (API key unavailable — fallback active)',
      summary:
        'Live Gemini Vision API key is not configured. Connect GEMINI_API_KEY in Settings > Secrets to run real multimodal body-region bounding-box detection on camera frames.',
      disclaimer: VISION_DISCLAIMER,
      modelUsed: 'vision-unavailable-fallback',
      detections: [],
      createdAt,
    };
  }

  try {
    const cleanBase64 = params.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || 'image/jpeg',
              data: cleanBase64,
            },
          },
          {
            text: `Analyze this ${
              params.mode === 'earth' ? 'Earth webcam/camera' : 'Space/astronaut'
            } image for visible human body regions.
Detect ONLY the clearly visible regions from this exact list: Face, Eyes, Nose, Mouth, Shoulders, Arms, Hands, Legs, Knees.
For each clearly visible region, return:
- region: exact name from the allowed list
- confidence: float from 0.0 to 1.0
- box_2d: [ymin, xmin, ymax, xmax] normalized integer coordinates from 0 to 1000
- center: [y, x] normalized integer center coordinate from 0 to 1000
- note: short non-diagnostic visual observation (e.g., "Clearly visible in center frame" or "Partially occluded").
Do NOT guess regions that are out of frame. Do NOT estimate blood pressure, SpO2, heart rate, or medical health status from the image.`,
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            lightingQuality: {
              type: Type.STRING,
              description: 'Brief note on camera framing and lighting visibility.',
            },
            summary: {
              type: Type.STRING,
              description: 'Short plain-language summary of which body regions are visible.',
            },
            detections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  region: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  box_2d: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                  },
                  center: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                  },
                  note: { type: Type.STRING },
                },
                required: ['region', 'confidence', 'box_2d', 'center', 'note'],
              },
            },
          },
          required: ['lightingQuality', 'summary', 'detections'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      lightingQuality?: string;
      summary?: string;
      detections?: Array<{
        region?: string;
        confidence?: number;
        box_2d?: number[];
        center?: number[];
        note?: string;
      }>;
    };

    const clampCoord = (n: number) => Math.max(0, Math.min(1000, Math.round(Number(n) || 0)));

    const detections: DetectedBodyRegion[] = (parsed.detections ?? [])
      .filter((d) => VALID_BODY_REGIONS.includes(d.region as BodyRegionName))
      .map((d) => {
        const rawBox = Array.isArray(d.box_2d) && d.box_2d.length === 4 ? d.box_2d : [200, 200, 400, 400];
        const ymin = clampCoord(rawBox[0]);
        const xmin = clampCoord(rawBox[1]);
        const ymax = Math.max(ymin + 10, clampCoord(rawBox[2]));
        const xmax = Math.max(xmin + 10, clampCoord(rawBox[3]));
        const rawCenter =
          Array.isArray(d.center) && d.center.length === 2
            ? [clampCoord(d.center[0]), clampCoord(d.center[1])]
            : [Math.round((ymin + ymax) / 2), Math.round((xmin + xmax) / 2)];

        return {
          region: d.region as BodyRegionName,
          confidence: Math.max(0, Math.min(1, Number(d.confidence) || 0.75)),
          box_2d: [ymin, xmin, ymax, xmax] as [number, number, number, number],
          center: [rawCenter[0], rawCenter[1]] as [number, number],
          note: String(d.note ?? 'Visible in frame'),
        };
      });

    return {
      mode: params.mode,
      sourceType: params.sourceType,
      lightingQuality: parsed.lightingQuality || 'Adequate visibility',
      summary:
        parsed.summary ||
        (detections.length > 0
          ? `Identified ${detections.length} visible body region(s).`
          : 'No target body regions clearly visible in this frame.'),
      disclaimer: VISION_DISCLAIMER,
      modelUsed: 'gemini-4-hydrogen',
      detections,
      createdAt,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[AstroHealth Vision Error]:', message);
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      const authErr = new Error('Gemini API key is invalid or unauthorized. Please check Settings > Secrets.');
      (authErr as Error & { statusCode?: number }).statusCode = 401;
      throw authErr;
    }
    if (message.includes('503') || message.includes('UNAVAILABLE')) {
      const busyErr = new Error(
        'Gemini AI vision model is temporarily experiencing high demand (503). Please retry in a few moments.'
      );
      (busyErr as Error & { statusCode?: number }).statusCode = 503;
      throw busyErr;
    }
    throw new Error(`Body-region analysis error: ${message}`);
  }
}

const CHAT_SYSTEM_INSTRUCTION = `You are the AstroHealth AI Educational Health Assistant, built for both Earth Mode (terrestrial wellness & webcam alignment) and Space Mode (astronaut mission monitoring).

Strict Safety and Scope Rules:
1. You are strictly an educational guide. NEVER diagnose medical conditions, NEVER claim that a user's body parts or camera images look "medically normal" or healthy, and NEVER prescribe or recommend medications or dosages.
2. Explain:
   - What AI body-region detection results mean (framing/visibility only — ordinary cameras cannot measure blood pressure, SpO2, or core temperature).
   - What vital measurements mean (Heart Rate, SpO2, Body Temperature, Blood Pressure, Respiratory Rate, Physical Activity, Sleep, Mood) and what Normal, High, Low, or Unavailable states indicate.
   - Differences between Earth Mode (1.0 g gravity, standard atmospheric pressure, everyday physical activity) and Space Mode (microgravity fluid shifts, circadian disruptions, resistive countermeasures, mission alerts, cabin O2/CO2).
   - General astronaut wellness and when crew should contact a clinician or Flight Surgeon.
3. Keep answers clear, structured, calm, and concise (under 240 words unless deeper explanation is requested).`;

export async function generateWellnessResponse(params: {
  userMessage: string;
  profile: AstronautProfile;
  latestMeasurement: HealthMeasurement | null;
  latestDetection: BodyAnalysisResult | null;
  activeAlerts: HealthAlert[];
  thresholds: ThresholdConfig[];
}): Promise<{ reply: string; modelUsed: string }> {
  const ai = getGeminiClient();

  const detectionSummary = params.latestDetection
    ? `Latest Body-Region Camera Scan (${params.latestDetection.mode.toUpperCase()} mode, ${params.latestDetection.detections.length} regions detected): ${
        params.latestDetection.detections
          .map((d) => `${d.region} (${Math.round(d.confidence * 100)}%)`)
          .join(', ') || 'None'
      }`
    : 'No camera body-region scan recorded yet.';

  const contextSummary = params.latestMeasurement
    ? `Active Mode: ${params.profile.app_mode.toUpperCase()} MODE | Crew: ${params.profile.name} (${params.profile.mission_name}, Day ${params.profile.mission_day}, Env: ${params.profile.active_environment.toUpperCase()})
Latest Reading Source: ${params.latestMeasurement.source === 'simulated' ? 'DEMO (Simulated Demonstration)' : 'Validated Manual Entry'} at ${params.latestMeasurement.recorded_at}
Latest Metrics: Heart Rate ${params.latestMeasurement.heart_rate} BPM | BP ${params.latestMeasurement.systolic_bp}/${params.latestMeasurement.diastolic_bp} mmHg | SpO2 ${params.latestMeasurement.spo2}% | Temp ${params.latestMeasurement.temperature_c}°C | Resp Rate ${params.latestMeasurement.respiratory_rate ?? 'Unavailable'} breaths/min | Activity ${params.latestMeasurement.activity_minutes} min | Sleep ${params.latestMeasurement.sleep_hours} hrs | Mood ${params.latestMeasurement.mood_score}/10 | Status: ${params.latestMeasurement.status_level.toUpperCase()}
${detectionSummary}
Unacknowledged Alerts: ${params.activeAlerts.filter((a) => !a.acknowledged).length}`
    : `Active Mode: ${params.profile.app_mode.toUpperCase()} MODE. No telemetry readings logged yet. ${detectionSummary}`;

  if (!ai) {
    return {
      modelUsed: 'offline-educational-fallback',
      reply: buildEducationalFallback(params.userMessage, params.latestMeasurement, params.latestDetection, params.activeAlerts),
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Current AstroHealth Context (Non-Diagnostic):\n${contextSummary}\n\nUser Question: ${params.userMessage}`,
      config: {
        systemInstruction: CHAT_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty response received from Gemini API');
    }

    return { reply: text, modelUsed: 'gemini-4-hydrogen' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[AstroHealth Gemini Chat Error]:', message);

    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      throw new Error('Gemini API key is invalid or unauthorized. Please verify GEMINI_API_KEY in Settings > Secrets.');
    }

    return {
      modelUsed: 'offline-educational-fallback',
      reply: buildEducationalFallback(params.userMessage, params.latestMeasurement, params.latestDetection, params.activeAlerts),
    };
  }
}

function buildEducationalFallback(
  question: string,
  latest: HealthMeasurement | null,
  detection: BodyAnalysisResult | null,
  alerts: HealthAlert[]
): string {
  const q = question.toLowerCase();
  const unacked = alerts.filter((a) => !a.acknowledged);

  if (q.includes('camera') || q.includes('body') || q.includes('detect') || q.includes('region')) {
    const list = detection?.detections.map((d) => `${d.region} (${Math.round(d.confidence * 100)}%)`).join(', ');
    return `AI body-region detection locates visible anatomical areas (such as Face, Eyes, Nose, Mouth, Shoulders, Arms, Hands, Legs, and Knees) to confirm framing and posture. ${
      list ? `In your latest scan, detected regions included: ${list}. ` : ''
    }Important: camera images cannot measure blood pressure, SpO2, respiratory rate, or core temperature, and computer vision never determines whether a body region is medically normal.`;
  }

  if (q.includes('earth') && q.includes('space')) {
    return `Earth Mode monitors individuals under normal 1.0 g gravity and standard atmospheric pressure, focusing on everyday activity and baseline vitals. Space Mode focuses on microgravity or partial-gravity adaptation—where fluid shifts upward, circadian rhythms face 16 orbital sunrises daily, resistive exercise prevents bone/muscle loss, and cabin O2/CO2 alerts require autonomous crew monitoring.`;
  }

  if (q.includes('high') || q.includes('low') || q.includes('normal') || q.includes('unavailable')) {
    return `In AstroHealth, "Normal" means a measurement falls inside your configured reference range, while "High" or "Low" indicates a reading above or below that band (shown in yellow for warning or red when crossing review limits). "Unavailable" means no validated sensor or manual entry is present—because AstroHealth never guesses vitals from webcam video. Consult a medical professional or Flight Surgeon whenever High or Low alerts persist.`;
  }

  return `AstroHealth is tracking ${
    latest
      ? `your latest ${latest.source === 'simulated' ? 'DEMO' : 'manual'} reading (${latest.heart_rate} BPM, ${latest.spo2}% SpO2, ${latest.respiratory_rate ?? 16} breaths/min, ${latest.sleep_hours} hrs sleep)`
      : 'your Earth/Space telemetry'
  }. ${
    unacked.length > 0
      ? `There are ${unacked.length} active alerts that should be reviewed with a qualified clinician or Flight Surgeon. `
      : ''
  }This educational assistant explains vitals, camera detections, and Earth vs. Space wellness without diagnosing conditions.`;
}

export interface ExtractedVideoFrameInput {
  frameIndex?: number;
  timestampSec: number;
  timestampFormatted: string;
  mimeType?: string;
  dataUrl: string;
}

const VIDEO_EARTH_DISCLAIMER =
  'AI Earth video frame analysis provides educational visual, environmental, weather, and ergonomic observations only. It cannot measure blood pressure, SpO2, or body temperature and never provides a medical diagnosis.';

const VIDEO_SPACE_DISCLAIMER =
  'AI Space video frame analysis provides educational visual observations of space environments, planets, astronauts, spacecraft, and satellites. It is non-diagnostic and should be reviewed alongside validated mission telemetry.';

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export async function analyzeVideoWithGemini(params: {
  mode: AppMode;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  durationSeconds: number;
  frames: ExtractedVideoFrameInput[];
}): Promise<VideoAnalysisReport> {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      'Gemini API key is unavailable. Configure GEMINI_API_KEY in Settings > Secrets to run AI frame analysis.'
    );
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }

  if (!params.frames || params.frames.length === 0) {
    const err = new Error(
      'No extracted video frames were received. Please extract frames from your video and select at least one frame.'
    );
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const createdAt = new Date().toISOString();
  const durationDisplay = formatSeconds(params.durationSeconds);

  const selectedFrames = params.frames.slice(0, 16);

  const modePrompt =
    params.mode === 'earth'
      ? `Analyze these ${selectedFrames.length} chronological frames extracted from the Earth-mode video "${params.fileName}" (duration ${durationDisplay}).
Focus on:
1. Environmental scenes and landscapes (indoor/outdoor terrain, vegetation, urban/natural surroundings, horizon, bodies of water).
2. Weather-related visual observations (sky clarity, cloud cover, sunlight glare, rain/fog/haze, shadows, wind indicators).
3. Visible objects, tools, equipment, vehicles, or people and activities across the frames.
4. Non-diagnostic ergonomic, environmental safety, or wellness observations (e.g., lighting comfort, posture, visibility hazards). NEVER diagnose medical conditions or estimate blood pressure, SpO2, or body temperature from images.
5. For EVERY provided frame, return a matching entry in timestampedObservations using its exact frameIndex, timestampSec, timestampFormatted, visibleObjects array, and a concise frame-specific observation.`
      : `Analyze these ${selectedFrames.length} chronological frames extracted from the Space-mode video "${params.fileName}" (duration ${durationDisplay}).
Focus on:
1. Visible space objects and entities: planets, moons, Earth limb, stars, astronauts, EVA suits, spacecraft, satellites, solar arrays, space station modules, or robotic hardware.
2. Space environments, orbital/surface dynamics, mission activities, and hardware orientation.
3. Environmental changes across frames (solar illumination shifts, Earth horizon lighting, shadows, thruster/plume activity, cabin lighting changes).
4. Unusual events, anomalies, debris, or mission-relevant visual observations.
5. For EVERY provided frame, return a matching entry in timestampedObservations using its exact frameIndex, timestampSec, timestampFormatted, visibleObjects array, and a concise frame-specific observation.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      summary: {
        type: Type.STRING,
        description: 'Comprehensive 2-4 sentence overall video summary synthesizing all selected frames.',
      },
      objectsOrEntities: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'All distinct visible objects, landscapes, weather features, planets, astronauts, spacecraft, or satellites identified.',
      },
      activitiesOrEvents: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Observable activities, movements, weather patterns, or mission events across the frames.',
      },
      environmentalConditions: {
        type: Type.STRING,
        description:
          'Summary of lighting, landscape/weather conditions (Earth) or orbital/habitat/space conditions (Space).',
      },
      healthOrMissionObservations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Non-diagnostic Earth safety/wellness observations or Space mission/crew observations.',
      },
      unusualEvents: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description:
          'Any unusual events, hazards, or notable changes between frames (or "None observed" if steady).',
      },
      insights: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Key visual or educational insights synthesized from the frames.',
      },
      recommendations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Actionable educational recommendations relevant to the Earth or Space video.',
      },
      overallConfidence: {
        type: Type.NUMBER,
        description:
          'Optional overall confidence score (0.0 to 1.0) only if directly assessable from frame clarity.',
      },
      timestampedObservations: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            frameIndex: { type: Type.INTEGER },
            timestampSec: { type: Type.NUMBER },
            timestampFormatted: { type: Type.STRING },
            category: { type: Type.STRING },
            visibleObjects: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            observation: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
          },
          required: [
            'frameIndex',
            'timestampSec',
            'timestampFormatted',
            'category',
            'visibleObjects',
            'observation',
          ],
        },
      },
    },
    required: [
      'summary',
      'objectsOrEntities',
      'activitiesOrEvents',
      'environmentalConditions',
      'healthOrMissionObservations',
      'unusualEvents',
      'insights',
      'recommendations',
      'timestampedObservations',
    ],
  };

  type RawVideoJson = {
    summary?: string;
    objectsOrEntities?: string[];
    activitiesOrEvents?: string[];
    environmentalConditions?: string;
    healthOrMissionObservations?: string[];
    unusualEvents?: string[];
    insights?: string[];
    recommendations?: string[];
    overallConfidence?: number;
    timestampedObservations?: Array<{
      frameIndex?: number;
      timestampSec?: number;
      timestampFormatted?: string;
      category?: string;
      visibleObjects?: string[];
      observation?: string;
      confidence?: number;
    }>;
  };

  const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
  const validFrames: Array<{
    frameIndex: number;
    timestampSec: number;
    timestampFormatted: string;
  }> = [];

  for (let idx = 0; idx < selectedFrames.length; idx++) {
    const frame = selectedFrames[idx];
    const mimeMatch = frame.dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    const frameMime = frame.mimeType || (mimeMatch ? mimeMatch[1] : 'image/jpeg');
    const cleanBase64 = frame.dataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    if (!cleanBase64) continue;

    const frameIdx = typeof frame.frameIndex === 'number' ? frame.frameIndex : idx + 1;
    validFrames.push({
      frameIndex: frameIdx,
      timestampSec: frame.timestampSec,
      timestampFormatted: frame.timestampFormatted || formatSeconds(frame.timestampSec),
    });

    parts.push({
      text: `Frame #${frameIdx} at timestamp ${frame.timestampFormatted} (${frame.timestampSec.toFixed(1)}s):`,
    });
    parts.push({
      inlineData: {
        mimeType: frameMime,
        data: cleanBase64,
      },
    });
  }

  if (validFrames.length === 0) {
    const err = new Error('Selected video frames contained empty image data.');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  parts.push({ text: modePrompt });

  let parsed: RawVideoJson;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('Empty response received from Gemini vision model.');
    }
    parsed = JSON.parse(text) as RawVideoJson;
  } catch (frameErr) {
    const msg = frameErr instanceof Error ? frameErr.message : String(frameErr);
    console.error('[AstroHealth Frame Analysis Error]:', msg);
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      throw new Error('Gemini API key is invalid or unauthorized. Please check Settings > Secrets.');
    }
    if (msg.includes('503') || msg.includes('UNAVAILABLE')) {
      const busyErr = new Error(
        'Gemini AI vision model is temporarily experiencing high demand (503). Please retry in a few moments.'
      );
      (busyErr as Error & { statusCode?: number }).statusCode = 503;
      throw busyErr;
    }
    throw new Error(`AI frame analysis failed: ${msg}`);
  }

  const parseOptionalConfidence = (n: unknown): number | null => {
    if (n === null || n === undefined || n === '') return null;
    const num = Number(n);
    if (!Number.isFinite(num) || num < 0 || num > 1) return null;
    return Number(num.toFixed(2));
  };

  const cleanList = (arr: unknown, fallback: string[] = []): string[] =>
    Array.isArray(arr)
      ? arr.map((item) => String(item).trim()).filter(Boolean)
      : fallback;

  const maxDur = Math.max(0, params.durationSeconds);
  const timestampedObservations: VideoTimestampObservation[] = (
    Array.isArray(parsed.timestampedObservations) ? parsed.timestampedObservations : []
  )
    .map((obs, idx) => {
      const fallbackFrame = validFrames[idx] ?? validFrames[0];
      const rawSec = Number(obs.timestampSec);
      const safeSec = Number.isFinite(rawSec)
        ? Math.max(0, maxDur > 0 ? Math.min(maxDur, rawSec) : rawSec)
        : fallbackFrame.timestampSec;
      return {
        frameIndex:
          typeof obs.frameIndex === 'number' && Number.isFinite(obs.frameIndex)
            ? obs.frameIndex
            : fallbackFrame.frameIndex,
        timestampSec: Number(safeSec.toFixed(1)),
        timestampFormatted:
          typeof obs.timestampFormatted === 'string' && obs.timestampFormatted.trim()
            ? obs.timestampFormatted.trim()
            : formatSeconds(safeSec),
        category: String(
          obs.category ?? (params.mode === 'earth' ? 'Earth Frame' : 'Space Frame')
        ).trim(),
        visibleObjects: cleanList(obs.visibleObjects),
        observation: String(obs.observation ?? '').trim(),
        confidence: parseOptionalConfidence(obs.confidence),
      };
    })
    .filter((o) => o.observation.length > 0)
    .sort((a, b) => a.timestampSec - b.timestampSec);

  return {
    mode: params.mode,
    fileName: params.fileName,
    fileSizeBytes: params.fileSizeBytes,
    mimeType: params.mimeType,
    durationSeconds: Number((params.durationSeconds || 0).toFixed(1)),
    analyzedFramesCount: validFrames.length,
    processingMode: 'extracted_frames',
    modelUsed: 'gemini-4-hydrogen',
    summary: String(parsed.summary ?? 'Extracted frame analysis completed.').trim(),
    objectsOrEntities: cleanList(parsed.objectsOrEntities),
    activitiesOrEvents: cleanList(parsed.activitiesOrEvents),
    environmentalConditions: String(
      parsed.environmentalConditions ?? 'Standard lighting and visibility.'
    ).trim(),
    healthOrMissionObservations: cleanList(parsed.healthOrMissionObservations),
    unusualEvents: cleanList(parsed.unusualEvents, [
      'No unusual anomalies detected across selected frames.',
    ]),
    insights: cleanList(parsed.insights),
    recommendations: cleanList(parsed.recommendations),
    timestampedObservations,
    overallConfidence: parseOptionalConfidence(parsed.overallConfidence),
    disclaimer: params.mode === 'earth' ? VIDEO_EARTH_DISCLAIMER : VIDEO_SPACE_DISCLAIMER,
    createdAt,
  };
}
