import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, Building2, Check, ImagePlus, Music2, UserRound } from 'lucide-react';
import type {
  MusicAccount,
  MusicAccountSocialLinks,
  MusicAccountType,
  MusicAlbum,
  MusicArtist,
  MusicGenre,
  MusicReleaseType,
  MusicTrack,
} from '@/src/types/music';
import { MUSIC_GENRES } from '@/src/types/music';
import { uploadTrackCoverArt } from '@/src/services/music';
import {
  sanitizeSocialLinks,
  validateStudioAlbumFields,
  validateStudioArtistFields,
  validateStudioProfileFields,
} from '@/src/utils/musicSplitsLogic';
import defaultCoverImg from '../../src/assets/images/music_default_cover_1798161965224.jpg';
import { FullScreenModal, type FullScreenModalSuccessState } from './FullScreenModal';

// ============================================================================
// Full-Screen Studio Profile / Onboarding Form
// ============================================================================

interface FullScreenProfileFormProps {
  initialAccount: MusicAccount | null;
  fallbackName: string;
  defaultGenre?: MusicGenre;
  onClose: () => void;
  onSave: (input: {
    id?: string;
    type: MusicAccountType;
    displayName: string;
    bio?: string;
    logoUrl?: string;
    bannerUrl?: string;
    website?: string;
    location?: string;
    primaryGenre?: MusicGenre;
    socialLinks?: MusicAccountSocialLinks;
  }) => Promise<void>;
}

