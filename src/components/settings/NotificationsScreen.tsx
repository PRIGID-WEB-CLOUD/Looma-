import { useEffect, useState } from 'react';
import { BellOff } from 'lucide-react';
import {
  openNotificationAppSettings,
  type PushPermissionState,
} from '../../services/notifications';
import type { UserPrivateSettings } from '../../types/social';
import { resolveNotificationSectionState } from '../../utils/settingsLogic';
import { SettingsSwitchRow } from './SettingsControls';
import { SettingsSubScreen } from './SettingsSubScreen';

interface NotificationsScreenProps {
  privateSettings: UserPrivateSettings;
  pushPermission: PushPermissionState;
  onEnablePush: () => Promise<PushPermissionState>;
  onRefreshPushPermission?: () => Promise<PushPermissionState>;
  onUpdatePrivateSettings: (
    updates: Partial<UserPrivateSettings>
  ) => Promise<void>;
  onBack: () => void;
}

export function NotificationsScreen({
  privateSettings,
  pushPermission,
  onEnablePush,
  onRefreshPushPermission,
  onUpdatePrivateSettings,
  onBack,
}: NotificationsScreenProps) {
  const [requestingPush, setRequestingPush] = useState(false);
  const [notificationHint, setNotificationHint] = useState<string | null>(null);

  useEffect(() => {
    if (onRefreshPushPermission) {
      void onRefreshPushPermission();
    }
  }, [onRefreshPushPermission]);

  const notifState = resolveNotificationSectionState({
    pushEnabled: privateSettings.pushEnabled,
    permissionState: pushPermission,
  });

  const handleMasterToggle = async () => {
    setNotificationHint(null);
    if (notifState.masterChecked) {
      await onUpdatePrivateSettings({ pushEnabled: false });
      return;
    }

    if (pushPermission === 'blocked') {
      const opened = await openNotificationAppSettings();
      if (!opened) {
        setNotificationHint(
          'Notifications are blocked in your device or site settings. Enable them to receive alerts.'
        );
      }
      return;
    }

    if (pushPermission === 'denied' || pushPermission === 'default') {
      setRequestingPush(true);
      try {
        const nextPerm = await onEnablePush();
        if (nextPerm === 'blocked') {
          setNotificationHint(
            'Notifications are blocked. Tap Open Settings to enable them for Looma.'
          );
        }
      } finally {
        setRequestingPush(false);
      }
      return;
    }

    await onUpdatePrivateSettings({ pushEnabled: true });
  };

  const handleBannerAction = async () => {
    setNotificationHint(null);
    if (notifState.bannerAction === 'open_settings') {
      const opened = await openNotificationAppSettings();
      if (!opened) {
        setNotificationHint(
          'Open your device or site settings to allow notifications for Looma.'
        );
      }
      return;
    }

    setRequestingPush(true);
    try {
      if (pushPermission === 'granted' || pushPermission === 'unsupported') {
        await onUpdatePrivateSettings({ pushEnabled: true });
      } else {
        const nextPerm = await onEnablePush();
        if (nextPerm === 'blocked') {
          setNotificationHint(
            'Notifications are blocked. Tap Open Settings to enable them for Looma.'
          );
        }
      }
    } finally {
      setRequestingPush(false);
    }
  };

  const handleSubToggle = (
    key: 'notifyLikes' | 'notifyComments' | 'notifyMessages',
    nextValue: boolean
  ) => {
    if (notifState.subTogglesDisabled) return;
    void onUpdatePrivateSettings({ [key]: nextValue });
  };

  return (
    <SettingsSubScreen
      title="Notifications"
      onBack={onBack}
      testId="settings-notifications-screen"
    >
      <div className="space-y-4">
        <SettingsSwitchRow
          id="switch-notifications-master"
          label="Notifications"
          description="Show alerts while using the app."
          checked={notifState.masterChecked}
          disabled={requestingPush}
          onToggle={() => void handleMasterToggle()}
        />

        {notifState.showTurnOnBanner && (
          <div
            data-testid="notifications-turn-on-banner"
            className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <BellOff
                className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {notifState.bannerTitle}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {notifState.bannerDescription}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="notifications-banner-action"
              disabled={requestingPush}
              onClick={() => void handleBannerAction()}
              className="shrink-0 min-h-[40px] px-3.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
            >
              {requestingPush ? 'Please wait...' : notifState.bannerButtonLabel}
            </button>
          </div>
        )}

        {notificationHint && (
          <p role="status" className="text-xs text-amber-700 dark:text-amber-300">
            {notificationHint}
          </p>
        )}

        <div
          data-testid="notifications-sub-toggles"
          className="divide-y divide-slate-200/80 dark:divide-slate-800/80 border-t border-slate-200/80 dark:border-slate-800/80"
        >
          <SettingsSwitchRow
            id="switch-notify-likes"
            label="Likes"
            description="Show alerts while using the app when someone likes your posts or comments."
            checked={privateSettings.notifyLikes}
            disabled={notifState.subTogglesDisabled}
            onToggle={() =>
              handleSubToggle('notifyLikes', !privateSettings.notifyLikes)
            }
          />
          <SettingsSwitchRow
            id="switch-notify-comments"
            label="Comments"
            description="Show alerts while using the app when someone comments or replies to you."
            checked={privateSettings.notifyComments}
            disabled={notifState.subTogglesDisabled}
            onToggle={() =>
              handleSubToggle('notifyComments', !privateSettings.notifyComments)
            }
          />
          <SettingsSwitchRow
            id="switch-notify-messages"
            label="Direct messages"
            description="Show alerts while using the app when someone sends you a message."
            checked={privateSettings.notifyMessages}
            disabled={notifState.subTogglesDisabled}
            onToggle={() =>
              handleSubToggle('notifyMessages', !privateSettings.notifyMessages)
            }
          />
        </div>
      </div>
    </SettingsSubScreen>
  );
}
