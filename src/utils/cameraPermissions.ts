export type CameraSupportStatus = 'supported' | 'unsupported' | 'insecure_context';
export type BrowserPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';
export type CameraErrorKind =
  | 'permission_denied'
  | 'camera_unavailable'
  | 'camera_busy'
  | 'insecure_connection'
  | 'unsupported_browser'
  | 'unknown';

export interface ClassifiedCameraError {
  kind: CameraErrorKind;
  title: string;
  message: string;
  steps: string[];
}

export function checkCameraEnvironment(): {
  support: CameraSupportStatus;
  isLocalhost: boolean;
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { support: 'unsupported', isLocalhost: false };
  }

  const host = window.location.hostname;
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1';

  if (!window.isSecureContext && !isLocalhost) {
    return { support: 'insecure_context', isLocalhost };
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return { support: 'unsupported', isLocalhost };
  }

  return { support: 'supported', isLocalhost };
}

export async function queryCameraPermission(): Promise<{
  state: BrowserPermissionState;
  statusObj: PermissionStatus | null;
}> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return { state: 'unsupported', statusObj: null };
  }

  try {
    const statusObj = await navigator.permissions.query({
      name: 'camera' as PermissionName,
    });
    const state: BrowserPermissionState =
      statusObj.state === 'granted' || statusObj.state === 'denied' || statusObj.state === 'prompt'
        ? statusObj.state
        : 'unsupported';
    return { state, statusObj };
  } catch {
    return { state: 'unsupported', statusObj: null };
  }
}

export async function requestCameraStream(
  requestedFacing: 'user' | 'environment'
): Promise<MediaStream> {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { ideal: requestedFacing },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    {
      video: {
        facingMode: requestedFacing,
      },
      audio: false,
    },
    {
      video: true,
      audio: false,
    },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    try {
      return await navigator.mediaDevices.getUserMedia(attempts[i]);
    } catch (err) {
      lastError = err;
      const name = err instanceof DOMException ? err.name : '';
      // Never retry permission denied, hardware missing, busy camera, or security blocks
      if (
        name === 'NotAllowedError' ||
        name === 'PermissionDeniedError' ||
        name === 'NotFoundError' ||
        name === 'DevicesNotFoundError' ||
        name === 'NotReadableError' ||
        name === 'TrackStartError' ||
        name === 'SecurityError'
      ) {
        throw err;
      }
      // Retry simpler constraints only for OverconstrainedError / ConstraintNotSatisfiedError / TypeError
    }
  }

  throw lastError;
}

export function classifyCameraError(err: unknown): ClassifiedCameraError {
  const env = checkCameraEnvironment();
  const domName = err instanceof DOMException ? err.name : '';
  const rawMsg = err instanceof Error ? err.message : String(err ?? '');
  const lowerMsg = rawMsg.toLowerCase();

  if (env.support === 'insecure_context' || domName === 'SecurityError') {
    return {
      kind: 'insecure_connection',
      title: 'HTTPS Required for Camera Access',
      message:
        'Browsers block camera access on insecure HTTP connections. Open AstroHealth over HTTPS or localhost to use your webcam or mobile camera.',
      steps: [
        'Ensure the URL starts with https:// (or localhost for local development).',
        'If embedded in a preview frame, confirm the parent page is also served over HTTPS.',
        'Alternatively, use Upload Photo below to run AI body-region detection without a live camera.',
      ],
    };
  }

  if (env.support === 'unsupported') {
    return {
      kind: 'unsupported_browser',
      title: 'Browser Does Not Support Camera Access',
      message:
        'This browser or WebView does not expose navigator.mediaDevices.getUserMedia().',
      steps: [
        'Open AstroHealth in an up-to-date version of Chrome, Edge, Safari, or Firefox.',
        'If using an in-app browser, choose "Open in Chrome / Safari".',
        'You can still upload an image directly using the Upload Photo fallback below.',
      ],
    };
  }

  if (
    domName === 'NotAllowedError' ||
    domName === 'PermissionDeniedError' ||
    lowerMsg.includes('permission denied') ||
    lowerMsg.includes('permission dismissed')
  ) {
    return {
      kind: 'permission_denied',
      title: 'Camera Permission Denied',
      message:
        'Camera access was blocked by the browser, iframe permissions, or your device operating system.',
      steps: [
        'Chrome / Edge Desktop: Click the site lock or camera icon next to the address bar, set Camera to "Allow", then click Retry Camera.',
        'Mobile Chrome / Safari: Open Site Settings (or iOS/Android App Permissions for your browser) and allow Camera access.',
        'Embedded Preview: If using an embedded preview pane, allow camera access for the host tab when prompted, or open the app in a dedicated HTTPS tab.',
        'Or use Upload Photo below to test AI body-region detection immediately.',
      ],
    };
  }

  if (
    domName === 'NotReadableError' ||
    domName === 'TrackStartError' ||
    domName === 'AbortError' ||
    lowerMsg.includes('could not start video source') ||
    lowerMsg.includes('in use')
  ) {
    return {
      kind: 'camera_busy',
      title: 'Camera Already in Use',
      message:
        'Your camera hardware is currently locked by another application, browser tab, or OS privacy shutter.',
      steps: [
        'Close other video apps (Zoom, Google Meet, Microsoft Teams, OBS, or other camera tabs).',
        'Check if your laptop has a physical webcam privacy cover or keyboard camera-kill switch enabled.',
        'Click Retry Camera once the camera is free, or upload a photo below.',
      ],
    };
  }

  if (
    domName === 'NotFoundError' ||
    domName === 'DevicesNotFoundError' ||
    lowerMsg.includes('requested device not found')
  ) {
    return {
      kind: 'camera_unavailable',
      title: 'No Camera Detected',
      message:
        'No active webcam or mobile camera was found on this device.',
      steps: [
        'Check that your built-in or USB webcam is plugged in and enabled in your OS device settings.',
        'On mobile devices, verify that the browser has access to front/rear cameras.',
        'Use Upload Photo below to analyze an existing image instead.',
      ],
    };
  }

  return {
    kind: 'unknown',
    title: 'Unable to Access Camera',
    message:
      rawMsg || 'An unexpected error occurred while starting the camera stream.',
    steps: [
      'Verify camera permissions in your browser address bar settings.',
      'Ensure no other app is using the camera, then click Retry Camera.',
      'You can also upload an image below as a fallback.',
    ],
  };
}
