/**
 * Global coordinator ensuring strictly ONE feed/detail post plays attached music at a time.
 * Also manages:
 * - stopAllActivePostAudio() for route changes, app backgrounding, calls, rooms, and voice notes
 * - sound preference (muted by default on autoplay until the user explicitly turns sound on)
 * - synced user autoplay preference (derived from videoAutoplay + dataSaver)
 * - Capacitor App pause / appStateChange + web visibilitychange / pagehide lifecycle wiring
 */

type PreemptCallback = () => void;

export const POST_VISIBILITY_THRESHOLDS = [
  0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1,
];
export const POST_AUTOPLAY_MIN_RATIO = 0.6;
export const POST_AUTOSTOP_MIN_RATIO = 0.3;

export function isPostOutOfActiveViewport(input: {
  isIntersecting: boolean;
  intersectionRatio: number;
  visibleHeightPx?: number;
  viewportHeightPx?: number;
}): boolean {
  if (!input.isIntersecting) return true;
  const viewportH = input.viewportHeightPx || 0;
  const visibleH = input.visibleHeightPx || 0;
  const tallPostStillVisible = viewportH > 0 && visibleH >= viewportH * 0.5;
  return input.intersectionRatio < POST_AUTOSTOP_MIN_RATIO && !tallPostStillVisible;
}

export function isPostEligibleForAutoplay(input: {
  isIntersecting: boolean;
  intersectionRatio: number;
  visibleHeightPx?: number;
  viewportHeightPx?: number;
}): boolean {
  if (!input.isIntersecting) return false;
  const viewportH = input.viewportHeightPx || 0;
  const visibleH = input.visibleHeightPx || 0;
  const tallPostReady = viewportH > 0 && visibleH >= viewportH * 0.6;
  return input.intersectionRatio >= POST_AUTOPLAY_MIN_RATIO || tallPostReady;
}

export interface VisiblePostCandidate {
  instanceId: string;
  postId: string;
  isIntersecting: boolean;
  intersectionRatio: number;
  visibleHeightPx: number;
  viewportHeightPx: number;
  distanceToCenterPx?: number;
}

/**
 * Selects the single most-visible active post among mounted candidates.
 * A post is eligible only when at least 60% of it (or >= 60% of viewport height for tall posts) is visible.
 */
export function selectMostVisibleActivePost(
  candidates: Iterable<VisiblePostCandidate>
): string | null {
  let best: VisiblePostCandidate | null = null;
  for (const candidate of candidates) {
    if (!isPostEligibleForAutoplay(candidate)) continue;
    if (!best) {
      best = candidate;
      continue;
    }
    const ratioDiff = candidate.intersectionRatio - best.intersectionRatio;
    if (ratioDiff > 0.01) {
      best = candidate;
      continue;
    }
    if (Math.abs(ratioDiff) <= 0.01) {
      const candDist = candidate.distanceToCenterPx ?? Number.POSITIVE_INFINITY;
      const bestDist = best.distanceToCenterPx ?? Number.POSITIVE_INFINITY;
      if (candDist + 1 < bestDist) {
        best = candidate;
        continue;
      }
      if (
        Math.abs(candDist - bestDist) <= 1 &&
        candidate.visibleHeightPx > best.visibleHeightPx
      ) {
        best = candidate;
      }
    }
  }
  return best ? best.instanceId : null;
}

const activeListeners = new Map<string, PreemptCallback>();
let currentActivePostId: string | null = null;
let gestureUnlocked = false;
let userSoundUnmuted = false;
let userSoundExplicitlyMuted = false;
let autoplayAllowed = true;
let textMusicAutoplayAllowed = true;

const visibleCandidates = new Map<string, VisiblePostCandidate>();
const overlayBlockers = new Set<string>();
const soundPreferenceSubscribers = new Set<(unmuted: boolean) => void>();
const activeVisibleSubscribers = new Set<(activeInstanceId: string | null) => void>();
const resetCycleSubscribers = new Set<() => void>();
let currentActiveVisibleInstanceId: string | null = null;
let appBackgrounded = typeof document !== 'undefined' ? Boolean(document.hidden) : false;

