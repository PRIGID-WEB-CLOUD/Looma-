import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';

interface SettingsHeaderProps {
  title: string;
  onBack: () => void;
  backLabel?: string;
  rightSlot?: ReactNode;
  testId?: string;
}

export function SettingsHeader({
  title,
  onBack,
  backLabel = 'Back',
  rightSlot,
  testId = 'settings-header',
}: SettingsHeaderProps) {
  return (
    <header
      data-testid={testId}
      className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-[var(--looma-safe-top,0px)]"
    >
      <div className="max-w-xl mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            data-testid="settings-back-button"
            className="w-12 h-12 -ml-2 rounded-full inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {title}
          </h1>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    </header>
  );
}
