import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from '../../types/social';
import { SettingsSegmentedControl } from './SettingsControls';
import { SettingsSubScreen } from './SettingsSubScreen';

interface AppearanceScreenProps {
  themePreference: ThemePreference;
  onSetTheme: (theme: ThemePreference) => void;
  onBack: () => void;
}

export function AppearanceScreen({
  themePreference,
  onSetTheme,
  onBack,
}: AppearanceScreenProps) {
  return (
    <SettingsSubScreen
      title="Appearance"
      onBack={onBack}
      testId="settings-appearance-screen"
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Choose how Looma looks on this device. System matches your device theme automatically.
        </p>

        <SettingsSegmentedControl<ThemePreference>
          ariaLabel="Theme preference"
          testId="settings-appearance-control"
          value={themePreference}
          onChange={(next) => onSetTheme(next)}
          options={[
            {
              value: 'light',
              label: 'Light',
              icon: <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />,
            },
            {
              value: 'dark',
              label: 'Dark',
              icon: <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />,
            },
            {
              value: 'system',
              label: 'System',
              icon: <Monitor className="w-4 h-4 shrink-0" aria-hidden="true" />,
            },
          ]}
        />
      </div>
    </SettingsSubScreen>
  );
}
