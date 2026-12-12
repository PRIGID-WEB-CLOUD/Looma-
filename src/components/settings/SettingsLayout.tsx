import type { ReactNode } from 'react';

interface SettingsLayoutProps {
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  testId?: string;
}

export function SettingsLayout({
  header,
  children,
  footer,
  testId = 'settings-screen',
}: SettingsLayoutProps) {
  return (
    <div
      data-testid={testId}
      className="min-h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {header}
      <main
        className={`flex-1 w-full max-w-xl mx-auto ${
          footer ? 'pb-6' : 'pb-[calc(2.5rem+var(--looma-safe-bottom,0px))]'
        }`}
      >
        {children}
      </main>
      {footer}
    </div>
  );
}
