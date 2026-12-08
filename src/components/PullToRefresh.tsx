import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { ArrowDown, RefreshCw } from 'lucide-react';
import {
  PULL_TO_REFRESH_DEFAULTS,
  canStartPullFromScrollChain,
  computePullProgress,
  computeRubberBandPull,
  resolvePullGestureAxis,
  resolvePullStatus,
  shouldTriggerPullRefresh,
  type PullGestureAxis,
  type PullRefreshStatus,
} from '../utils/pullToRefreshLogic';

export interface UsePullToRefreshOptions {
  mode: 'window' | 'container';
  containerRef?: RefObject<HTMLElement | null>;
  onRefresh?: () => Promise<void> | void;
  disabled?: boolean;
  triggerThresholdPx?: number;
  maxPullPx?: number;
  refreshHoldPx?: number;
}

export interface PullToRefreshState {
  pullDistance: number;
  displayHeight: number;
  progress: number;
  status: PullRefreshStatus;
  isDragging: boolean;
  isRefreshing: boolean;
}

function isBlockedPullTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '[role="dialog"], [role="alertdialog"], [data-ptr-ignore="true"], input, textarea, select, [contenteditable="true"]'
    )
  );
}

function collectScrollChainTops(
  target: EventTarget | null,
  mode: 'window' | 'container',
  containerEl: HTMLElement | null
): number[] {
  const tops: number[] = [];
  let node: HTMLElement | null = target instanceof HTMLElement ? target : null;

  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const isScrollableY =
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      node.scrollHeight > node.clientHeight + 1;
    if (isScrollableY) {
      tops.push(node.scrollTop);
    }
    if (mode === 'container' && node === containerEl) {
      break;
    }
    node = node.parentElement;
  }

  if (mode === 'container') {
    tops.push(containerEl ? containerEl.scrollTop : 0);
  } else {
    tops.push(
      window.scrollY ||
        document.documentElement.scrollTop ||
        document.body.scrollTop ||
        0
    );
  }

  return tops;
}