export function FullScreenProfileForm({
  initialAccount,
  fallbackName,
  defaultGenre = 'Afrobeats',
  onClose,
  onSave,
}: FullScreenProfileFormProps) {
  const initialType: MusicAccountType = initialAccount?.type || 'artist';
  const initialDisplayName = initialAccount?.displayName || fallbackName;
  const initialBio = initialAccount?.bio || '';
  const initialLocation = initialAccount?.location || '';
  const initialGenre: MusicGenre = initialAccount?.primaryGenre || defaultGenre;
  const initialWebsite = initialAccount?.website || '';
  const initialLogoUrl = initialAccount?.logoUrl || '';
  const initialBannerUrl = initialAccount?.bannerUrl || '';
  const initialSocial: MusicAccountSocialLinks = {
    spotify: initialAccount?.socialLinks?.spotify || '',
    appleMusic: initialAccount?.socialLinks?.appleMusic || '',
    youtube: initialAccount?.socialLinks?.youtube || '',
    instagram: initialAccount?.socialLinks?.instagram || '',
    x: initialAccount?.socialLinks?.x || '',
  };

  const [type, setType] = useState<MusicAccountType>(initialType);
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [bio, setBio] = useState(initialBio);
  const [location, setLocation] = useState(initialLocation);
  const [primaryGenre, setPrimaryGenre] = useState<MusicGenre>(initialGenre);
  const [website, setWebsite] = useState(initialWebsite);
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl);
  const [bannerUrl, setBannerUrl] = useState(initialBannerUrl);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState(initialLogoUrl);
  const [bannerPreview, setBannerPreview] = useState(initialBannerUrl);
  const [social, setSocial] = useState<MusicAccountSocialLinks>(initialSocial);
  const [touched, setTouched] = useState<{ displayName: boolean; website: boolean }>({
    displayName: false,
    website: false,
  });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedSummary, setSavedSummary] = useState<{
    name: string;
    type: MusicAccountType;
  } | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const websiteInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  useEffect(() => {
    return () => {
      if (bannerPreview.startsWith('blob:')) URL.revokeObjectURL(bannerPreview);
    };
  }, [bannerPreview]);

  const validation = useMemo(
    () => validateStudioProfileFields({ displayName, website }),
    [displayName, website]
  );

  const visibleErrors = {
    displayName:
      touched.displayName || submitAttempted ? validation.errors.displayName : undefined,
    website: touched.website || submitAttempted ? validation.errors.website : undefined,
  };

  const isDirty = useMemo(() => {
    if (savedSummary) return false;
    return (
      type !== initialType ||
      displayName !== initialDisplayName ||
      bio !== initialBio ||
      location !== initialLocation ||
      primaryGenre !== initialGenre ||
      website !== initialWebsite ||
      logoUrl !== initialLogoUrl ||
      bannerUrl !== initialBannerUrl ||
      Boolean(logoFile) ||
      Boolean(bannerFile) ||
      social.spotify !== initialSocial.spotify ||
      social.appleMusic !== initialSocial.appleMusic ||
      social.youtube !== initialSocial.youtube ||
      social.instagram !== initialSocial.instagram ||
      social.x !== initialSocial.x
    );
  }, [
    savedSummary,
    type,
    initialType,
    displayName,
    initialDisplayName,
    bio,
    initialBio,
    location,
    initialLocation,
    primaryGenre,
    initialGenre,
    website,
    initialWebsite,
    logoUrl,
    initialLogoUrl,
    bannerUrl,
    initialBannerUrl,
    logoFile,
    bannerFile,
    social,
    initialSocial,
  ]);

  const pickLogo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (logoPreview.startsWith('blob:')) URL.revokeObjectURL(logoPreview);
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const pickBanner = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (bannerPreview.startsWith('blob:')) URL.revokeObjectURL(bannerPreview);
    setBannerFile(file);
    setBannerPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSubmitAttempted(true);
    setSubmitError(null);

    if (!validation.valid) {
      if (validation.errors.displayName) nameInputRef.current?.focus();
      else if (validation.errors.website) websiteInputRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      let finalLogo = logoUrl.trim();
      let finalBanner = bannerUrl.trim();
      if (logoFile) {
        finalLogo = await uploadTrackCoverArt(logoFile);
      }
      if (bannerFile) {
        finalBanner = await uploadTrackCoverArt(bannerFile);
      }
      await onSave({
        id: initialAccount?.id,
        type,
        displayName: displayName.trim(),
        bio: bio.trim() || undefined,
        location: location.trim() || undefined,
        primaryGenre,
        website: website.trim() || undefined,
        logoUrl: finalLogo || undefined,
        bannerUrl: finalBanner || undefined,
        socialLinks: sanitizeSocialLinks(social),
      });
      setSavedSummary({ name: displayName.trim(), type });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const successState: FullScreenModalSuccessState | null = savedSummary
    ? {
        title: initialAccount ? 'Profile updated' : 'Studio profile created',
        message: `${savedSummary.name} (${savedSummary.type === 'label' ? 'Record label' : 'Solo artist'})`,
        meta: 'Your profile details are live across Looma Music Studio.',
      }
    : null;

  return (
    <FullScreenModal
      title={initialAccount ? 'Edit creator profile' : 'Set up studio profile'}
      submitLabel={initialAccount ? 'Save profile' : 'Create studio'}
      savingLabel={initialAccount ? 'Saving profile...' : 'Creating studio...'}
      saving={saving}
      isDirty={isDirty}
      discardMessage="Your profile edits and artwork haven’t been saved yet."
      error={submitError}
      successState={successState}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {/* Account type */}
      <section className="py-5 sm:py-6 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Account type
        </h3>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Account type">
          <button
            type="button"
            role="radio"
            aria-checked={type === 'artist'}
            onClick={() => setType('artist')}
            className={`flex items-start gap-3 rounded-lg border p-3.5 text-left cursor-pointer transition-colors ${
              type === 'artist'
                ? 'border-cyan-400/70 bg-cyan-500/15'
                : 'border-white/12 bg-[#0D111A] hover:border-white/25'
            }`}
          >
            <UserRound className="h-5 w-5 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-white">Solo artist</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Release your own singles, EPs, albums, and collaborate with guests.
              </p>
            </div>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={type === 'label'}
            onClick={() => setType('label')}
            className={`flex items-start gap-3 rounded-lg border p-3.5 text-left cursor-pointer transition-colors ${
              type === 'label'
                ? 'border-cyan-400/70 bg-cyan-500/15'
                : 'border-white/12 bg-[#0D111A] hover:border-white/25'
            }`}
          >
            <Building2 className="h-5 w-5 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-white">Record label</p>
              <p className="text-xs text-slate-400 mt-0.5">
                Manage a roster of artists, multi-release catalogs, and split sheets.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Banner & Logo */}
      <section className="py-5 sm:py-6 space-y-5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Profile artwork
        </h3>
        <div className="space-y-4">
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-300">Cover banner</span>
            <div className="relative h-32 sm:h-40 w-full overflow-hidden rounded-xl border border-white/10 bg-[#0D111A]">
              {bannerPreview ? (
                <img
                  src={bannerPreview}
                  alt="Banner preview"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  No banner image selected
                </div>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white hover:border-white/30 cursor-pointer transition-colors">
                <ImagePlus className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                Upload banner
                <input type="file" accept="image/*" onChange={pickBanner} className="hidden" />
              </label>
              <input
                type="url"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                value={bannerUrl}
                onChange={(e) => {
                  setBannerUrl(e.target.value);
                  if (!bannerFile) setBannerPreview(e.target.value);
                }}
                placeholder="Or paste banner image URL"
                className="flex-1 min-w-0 w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#0D111A]">
              {logoPreview ? (
                <img
                  src={logoPreview}
                  alt="Profile photo preview"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  Logo
                </div>
              )}
            </div>
            <div className="flex-1 space-y-2 min-w-0">
              <span className="text-xs font-medium text-slate-300">Avatar / label logo</span>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <label className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white hover:border-white/30 cursor-pointer transition-colors">
                  <ImagePlus className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                  Upload logo
                  <input type="file" accept="image/*" onChange={pickLogo} className="hidden" />
                </label>
                <input
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={logoUrl}
                  onChange={(e) => {
                    setLogoUrl(e.target.value);
                    if (!logoFile) setLogoPreview(e.target.value);
                  }}
                  placeholder="Or paste logo image URL"
                  className="flex-1 min-w-0 w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Identity */}
      <section className="py-5 sm:py-6 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Identity
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="profile-display-name" className="block text-xs font-medium text-slate-300">
              {type === 'label' ? 'Label name *' : 'Artist / studio name *'}
            </label>
            <input
              ref={nameInputRef}
              id="profile-display-name"
              type="text"
              autoCapitalize="words"
              autoComplete="name"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              onBlur={() => setTouched((p) => ({ ...p, displayName: true }))}
              placeholder={type === 'label' ? 'e.g. Daylight Records' : 'e.g. Kofi Mensah'}
              aria-invalid={Boolean(visibleErrors.displayName)}
              aria-describedby={visibleErrors.displayName ? 'profile-name-error' : undefined}
              className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                visibleErrors.displayName
                  ? 'border-rose-500/70 focus:border-rose-400'
                  : 'border-white/12 focus:border-cyan-400/70'
              }`}
            />
            {visibleErrors.displayName && (
              <p id="profile-name-error" role="alert" className="text-xs text-rose-400">
                {visibleErrors.displayName}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-genre" className="block text-xs font-medium text-slate-300">
              Primary genre
            </label>
            <select
              id="profile-genre"
              value={primaryGenre}
              onChange={(e) => setPrimaryGenre(e.target.value as MusicGenre)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
            >
              {MUSIC_GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-location" className="block text-xs font-medium text-slate-300">
              Location
            </label>
            <input
              id="profile-location"
              type="text"
              autoCapitalize="words"
              maxLength={80}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Accra, Ghana"
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="profile-bio" className="block text-xs font-medium text-slate-300">
              Bio
            </label>
            <textarea
              id="profile-bio"
              rows={4}
              maxLength={400}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your sound, imprint history, or notable releases."
              className="w-full rounded-lg border border-white/12 bg-[#0D111A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Website & Socials */}
      <section className="py-5 sm:py-6 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Website &amp; social links (optional)
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="profile-website" className="block text-xs font-medium text-slate-300">
              Official website
            </label>
            <input
              ref={websiteInputRef}
              id="profile-website"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              maxLength={300}
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              onBlur={() => setTouched((p) => ({ ...p, website: true }))}
              placeholder="https://yourlabel.com"
              aria-invalid={Boolean(visibleErrors.website)}
              aria-describedby={visibleErrors.website ? 'profile-website-error' : undefined}
              className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                visibleErrors.website
                  ? 'border-rose-500/70 focus:border-rose-400'
                  : 'border-white/12 focus:border-cyan-400/70'
              }`}
            />
            {visibleErrors.website && (
              <p id="profile-website-error" role="alert" className="text-xs text-rose-400">
                {visibleErrors.website}
              </p>
            )}
          </div>
          {(
            [
              ['spotify', 'Spotify', 'https://open.spotify.com/artist/...'],
              ['appleMusic', 'Apple Music', 'https://music.apple.com/...'],
              ['youtube', 'YouTube', 'https://youtube.com/@...'],
              ['instagram', 'Instagram', '@yourhandle or URL'],
              ['x', 'X (Twitter)', '@yourhandle or URL'],
            ] as const
          ).map(([key, label, placeholder]) => (
            <label key={key} className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">{label}</span>
              <input
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                maxLength={300}
                value={social[key] || ''}
                onChange={(e) => setSocial((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder={placeholder}
                className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
              />
            </label>
          ))}
        </div>
      </section>
    </FullScreenModal>
  );
}

// ============================================================================
// Full-Screen Artist Create / Edit Form
// ============================================================================

interface FullScreenArtistFormProps {
  existingArtist: MusicArtist | null;
  defaultGenre?: MusicGenre;
  onClose: () => void;
  onSave: (input: {
    name: string;
    bio?: string;
    avatarUrl?: string;
    primaryGenre: MusicGenre;
  }) => Promise<void>;
}

export function FullScreenArtistForm({
  existingArtist,
  defaultGenre = 'Afrobeats',
  onClose,
  onSave,
}: FullScreenArtistFormProps) {
  const initialName = existingArtist?.name || '';
  const initialGenre: MusicGenre = existingArtist?.primaryGenre || defaultGenre;
  const initialBio = existingArtist?.bio || '';
  const initialAvatarUrl = existingArtist?.avatarUrl || '';

  const [name, setName] = useState(initialName);
  const [primaryGenre, setPrimaryGenre] = useState<MusicGenre>(initialGenre);
  const [bio, setBio] = useState(initialBio);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(initialAvatarUrl);
  const [touchedName, setTouchedName] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  const validation = useMemo(() => validateStudioArtistFields({ name }), [name]);
  const nameError =
    touchedName || submitAttempted ? validation.errors.name : undefined;

  const isDirty = useMemo(() => {
    if (savedName) return false;
    return (
      name !== initialName ||
      primaryGenre !== initialGenre ||
      bio !== initialBio ||
      avatarUrl !== initialAvatarUrl ||
      Boolean(avatarFile)
    );
  }, [
    savedName,
    name,
    initialName,
    primaryGenre,
    initialGenre,
    bio,
    initialBio,
    avatarUrl,
    initialAvatarUrl,
    avatarFile,
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSubmitAttempted(true);
    setSubmitError(null);

    if (!validation.valid) {
      nameInputRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      let finalAvatar = avatarUrl.trim();
      if (avatarFile) {
        finalAvatar = await uploadTrackCoverArt(avatarFile);
      }
      await onSave({
        name: name.trim(),
        bio: bio.trim() || undefined,
        avatarUrl: finalAvatar || undefined,
        primaryGenre,
      });
      setSavedName(name.trim());
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save artist.');
    } finally {
      setSaving(false);
    }
  };

  const successState: FullScreenModalSuccessState | null = savedName
    ? {
        title: existingArtist ? 'Artist updated' : 'Artist added to roster',
        message: `${savedName} · ${primaryGenre}`,
        meta: 'Available to select when uploading songs or creating releases.',
        secondaryAction: !existingArtist
          ? {
              label: 'Add another artist',
              onClick: () => {
                setName('');
                setBio('');
                setAvatarUrl('');
                setAvatarFile(null);
                setAvatarPreview('');
                setTouchedName(false);
                setSubmitAttempted(false);
                setSubmitError(null);
                setSavedName(null);
              },
            }
          : undefined,
      }
    : null;

  return (
    <FullScreenModal
      title={existingArtist ? 'Edit artist' : 'Add artist to roster'}
      submitLabel={existingArtist ? 'Save artist' : 'Add artist'}
      savingLabel={existingArtist ? 'Saving artist...' : 'Adding artist...'}
      saving={saving}
      isDirty={isDirty}
      discardMessage="Your artist profile details haven’t been saved yet."
      error={submitError}
      successState={successState}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <section className="py-5 sm:py-6 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Artist photo
        </h3>
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-[#0D111A]">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt="Artist preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Photo
              </div>
            )}
          </div>
          <div className="flex-1 space-y-2 min-w-0">
            <span className="block text-xs font-medium text-slate-300">Profile image</span>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white hover:border-white/30 cursor-pointer transition-colors">
                <ImagePlus className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                Upload photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
                    setAvatarFile(f);
                    setAvatarPreview(URL.createObjectURL(f));
                  }}
                  className="hidden"
                />
              </label>
              <input
                type="url"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                value={avatarUrl}
                onChange={(e) => {
                  setAvatarUrl(e.target.value);
                  if (!avatarFile) setAvatarPreview(e.target.value);
                }}
                placeholder="Or paste photo URL"
                className="flex-1 min-w-0 w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="py-5 sm:py-6 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Artist details
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="artist-name" className="block text-xs font-medium text-slate-300">
              Artist name *
            </label>
            <input
              ref={nameInputRef}
              id="artist-name"
              type="text"
              autoCapitalize="words"
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => setTouchedName(true)}
              placeholder="Stage or legal name"
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'artist-name-error' : undefined}
              className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                nameError
                  ? 'border-rose-500/70 focus:border-rose-400'
                  : 'border-white/12 focus:border-cyan-400/70'
              }`}
            />
            {nameError && (
              <p id="artist-name-error" role="alert" className="text-xs text-rose-400">
                {nameError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="artist-genre" className="block text-xs font-medium text-slate-300">
              Primary genre
            </label>
            <select
              id="artist-genre"
              value={primaryGenre}
              onChange={(e) => setPrimaryGenre(e.target.value as MusicGenre)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
            >
              {MUSIC_GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="artist-bio" className="block text-xs font-medium text-slate-300">
              Bio (optional)
            </label>
            <textarea
              id="artist-bio"
              rows={4}
              maxLength={400}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short biography, influences, or discography highlights."
              className="w-full rounded-lg border border-white/12 bg-[#0D111A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
            />
          </div>
        </div>
      </section>
    </FullScreenModal>
  );
}

// ============================================================================
// Full-Screen Release / Album Create & Edit Form (2-in-1: Details + Songs)
// ============================================================================

interface FullScreenAlbumFormProps {
  existingAlbum: MusicAlbum | null;
  artists: MusicArtist[];
  tracks?: MusicTrack[];
  defaultGenre?: MusicGenre;
  onClose: () => void;
  onSave: (input: {
    artistId: string;
    artistName: string;
    title: string;
    releaseType: MusicReleaseType;
    releaseYear: number;
    coverUrl: string;
    genre: MusicGenre;
    selectedTrackIds?: string[];
  }) => Promise<void>;
}

export function FullScreenAlbumForm({
  existingAlbum,
  artists,
  tracks = [],
  defaultGenre = 'Afrobeats',
  onClose,
  onSave,
}: FullScreenAlbumFormProps) {
  const initialTitle = existingAlbum?.title || '';
  const initialArtistId = existingAlbum?.artistId || artists[0]?.id || '';
  const initialReleaseType: MusicReleaseType = existingAlbum?.releaseType || 'album';
  const initialYear = String(existingAlbum?.releaseYear || new Date().getFullYear());
  const initialGenre: MusicGenre = existingAlbum?.genre || defaultGenre;
  const initialCoverUrl = existingAlbum?.coverUrl || '';
  const initialTrackIds = useMemo(
    () =>
      existingAlbum
        ? tracks.filter((t) => t.albumId === existingAlbum.id).map((t) => t.id)
        : [],
    [existingAlbum, tracks]
  );

  const [step, setStep] = useState<1 | 2>(1);
  const [title, setTitle] = useState(initialTitle);
  const [artistId, setArtistId] = useState(initialArtistId);
  const [releaseType, setReleaseType] = useState<MusicReleaseType>(initialReleaseType);
  const [releaseYear, setReleaseYear] = useState(initialYear);
  const [genre, setGenre] = useState<MusicGenre>(initialGenre);
  const [coverUrl, setCoverUrl] = useState(initialCoverUrl);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState(existingAlbum?.coverUrl || defaultCoverImg);
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>(initialTrackIds);
  const [touched, setTouched] = useState<{ title: boolean; year: boolean }>({
    title: false,
    year: false,
  });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedSummary, setSavedSummary] = useState<{
    title: string;
    releaseType: MusicReleaseType;
    trackCount: number;
  } | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const yearInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview);
    };
  }, [coverPreview]);

  const validation = useMemo(
    () => validateStudioAlbumFields({ title, artistId, releaseYear }),
    [title, artistId, releaseYear]
  );

  const visibleErrors = {
    title: touched.title || submitAttempted ? validation.errors.title : undefined,
    artist: submitAttempted ? validation.errors.artist : undefined,
    releaseYear:
      touched.year || submitAttempted ? validation.errors.releaseYear : undefined,
  };

  const trackIdsChanged = useMemo(() => {
    if (selectedTrackIds.length !== initialTrackIds.length) return true;
    const orig = new Set(initialTrackIds);
    return selectedTrackIds.some((id) => !orig.has(id));
  }, [selectedTrackIds, initialTrackIds]);

  const isDirty = useMemo(() => {
    if (savedSummary) return false;
    return (
      title !== initialTitle ||
      artistId !== initialArtistId ||
      releaseType !== initialReleaseType ||
      releaseYear !== initialYear ||
      genre !== initialGenre ||
      coverUrl !== initialCoverUrl ||
      Boolean(coverFile) ||
      trackIdsChanged
    );
  }, [
    savedSummary,
    title,
    initialTitle,
    artistId,
    initialArtistId,
    releaseType,
    initialReleaseType,
    releaseYear,
    initialYear,
    genre,
    initialGenre,
    coverUrl,
    initialCoverUrl,
    coverFile,
    trackIdsChanged,
  ]);

  const toggleTrackSelection = (trackId: string) => {
    setSelectedTrackIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [...prev, trackId]
    );
  };

  const goToStep2 = () => {
    setSubmitAttempted(true);
    setSubmitError(null);
    if (!validation.valid) {
      if (validation.errors.title) titleInputRef.current?.focus();
      else if (validation.errors.releaseYear) yearInputRef.current?.focus();
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (step === 1 && tracks.length > 0) {
      goToStep2();
      return;
    }

    setSubmitAttempted(true);
    setSubmitError(null);

    if (!validation.valid) {
      setStep(1);
      if (validation.errors.title) titleInputRef.current?.focus();
      else if (validation.errors.releaseYear) yearInputRef.current?.focus();
      return;
    }

    const artist = artists.find((a) => a.id === artistId);
    if (!artist) {
      setStep(1);
      setSubmitError('Select a primary artist for this release.');
      return;
    }

    setSaving(true);
    try {
      let finalCover = coverUrl.trim() || defaultCoverImg;
      if (coverFile) {
        finalCover = await uploadTrackCoverArt(coverFile);
      }
      await onSave({
        artistId: artist.id,
        artistName: artist.name,
        title: title.trim(),
        releaseType,
        releaseYear: Math.min(
          2100,
          Math.max(1900, Number(releaseYear) || new Date().getFullYear())
        ),
        coverUrl: finalCover,
        genre,
        selectedTrackIds: tracks.length > 0 ? selectedTrackIds : undefined,
      });
      setSavedSummary({
        title: title.trim(),
        releaseType,
        trackCount: selectedTrackIds.length,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save release.');
    } finally {
      setSaving(false);
    }
  };

  const hasTrackStep = tracks.length > 0;
  const submitLabel =
    step === 1 && hasTrackStep
      ? 'Continue to Songs'
      : existingAlbum
        ? 'Save release'
        : 'Create release';

  const successState: FullScreenModalSuccessState | null = savedSummary
    ? {
        title: existingAlbum ? 'Release updated' : 'Release created',
        message: `${savedSummary.title} (${savedSummary.releaseType.toUpperCase()})`,
        meta:
          savedSummary.trackCount > 0
            ? `${savedSummary.trackCount} ${savedSummary.trackCount === 1 ? 'song' : 'songs'} linked to this release.`
            : 'You can attach songs during upload or from this release screen anytime.',
      }
    : null;

  return (
    <FullScreenModal
      title={existingAlbum ? 'Edit release' : 'Create release'}
      submitLabel={submitLabel}
      savingLabel={existingAlbum ? 'Saving release...' : 'Creating release...'}
      saving={saving}
      isDirty={isDirty}
      discardMessage="Your release details haven’t been saved yet."
      error={submitError}
      successState={successState}
      headerRight={
        hasTrackStep && !savedSummary ? (
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Step {step} of 2
          </span>
        ) : undefined
      }
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {hasTrackStep && (
        <section className="py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Release steps">
            <button
              type="button"
              role="tab"
              aria-selected={step === 1}
              onClick={() => setStep(1)}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold cursor-pointer transition-colors ${
                step === 1
                  ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                  : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              <span className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-mono">
                {step > 1 ? <Check className="h-3 w-3" aria-hidden="true" /> : '1'}
              </span>
              <span>Release details</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={step === 2}
              onClick={goToStep2}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold cursor-pointer transition-colors ${
                step === 2
                  ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                  : 'border-white/10 bg-[#0D111A] text-slate-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <span className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-mono">
                2
              </span>
              <span>Songs ({selectedTrackIds.length})</span>
            </button>
          </div>

          {step === 2 && (
            <div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer py-1"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Step 1
              </button>
            </div>
          )}
        </section>
      )}

      {step === 1 && (
        <>
          <section className="py-5 sm:py-6 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Release cover art
            </h3>
            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <img
                src={coverPreview || defaultCoverImg}
                alt="Release cover preview"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.src = defaultCoverImg;
                }}
                className="h-24 w-24 shrink-0 rounded-xl object-cover border border-white/10"
              />
              <div className="flex-1 space-y-2 min-w-0">
                <span className="block text-xs font-medium text-slate-300">Cover artwork</span>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <label className="min-h-[42px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-white hover:border-white/30 cursor-pointer transition-colors">
                    <ImagePlus className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                    Upload cover
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        if (coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview);
                        setCoverFile(f);
                        setCoverPreview(URL.createObjectURL(f));
                      }}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={coverUrl}
                    onChange={(e) => {
                      setCoverUrl(e.target.value);
                      if (!coverFile) setCoverPreview(e.target.value || defaultCoverImg);
                    }}
                    placeholder="Or paste artwork URL"
                    className="flex-1 min-w-0 w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="py-5 sm:py-6 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Release details
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="album-title" className="block text-xs font-medium text-slate-300">
                  Release title *
                </label>
                <input
                  ref={titleInputRef}
                  id="album-title"
                  type="text"
                  autoCapitalize="words"
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => setTouched((p) => ({ ...p, title: true }))}
                  placeholder="e.g. Midnight Frequencies"
                  aria-invalid={Boolean(visibleErrors.title)}
                  aria-describedby={visibleErrors.title ? 'album-title-error' : undefined}
                  className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                    visibleErrors.title
                      ? 'border-rose-500/70 focus:border-rose-400'
                      : 'border-white/12 focus:border-cyan-400/70'
                  }`}
                />
                {visibleErrors.title && (
                  <p id="album-title-error" role="alert" className="text-xs text-rose-400">
                    {visibleErrors.title}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="album-artist" className="block text-xs font-medium text-slate-300">
                  Primary artist *
                </label>
                <select
                  id="album-artist"
                  value={artistId}
                  onChange={(e) => setArtistId(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                >
                  {artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                {visibleErrors.artist && (
                  <p role="alert" className="text-xs text-rose-400">
                    {visibleErrors.artist}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">Release type</span>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Release type">
                  {(['single', 'ep', 'album'] as const).map((rt) => (
                    <button
                      key={rt}
                      type="button"
                      role="radio"
                      aria-checked={releaseType === rt}
                      onClick={() => setReleaseType(rt)}
                      className={`min-h-[44px] rounded-lg border px-2 text-xs font-semibold uppercase cursor-pointer transition-colors ${
                        releaseType === rt
                          ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/12 bg-[#0D111A] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {rt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="album-year" className="block text-xs font-medium text-slate-300">
                  Release year
                </label>
                <input
                  ref={yearInputRef}
                  id="album-year"
                  type="number"
                  inputMode="numeric"
                  min={1900}
                  max={2100}
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  onBlur={() => setTouched((p) => ({ ...p, year: true }))}
                  aria-invalid={Boolean(visibleErrors.releaseYear)}
                  className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white font-mono focus:outline-none ${
                    visibleErrors.releaseYear
                      ? 'border-rose-500/70 focus:border-rose-400'
                      : 'border-white/12 focus:border-cyan-400/70'
                  }`}
                />
                {visibleErrors.releaseYear && (
                  <p role="alert" className="text-xs text-rose-400">
                    {visibleErrors.releaseYear}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="album-genre" className="block text-xs font-medium text-slate-300">
                  Genre
                </label>
                <select
                  id="album-genre"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value as MusicGenre)}
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                >
                  {MUSIC_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </>
      )}

      {step === 2 && hasTrackStep && (
        <section className="py-5 sm:py-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Include songs in this release (optional)
            </h3>
            <p className="text-xs text-slate-400">
              Select uploaded songs to group under “{title.trim() || 'this release'}”.
            </p>
          </div>

          <div className="divide-y divide-white/10 border-t border-b border-white/10">
            {tracks.map((track) => {
              const checked = selectedTrackIds.includes(track.id);
              const assignedElsewhere =
                track.albumId && track.albumId !== existingAlbum?.id ? track.album : null;
              return (
                <label
                  key={track.id}
                  className="flex items-center gap-3 py-3 cursor-pointer hover:bg-white/[0.02] transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTrackSelection(track.id)}
                    className="h-4 w-4 accent-cyan-500 shrink-0"
                  />
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg overflow-hidden border border-white/10 bg-[#0D111A]">
                    {track.coverUrl ? (
                      <img
                        src={track.coverUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Music2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-white truncate">{track.title}</p>
                    <p className="text-xs text-slate-400 truncate">
                      {track.artist}
                      {assignedElsewhere ? ` · Currently in ${assignedElsewhere}` : ''}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </section>
      )}
    </FullScreenModal>
  );
}

export { FullScreenCollaborationForm } from './FullScreenCollaborationForm';
