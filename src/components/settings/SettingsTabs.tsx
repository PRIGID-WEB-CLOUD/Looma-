export interface SettingsTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface SettingsTabsProps<T extends string> {
  tabs: SettingsTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  testId?: string;
}

export function SettingsTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = 'Settings tabs',
  testId,
}: SettingsTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
      className="flex border-b border-slate-200 dark:border-slate-800"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`flex-1 min-h-[48px] px-3 text-sm font-medium relative inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              active
                ? 'text-slate-900 dark:text-white font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && tab.count > 0 && (
              <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                ({tab.count})
              </span>
            )}
            {active && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-4 right-4 h-0.5 rounded-full bg-slate-900 dark:bg-white"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
