import type { ReactNode } from 'react';

interface SettingsEmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  testId?: string;
}

export function SettingsEmptyState({
  icon,
  title,
  description,
  action,
  testId,
}: SettingsEmptyStateProps) {
  return (
    <div
      data-testid={testId}
      className="py-14 px-6 flex flex-col items-center text-center"
    >
      {icon && (
        <div
          aria-hidden="true"
          className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 flex items-center justify-center mb-3.5"
        >
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </p>
      {description && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
