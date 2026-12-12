import type {
  MessagePrivacy,
  ProfileVisibility,
  UserPrivateSettings,
} from '../../types/social';
import { SettingsSegmentedControl } from './SettingsControls';
import { SettingsSubScreen } from './SettingsSubScreen';

interface PrivacyScreenProps {
  privateSettings: UserPrivateSettings;
  onUpdatePrivateSettings: (
    updates: Partial<UserPrivateSettings>
  ) => Promise<void>;
  onBack: () => void;
}

export function PrivacyScreen({
  privateSettings,
  onUpdatePrivateSettings,
  onBack,
}: PrivacyScreenProps) {
  const handleVisibilityChange = (next: ProfileVisibility) => {
    if (next === privateSettings.profileVisibility) return;
    void onUpdatePrivateSettings({ profileVisibility: next });
  };

  const handleMessagePrivacyChange = (next: MessagePrivacy) => {
    if (next === privateSettings.messagePrivacy) return;
    void onUpdatePrivateSettings({ messagePrivacy: next });
  };

  return (
    <SettingsSubScreen
      title="Privacy"
      onBack={onBack}
      testId="settings-privacy-screen"
    >
      <div className="space-y-6">
        <div className="space-y-2.5">
          <div>
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Profile visibility
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Control who can view your profile activity and connections.
            </p>
          </div>
          <SettingsSegmentedControl<ProfileVisibility>
            ariaLabel="Profile visibility"
            testId="settings-visibility-control"
            value={privateSettings.profileVisibility}
            onChange={handleVisibilityChange}
            options={[
              { value: 'public', label: 'Public' },
              { value: 'followers', label: 'Followers only' },
            ]}
          />
        </div>

        <div className="space-y-2.5 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div>
            <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
              Who can message you
            </span>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose who can start a new direct conversation with you.
            </p>
          </div>
          <SettingsSegmentedControl<MessagePrivacy>
            ariaLabel="Who can message you"
            testId="settings-message-privacy-control"
            value={privateSettings.messagePrivacy}
            onChange={handleMessagePrivacyChange}
            options={[
              { value: 'everyone', label: 'Everyone' },
              { value: 'following', label: 'People you follow' },
            ]}
          />
        </div>
      </div>
    </SettingsSubScreen>
  );
}