export function usePullToRefresh({
  mode,
  containerRef,
  onRefresh,
  disabled = false,
  triggerThresholdPx = PULL_TO_REFRESH_DEFAULTS.triggerThresholdPx,
  maxPullPx = PULL_TO_REFRESH_DEFAULTS.maxPullPx,
  refreshHoldPx = PULL_TO_REFRESH_DEFAULTS.refreshHoldPx,
}: UsePullToRefreshOptions): PullToRefreshState {
  const [pullDistance, setPullDistance] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const isRefreshingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const activeTouchIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const axisRef = useRef<PullGestureAxis>('pending');

  const triggerRefresh = useCallback(async () => {
    const handler = onRefreshRef.current;
    if (!handler || isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    setIsRefreshing(true);
    pullDistanceRef.current = 0;
    setPullDistance(0);
    setIsDragging(false);

    try {
      await Promise.resolve(handler());
    } catch {
      // Keep UI responsive if network/server fetch fails while offline
    } finally {
      isRefreshingRef.current = false;
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (disabled || !onRefresh) {
      pullDistanceRef.current = 0;
      setPullDistance(0);
      setIsDragging(false);
      return;
    }

    const containerEl = mode === 'container' ? containerRef?.current ?? null : null;
    if (mode === 'container' && !containerEl) return;

    const targetEl: EventTarget = mode === 'container' && containerEl ? containerEl : window;

    const findTouch = (touches: TouchList, id: number): Touch | null => {
      for (let i = 0; i < touches.length; i += 1) {
        if (touches[i].identifier === id) return touches[i];
      }
      return null;
    };

    const resetGesture = () => {
      activeTouchIdRef.current = null;
      axisRef.current = 'pending';
      pullDistanceRef.current = 0;
      setPullDistance(0);
      setIsDragging(false);
    };

    const handleTouchStart = (event: Event) => {
      const touchEvent = event as TouchEvent;
      if (touchEvent.touches.length !== 1) {
        resetGesture();
        return;
      }

      const scrollTops = collectScrollChainTops(
        touchEvent.target,
        mode,
        containerEl
      );
      const allowed = canStartPullFromScrollChain(scrollTops, {
        disabled,
        isRefreshing: isRefreshingRef.current,
        insideBlockedTarget: isBlockedPullTarget(touchEvent.target),
      });
      if (!allowed) {
        activeTouchIdRef.current = null;
        return;
      }

      const touch = touchEvent.touches[0];
      activeTouchIdRef.current = touch.identifier;
      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      axisRef.current = 'pending';
    };

    const handleTouchMove = (event: Event) => {
      if (activeTouchIdRef.current === null) return;
      const touchEvent = event as TouchEvent;
      const touch = findTouch(touchEvent.touches, activeTouchIdRef.current);
      if (!touch) return;

      const deltaX = touch.clientX - startXRef.current;
      const deltaY = touch.clientY - startYRef.current;

      if (axisRef.current === 'pending') {
        const resolved = resolvePullGestureAxis(deltaX, deltaY);
        if (resolved === 'pending') return;
        if (resolved === 'ignore') {
          resetGesture();
          return;
        }
        // Double-check scroll position right when vertical pull activates
        const rootTop =
          mode === 'container'
            ? containerEl?.scrollTop ?? 0
            : window.scrollY || document.documentElement.scrollTop || 0;
        if (rootTop > 1) {
          resetGesture();
          return;
        }
        axisRef.current = 'vertical-pull';
        setIsDragging(true);
      }

      if (axisRef.current !== 'vertical-pull') return;

      if (deltaY <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      if (touchEvent.cancelable) {
        touchEvent.preventDefault();
      }

      const nextPull = computeRubberBandPull(deltaY, maxPullPx);
      pullDistanceRef.current = nextPull;
      setPullDistance(nextPull);
    };

    const handleTouchEnd = () => {
      if (activeTouchIdRef.current === null) return;
      const wasVerticalPull = axisRef.current === 'vertical-pull';
      const finalPull = pullDistanceRef.current;

      activeTouchIdRef.current = null;
      axisRef.current = 'pending';
      setIsDragging(false);

      if (
        wasVerticalPull &&
        shouldTriggerPullRefresh(finalPull, triggerThresholdPx)
      ) {
        void triggerRefresh();
      } else {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    targetEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    targetEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    targetEl.addEventListener('touchend', handleTouchEnd, { passive: true });
    targetEl.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      targetEl.removeEventListener('touchstart', handleTouchStart);
      targetEl.removeEventListener('touchmove', handleTouchMove);
      targetEl.removeEventListener('touchend', handleTouchEnd);
      targetEl.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [
    containerRef,
    disabled,
    maxPullPx,
    mode,
    onRefresh,
    triggerRefresh,
    triggerThresholdPx,
  ]);

  const status = resolvePullStatus({
    isRefreshing,
    pullDistancePx: pullDistance,
    triggerThresholdPx,
  });
  const progress = computePullProgress(pullDistance, triggerThresholdPx);
  const displayHeight = isRefreshing ? refreshHoldPx : pullDistance;

  return {
    pullDistance,
    displayHeight,
    progress,
    status,
    isDragging,
    isRefreshing,
  };
}

export function PullToRefreshIndicator({
  state,
  className = '',
}: {
  state: PullToRefreshState;
  className?: string;
}) {
  const { displayHeight, progress, status, isDragging } = state;
  const visible = displayHeight > 1 || status === 'refreshing';

  const label =
    status === 'refreshing'
      ? 'Refreshing...'
      : status === 'ready'
        ? 'Release to refresh'
        : 'Pull to refresh';

  return (
    <div
      data-testid="pull-to-refresh-indicator"
      data-ptr-state={status}
      aria-live="polite"
      aria-hidden={!visible}
      className={`w-full overflow-hidden flex items-center justify-center select-none pointer-events-none shrink-0 ${className}`}
      style={{
        height: `${displayHeight}px`,
        transition: isDragging
          ? 'none'
          : 'height 220ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <div
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200/85 dark:border-slate-800 shadow-sm text-xs font-semibold text-slate-700 dark:text-slate-200"
        style={{
          opacity: status === 'refreshing' ? 1 : Math.min(1, progress * 1.25),
          transform: `translate3d(0, ${visible ? 0 : -8}px, 0) scale(${
            status === 'refreshing' ? 1 : 0.9 + progress * 0.1
          })`,
          transition: isDragging
            ? 'none'
            : 'opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {status === 'refreshing' ? (
          <RefreshCw
            className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin shrink-0"
            aria-hidden="true"
          />
        ) : (
          <ArrowDown
            className={`w-3.5 h-3.5 shrink-0 transition-colors ${
              status === 'ready'
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
            style={{
              transform: `rotate(${Math.round(progress * 180)}deg)`,
            }}
            aria-hidden="true"
          />
        )}
        <span>{label}</span>
      </div>
    </div>
  );
}
