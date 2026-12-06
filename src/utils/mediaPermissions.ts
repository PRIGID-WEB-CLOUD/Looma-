import {
  PermissionResult,
  PermissionType,
  isNativePlatformRuntime,
  openPermissionSettings,
  requestPermission,
  getLoomaAuthNativePlugin,
} from './permissions';

export type AppPermissionAlias = PermissionType;

export function isNativeCapacitorRuntime(): boolean {
  return isNativePlatformRuntime();
}

export async function ensureNativeAppPermissions(
  permissions: AppPermissionAlias[]
): Promise<Record<string, PermissionResult> | null> {
  if (!isNativePlatformRuntime()) {
    const out: Record<string, PermissionResult> = {};
    for (const perm of permissions) {
      out[perm] = await requestPermission(perm);
    }
    return out;
  }

  const plugin = getLoomaAuthNativePlugin();
  if (plugin && typeof plugin.ensurePermissions === 'function') {
    try {
      const raw = await plugin.ensurePermissions({ permissions });
      const out: Record<string, PermissionResult> = {};
      for (const perm of permissions) {
        const val = String(raw?.[perm] || '').toLowerCase();
        out[perm] =
          val === 'granted' ? 'granted' : val === 'blocked' ? 'blocked' : 'denied';
      }
      return out;
    } catch {
      // Fall through to individual plugin requests
    }
  }

  const out: Record<string, PermissionResult> = {};
  for (const perm of permissions) {
    out[perm] = await requestPermission(perm);
  }
  return out;
}

export async function openNativeAppPermissionSettings(): Promise<boolean> {
  return openPermissionSettings();
}

export function formatMediaPermissionError(
  error: unknown,
  options: { requestedVideo: boolean; status?: PermissionResult }
): string {
  const errName =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name || '')
      : '';
  const errMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';

  const isDenied =
    options.status === 'denied' ||
    options.status === 'blocked' ||
    errName === 'NotAllowedError' ||
    errName === 'PermissionDeniedError' ||
    errName === 'SecurityError' ||
    /permission denied|not allowed|denied|blocked/i.test(errMessage);

  const isNotFound =
    errName === 'NotFoundError' ||
    errName === 'DevicesNotFoundError' ||
    /requested device not found|object can not be found/i.test(errMessage);

  const isBusy =
    errName === 'NotReadableError' ||
    errName === 'TrackStartError' ||
    /could not start|hardware error|in use/i.test(errMessage);

  const targetLabel = options.requestedVideo
    ? 'Camera and microphone'
    : 'Microphone';

  if (isDenied) {
    return `${targetLabel} permission was blocked or denied. Enable ${targetLabel.toLowerCase()} permissions in Settings to continue.`;
  }

  if (isNotFound) {
    return options.requestedVideo
      ? 'No active camera or microphone was detected on this device.'
      : 'No active microphone was detected on this device.';
  }

  if (isBusy) {
    return `${targetLabel} is currently in use by another application. Close other audio or video apps and try again.`;
  }

  return (
    errMessage ||
    `Unable to access ${targetLabel.toLowerCase()}. Check your device permissions and try again.`
  );
}

export function formatGeolocationPermissionError(
  error: unknown,
  status?: PermissionResult
): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? Number((error as { code?: unknown }).code)
      : 0;
  if (code === 1 || status === 'denied' || status === 'blocked') {
    return 'Location permission was denied. Enable location access in Settings to continue.';
  }
  if (code === 3) {
    return 'Location request timed out. Please try again.';
  }
  return 'Location is currently unavailable on this device.';
}

export interface AcquiredMediaResult {
  stream: MediaStream | null;
  warning: string | null;
  error: string | null;
  permissionStatus?: PermissionResult;
}

async function requestDeviceUserMedia(
  wantAudio: boolean,
  wantVideo: boolean
): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('Camera or microphone capture is not available on this device.');
  }

  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: wantAudio
        ? {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        : false,
      video: wantVideo
        ? {
            facingMode: 'user',
          }
        : false,
    });
  } catch (err) {
    const errName =
      err && typeof err === 'object' && 'name' in err
        ? String((err as { name?: unknown }).name || '')
        : '';
    if (errName === 'OverconstrainedError' || errName === 'TypeError') {
      return navigator.mediaDevices.getUserMedia({
        audio: wantAudio,
        video: wantVideo,
      });
    }
    throw err;
  }
}

