import type {
  UserPrivateSettings,
  VideoAutoplayPreference,
} from '../../types/social';
import { normalizeVideoAutoplay } from '../../utils/settingsLogic';
import {
  SettingsSegmentedControl,
  SettingsSwitchRow,
} from './SettingsControls';
import { SettingsSubScreen } from './SettingsSubScreen';

interface MediaPreferencesScreenProps {
  privateSettings: UserPrivateSettings;
  onUpdatePrivateSettings: (
    updates: Partial<UserPrivateSettings>
  ) => Promise<void>;
  onBack: () => void;
}

export function MediaPreferencesScreen({
  privateSettings,
  onUpdatePrivateSettings,
  onBack,
}: MediaPreferencesScreenProps) {
  const dataSaver = Boolean(privateSettings.dataSaver);
  const videoAutoplay = normalizeVideoAutoplay(privateSettings.videoAutoplay);

  const handleToggleDataSaver = () => {
    void onUpdatePrivateSettings({ dataSaver: !dataSaver });
  };

  const handleAutoplayChange = (next: VideoAutoplayPreference) => {
    if (next === videoAutoplay) return;
    void onUpdatePrivateSettings({ videoAutoplay: next });
  };

  return (
    <SettingsSubScreen
      title="Media"
      onBack={onBack}
      testId="settings-media-screen"
    >
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        <div className="pb-4">
          <SettingsSwitchRow
            id="switch-media-data-saver"
            label="Data saver"
            description="Reduce preloading and pause automatic video playback to use less mobile data."
            checked={dataSaver}
            onToggle={handleToggleDataSaver}
          />
        </div>

        <div className="pt-5 space-y-2.5">
          <div>
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Video autoplay
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose when videos in your feed start playing automatically.
            </p>
          </div>
          <SettingsSegmentedControl<VideoAutoplayPreference>
            ariaLabel="Video autoplay"
            testId="settings-video-autoplay-control"
            value={videoAutoplay}
            onChange={handleAutoplayChange}
            options={[
              { value: 'wifi', label: 'Wi-Fi only' },
              { value: 'always', label: 'Always' },
              { value: 'never', label: 'Never' },
            ]}
          />
          {dataSaver && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Data saver is on, so videos will wait until you tap play.
            </p>
          )}
        </div>
      </div>
    </SettingsSubScreen>
  );
}
