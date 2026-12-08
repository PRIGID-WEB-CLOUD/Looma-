export type PullGestureAxis = 'pending' | 'vertical-pull' | 'ignore';

export type PullRefreshStatus = 'idle' | 'pulling' | 'ready' | 'refreshing';

export const PULL_TO_REFRESH_DEFAULTS = {
  triggerThresholdPx: 64,
  maxPullPx: 108,
  activationSlopPx: 8,
  refreshHoldPx: 52,
} as const;

/**
 * Determines whether a touch gesture is a vertical pull-to-refresh gesture,
 * still within deadzone slop, or should be ignored (upward scroll or horizontal swipe).
 */
export function resolvePullGestureAxis(
  deltaX: number,
  deltaY: number,
  activationSlopPx: number = PULL_TO_REFRESH_DEFAULTS.activationSlopPx
): PullGestureAxis {
  const distance = Math.hypot(deltaX, deltaY);
  if (distance < activationSlopPx) {
    return 'pending';
  }
  if (deltaY <= 0) {
    return 'ignore';
  }
  // Yield decisively to horizontal swipes (e.g., SwipeableRow actions, story rails)
  if (Math.abs(deltaX) >= Math.abs(deltaY) * 0.85) {
    return 'ignore';
  }
  return 'vertical-pull';
}

/**
 * Smooth asymptotic rubber-band damping curve for pull-down distance.
 */
export function computeRubberBandPull(
  rawDeltaY: number,
  maxPullPx: number = PULL_TO_REFRESH_DEFAULTS.maxPullPx
): number {
  if (!Number.isFinite(rawDeltaY) || rawDeltaY <= 0 || maxPullPx <= 0) {
    return 0;
  }
  const damped = maxPullPx * (1 - Math.exp(-rawDeltaY / (maxPullPx * 1.4)));
  return Math.round(Math.min(maxPullPx, damped) * 100) / 100;
}

/**
 * Normalized 0..1 progress toward the refresh trigger threshold.
 */
export function computePullProgress(
  pullDistancePx: number,
  triggerThresholdPx: number = PULL_TO_REFRESH_DEFAULTS.triggerThresholdPx
): number {
  if (!Number.isFinite(pullDistancePx) || pullDistancePx <= 0 || triggerThresholdPx <= 0) {
    return 0;
  }
  return Math.min(1, Math.max(0, pullDistancePx / triggerThresholdPx));
}

export function shouldTriggerPullRefresh(
  pullDistancePx: number,
  triggerThresholdPx: number = PULL_TO_REFRESH_DEFAULTS.triggerThresholdPx
): boolean {
  return Number.isFinite(pullDistancePx) && pullDistancePx >= triggerThresholdPx;
}

export function resolvePullStatus({
  isRefreshing,
  pullDistancePx,
  triggerThresholdPx = PULL_TO_REFRESH_DEFAULTS.triggerThresholdPx,
}: {
  isRefreshing: boolean;
  pullDistancePx: number;
  triggerThresholdPx?: number;
}): PullRefreshStatus {
  if (isRefreshing) return 'refreshing';
  if (pullDistancePx <= 0) return 'idle';
  if (pullDistancePx >= triggerThresholdPx) return 'ready';
  return 'pulling';
}

/**
 * Verifies every scrollable element in the touch target's ancestor chain is at the very top.
 */
export function canStartPullFromScrollChain(
  scrollTops: number[],
  options?: {
    disabled?: boolean;
    isRefreshing?: boolean;
    insideBlockedTarget?: boolean;
  }
): boolean {
  if (options?.disabled || options?.isRefreshing || options?.insideBlockedTarget) {
    return false;
  }
  return scrollTops.every((top) => Number.isFinite(top) && top <= 1);
}
