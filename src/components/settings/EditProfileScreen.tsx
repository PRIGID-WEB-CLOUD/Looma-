import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Camera as CapacitorCamera,
  CameraResultType,
  CameraSource,
} from '@capacitor/camera';
import { AlertCircle, Camera, Check, Loader2 } from 'lucide-react';
import type { UserProfile } from '../../types/social';
import {
  deleteUploadedMedia,
  uploadMediaToCloudflareR2,
} from '../../services/storage';
import { validateProfileInput } from '../../utils/socialLogic';
import { isNativePlatformRuntime } from '../../utils/permissions';
import {
  hasUnsavedProfileChanges,
  isBareCountryLocation,
  normalizeHandleDraft,
  sanitizeCityNeighborhoodLocation,
  validateHandleDraft,
  type HandleAvailabilityStatus,
} from '../../utils/settingsLogic';
import { Avatar } from '../Avatar';
import { VerifiedBadge } from '../VerifiedBadge';
import { SettingsSubScreen } from './SettingsSubScreen';

interface EditProfileScreenProps {
  profile: UserProfile;
  categories?: string[];
  onCheckHandleAvailability?: (handle: string) => Promise<'available' | 'taken'>;
  onUpdateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onBack: () => void;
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

export function EditProfileScreen({
  profile,
  categories = [],
  onCheckHandleAvailability,
  onUpdateProfile,
  onBack,
}: EditProfileScreenProps) {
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

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const bioTextareaRef = useRef<HTMLTextAreaElement | null>(null);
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

  useEffect(() => {
    if (syncedUidRef.current !== profile.uid) {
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
    const el = bioTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 84)}px`;
  }, [bio]);

  useEffect(() => {
    return () => {
      if (saveSuccessTimerRef.current !== null) {
        window.clearTimeout(saveSuccessTimerRef.current);
      }
    };
  }, []);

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

    return () => window.clearTimeout(timer);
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
      }
    }

    avatarInputRef.current?.click();
  };

  const toggleInterest = (topic: string) => {
    setSaveSuccess(false);
    setInterests((prev) => {
      if (prev.includes(topic)) return prev.filter((t) => t !== topic);
      if (prev.length >= 6) return prev;
      return [...prev, topic];
    });
  };

  const handleSave = async (e?: FormEvent) => {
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
      setError('Enter a neighborhood, town, or area instead of a country name.');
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

  const canSave =
    isDirty &&
    !saving &&
    !locationIsBareCountry &&
    handleStatus !== 'taken' &&
    handleStatus !== 'invalid' &&
    handleStatus !== 'checking';

  const showSaveBar = isDirty || saving || saveSuccess;

  const saveBar = showSaveBar ? (
    <div
      data-testid="settings-sticky-save-bar"
      className="sticky bottom-0 z-30 mt-auto w-full bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 pt-3 pb-[calc(0.75rem+var(--looma-safe-bottom,0px))]"
    >
      <div className="max-w-xl mx-auto">
        {saveSuccess && !isDirty && !saving ? (
          <div
            role="status"
            data-testid="settings-save-success"
            className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Changes saved</span>
          </div>
        ) : (
          <button
            type="button"
            data-testid="settings-save-button"
            disabled={!canSave}
            onClick={() => void handleSave()}
            className="w-full min-h-[48px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            {saving && (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            )}
            <span>{saving ? 'Saving changes...' : 'Save changes'}</span>
          </button>
        )}
      </div>
    </div>
  ) : undefined;

  return (
    <SettingsSubScreen
      title="Edit profile"
      onBack={onBack}
      footer={saveBar}
      testId="settings-edit-profile-screen"
    >
      <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Centered 88px Avatar + Change photo */}
        <div className="flex flex-col items-center text-center pt-1 pb-2">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileInputChange(e)}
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
            className="mt-2.5 min-h-[36px] px-3 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-60"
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

        {/* Display name */}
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
              className={`w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 ${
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

        {/* Handle with @ prefix */}
        <div>
          <label
            htmlFor="settings-handle"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Handle
          </label>
          <div
            className={`flex items-center min-h-[48px] rounded-xl border bg-slate-50/70 dark:bg-slate-900 transition-colors focus-within:ring-2 focus-within:ring-blue-500/30 ${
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
                setHandle(e.target.value.replace(/^@+/, ''));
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

        {/* Location (never "City", rejects bare country names) */}
        <div>
          <label
            htmlFor="settings-location"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Location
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
            placeholder="e.g. East Legon, Accra or Brooklyn, NY"
            className={`w-full min-h-[48px] px-3.5 rounded-xl border bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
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
              Enter a neighborhood, town, or local area instead of a country name.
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
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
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
      </form>
    </SettingsSubScreen>
  );
}
