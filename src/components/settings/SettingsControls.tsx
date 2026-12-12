import type { ReactNode } from 'react';

interface SettingsSwitchRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export function SettingsSwitchRow({
  id,
  label,
  description,
  checked,
  disabled = false,
  onToggle,
}: SettingsSwitchRowProps) {
  return (
    <div
      className={`min-h-[56px] py-3.5 flex items-center justify-between gap-4 transition-opacity ${
        disabled ? 'opacity-45' : ''
      }`}
    >
      <div className="min-w-0">
        <label
          htmlFor={id}
          className={`block text-sm font-medium text-slate-900 dark:text-slate-100 ${
            disabled ? 'cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          {label}
        </label>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={onToggle}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        } ${
          checked
            ? 'bg-blue-600 dark:bg-blue-500'
            : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export interface SettingsSegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SettingsSegmentedControlProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: SettingsSegmentedOption<T>[];
  onChange: (value: T) => void;
  testId?: string;
}

export function SettingsSegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  testId,
}: SettingsSegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      data-testid={testId}
      className="grid bg-slate-100 dark:bg-slate-900 p-1 rounded-xl gap-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`min-h-[44px] px-2.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              active
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {option.icon}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
