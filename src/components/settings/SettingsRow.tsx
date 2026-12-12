import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

interface SettingsRowProps {
  label: string;
  description?: string;
  value?: string;
  icon?: ReactNode;
  onClick?: () => void;
  showChevron?: boolean;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  trailing?: ReactNode;
  testId?: string;
  ariaLabel?: string;
}

export function SettingsRow({
  label,
  description,
  value,
  icon,
  onClick,
  showChevron = true,
  tone = 'default',
  disabled = false,
  trailing,
  testId,
  ariaLabel,
}: SettingsRowProps) {
  const isInteractive = Boolean(onClick) && !disabled;
  const labelClasses =
    tone === 'danger'
      ? 'text-red-600 dark:text-red-400'
      : 'text-slate-900 dark:text-slate-100';

  const content = (
    <>
      {icon && (
        <span
          aria-hidden="true"
          className={`shrink-0 flex items-center justify-center ${
            tone === 'danger'
              ? 'text-red-600 dark:text-red-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {icon}
        </span>
      )}
      <span className="flex-1 min-w-0 text-left">
        <span className={`block text-sm font-medium leading-snug ${labelClasses}`}>
          {label}
        </span>
        {description && (
          <span className="block text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
            {description}
          </span>
        )}
      </span>
      {value && (
        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400 max-w-[140px] truncate">
          {value}
        </span>
      )}
      {trailing}
      {showChevron && onClick && (
        <ChevronRight
          className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        />
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel || label}
        data-testid={testId}
        className={`w-full min-h-[52px] px-4 sm:px-5 py-3 flex items-center gap-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-600 ${
          isInteractive
            ? 'hover:bg-slate-50 dark:hover:bg-slate-900/70 active:bg-slate-100 dark:active:bg-slate-900 cursor-pointer'
            : 'opacity-50 cursor-not-allowed'
        }`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      data-testid={testId}
      className="w-full min-h-[52px] px-4 sm:px-5 py-3 flex items-center gap-3.5"
    >
      {content}
    </div>
  );
}