export async function acquireCallMediaStream(options: {
  isAudioOnly: boolean;
  isVideoOff?: boolean;
}): Promise<AcquiredMediaResult> {
  const wantVideo = !options.isAudioOnly && !options.isVideoOff;

  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      warning: null,
      error: 'Camera or microphone capture is not available on this device.',
      permissionStatus: 'denied',
    };
  }

  // Request microphone permission first (RECORD_AUDIO on Android) before starting call media
  const micStatus = await requestPermission('microphone');
  if (micStatus !== 'granted') {
    return {
      stream: null,
      warning: null,
      error: formatMediaPermissionError(
        Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
        { requestedVideo: false, status: micStatus }
      ),
      permissionStatus: micStatus,
    };
  }

  let canAttemptVideo = wantVideo;
  let cameraStatus: PermissionResult = 'granted';
  if (wantVideo) {
    cameraStatus = await requestPermission('camera');
    if (cameraStatus !== 'granted') {
      canAttemptVideo = false;
    }
  }

  if (canAttemptVideo) {
    try {
      const fullStream = await requestDeviceUserMedia(true, true);
      return {
        stream: fullStream,
        warning: null,
        error: null,
        permissionStatus: 'granted',
      };
    } catch (videoErr) {
      // Camera failed or was declined; try acquiring microphone audio alone
      try {
        const audioOnlyStream = await requestDeviceUserMedia(true, false);
        return {
          stream: audioOnlyStream,
          warning:
            'Camera access was denied. Connected with live microphone audio.',
          error: null,
          permissionStatus: 'granted',
        };
      } catch (audioErr) {
        return {
          stream: null,
          warning: null,
          error: formatMediaPermissionError(audioErr || videoErr, {
            requestedVideo: true,
            status: 'denied',
          }),
          permissionStatus: 'denied',
        };
      }
    }
  }

  try {
    const audioStream = await requestDeviceUserMedia(true, false);
    return {
      stream: audioStream,
      warning:
        wantVideo && cameraStatus !== 'granted'
          ? 'Camera access was denied. Connected with live microphone audio.'
          : null,
      error: null,
      permissionStatus: 'granted',
    };
  } catch (audioErr) {
    return {
      stream: null,
      warning: null,
      error: formatMediaPermissionError(audioErr, {
        requestedVideo: wantVideo,
        status: 'denied',
      }),
      permissionStatus: 'denied',
    };
  }
}

export async function acquireVoiceNoteStream(): Promise<{
  stream: MediaStream | null;
  error: string | null;
  permissionStatus?: PermissionResult;
}> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === 'undefined'
  ) {
    return {
      stream: null,
      error: 'Voice recording is not available on this device.',
      permissionStatus: 'denied',
    };
  }

  const micStatus = await requestPermission('microphone');
  if (micStatus !== 'granted') {
    return {
      stream: null,
      error: formatMediaPermissionError(
        Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
        { requestedVideo: false, status: micStatus }
      ),
      permissionStatus: micStatus,
    };
  }

  try {
    const stream = await requestDeviceUserMedia(true, false);
    return { stream, error: null, permissionStatus: 'granted' };
  } catch (err) {
    return {
      stream: null,
      error: formatMediaPermissionError(err, {
        requestedVideo: false,
        status: 'denied',
      }),
      permissionStatus: 'denied',
    };
  }
}

interface PendingPreacquiredCallMedia {
  isAudioOnly: boolean;
  createdAtMs: number;
  promise: Promise<AcquiredMediaResult>;
}

let pendingPreacquiredMedia: PendingPreacquiredCallMedia | null = null;

/**
 * Initiates media capture synchronously inside a user tap/click handler so iOS Safari,
 * WKWebView, and Android Chrome/WebView preserve transient user gesture activation.
 */
export function preacquireCallMediaStream(
  isAudioOnly: boolean
): Promise<AcquiredMediaResult> {
  releasePreacquiredCallMediaStream();
  const promise = acquireCallMediaStream({ isAudioOnly, isVideoOff: isAudioOnly });
  pendingPreacquiredMedia = {
    isAudioOnly,
    createdAtMs: Date.now(),
    promise,
  };
  return promise;
}

export function consumePreacquiredCallMediaStream(
  isAudioOnly: boolean
): Promise<AcquiredMediaResult> | null {
  if (!pendingPreacquiredMedia) return null;
  const entry = pendingPreacquiredMedia;
  pendingPreacquiredMedia = null;
  if (
    entry.isAudioOnly !== isAudioOnly ||
    Date.now() - entry.createdAtMs > 15_000
  ) {
    void entry.promise.then((res) => {
      if (res.stream) {
        for (const t of res.stream.getTracks()) t.stop();
      }
    });
    return null;
  }
  return entry.promise;
}

export function releasePreacquiredCallMediaStream(): void {
  if (!pendingPreacquiredMedia) return;
  const entry = pendingPreacquiredMedia;
  pendingPreacquiredMedia = null;
  void entry.promise.then((res) => {
    if (res.stream) {
      for (const t of res.stream.getTracks()) t.stop();
    }
  });
}
