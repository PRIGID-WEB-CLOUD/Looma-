import { getRequiredListenSeconds } from './musicStudioAnalytics';

/**
 * Pure playback progress tracker that counts only real elapsed listening seconds.
 * Seeking forward, paused audio, muted audio, or hidden tabs cannot fake qualification.
 */
export interface QualifiedPlayTracker {
  tick: (params: {
    nowMs: number;
    isPlaying: boolean;
    isMuted: boolean;
    isVisible: boolean;
  }) => { reached: boolean; listenedSeconds: number; requiredSeconds: number };
  pause: () => void;
  reset: (durationSeconds: number, clipDurationSeconds?: number, minListenSeconds?: number) => void;
  getState: () => { listenedSeconds: number; requiredSeconds: number; reported: boolean };
}

export function createQualifiedPlayTracker(params: {
  durationSeconds: number;
  clipDurationSeconds?: number;
  minListenSeconds?: number;
}): QualifiedPlayTracker {
  let requiredSeconds = getRequiredListenSeconds(
    params.durationSeconds,
    params.clipDurationSeconds,
    params.minListenSeconds
  );
  let accumulatedMs = 0;
  let lastTickMs: number | null = null;
  let reported = false;

  return {
    tick({ nowMs, isPlaying, isMuted, isVisible }) {
      if (reported || !isPlaying || isMuted || !isVisible) {
        lastTickMs = null;
        return {
          reached: false,
          listenedSeconds: Math.floor(accumulatedMs / 1000),
          requiredSeconds,
        };
      }
      if (lastTickMs === null) {
        lastTickMs = nowMs;
        return {
          reached: false,
          listenedSeconds: Math.floor(accumulatedMs / 1000),
          requiredSeconds,
        };
      }
      // Cap each step at 2s so suspended timers or manual seeks cannot jump past 30s
      const deltaMs = Math.max(0, Math.min(2000, nowMs - lastTickMs));
      lastTickMs = nowMs;
      accumulatedMs += deltaMs;
      const listenedSeconds = Math.floor(accumulatedMs / 1000);
      if (listenedSeconds >= requiredSeconds) {
        reported = true;
        return { reached: true, listenedSeconds, requiredSeconds };
      }
      return { reached: false, listenedSeconds, requiredSeconds };
    },
    pause() {
      lastTickMs = null;
    },
    reset(durationSeconds, clipDurationSeconds, minListenSeconds) {
      requiredSeconds = getRequiredListenSeconds(
        durationSeconds,
        clipDurationSeconds,
        minListenSeconds
      );
      accumulatedMs = 0;
      lastTickMs = null;
      reported = false;
    },
    getState() {
      return {
        listenedSeconds: Math.floor(accumulatedMs / 1000),
        requiredSeconds,
        reported,
      };
    },
  };
}
