import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, AlertTriangle } from 'lucide-react';
import {
  getSessionStatusSnapshot,
  startSessionNetworkMonitor,
  subscribeSessionStatus,
  verifySessionInBackground,
  type SessionStatusSnapshot,
} from '../services/sessionManager';

let mountedBarCount = 0;
const barCountListeners = new Set<(hasBar: boolean) => void>();

function registerMountedBar(): () => void {
  mountedBarCount += 1;
  barCountListeners.forEach((cb) => cb(mountedBarCount > 0));
  return () => {
    mountedBarCount = Math.max(0, mountedBarCount - 1);
    barCountListeners.forEach((cb) => cb(mountedBarCount > 0));
  };
}

let activeMonitorConsumers = 0;
let stopSharedMonitor: (() => void) | null = null;

function acquireSharedNetworkMonitor(): () => void {
  activeMonitorConsumers += 1;
  if (activeMonitorConsumers === 1) {
    stopSharedMonitor = startSessionNetworkMonitor();
  }
  return () => {
    activeMonitorConsumers = Math.max(0, activeMonitorConsumers - 1);
    if (activeMonitorConsumers === 0 && stopSharedMonitor) {
      stopSharedMonitor();
      stopSharedMonitor = null;
    }
  };
}

export interface OfflineIndicatorProps {
  variant?: 'bar' | 'floating';
  hasBottomNav?: boolean;
  forceOffline?: boolean;
  onRetry?: () => void;
  className?: string;
}

export function OfflineIndicator({
  variant = 'floating',
  hasBottomNav = true,
  forceOffline = false,
  onRetry,
  className = '',
}: OfflineIndicatorProps) {
  const [status, setStatus] = useState<SessionStatusSnapshot>(() =>
    getSessionStatusSnapshot()
  );
  const [retrying, setRetrying] = useState(false);
  const [hasBarOnScreen, setHasBarOnScreen] = useState(mountedBarCount > 0);

  useEffect(() => {
    setStatus(getSessionStatusSnapshot());
    const unsub = subscribeSessionStatus((next) => {
      setStatus(next);
      if (next.status !== 'verifying') {
        setRetrying(false);
      }
    });
    const releaseMonitor = acquireSharedNetworkMonitor();
    const unsubBar =
      variant === 'bar'
        ? registerMountedBar()
        : (() => {
            barCountListeners.add(setHasBarOnScreen);
            setHasBarOnScreen(mountedBarCount > 0);
            return () => {
              barCountListeners.delete(setHasBarOnScreen);
            };
          })();
    return () => {
      unsub();
      releaseMonitor();
      unsubBar();
    };
  }, [variant]);

  if (variant === 'floating' && hasBarOnScreen) {
    return null;
  }

  const showOfflineBanner =
    forceOffline ||
    status.status === 'offline' ||
    (status.isOffline && status.status !== 'server_error');
  const showServerErrorBanner =
    !forceOffline && status.status === 'server_error' && !status.isOffline;

  if (!showOfflineBanner && !showServerErrorBanner) {
    return null;
  }

  const handleManualRetry = () => {
    if (onRetry) {
      onRetry();
      return;
    }
    setRetrying(true);
    void verifySessionInBackground({ force: true }).finally(() => {
      setRetrying(false);
    });
  };

  if (variant === 'bar') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid={
          showServerErrorBanner ? 'session-server-error-banner' : 'offline-retry-banner'
        }
        className={`w-full shrink-0 ${className}`}
      >
        {showServerErrorBanner ? (
          <div className="bg-red-600 text-white border-b border-red-500 px-4 py-1.5 min-h-[34px] flex items-center justify-between gap-3">
            <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="text-xs font-semibold truncate">
                  Something went wrong
                </span>
              </div>
              <button
                type="button"
                onClick={handleManualRetry}
                disabled={retrying}
                className="shrink-0 min-h-[28px] px-2.5 py-0.5 rounded-lg bg-white text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-70 transition-colors"
              >
                <RefreshCw
                  className={`w-3 h-3 ${retrying ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Try Again</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-slate-900 dark:bg-slate-800 text-white border-b border-slate-700/80 px-4 py-1.5 min-h-[32px] flex items-center">
            <div className="max-w-7xl w-full mx-auto flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium truncate">
                  You&apos;re offline. Retrying...
                </span>
              </div>
              <RefreshCw
                className="w-3.5 h-3.5 text-slate-300 shrink-0 animate-spin"
                aria-hidden="true"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  const bottomOffset = hasBottomNav
    ? 'calc(3.5rem + 12px + var(--looma-safe-bottom, 0px))'
    : 'calc(12px + var(--looma-safe-bottom, 0px))';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={showServerErrorBanner ? 'session-server-error-banner' : 'offline-retry-banner'}
      className={`fixed left-1/2 -translate-x-1/2 z-[75] w-[calc(100%-1.5rem)] max-w-md pointer-events-auto ${className}`}
      style={{ bottom: bottomOffset }}
    >
      {showServerErrorBanner ? (
        <div className="rounded-2xl bg-red-600 text-white shadow-lg border border-red-500 px-3.5 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold truncate">
              Something went wrong
            </span>
          </div>
          <button
            type="button"
            onClick={handleManualRetry}
            disabled={retrying}
            className="shrink-0 min-h-[32px] px-3 py-1 rounded-xl bg-white text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-70 transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Try Again</span>
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-lg border border-slate-700/80 px-3.5 py-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-medium truncate">
              You&apos;re offline. Retrying...
            </span>
          </div>
          <RefreshCw
            className="w-3.5 h-3.5 text-slate-300 shrink-0 animate-spin"
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}
