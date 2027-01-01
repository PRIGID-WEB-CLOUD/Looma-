/**
 * Shared mobile-safe and desktop-safe HTML5 audio playback helpers.
 * Handles iOS Safari / Android Chrome / desktop quirks:
 * - playsinline attributes for inline playback on mobile WebViews & Safari
 * - deferred seeking until HAVE_METADATA so src changes never fail or lose start offset
 * - request-id guarded play() error classification (ignores AbortError from fast track switches)
 * - safe volume assignment (iOS Safari treats volume as read-only)
 */

export interface AudioErrorClassification {
  ignored: boolean;
  message: string;
}

export function classifyAudioPlaybackError(err: unknown): AudioErrorClassification {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: string }).name)
      : '';

  if (name === 'AbortError') {
    return { ignored: true, message: '' };
  }

  if (name === 'NotAllowedError') {
    return {
      ignored: false,
      message: 'Playback was paused by your browser. Tap play again to listen.',
    };
  }

  if (name === 'NotSupportedError' || name === 'SyntaxError') {
    return {
      ignored: false,
      message: 'This audio preview could not be loaded.',
    };
  }

  return {
    ignored: false,
    message: 'Unable to play this audio preview right now.',
  };
}

export function configureInlineAudioElement(
  audio: HTMLAudioElement,
  preloadMode: 'none' | 'metadata' | 'auto' = 'metadata'
): HTMLAudioElement {
  audio.preload = preloadMode;
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  return audio;
}

export function applySafeAudioVolume(
  audio: HTMLAudioElement,
  volume: number,
  muted: boolean
): void {
  try {
    audio.muted = muted;
  } catch {
    // Ignore restricted environments
  }
  try {
    const clamped = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
    audio.volume = muted ? 0 : clamped;
  } catch {
    // iOS Safari treats HTMLMediaElement.volume as read-only
  }
}

export function seekAudioIfReady(
  audio: HTMLAudioElement,
  targetSeconds: number
): boolean {
  const safeTarget = Number.isFinite(targetSeconds) ? Math.max(0, targetSeconds) : 0;
  if (audio.readyState < 1) {
    return false;
  }
  try {
    const maxSeek =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? Math.max(0, audio.duration - 0.25)
        : safeTarget;
    audio.currentTime = Math.min(safeTarget, maxSeek);
    return true;
  } catch {
    return false;
  }
}

export function setAudioSourceIfChanged(
  audio: HTMLAudioElement,
  url: string
): boolean {
  const normalizedUrl = url.trim();
  const previousUrl = audio.getAttribute('data-track-src') || '';
  if (previousUrl === normalizedUrl && normalizedUrl.length > 0) {
    return false;
  }
  audio.setAttribute('data-track-src', normalizedUrl);
  audio.src = normalizedUrl;
  return true;
}
