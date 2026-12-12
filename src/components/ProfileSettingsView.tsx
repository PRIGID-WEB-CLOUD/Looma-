import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  BellOff,
  Camera,
  Check,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Sun,
} from 'lucide-react';
import {
  openNotificationAppSettings,
  type PushPermissionState,
} from '../services/notifications';
import type {
  MessagePrivacy,
  ProfileVisibility,
  ThemeMode,
  ThemePreference,
  UserPrivateSettings,
  UserProfile,
  VerificationRequest,
} from '../types/social';
import { RequestVerificationModal } from './RequestVerificationModal';
import {
  deleteUploadedMedia,
  uploadMediaToCloudflareR2,
} from '../services/storage';
import { validateProfileInput } from '../utils/socialLogic';
import { isNativePlatformRuntime } from '../utils/permissions';
import {
  canSubmitAccountDeletion,
  hasUnsavedProfileChanges,
  isBareCountryLocation,
  normalizeHandleDraft,
  resolveNotificationSectionState,
  sanitizeCityNeighborhoodLocation,
  validateHandleDraft,
  type DeleteConfirmationMethod,
  type HandleAvailabilityStatus,
} from '../utils/settingsLogic';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';
import type { LegalDocId } from '../utils/legalLogic';

interface ProfileSettingsViewProps {
  profile: UserProfile;
  privateSettings: UserPrivateSettings;
  accountEmail?: string | null;
  hasPasswordProvider?: boolean;
  theme: ThemeMode;
  themePreference: ThemePreference;
  pushPermission: PushPermissionState;
  categories?: string[];
  onSetTheme: (theme: ThemePreference) => void;
  onEnablePush: () => Promise<PushPermissionState>;
  onRefreshPushPermission?: () => Promise<PushPermissionState>;
  onCheckHandleAvailability?: (handle: string) => Promise<'available' | 'taken'>;
  onLogout: () => Promise<void>;
  onDeleteAccount?: (options?: { password?: string }) => Promise<void>;
  onOpenLegal?: (docId: LegalDocId) => void;
  onUpdateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onUpdatePrivateSettings: (
    updates: Partial<UserPrivateSettings>
  ) => Promise<void>;
  onBack: () => void;
  userVerificationRequest?: VerificationRequest | null;
  onSubmitVerificationRequest?: (
    reason: string,
    links: string[],
    documentUrls?: string[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onResubmitVerificationRequest?: (
    requestId: string,
    reason: string,
    links: string[],
    documentUrls?: string[]
  ) => Promise<{ ok: boolean; error?: string }>;
}

interface SwitchRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

function SwitchRow({
  id,
  label,
  description,
  checked,
  disabled = false,
  onToggle,
}: SwitchRowProps) {
  return (
    <div
      className={`flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0 transition-opacity ${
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

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  testId?: string;
}

function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  testId,
}: SegmentedControlProps<T>) {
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
            className={`min-h-[40px] px-2.5 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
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

async function dataUrlToImageFile(
  dataUrl: string,
  format: string = 'jpeg'
): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const safeExt = format.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  const mime = blob.type || `image/${safeExt === 'jpg' ? 'jpeg' : safeExt}`;
  return new File([blob], `avatar_${Date.now()}.${safeExt}`, { type: mime });
}

export function ProfileSettingsView({
  profile,
  privateSettings,
  accountEmail,
  hasPasswordProvider = false,
  theme,
  themePreference,
  pushPermission,
  categories = [],
  onSetTheme,
  onEnablePush,
  onRefreshPushPermission,
  onCheckHandleAvailability,
  onLogout,
  onDeleteAccount,
  onOpenLegal,
  onUpdateProfile,
  onUpdatePrivateSettings,
  onBack,
  userVerificationRequest,
  onSubmitVerificationRequest,
  onResubmitVerificationRequest,
}: ProfileSettingsViewProps) {
  const savedCleanLocation = useMemo(
    () => sanitizeCityNeighborhoodLocation(profile.location),
    [profile.location]
  );

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(normalizeHandleDraft(profile.handle));
  const [location, setLocation] = useState(savedCleanLocation);
  const [bio, setBio] = useState(profile.bio);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [interests, setInterests] = useState<string[]>(profile.interests);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);

  const [handleStatus, setHandleStatus] =
    useState<HandleAvailabilityStatus>('unchanged');
  const [handleStatusMessage, setHandleStatusMessage] = useState<string | null>(
    null
  );
  const handleCheckSeqRef = useRef(0);

  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [avatarNotice, setAvatarNotice] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notificationHint, setNotificationHint] = useState<string | null>(null);
  const [requestingPush, setRequestingPush] = useState(false);

  const [loggingOut, setLoggingOut] = useState(false);
  const [showDeletePanel, setShowDeletePanel] = useState(false);
  const [deleteMethod, setDeleteMethod] = useState<DeleteConfirmationMethod>(
    hasPasswordProvider ? 'password' : 'keyword'
  );
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(
    null
  );

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bioTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const deletePanelRef = useRef<HTMLDivElement | null>(null);
  const syncedUidRef = useRef<string>(profile.uid);
  const saveSuccessTimerRef = useRef<number | null>(null);

  const isDirty = useMemo(
    () =>
      hasUnsavedProfileChanges(
        { displayName, handle, location, bio, interests },
        {
          displayName: profile.displayName,
          handle: profile.handle,
          location: profile.location,
          bio: profile.bio,
          interests: profile.interests,
        }
      ),
    [
      bio,
      displayName,
      handle,
      interests,
      location,
      profile.bio,
      profile.displayName,
      profile.handle,
      profile.interests,
      profile.location,
    ]
  );

  // Keep local draft synced when user changes or profile updates externally while clean
  useEffect(() => {
    const uidChanged = syncedUidRef.current !== profile.uid;
    if (uidChanged) {
      syncedUidRef.current = profile.uid;
      setDisplayName(profile.displayName);
      setHandle(normalizeHandleDraft(profile.handle));
      setLocation(sanitizeCityNeighborhoodLocation(profile.location));
      setBio(profile.bio);
      setAvatarUrl(profile.avatarUrl);
      setInterests(profile.interests);
      setHandleStatus('unchanged');
      setHandleStatusMessage(null);
      return;
    }
    setAvatarUrl(profile.avatarUrl);
  }, [
    profile.avatarUrl,
    profile.bio,
    profile.displayName,
    profile.handle,
    profile.interests,
    profile.location,
    profile.uid,
  ]);

  useEffect(() => {
    setDeleteMethod(hasPasswordProvider ? 'password' : 'keyword');
  }, [hasPasswordProvider]);

  // Refresh OS notification permission on mount
  useEffect(() => {
    if (onRefreshPushPermission) {
      void onRefreshPushPermission();
    }
  }, [onRefreshPushPermission]);

  // Auto-grow bio textarea
  useEffect(() => {
    const el = bioTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 80)}px`;
  }, [bio]);

  // Keep delete confirmation panel visible when expanded
  useEffect(() => {
    if (showDeletePanel && deletePanelRef.current) {
      deletePanelRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [showDeletePanel]);

  // Clean up save success timer
  useEffect(() => {
    return () => {
      if (saveSuccessTimerRef.current !== null) {
        window.clearTimeout(saveSuccessTimerRef.current);
      }
    };
  }, []);

  // Live handle availability check while typing
  useEffect(() => {
    const cleanDraft = normalizeHandleDraft(handle);
    const cleanSaved = normalizeHandleDraft(profile.handle);

    if (cleanDraft === cleanSaved) {
      handleCheckSeqRef.current += 1;
      setHandleStatus('unchanged');
      setHandleStatusMessage(null);
      return;
    }

    const formatCheck = validateHandleDraft(cleanDraft);
    if (!formatCheck.valid) {
      handleCheckSeqRef.current += 1;
      setHandleStatus('invalid');
      setHandleStatusMessage(formatCheck.error || 'Invalid handle.');
      return;
    }

    if (!onCheckHandleAvailability) {
      setHandleStatus('available');
      setHandleStatusMessage(null);
      return;
    }

    const seq = ++handleCheckSeqRef.current;
    setHandleStatus('checking');
    setHandleStatusMessage('Checking availability...');

    const timer = window.setTimeout(() => {
      void onCheckHandleAvailability(cleanDraft)
        .then((result) => {
          if (handleCheckSeqRef.current !== seq) return;
          if (result === 'taken') {
            setHandleStatus('taken');
            setHandleStatusMessage(`@${cleanDraft} is already taken.`);
          } else {
            setHandleStatus('available');
            setHandleStatusMessage(`@${cleanDraft} is available.`);
          }
        })
        .catch(() => {
          if (handleCheckSeqRef.current !== seq) return;
          setHandleStatus('idle');
          setHandleStatusMessage(null);
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [handle, onCheckHandleAvailability, profile.handle]);

  const locationIsBareCountry = isBareCountryLocation(location);

  const uploadAvatarFile = async (file: File) => {
    setError(null);
    setAvatarNotice(null);
    setAvatarUploading(true);
    try {
      const previousUnsavedUrl = avatarUrl;
      const previousSavedUrl = profile.avatarUrl;
      const uploaded = await uploadMediaToCloudflareR2(file, 'avatars');
      if (uploaded.kind !== 'image') {
        void deleteUploadedMedia(uploaded.url, { ignoreNotFound: true }).catch(
          () => {}
        );
        setError('Please select a valid image file (PNG, JPG, WebP, or AVIF).');
        return;
      }
      setAvatarUrl(uploaded.url);
      await onUpdateProfile({ avatarUrl: uploaded.url });
      if (previousUnsavedUrl && previousUnsavedUrl !== previousSavedUrl) {
        void deleteUploadedMedia(previousUnsavedUrl, { ignoreNotFound: true }).catch(
          () => {}
        );
      }
      setAvatarNotice('Photo updated');
      window.setTimeout(() => setAvatarNotice(null), 2600);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to upload profile photo.'
      );
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadAvatarFile(file);
  };

  const handlePickPhoto = async () => {
    if (avatarUploading) return;
    setError(null);

    if (isNativePlatformRuntime()) {
      try {
        const photo = await CapacitorCamera.getPhoto({
          quality: 85,
          allowEditing: true,
          resultType: CameraResultType.DataUrl,
          source: CameraSource.Prompt,
          promptLabelHeader: 'Profile photo',
          promptLabelPhoto: 'Choose from library',
          promptLabelPicture: 'Take photo',
        });
        if (!photo.dataUrl) return;
        const file = await dataUrlToImageFile(
          photo.dataUrl,
          photo.format || 'jpeg'
        );
        await uploadAvatarFile(file);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (
          msg.includes('cancel') ||
          msg.includes('no image picked') ||
          msg.includes('user denied')
        ) {
          return;
        }
        // If Capacitor Camera plugin is unavailable in a webview fallback, trigger file input
      }
    }

    avatarInputRef.current?.click();
  };

  const toggleInterest = (topic: string) => {
    setSaveSuccess(false);
    setInterests((prev) => {
      if (prev.includes(topic)) {
        return prev.filter((t) => t !== topic);
      }
      if (prev.length >= 6) return prev;
      return [...prev, topic];
    });
  };

  const handleSaveProfile = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!isDirty || saving) return;

    const cleanHandle = normalizeHandleDraft(handle);
    const check = validateProfileInput(displayName, cleanHandle, bio);
    if (!check.valid) {
      setError(check.error || 'Please review your profile details.');
      return;
    }
    if (handleStatus === 'taken') {
      setError(`@${cleanHandle} is already taken. Choose another handle.`);
      return;
    }
    if (handleStatus === 'checking') {
      setError('Checking handle availability. Please wait a moment.');
      return;
    }
    if (locationIsBareCountry) {
      setError('Enter a city or neighborhood instead of a country name.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const cleanLocation = sanitizeCityNeighborhoodLocation(location);
      await onUpdateProfile({
        displayName: displayName.trim(),
        handle: cleanHandle,
        location: cleanLocation,
        bio: bio.trim(),
        interests,
      });
      setHandle(cleanHandle);
      setLocation(cleanLocation);
      setHandleStatus('unchanged');
      setHandleStatusMessage(null);
      setSaveSuccess(true);
      if (saveSuccessTimerRef.current !== null) {
        window.clearTimeout(saveSuccessTimerRef.current);
      }
      saveSuccessTimerRef.current = window.setTimeout(() => {
        setSaveSuccess(false);
      }, 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const notifState = resolveNotificationSectionState({
    pushEnabled: privateSettings.pushEnabled,
    permissionState: pushPermission,
  });

  const handleMasterNotificationToggle = async () => {
    setNotificationHint(null);
    if (notifState.masterChecked) {
      await onUpdatePrivateSettings({ pushEnabled: false });
      return;
    }

    if (pushPermission === 'blocked') {
      const opened = await openNotificationAppSettings();
      if (!opened) {
        setNotificationHint(
          'Notifications are blocked by your browser. Enable them in your site settings.'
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
            'Permission is blocked. Tap Open Settings to enable notifications.'
          );
        }
      } finally {
        setRequestingPush(false);
      }
      return;
    }

    await onUpdatePrivateSettings({ pushEnabled: true });
  };

  const handleNotificationBannerAction = async () => {
    setNotificationHint(null);
    if (notifState.bannerAction === 'open_settings') {
      const opened = await openNotificationAppSettings();
      if (!opened) {
        setNotificationHint(
          'Open your browser or device settings to allow notifications for Looma.'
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
            'Permission is blocked. Tap Open Settings to enable notifications.'
          );
        }
      }
    } finally {
      setRequestingPush(false);
    }
  };

  const handleInstantSubToggle = (
    key: 'notifyLikes' | 'notifyComments' | 'notifyMessages',
    nextValue: boolean
  ) => {
    if (notifState.subTogglesDisabled) return;
    void onUpdatePrivateSettings({ [key]: nextValue });
  };

  const handleVisibilityChange = (next: ProfileVisibility) => {
    if (next === privateSettings.profileVisibility) return;
    void onUpdatePrivateSettings({ profileVisibility: next });
  };

  const handleMessagePrivacyChange = (next: MessagePrivacy) => {
    if (next === privateSettings.messagePrivacy) return;
    void onUpdatePrivateSettings({ messagePrivacy: next });
  };

  const verificationStatus = userVerificationRequest?.status;
  const isVerificationInReview =
    verificationStatus === 'pending' || verificationStatus === 'under_review';
  const canResubmitVerification =
    verificationStatus === 'rejected' ||
    verificationStatus === 'more_info_required';

  const canDelete = canSubmitAccountDeletion({
    method: deleteMethod,
    confirmText: deleteConfirmText,
    password: deletePassword,
    hasPasswordProvider,
  });

  const canSaveProfile =
    isDirty &&
    !saving &&
    !locationIsBareCountry &&
    handleStatus !== 'taken' &&
    handleStatus !== 'invalid' &&
    handleStatus !== 'checking';

  const showSaveBar = isDirty || saving || saveSuccess;

  const displayEmail = accountEmail || privateSettings.email || '';

  return (
    <div
      data-testid="settings-screen"
      className="min-h-screen flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
    >
      {/* Single Sticky Header */}
      <header
        data-testid="settings-header"
        className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 pt-[var(--looma-safe-top,0px)]"
      >
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Profile"
            data-testid="settings-back-button"
            className="w-10 h-10 -ml-2 rounded-full inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Settings
          </h1>
        </div>
      </header>

      <form
        onSubmit={handleSaveProfile}
        className="flex-1 flex flex-col"
      >
        <div
          className={`max-w-xl w-full mx-auto px-4 sm:px-6 divide-y divide-slate-200 dark:divide-slate-800 ${
            showSaveBar
              ? 'pb-8'
              : 'pb-[calc(2.5rem+var(--looma-safe-bottom,0px))]'
          }`}
        >
          {error && (
            <div
              role="alert"
              className="py-4 border-b border-slate-200 dark:border-slate-800"
            >
              <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            </div>
          )}

          {/* Profile */}
          <section aria-labelledby="settings-heading-profile" className="py-6 space-y-5">
            <h2
              id="settings-heading-profile"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Profile
            </h2>

            {/* Centered 88px Avatar + Change photo */}
            <div className="flex flex-col items-center text-center pt-1">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileInputChange}
                className="hidden"
              />
              <button
                type="button"
                data-testid="settings-avatar-button"
                disabled={avatarUploading}
                onClick={() => void handlePickPhoto()}
                aria-label="Change profile photo"
                className="relative group rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 cursor-pointer disabled:opacity-70"
              >
                <Avatar
                  src={avatarUrl}
                  name={displayName || profile.displayName}
                  size="2xl"
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-slate-900/85 dark:bg-slate-100 text-white dark:text-slate-900 ring-2 ring-white dark:ring-slate-950 flex items-center justify-center"
                >
                  {avatarUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>

              <button
                type="button"
                data-testid="settings-change-photo-link"
                disabled={avatarUploading}
                onClick={() => void handlePickPhoto()}
                className="mt-2.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-60"
              >
                {avatarUploading ? 'Uploading photo...' : 'Change photo'}
              </button>

              {avatarNotice && (
                <p
                  role="status"
                  className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                >
                  {avatarNotice}
                </p>
              )}
            </div>

            {/* Display Name */}
            <div>
              <label
                htmlFor="settings-display-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Display name
              </label>
              <div className="relative flex items-center">
                <input
                  id="settings-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    setSaveSuccess(false);
                    setError(null);
                  }}
                  maxLength={60}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 ${
                    profile.isVerified ? 'pr-10' : ''
                  }`}
                />
                {profile.isVerified && (
                  <span
                    className="absolute right-3 inline-flex items-center"
                    data-testid="settings-name-verified-badge"
                  >
                    <VerifiedBadge size={16} />
                  </span>
                )}
              </div>
            </div>

            {/* Handle with @ prefix and live availability */}
            <div>
              <label
                htmlFor="settings-handle"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Handle
              </label>
              <div
                className={`flex items-center min-h-[44px] rounded-xl border bg-slate-50/70 dark:bg-slate-900 transition-colors focus-within:ring-2 focus-within:ring-blue-500/30 ${
                  handleStatus === 'taken' || handleStatus === 'invalid'
                    ? 'border-red-400 dark:border-red-700 focus-within:border-red-500'
                    : handleStatus === 'available'
                      ? 'border-emerald-400 dark:border-emerald-700 focus-within:border-emerald-500'
                      : 'border-slate-200 dark:border-slate-800 focus-within:border-blue-500'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="pl-3.5 pr-1 text-sm font-medium text-slate-400 dark:text-slate-500 select-none"
                >
                  @
                </span>
                <input
                  id="settings-handle"
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={handle}
                  onChange={(e) => {
                    const nextVal = e.target.value.replace(/^@+/, '');
                    setHandle(nextVal);
                    setSaveSuccess(false);
                    setError(null);
                  }}
                  maxLength={32}
                  placeholder="username"
                  className="flex-1 min-w-0 py-2.5 pr-3 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                />
                {handleStatus === 'checking' && (
                  <Loader2
                    className="w-4 h-4 mr-3 text-slate-400 animate-spin shrink-0"
                    aria-hidden="true"
                  />
                )}
                {handleStatus === 'available' && (
                  <Check
                    className="w-4 h-4 mr-3 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                )}
                {(handleStatus === 'taken' || handleStatus === 'invalid') && (
                  <AlertCircle
                    className="w-4 h-4 mr-3 text-red-500 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </div>
              {handleStatusMessage && (
                <p
                  data-testid="settings-handle-status"
                  className={`mt-1.5 text-xs ${
                    handleStatus === 'taken' || handleStatus === 'invalid'
                      ? 'text-red-600 dark:text-red-400'
                      : handleStatus === 'available'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {handleStatusMessage}
                </p>
              )}
            </div>

            {/* City or Neighborhood */}
            <div>
              <label
                htmlFor="settings-location"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                City or Neighborhood
              </label>
              <input
                id="settings-location"
                type="text"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  setSaveSuccess(false);
                  setError(null);
                }}
                maxLength={80}
                placeholder="e.g. Accra, Brooklyn, Shoreditch"
                className={`w-full min-h-[44px] px-3.5 rounded-xl border bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
                  locationIsBareCountry
                    ? 'border-red-400 dark:border-red-700 focus:border-red-500'
                    : 'border-slate-200 dark:border-slate-800 focus:border-blue-500'
                }`}
              />
              {locationIsBareCountry && (
                <p
                  data-testid="settings-location-error"
                  className="mt-1.5 text-xs text-red-600 dark:text-red-400"
                >
                  Enter a city or neighborhood instead of a country name.
                </p>
              )}
            </div>

            {/* Auto-grow Bio with 280 char counter */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="settings-bio"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Bio
                </label>
                <span
                  data-testid="settings-bio-counter"
                  className={`text-xs tabular-nums ${
                    bio.length >= 260
                      ? 'text-amber-600 dark:text-amber-400 font-medium'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {bio.length}/280
                </span>
              </div>
              <textarea
                ref={bioTextareaRef}
                id="settings-bio"
                rows={2}
                value={bio}
                onChange={(e) => {
                  setBio(e.target.value);
                  setSaveSuccess(false);
                  setError(null);
                }}
                maxLength={280}
                placeholder="Tell people a little about yourself"
                className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 resize-none overflow-hidden focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 leading-relaxed"
              />
            </div>

            {/* Optional Topics */}
            {categories.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Topics
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {interests.length}/6
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {categories.map((topic) => {
                    const selected = interests.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleInterest(topic)}
                        className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Verification request link only when unverified (no pill badges) */}
            {!profile.isVerified && onSubmitVerificationRequest && (
              <div className="pt-1 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isVerificationInReview
                      ? 'Verification request is under review.'
                      : canResubmitVerification && userVerificationRequest?.reviewerNote
                        ? `Verification note: ${userVerificationRequest.reviewerNote}`
                        : 'Want a verified badge next to your name?'}
                  </p>
                </div>
                {!isVerificationInReview && (
                  <button
                    type="button"
                    onClick={() => setVerifyModalOpen(true)}
                    className="shrink-0 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {canResubmitVerification ? 'Resubmit' : 'Request verification'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Appearance */}
          <section aria-labelledby="settings-heading-appearance" className="py-6 space-y-3.5">
            <h2
              id="settings-heading-appearance"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Appearance
            </h2>

            <SegmentedControl<ThemePreference>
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
          </section>

          {/* Notifications */}
          <section aria-labelledby="settings-heading-notifications" className="py-6 space-y-4">
            <h2
              id="settings-heading-notifications"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Notifications
            </h2>

            <SwitchRow
              id="switch-notifications-master"
              label="Notifications"
              description="Show alerts while using the app."
              checked={notifState.masterChecked}
              disabled={requestingPush}
              onToggle={() => void handleMasterNotificationToggle()}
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
                  onClick={() => void handleNotificationBannerAction()}
                  className="shrink-0 min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-60"
                >
                  {requestingPush ? 'Please wait...' : notifState.bannerButtonLabel}
                </button>
              </div>
            )}

            {notificationHint && (
              <p
                role="status"
                className="text-xs text-amber-700 dark:text-amber-300"
              >
                {notificationHint}
              </p>
            )}

            <div
              data-testid="notifications-sub-toggles"
              className="divide-y divide-slate-100 dark:divide-slate-800/80 pt-1"
            >
              <SwitchRow
                id="switch-notify-likes"
                label="Likes"
                description="When someone likes your posts or comments."
                checked={privateSettings.notifyLikes}
                disabled={notifState.subTogglesDisabled}
                onToggle={() =>
                  handleInstantSubToggle('notifyLikes', !privateSettings.notifyLikes)
                }
              />
              <SwitchRow
                id="switch-notify-comments"
                label="Comments"
                description="When someone comments on your post or replies to you."
                checked={privateSettings.notifyComments}
                disabled={notifState.subTogglesDisabled}
                onToggle={() =>
                  handleInstantSubToggle(
                    'notifyComments',
                    !privateSettings.notifyComments
                  )
                }
              />
              <SwitchRow
                id="switch-notify-messages"
                label="Direct messages"
                description="When someone sends you a direct message."
                checked={privateSettings.notifyMessages}
                disabled={notifState.subTogglesDisabled}
                onToggle={() =>
                  handleInstantSubToggle(
                    'notifyMessages',
                    !privateSettings.notifyMessages
                  )
                }
              />
            </div>
          </section>

          {/* Privacy */}
          <section aria-labelledby="settings-heading-privacy" className="py-6 space-y-5">
            <h2
              id="settings-heading-privacy"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Privacy
            </h2>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Profile visibility
              </span>
              <SegmentedControl<ProfileVisibility>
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

            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                Who can message you
              </span>
              <SegmentedControl<MessagePrivacy>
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
          </section>

          {/* Account */}
          <section aria-labelledby="settings-heading-account" className="py-6 space-y-5">
            <h2
              id="settings-heading-account"
              className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Account
            </h2>

            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5 max-w-full">
                  <span className="truncate">{profile.displayName}</span>
                  {profile.isVerified && <VerifiedBadge size={14} />}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  @{profile.handle}
                </p>
                {displayEmail && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {displayEmail}
                  </p>
                )}
              </div>

              <button
                type="button"
                data-testid="settings-logout-button"
                disabled={loggingOut}
                onClick={async () => {
                  if (loggingOut) return;
                  setLoggingOut(true);
                  try {
                    await onLogout();
                  } finally {
                    setLoggingOut(false);
                  }
                }}
                className="shrink-0 min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900 disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{loggingOut ? 'Logging out...' : 'Log out'}</span>
              </button>
            </div>

            {onOpenLegal && (
              <div
                data-testid="settings-legal-row"
                className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1"
              >
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                >
                  Terms
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('guidelines')}
                  className="hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                >
                  Community Guidelines
                </button>
              </div>
            )}

            {onDeleteAccount && (
              <div className="pt-2">
                {!showDeletePanel ? (
                  <button
                    type="button"
                    data-testid="settings-delete-account-link"
                    onClick={() => {
                      setShowDeletePanel(true);
                      setDeleteConfirmText('');
                      setDeletePassword('');
                      setDeleteAccountError(null);
                    }}
                    className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Delete account
                  </button>
                ) : (
                  <div
                    ref={deletePanelRef}
                    data-testid="settings-delete-confirm-panel"
                    className="rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50/60 dark:bg-red-950/25 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-2.5 text-xs text-red-800 dark:text-red-200 leading-relaxed">
                      <AlertTriangle
                        className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400"
                        aria-hidden="true"
                      />
                      <p>
                        This permanently deletes your account and all your data.
                        This action cannot be undone.
                      </p>
                    </div>

                    {hasPasswordProvider && (
                      <SegmentedControl<DeleteConfirmationMethod>
                        ariaLabel="Delete confirmation method"
                        value={deleteMethod}
                        onChange={(next) => {
                          setDeleteMethod(next);
                          setDeleteAccountError(null);
                        }}
                        options={[
                          { value: 'password', label: 'Enter password' },
                          { value: 'keyword', label: 'Type DELETE' },
                        ]}
                      />
                    )}

                    {deleteAccountError && (
                      <p
                        role="alert"
                        className="text-xs font-medium text-red-700 dark:text-red-300"
                      >
                        {deleteAccountError}
                      </p>
                    )}

                    {deleteMethod === 'password' && hasPasswordProvider ? (
                      <div>
                        <label
                          htmlFor="delete-account-password"
                          className="sr-only"
                        >
                          Enter your password to confirm account deletion
                        </label>
                        <input
                          id="delete-account-password"
                          type="password"
                          autoComplete="current-password"
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/30"
                        />
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="delete-account-confirm"
                          className="sr-only"
                        >
                          Type DELETE to confirm account deletion
                        </label>
                        <input
                          id="delete-account-confirm"
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          placeholder="Type DELETE to confirm"
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/30"
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="settings-confirm-delete-button"
                        disabled={deletingAccount || !canDelete}
                        onClick={async () => {
                          setDeleteAccountError(null);
                          setDeletingAccount(true);
                          try {
                            await onDeleteAccount(
                              deleteMethod === 'password' && hasPasswordProvider
                                ? { password: deletePassword }
                                : undefined
                            );
                          } catch (err) {
                            setDeleteAccountError(
                              err instanceof Error
                                ? err.message
                                : 'Unable to delete your account.'
                            );
                            setDeletingAccount(false);
                          }
                        }}
                        className="flex-1 min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        {deletingAccount ? 'Deleting...' : 'Delete account'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingAccount}
                        onClick={() => {
                          setShowDeletePanel(false);
                          setDeleteConfirmText('');
                          setDeletePassword('');
                          setDeleteAccountError(null);
                        }}
                        className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Full-Width Save Bar (only when unsaved changes exist, saving, or brief success confirmation) */}
        {showSaveBar && (
          <div
            data-testid="settings-sticky-save-bar"
            className="sticky bottom-0 z-30 mt-auto w-full bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 pt-3 pb-[calc(0.75rem+var(--looma-safe-bottom,0px))]"
          >
            <div className="max-w-xl mx-auto">
              {saveSuccess && !isDirty && !saving ? (
                <div
                  role="status"
                  data-testid="settings-save-success"
                  className="w-full min-h-[46px] px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Changes saved</span>
                </div>
              ) : (
                <button
                  type="submit"
                  data-testid="settings-save-button"
                  disabled={!canSaveProfile}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {saving && (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{saving ? 'Saving changes...' : 'Save changes'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </form>

      <RequestVerificationModal
        isOpen={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        initialReason={
          canResubmitVerification ? userVerificationRequest?.reason || '' : ''
        }
        initialLinks={
          canResubmitVerification ? userVerificationRequest?.links || [] : []
        }
        initialDocumentUrls={
          canResubmitVerification
            ? userVerificationRequest?.documentUrls || []
            : []
        }
        onSubmit={async (reason, links, documentUrls) => {
          if (
            canResubmitVerification &&
            userVerificationRequest &&
            onResubmitVerificationRequest
          ) {
            return onResubmitVerificationRequest(
              userVerificationRequest.id,
              reason,
              links,
              documentUrls
            );
          }
          if (onSubmitVerificationRequest) {
            return onSubmitVerificationRequest(reason, links, documentUrls);
          }
          return { ok: true };
        }}
        theme={theme}
      />
    </div>
  );
}
