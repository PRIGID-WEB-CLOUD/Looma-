import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, AlertTriangle } from 'lucide-react';
import {
  getSessionStatusSnapshot,
  startSessionNetworkMonitor,
  subscribeSessionStatus,
  verifySessionInBackground,
  type SessionStatusSnapshot,
} from '../services/sessionManager';

export function OfflineIndicator() {
  const [status, setStatus] = useState<SessionStatusSnapshot>(() =>
    getSessionStatusSnapshot()
  );
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    setStatus(getSessionStatusSnapshot());
    const unsub = subscribeSessionStatus((next) => {
      setStatus(next);
      if (next.status !== 'verifying') {
        setRetrying(false);
      }
    });
    const stopNetwork = startSessionNetworkMonitor();
    return () => {
      unsub();
      stopNetwork();
    };
  }, []);

  const showOfflineBanner =
    status.status === 'offline' || (status.isOffline && status.status !== 'server_error');
  const showServerErrorBanner =
    status.status === 'server_error' && !status.isOffline;

  if (!showOfflineBanner && !showServerErrorBanner) {
    return null;
  }

  const handleManualRetry = () => {
    setRetrying(true);
    void verifySessionInBackground({ force: true }).finally(() => {
      setRetrying(false);
    });
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={showServerErrorBanner ? 'session-server-error-banner' : 'offline-retry-banner'}
      className="fixed left-1/2 -translate-x-1/2 z-[75] w-[calc(100%-1.5rem)] max-w-md pointer-events-auto"
      style={{ bottom: 'calc(4.35rem + var(--looma-safe-bottom, 0px))' }}
    >
      {showServerErrorBanner ? (
        <div className="rounded-2xl bg-red-600 text-white shadow-lg border border-red-500 px-3.5 py-2.5 flex items-center justify-between gap-3">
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