function notifySoundPreferenceSubscribers(): void {
  for (const cb of soundPreferenceSubscribers) {
    try {
      cb(userSoundUnmuted);
    } catch {
      // Ignore subscriber errors
    }
  }
}

function notifyActiveVisibleSubscribers(): void {
  for (const cb of activeVisibleSubscribers) {
    try {
      cb(currentActiveVisibleInstanceId);
    } catch {
      // Ignore subscriber errors
    }
  }
}

function recomputeActiveVisiblePost(): void {
  const next =
    appBackgrounded || overlayBlockers.size > 0
      ? null
      : selectMostVisibleActivePost(visibleCandidates.values());
  if (next !== currentActiveVisibleInstanceId) {
    currentActiveVisibleInstanceId = next;
    notifyActiveVisibleSubscribers();
  }
}

export function triggerActivePostDisplayReset(): void {
  for (const cb of resetCycleSubscribers) {
    try {
      cb();
    } catch {
      // Ignore reset subscriber errors
    }
  }
}

export function reportPostVisibility(candidate: VisiblePostCandidate): void {
  if (!candidate.instanceId) return;
  if (!candidate.isIntersecting || candidate.intersectionRatio <= 0) {
    visibleCandidates.delete(candidate.instanceId);
  } else {
    visibleCandidates.set(candidate.instanceId, candidate);
  }
  recomputeActiveVisiblePost();
}

export function clearPostVisibility(instanceId: string): void {
  if (!instanceId) return;
  if (visibleCandidates.delete(instanceId)) {
    recomputeActiveVisiblePost();
  }
}

export function setActivePostDisplayBlocked(blockerId: string, blocked: boolean): void {
  if (!blockerId) return;
  const changed = blocked
    ? !overlayBlockers.has(blockerId) && (overlayBlockers.add(blockerId), true)
    : overlayBlockers.delete(blockerId);
  if (changed) {
    recomputeActiveVisiblePost();
  }
}

export function getActiveVisiblePostInstanceId(): string | null {
  return currentActiveVisibleInstanceId;
}

export function subscribeActiveVisiblePost(
  cb: (activeInstanceId: string | null) => void
): () => void {
  activeVisibleSubscribers.add(cb);
  cb(currentActiveVisibleInstanceId);
  return () => {
    activeVisibleSubscribers.delete(cb);
  };
}

export function subscribeActivePostReset(cb: () => void): () => void {
  resetCycleSubscribers.add(cb);
  return () => {
    resetCycleSubscribers.delete(cb);
  };
}

export function claimActivePostAudio(postId: string, onPreempt: PreemptCallback): void {
  if (!postId) return;

  if (currentActivePostId && currentActivePostId !== postId) {
    const previousStop = activeListeners.get(currentActivePostId);
    activeListeners.delete(currentActivePostId);
    currentActivePostId = null;
    try {
      previousStop?.();
    } catch {
      // Never let a stale listener block switching active post audio
    }
  }

  currentActivePostId = postId;
  activeListeners.set(postId, onPreempt);
}

export function releaseActivePostAudio(postId: string): void {
  if (!postId) return;
  activeListeners.delete(postId);
  if (currentActivePostId === postId) {
    currentActivePostId = null;
  }
}

export function stopAllActivePostAudio(): void {
  const entries = Array.from(activeListeners.entries());
  activeListeners.clear();
  currentActivePostId = null;
  for (const [, stopFn] of entries) {
    try {
      stopFn();
    } catch {
      // Never let one failing listener block stopping remaining audio
    }
  }
  triggerActivePostDisplayReset();
}

export function getActivePostAudioId(): string | null {
  return currentActivePostId;
}

