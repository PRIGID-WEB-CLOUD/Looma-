import type { ReactNode } from 'react';

interface SettingsSectionProps {
  title?: string;
  id?: string;
  children: ReactNode;
  className?: string;
}

export function SettingsSection({
  title,
  id,
  children,
  className = '',
}: SettingsSectionProps) {
  const headingId = id || (title ? `settings-section-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined);

  return (
    <section
      aria-labelledby={headingId}
      className={`pt-5 pb-1 ${className}`}
    >
      {title && (
        <h2
          id={headingId}
          className="px-4 sm:px-5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          {title}
        </h2>
      )}
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-y border-slate-200/80 dark:border-slate-800/80">
        {children}
      </div>
    </section>
  );
}
