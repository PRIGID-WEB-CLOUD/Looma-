import { useState } from 'react';
import { AlertCircle, Check, Trash2 } from 'lucide-react';
import { clearTemporaryAppCache } from '../../utils/clientCache';
import { formatClearedCacheSize } from '../../utils/settingsLogic';
import { SettingsConfirmDialog } from './SettingsConfirmDialog';
import { SettingsSubScreen } from './SettingsSubScreen';

interface ClearCacheScreenProps {
  onBack: () => void;
}

export function ClearCacheScreen({ onBack }: ClearCacheScreenProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearedMessage, setClearedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleConfirmClear = async () => {
    if (clearing) return;
    setError(null);
    setClearedMessage(null);
    setClearing(true);
    try {
      const result = await clearTemporaryAppCache();
      const formatted = formatClearedCacheSize(result.clearedBytes);
      setClearedMessage(
        result.clearedBytes > 0
          ? `Cleared ${formatted} of temporary cached files.`
          : 'Temporary cache is already clean (0 KB cleared).'
      );
      setConfirmOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to clear temporary cache right now.'
      );
      setConfirmOpen(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <SettingsSubScreen
      title="Clear cache"
      onBack={onBack}
      testId="settings-clear-cache-screen"
    >
      <div className="space-y-5">
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Remove temporary cached files stored on this device to free space or refresh loaded assets. Your posts, account information, and login session will not be affected.
        </p>

        {clearedMessage && (
          <div
            role="status"
            data-testid="clear-cache-result"
            className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{clearedMessage}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          data-testid="open-clear-cache-confirm"
          onClick={() => setConfirmOpen(true)}
          className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Trash2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
          <span>Clear cache</span>
        </button>
      </div>

      <SettingsConfirmDialog
        open={confirmOpen}
        title="Clear cache"
        description="Clear temporary cached files? Your posts, account information and login session will not be affected."
        confirmLabel={clearing ? 'Clearing...' : 'Clear cache'}
        loading={clearing}
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmOpen(false)}
        testId="clear-cache-confirm-dialog"
      />
    </SettingsSubScreen>
  );
}