const gestureUnlockSubscribers = new Set<() => void>();
const gestureAttemptSubscribers = new Set<() => void>();

export function markAudioGestureUnlocked(): void {
  const previouslyUnlocked = gestureUnlocked;
  gestureUnlocked = true;
  if (!previouslyUnlocked) {
    for (const cb of gestureUnlockSubscribers) {
      try {
        cb();
      } catch {
        // Ignore subscriber errors
      }
    }
  }
}

export function isAudioGestureUnlocked(): boolean {
  return gestureUnlocked;
}

export function subscribeAudioGestureUnlocked(cb: () => void): () => void {
  gestureUnlockSubscribers.add(cb);
  if (gestureUnlocked) {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  }
  return () => {
    gestureUnlockSubscribers.delete(cb);
  };
}

/**
 * Fires synchronously on every valid user activation gesture (click, touchend, pointerup, keydown)
 * so blocked unmuted audio can retry immediately inside the browser's user activation stack frame.
 */
export function notifyAudioGestureAttempt(): void {
  for (const cb of gestureAttemptSubscribers) {
    try {
      cb();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeAudioGestureAttempt(cb: () => void): () => void {
  gestureAttemptSubscribers.add(cb);
  return () => {
    gestureAttemptSubscribers.delete(cb);
  };
}

/**
 * Returns whether the user has explicitly turned sound ON for autoplaying media posts.
 * Defaults to false (muted by default).
 */
export function getPostMusicSoundPreference(): boolean {
  return userSoundUnmuted;
}

export function isPostMusicExplicitlyMuted(): boolean {
  return userSoundExplicitlyMuted;
}

export function setPostMusicSoundPreference(unmuted: boolean): void {
  const next = Boolean(unmuted);
  const explicitChanged = userSoundExplicitlyMuted !== !next;
  userSoundExplicitlyMuted = !next;
  if (userSoundUnmuted !== next) {
    userSoundUnmuted = next;
    notifySoundPreferenceSubscribers();
  } else if (!next && explicitChanged) {
    notifySoundPreferenceSubscribers();
  }
}

export function subscribePostMusicSoundPreference(
  cb: (unmuted: boolean) => void
): () => void {
  soundPreferenceSubscribers.add(cb);
  return () => {
    soundPreferenceSubscribers.delete(cb);
  };
}

export const HARDWARE_VOLUME_EVENT = 'looma:hardware-volume';

export interface HardwareVolumeEventDetail {
  action: 'up' | 'down';
  volume?: number;
  maxVolume?: number;
  muted?: boolean;
}

export function handleHardwareVolumeEvent(detail?: HardwareVolumeEventDetail | null): void {
  if (!detail) return;
  if (detail.action === 'up') {
    markAudioGestureUnlocked();
    setPostMusicSoundPreference(true);
    return;
  }
  if (detail.action === 'down' && detail.muted === true) {
    setPostMusicSoundPreference(false);
  }
}

export function isPostMusicAutoplayAllowed(): boolean {
  return autoplayAllowed;
}

export function setPostMusicAutoplayAllowed(allowed: boolean): void {
  autoplayAllowed = Boolean(allowed);
}

/**
 * Lightweight audio clips on text-only posts can autoplay on mobile data too,
 * unless the user turned Data Saver ON or set Autoplay to "Never".
 */
export function isTextMusicAutoplayAllowed(): boolean {
  return textMusicAutoplayAllowed;
}

export function setTextMusicAutoplayAllowed(allowed: boolean): void {
  textMusicAutoplayAllowed = Boolean(allowed);
}

export function formatMusicAttributionText(title: string, artist: string): string {
  const cleanTitle = (title || '').trim();
  const cleanArtist = (artist || '').trim();
  if (cleanTitle && cleanArtist) return `${cleanTitle} · ${cleanArtist}`;
  if (cleanTitle) return cleanTitle;
  if (cleanArtist) return cleanArtist;
  return '';
}

export function formatArtistSongLine(artist: string, title: string): string {
  const cleanArtist = (artist || '').trim();
  const cleanTitle = (title || '').trim();
  if (cleanArtist && cleanTitle) return `${cleanArtist} • ${cleanTitle}`;
  if (cleanTitle) return cleanTitle;
  if (cleanArtist) return cleanArtist;
  return '';
}

export function formatMusicAttribution(title: string, artist: string): string {
  const text = formatMusicAttributionText(title, artist);
  return text ? `♪ ${text}` : '';
}

export function hasValidMusicAttribution(
  trackId?: string | null,
  title?: string | null,
  artist?: string | null
): boolean {
  const cleanId = (trackId || '').trim();
  const cleanTitle = (title || '').trim();
  const cleanArtist = (artist || '').trim();
  return Boolean(cleanId && (cleanTitle || cleanArtist));
}

export const OPEN_MUSIC_DETAIL_EVENT = 'looma:open-music-detail';
export const OPEN_AUDIO_SHEET_EVENT = 'looma:open-audio-sheet';

export interface OpenMusicDetailPayload {
  trackId: string;
  title?: string;
  artist?: string;
  artistId?: string;
  uploadedBy?: string;
  album?: string;
  coverUrl?: string;
  audioUrl?: string;
  durationSeconds?: number;
  clipStartSeconds?: number;
  clipEndSeconds?: number;
  explicit?: boolean;
  rightsConfirmed?: boolean;
  allowPosts?: boolean;
  isLegacy?: boolean;
}

export function dispatchOpenMusicDetail(payload: OpenMusicDetailPayload): void {
  if (typeof window === 'undefined') return;
  const cleanId = (payload.trackId || '').trim();
  if (!cleanId) return;
  stopAllActivePostAudio();
  window.dispatchEvent(
    new CustomEvent<OpenMusicDetailPayload>(OPEN_MUSIC_DETAIL_EVENT, {
      detail: { ...payload, trackId: cleanId },
    })
  );
}

export function dispatchOpenAudioSheet(payload: OpenMusicDetailPayload): void {
  if (typeof window === 'undefined') return;
  const cleanId = (payload.trackId || '').trim();
  if (!cleanId) return;
  window.dispatchEvent(
    new CustomEvent<OpenMusicDetailPayload>(OPEN_AUDIO_SHEET_EVENT, {
      detail: { ...payload, trackId: cleanId },
    })
  );
}

/**
 * Safe helper to subscribe to app backgrounding (Capacitor App pause/appStateChange + web lifecycle)
 * and browser history navigation to immediately stop & reset all active post music.
 */
export function subscribePostAudioLifecycleStops(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let disposed = false;
  const cleanups: Array<() => void> = [];

  const handleBackgroundStop = () => {
    appBackgrounded = true;
    recomputeActiveVisiblePost();
    stopAllActivePostAudio();
  };

  const handleForegroundResume = () => {
    appBackgrounded = false;
    recomputeActiveVisiblePost();
  };

  const handleVisibility = () => {
    if (document.hidden) {
      handleBackgroundStop();
    } else {
      handleForegroundResume();
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);
  cleanups.push(() => document.removeEventListener('visibilitychange', handleVisibility));

  window.addEventListener('pagehide', handleBackgroundStop);
  cleanups.push(() => window.removeEventListener('pagehide', handleBackgroundStop));

  window.addEventListener('pageshow', handleForegroundResume);
  cleanups.push(() => window.removeEventListener('pageshow', handleForegroundResume));

  window.addEventListener('popstate', stopAllActivePostAudio);
  cleanups.push(() => window.removeEventListener('popstate', stopAllActivePostAudio));

  const handleHardwareVolume = (event: Event) => {
    const customEvent = event as CustomEvent<HardwareVolumeEventDetail>;
    handleHardwareVolumeEvent(customEvent?.detail);
  };
  window.addEventListener(HARDWARE_VOLUME_EVENT, handleHardwareVolume);
  cleanups.push(() => window.removeEventListener(HARDWARE_VOLUME_EVENT, handleHardwareVolume));

  // Use genuine browser user-activation events (NOT pointerdown, which fires on scroll start and fails autoplay checks)
  const handleUserActivation = () => {
    notifyAudioGestureAttempt();
  };
  const activationEvents: Array<keyof WindowEventMap> = ['click', 'touchend', 'pointerup', 'keydown'];
  for (const eventName of activationEvents) {
    window.addEventListener(eventName, handleUserActivation, { capture: true, passive: true });
    cleanups.push(() =>
      window.removeEventListener(eventName, handleUserActivation, { capture: true })
    );
  }

  // Subscribe to Capacitor App pause / resume / appStateChange when running on native Android/iOS
  const win = window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        App?: {
          addListener?: (
            event: string,
            cb: (state?: { isActive?: boolean }) => void
          ) => Promise<{ remove?: () => void }> | { remove?: () => void };
        };
      };
    };
  };

  const registerListener = (
    addListener: (
      event: string,
      cb: (state?: { isActive?: boolean }) => void
    ) => Promise<{ remove?: () => void }> | { remove?: () => void }
  ) => {
    const attach = (eventName: string, handler: (state?: { isActive?: boolean }) => void) => {
      try {
        const res = addListener(eventName, handler);
        if (res && typeof (res as Promise<{ remove?: () => void }>).then === 'function') {
          void (res as Promise<{ remove?: () => void }>)
            .then((handle) => {
              if (disposed) {
                try {
                  handle?.remove?.();
                } catch {}
              } else if (handle?.remove) {
                cleanups.push(() => {
                  try {
                    handle.remove?.();
                  } catch {}
                });
              }
            })
            .catch(() => {});
        } else if (res && typeof (res as { remove?: () => void }).remove === 'function') {
          const handle = res as { remove?: () => void };
          cleanups.push(() => {
            try {
              handle.remove?.();
            } catch {}
          });
        }
      } catch {
        // Ignore if native plugin event is unavailable on this runtime
      }
    };

    attach('pause', handleBackgroundStop);
    attach('resume', handleForegroundResume);
    attach('appStateChange', (state) => {
      if (state && state.isActive === false) {
        handleBackgroundStop();
      } else if (state && state.isActive === true) {
        handleForegroundResume();
      }
    });
  };

  if (win.Capacitor?.isNativePlatform?.()) {
    const globalApp = win.Capacitor?.Plugins?.App;
    if (globalApp?.addListener) {
      registerListener(globalApp.addListener.bind(globalApp));
    } else {
      void import('@capacitor/app')
        .then(({ App }) => {
          if (disposed) return;
          registerListener((event, cb) => {
            if (event === 'pause') {
              return App.addListener('pause', () => cb());
            }
            if (event === 'resume') {
              return App.addListener('resume', () => cb());
            }
            return App.addListener('appStateChange', (state) => cb(state));
          });
        })
        .catch(() => {});
    }
  }

  return () => {
    disposed = true;
    for (const fn of cleanups) {
      try {
        fn();
      } catch {}
    }
  };
}

export function resetActivePostAudioForTests(): void {
  activeListeners.clear();
  currentActivePostId = null;
  gestureUnlocked = false;
  userSoundUnmuted = false;
  userSoundExplicitlyMuted = false;
  autoplayAllowed = true;
  textMusicAutoplayAllowed = true;
  visibleCandidates.clear();
  overlayBlockers.clear();
  activeVisibleSubscribers.clear();
  soundPreferenceSubscribers.clear();
  gestureUnlockSubscribers.clear();
  gestureAttemptSubscribers.clear();
  resetCycleSubscribers.clear();
  currentActiveVisibleInstanceId = null;
  appBackgrounded = false;
}
