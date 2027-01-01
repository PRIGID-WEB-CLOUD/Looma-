import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Disc3,
  FileAudio,
  ImagePlus,
  Link2,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  CountryAvailability,
  MusicAccount,
  MusicAlbum,
  MusicArtist,
  MusicCollaborationRole,
  MusicGenre,
  MusicMood,
  MusicReleaseType,
  MusicSplitEntry,
  MusicTrack,
  MusicUploadPayload,
  StudioPreferences,
} from '@/src/types/music';
import {
  MUSIC_COLLABORATION_ROLES,
  MUSIC_GENRES,
  MUSIC_MOODS,
} from '@/src/types/music';
import { uploadTrackAudio, uploadTrackCoverArt } from '@/src/services/music';
import { validateCountryAvailability } from '@/src/utils/musicLogic';
import {
  autoBalanceOwnerSplit,
  buildDefaultOwnerEntry,
  formatSplitRole,
  sumMasterPct,
  sumPublishingPct,
  validateSplitEntries,
  validateTrackStep1,
  validateTrackStep2,
  type TrackStep1FieldErrors,
  type TrackStep2FieldErrors,
} from '@/src/utils/musicSplitsLogic';
import defaultCoverImg from '../../src/assets/images/music_default_cover_1798161965224.jpg';
import { CountryAvailabilityPicker } from '../CountryAvailabilityPicker';
import { FullScreenModal, type FullScreenModalSuccessState } from './FullScreenModal';

interface FullScreenTrackFormProps {
  existingTrack: MusicTrack | null;
  account: MusicAccount | null;
  artists: MusicArtist[];
  albums: MusicAlbum[];
  preferences: StudioPreferences;
  ownerEmail: string;
  onClose: () => void;
  onCreateAlbumInline?: (input: {
    artistId: string;
    artistName: string;
    title: string;
    releaseType: MusicReleaseType;
    releaseYear: number;
    coverUrl: string;
    genre: MusicGenre;
  }) => Promise<MusicAlbum>;
  onSave: (
    payload: MusicUploadPayload,
    initialSplitEntries: MusicSplitEntry[] | null
  ) => Promise<void>;
}

type UploadStep = 1 | 2 | 3;

const STEP_LABELS: ReadonlyArray<{ step: UploadStep; label: string }> = [
  { step: 1, label: 'Audio & Title' },
  { step: 2, label: 'Release & Credits' },
  { step: 3, label: 'Territory & Rights' },
];

export function FullScreenTrackForm({
  existingTrack,
  account,
  artists,
  albums,
  preferences,
  ownerEmail,
  onClose,
  onCreateAlbumInline,
  onSave,
}: FullScreenTrackFormProps) {
  const initialSourceMode: 'file' | 'url' = existingTrack ? 'url' : 'file';
  const initialTitle = existingTrack?.title || '';
  const initialArtistId = existingTrack?.artistId || artists[0]?.id || '';
  const initialArtistName =
    existingTrack?.artist || artists[0]?.name || account?.displayName || '';
  const initialAlbumId = existingTrack?.albumId || '';
  const initialGenre: MusicGenre =
    existingTrack?.genre || preferences.defaultGenre || 'Afrobeats';
  const initialMood: MusicMood =
    existingTrack?.mood || preferences.defaultMood || 'Upbeat';
  const initialBpm = existingTrack?.bpm ? String(existingTrack.bpm) : '';
  const initialClipStart = String(existingTrack?.clipStartSeconds || 0);
  const initialDurationSec = String(existingTrack?.durationSeconds || 180);
  const initialAudioUrl = existingTrack?.audioUrl || '';
  const initialCoverUrl = existingTrack?.coverUrl || '';

  const [step, setStep] = useState<UploadStep>(1);

  // Step 1 state
  const [sourceMode, setSourceMode] = useState<'file' | 'url'>(initialSourceMode);
  const [title, setTitle] = useState(initialTitle);
  const [artistId, setArtistId] = useState(initialArtistId);
  const [artistName, setArtistName] = useState(initialArtistName);
  const [genre, setGenre] = useState<MusicGenre>(initialGenre);
  const [mood, setMood] = useState<MusicMood>(initialMood);
  const [bpm, setBpm] = useState(initialBpm);
  const [clipStart, setClipStart] = useState(initialClipStart);
  const [durationSec, setDurationSec] = useState(initialDurationSec);
  const [audioUrl, setAudioUrl] = useState(initialAudioUrl);
  const [coverUrl, setCoverUrl] = useState(initialCoverUrl);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState(initialCoverUrl);

  // Step 2 state (2-in-1 release linking/creation + credits)
  const [releaseMode, setReleaseMode] = useState<'standalone' | 'existing' | 'new'>(
    initialAlbumId ? 'existing' : 'standalone'
  );
  const [albumId, setAlbumId] = useState(initialAlbumId);
  const [newReleaseTitle, setNewReleaseTitle] = useState('');
  const [newReleaseType, setNewReleaseType] = useState<MusicReleaseType>('single');
  const [newReleaseYear, setNewReleaseYear] = useState(String(new Date().getFullYear()));
  const [composers, setComposers] = useState(existingTrack?.credits?.composers || '');
  const [producers, setProducers] = useState(existingTrack?.credits?.producers || '');
  const [performers, setPerformers] = useState(existingTrack?.credits?.performers || '');
  const [isrc, setIsrc] = useState(existingTrack?.credits?.isrc || '');
  const [labelName, setLabelName] = useState(
    existingTrack?.credits?.labelName ||
      preferences.defaultLabelName ||
      (account?.type === 'label' ? account.displayName : '')
  );

  // Step 3 state (territory, optional collaborator splits, rights confirmation)
  const [availability, setAvailability] = useState<CountryAvailability>(
    existingTrack?.countryAvailability || {
      mode: preferences.defaultCountryMode || 'worldwide',
      countryCodes: [],
    }
  );
  const [rightsConfirmed, setRightsConfirmed] = useState(Boolean(existingTrack?.rightsConfirmed));
  const [configureSplits, setConfigureSplits] = useState(false);
  const [splitEntries, setSplitEntries] = useState<MusicSplitEntry[]>(() => [
    buildDefaultOwnerEntry({
      name: account?.displayName || initialArtistName || 'Primary Creator',
      email: ownerEmail,
      role: preferences.defaultOwnerRole || 'primary_artist',
    }),
  ]);

  // Validation & submission UI state
  const [step1Attempted, setStep1Attempted] = useState(false);
  const [step2Attempted, setStep2Attempted] = useState(false);
  const [step3Attempted, setStep3Attempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    title: string;
    artist: string;
    releaseSummary: string;
  } | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const audioUrlInputRef = useRef<HTMLInputElement | null>(null);
  const artistInputRef = useRef<HTMLInputElement | null>(null);
  const newReleaseTitleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (coverPreview.startsWith('blob:')) {
        URL.revokeObjectURL(coverPreview);
      }
    };
  }, [coverPreview]);

  const matchedArtist = useMemo(
    () => artists.find((a) => a.id === artistId),
    [artists, artistId]
  );
  const effectiveArtistName = (matchedArtist?.name || artistName).trim();

  const step1Validation = useMemo(
    () =>
      validateTrackStep1({
        sourceMode,
        hasAudioFile: Boolean(audioFile),
        audioUrl,
        title,
        artistName: effectiveArtistName,
        durationSec,
        bpm,
        clipStart,
      }),
    [sourceMode, audioFile, audioUrl, title, effectiveArtistName, durationSec, bpm, clipStart]
  );

  const step2Validation = useMemo(
    () =>
      validateTrackStep2({
        releaseMode: releaseMode === 'new' ? 'new' : 'existing',
        newReleaseTitle,
        newReleaseYear,
      }),
    [releaseMode, newReleaseTitle, newReleaseYear]
  );

  const availValidation = useMemo(
    () => validateCountryAvailability(availability),
    [availability]
  );

  const splitValidation = useMemo(() => {
    if (!configureSplits || existingTrack) {
      return { valid: true as const, error: undefined };
    }
    return validateSplitEntries(splitEntries, { requireExactHundred: true });
  }, [configureSplits, existingTrack, splitEntries]);

  const step1Errors: TrackStep1FieldErrors = step1Attempted ? step1Validation.errors : {};
  const step2Errors: TrackStep2FieldErrors = step2Attempted ? step2Validation.errors : {};

  const isDirty = useMemo(() => {
    if (successInfo) return false;
    return (
      sourceMode !== initialSourceMode ||
      title !== initialTitle ||
      artistId !== initialArtistId ||
      artistName !== initialArtistName ||
      albumId !== initialAlbumId ||
      genre !== initialGenre ||
      mood !== initialMood ||
      bpm !== initialBpm ||
      clipStart !== initialClipStart ||
      durationSec !== initialDurationSec ||
      audioUrl !== initialAudioUrl ||
      coverUrl !== initialCoverUrl ||
      Boolean(audioFile) ||
      Boolean(coverFile) ||
      releaseMode === 'new' ||
      Boolean(newReleaseTitle.trim()) ||
      composers !== (existingTrack?.credits?.composers || '') ||
      producers !== (existingTrack?.credits?.producers || '') ||
      performers !== (existingTrack?.credits?.performers || '') ||
      isrc !== (existingTrack?.credits?.isrc || '') ||
      configureSplits ||
      rightsConfirmed !== Boolean(existingTrack?.rightsConfirmed)
    );
  }, [
    successInfo,
    sourceMode,
    initialSourceMode,
    title,
    initialTitle,
    artistId,
    initialArtistId,
    artistName,
    initialArtistName,
    albumId,
    initialAlbumId,
    genre,
    initialGenre,
    mood,
    initialMood,
    bpm,
    initialBpm,
    clipStart,
    initialClipStart,
    durationSec,
    initialDurationSec,
    audioUrl,
    initialAudioUrl,
    coverUrl,
    initialCoverUrl,
    audioFile,
    coverFile,
    releaseMode,
    newReleaseTitle,
    composers,
    producers,
    performers,
    isrc,
    configureSplits,
    rightsConfirmed,
    existingTrack,
  ]);

  const handleCoverPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverFile(file);
    if (coverPreview.startsWith('blob:')) {
      URL.revokeObjectURL(coverPreview);
    }
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleAudioPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFile(file);
    if (!title.trim()) {
      const base = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (base) setTitle(base.slice(0, 120));
    }
    const url = URL.createObjectURL(file);
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.src = url;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setDurationSec(String(Math.max(1, Math.round(probe.duration))));
      }
      URL.revokeObjectURL(url);
    };
    probe.onerror = () => URL.revokeObjectURL(url);
  };

  const addSplitRow = () => {
    if (splitEntries.length >= 20) return;
    setSplitEntries((prev) => [
      ...prev,
      {
        id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        email: '',
        role: 'featured_artist',
        masterPct: 0,
        publishingPct: 0,
        status: 'invited',
        isOwner: false,
      },
    ]);
  };

  const updateSplitRow = <K extends keyof MusicSplitEntry>(
    id: string,
    key: K,
    value: MusicSplitEntry[K]
  ) => {
    setSplitEntries((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [key]: value } : row))
    );
  };

  const tryGoToStep = (targetStep: UploadStep) => {
    setSubmitError(null);
    if (targetStep === step) return;
    if (targetStep > 1) {
      setStep1Attempted(true);
      if (!step1Validation.valid) {
        setStep(1);
        if (step1Validation.errors.audio && sourceMode === 'url') {
          audioUrlInputRef.current?.focus();
        } else if (step1Validation.errors.title) {
          titleInputRef.current?.focus();
        } else if (step1Validation.errors.artist) {
          artistInputRef.current?.focus();
        }
        return;
      }
    }
    if (targetStep > 2) {
      setStep2Attempted(true);
      if (!step2Validation.valid) {
        setStep(2);
        newReleaseTitleRef.current?.focus();
        return;
      }
    }
    setStep(targetStep);
  };

  const handleResetForAnother = () => {
    setStep(1);
    setSourceMode('file');
    setTitle('');
    setAudioFile(null);
    setAudioUrl('');
    setCoverFile(null);
    setCoverUrl('');
    setCoverPreview('');
    setBpm('');
    setClipStart('0');
    setDurationSec('180');
    setReleaseMode('standalone');
    setAlbumId('');
    setNewReleaseTitle('');
    setComposers('');
    setProducers('');
    setPerformers('');
    setIsrc('');
    setConfigureSplits(false);
    setSplitEntries([
      buildDefaultOwnerEntry({
        name: account?.displayName || artistName || 'Primary Creator',
        email: ownerEmail,
        role: preferences.defaultOwnerRole || 'primary_artist',
      }),
    ]);
    setRightsConfirmed(false);
    setStep1Attempted(false);
    setStep2Attempted(false);
    setStep3Attempted(false);
    setSubmitError(null);
    setProgress(0);
    setSuccessInfo(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSubmitError(null);

    if (step === 1) {
      tryGoToStep(2);
      return;
    }
    if (step === 2) {
      tryGoToStep(3);
      return;
    }

    // Final Step 3 submission: validate all 3 steps
    setStep1Attempted(true);
    setStep2Attempted(true);
    setStep3Attempted(true);

    if (!step1Validation.valid) {
      setStep(1);
      return;
    }
    if (!step2Validation.valid) {
      setStep(2);
      return;
    }
    if (!availValidation.valid || !splitValidation.valid || !rightsConfirmed) {
      return;
    }

    setSaving(true);
    setProgress(5);
    try {
      let finalAudioUrl = audioUrl.trim();
      let finalDuration = Math.max(1, Number(durationSec) || 120);

      if (sourceMode === 'file' && audioFile) {
        const uploaded = await uploadTrackAudio(audioFile, (pct) => {
          setProgress(Math.min(65, Math.max(10, Math.round(pct * 0.65))));
        });
        finalAudioUrl = uploaded.url;
        finalDuration = uploaded.durationSeconds;
      }

      if (!finalAudioUrl) {
        throw new Error('Upload an audio file or provide a valid stream URL.');
      }

      const existingAlbum =
        releaseMode === 'existing' ? albums.find((al) => al.id === albumId) : undefined;

      let finalCoverUrl = coverUrl.trim() || existingAlbum?.coverUrl || defaultCoverImg;
      if (coverFile) {
        setProgress(70);
        finalCoverUrl = await uploadTrackCoverArt(coverFile, (pct) => {
          setProgress(70 + Math.round(pct * 0.2));
        });
      }

      let resolvedAlbumId = existingAlbum?.id;
      let resolvedAlbumTitle = existingAlbum?.title;
      let releaseSummary = existingAlbum
        ? `${existingAlbum.title} (${existingAlbum.releaseYear})`
        : 'Standalone single';

      if (releaseMode === 'new' && onCreateAlbumInline && account) {
        setProgress(92);
        const createdAlbum = await onCreateAlbumInline({
          artistId: matchedArtist?.id || account.id,
          artistName: effectiveArtistName,
          title: newReleaseTitle.trim(),
          releaseType: newReleaseType,
          releaseYear: Math.min(2100, Math.max(1900, Number(newReleaseYear) || new Date().getFullYear())),
          coverUrl: finalCoverUrl,
          genre,
        });
        resolvedAlbumId = createdAlbum.id;
        resolvedAlbumTitle = createdAlbum.title;
        releaseSummary = `New ${createdAlbum.releaseType}: ${createdAlbum.title}`;
      }

      const payload: MusicUploadPayload = {
        title: title.trim(),
        artist: effectiveArtistName,
        artistId: matchedArtist?.id || undefined,
        accountId: account?.id || undefined,
        albumId: resolvedAlbumId,
        album: resolvedAlbumTitle,
        genre,
        mood,
        credits: {
          composers: composers.trim() || undefined,
          producers: producers.trim() || undefined,
          performers: performers.trim() || undefined,
          isrc: isrc.trim() || undefined,
          labelName: labelName.trim() || undefined,
        },
        durationSeconds: finalDuration,
        bpm: bpm ? Number(bpm) : undefined,
        coverUrl: finalCoverUrl,
        audioUrl: finalAudioUrl,
        clipStartSeconds: Math.max(0, Number(clipStart) || 0),
        countryAvailability: availability,
        rightsConfirmed: true,
      };

      await onSave(payload, configureSplits && !existingTrack ? splitEntries : null);
      setProgress(100);
      setSuccessInfo({
        title: payload.title,
        artist: payload.artist,
        releaseSummary,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save song.');
    } finally {
      setSaving(false);
    }
  };

  const masterTotal = sumMasterPct(splitEntries);
  const publishingTotal = sumPublishingPct(splitEntries);

  const primaryCtaLabel =
    step === 1
      ? 'Continue to Release & Credits'
      : step === 2
        ? 'Continue to Territory & Rights'
        : existingTrack
          ? 'Save changes'
          : 'Submit for approval';

  const successState: FullScreenModalSuccessState | null = successInfo
    ? {
        title: existingTrack ? 'Song updated' : 'Song submitted for approval',
        message: `${successInfo.title} by ${successInfo.artist}`,
        meta: `${successInfo.releaseSummary} · Reviewed in Looma Admin before appearing in posts`,
        secondaryAction: !existingTrack
          ? {
              label: 'Upload another song',
              onClick: handleResetForAnother,
            }
          : undefined,
      }
    : null;

  return (
    <FullScreenModal
      title={existingTrack ? `Edit song — ${existingTrack.title}` : 'Upload & Release'}
      submitLabel={primaryCtaLabel}
      savingLabel={existingTrack ? 'Saving changes...' : 'Uploading & submitting...'}
      saving={saving}
      isDirty={isDirty}
      discardMessage="Your uploaded song details and release settings have not been saved yet."
      error={submitError}
      progressPct={saving ? progress : null}
      successState={successState}
      headerRight={
        !successInfo ? (
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            Step {step} of 3
          </span>
        ) : undefined
      }
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {/* Unified 3-Step Strip */}
      <section className="py-4 space-y-3">
        <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Upload steps">
          {STEP_LABELS.map((item) => {
            const active = step === item.step;
            const completed = step > item.step;
            return (
              <button
                key={item.step}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={saving}
                onClick={() => tryGoToStep(item.step)}
                className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : completed
                      ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-white/10 bg-[#0D111A] text-slate-400 hover:border-white/25 hover:text-white'
                }`}
              >
                <span className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-mono">
                  {completed ? <Check className="h-3 w-3" aria-hidden="true" /> : item.step}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {step > 1 && (
          <div>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setSubmitError(null);
                setStep((s) => (s === 3 ? 2 : 1));
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer transition-colors py-1"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Step {step - 1}
            </button>
          </div>
        )}
      </section>

      {/* STEP 1: Audio Master & Song Details */}
      {step === 1 && (
        <>
          <section className="py-5 sm:py-6 space-y-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Audio master
              </h3>
              <div className="inline-flex rounded-lg border border-white/10 bg-[#0D111A] p-1 w-fit">
                <button
                  type="button"
                  onClick={() => setSourceMode('file')}
                  className={`min-h-[32px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium cursor-pointer transition-colors ${
                    sourceMode === 'file'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FileAudio className="h-3.5 w-3.5" aria-hidden="true" />
                  Audio file
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('url')}
                  className={`min-h-[32px] inline-flex items-center gap-1.5 rounded-md px-3 text-xs font-medium cursor-pointer transition-colors ${
                    sourceMode === 'url'
                      ? 'bg-cyan-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Stream URL
                </button>
              </div>
            </div>

            {sourceMode === 'file' ? (
              <label
                className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-[#0D111A] px-6 py-7 text-center cursor-pointer transition-colors ${
                  step1Errors.audio
                    ? 'border-rose-500/70'
                    : 'border-white/20 hover:border-cyan-400/50'
                }`}
              >
                <FileAudio className="h-6 w-6 text-cyan-300" aria-hidden="true" />
                <span className="text-sm font-medium text-white break-all">
                  {audioFile ? audioFile.name : 'Choose an MP3, WAV, M4A, or AAC file'}
                </span>
                <span className="text-xs text-slate-400">
                  {audioFile
                    ? `${(audioFile.size / (1024 * 1024)).toFixed(2)} MB ready to upload`
                    : 'Up to 35 MB. Duration is detected automatically.'}
                </span>
                <input type="file" accept="audio/*" onChange={handleAudioPick} className="hidden" />
              </label>
            ) : (
              <div className="space-y-1.5">
                <label htmlFor="track-audio-url" className="block text-xs font-medium text-slate-300">
                  Direct audio URL *
                </label>
                <input
                  ref={audioUrlInputRef}
                  id="track-audio-url"
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={audioUrl}
                  onChange={(e) => setAudioUrl(e.target.value)}
                  placeholder="https://example.com/track.mp3"
                  aria-invalid={Boolean(step1Errors.audio)}
                  aria-describedby={step1Errors.audio ? 'track-audio-error' : undefined}
                  className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                    step1Errors.audio
                      ? 'border-rose-500/70 focus:border-rose-400'
                      : 'border-white/12 focus:border-cyan-400/70'
                  }`}
                />
              </div>
            )}
            {step1Errors.audio && (
              <p id="track-audio-error" role="alert" className="text-xs text-rose-400">
                {step1Errors.audio}
              </p>
            )}
          </section>

          <section className="py-5 sm:py-6 space-y-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Song artwork &amp; details
            </h3>

            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
              <img
                src={coverPreview || defaultCoverImg}
                alt="Cover art preview"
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
                    <input type="file" accept="image/*" onChange={handleCoverPick} className="hidden" />
                  </label>
                  <input
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={coverUrl}
                    onChange={(e) => {
                      setCoverUrl(e.target.value);
                      if (!coverFile) setCoverPreview(e.target.value);
                    }}
                    placeholder="Or paste cover image URL"
                    className="flex-1 min-w-0 w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="track-title" className="block text-xs font-medium text-slate-300">
                  Song title *
                </label>
                <input
                  ref={titleInputRef}
                  id="track-title"
                  type="text"
                  autoCapitalize="words"
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Golden Hour"
                  aria-invalid={Boolean(step1Errors.title)}
                  aria-describedby={step1Errors.title ? 'track-title-error' : undefined}
                  className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                    step1Errors.title
                      ? 'border-rose-500/70 focus:border-rose-400'
                      : 'border-white/12 focus:border-cyan-400/70'
                  }`}
                />
                {step1Errors.title && (
                  <p id="track-title-error" role="alert" className="text-xs text-rose-400">
                    {step1Errors.title}
                  </p>
                )}
              </div>

              {artists.length > 0 ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="track-artist-select" className="block text-xs font-medium text-slate-300">
                    Primary artist *
                  </label>
                  <select
                    id="track-artist-select"
                    value={artistId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setArtistId(id);
                      const found = artists.find((a) => a.id === id);
                      if (found) setArtistName(found.name);
                    }}
                    className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                  >
                    {artists.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  {step1Errors.artist && (
                    <p role="alert" className="text-xs text-rose-400">
                      {step1Errors.artist}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="track-artist-name" className="block text-xs font-medium text-slate-300">
                    Artist name *
                  </label>
                  <input
                    ref={artistInputRef}
                    id="track-artist-name"
                    type="text"
                    autoCapitalize="words"
                    autoComplete="name"
                    maxLength={80}
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    placeholder="Artist or stage name"
                    aria-invalid={Boolean(step1Errors.artist)}
                    aria-describedby={step1Errors.artist ? 'track-artist-error' : undefined}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                      step1Errors.artist
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {step1Errors.artist && (
                    <p id="track-artist-error" role="alert" className="text-xs text-rose-400">
                      {step1Errors.artist}
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="track-genre" className="block text-xs font-medium text-slate-300">
                  Genre
                </label>
                <select
                  id="track-genre"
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

              <div className="space-y-1.5">
                <label htmlFor="track-mood" className="block text-xs font-medium text-slate-300">
                  Mood
                </label>
                <select
                  id="track-mood"
                  value={mood}
                  onChange={(e) => setMood(e.target.value as MusicMood)}
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                >
                  {MUSIC_MOODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:col-span-2">
                <div className="space-y-1.5">
                  <label htmlFor="track-duration" className="block text-xs font-medium text-slate-300">
                    Duration (sec)
                  </label>
                  <input
                    id="track-duration"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={3600}
                    value={durationSec}
                    onChange={(e) => setDurationSec(e.target.value)}
                    aria-invalid={Boolean(step1Errors.duration)}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3 text-sm font-mono text-white focus:outline-none ${
                      step1Errors.duration
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {step1Errors.duration && (
                    <p role="alert" className="text-xs text-rose-400">
                      {step1Errors.duration}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="track-bpm" className="block text-xs font-medium text-slate-300">
                    BPM (optional)
                  </label>
                  <input
                    id="track-bpm"
                    type="number"
                    inputMode="numeric"
                    min={40}
                    max={260}
                    value={bpm}
                    onChange={(e) => setBpm(e.target.value)}
                    placeholder="118"
                    aria-invalid={Boolean(step1Errors.bpm)}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3 text-sm font-mono text-white placeholder:text-slate-600 focus:outline-none ${
                      step1Errors.bpm
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {step1Errors.bpm && (
                    <p role="alert" className="text-xs text-rose-400">
                      {step1Errors.bpm}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="track-hook" className="block text-xs font-medium text-slate-300">
                    Hook start (sec)
                  </label>
                  <input
                    id="track-hook"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={clipStart}
                    onChange={(e) => setClipStart(e.target.value)}
                    aria-invalid={Boolean(step1Errors.clipStart)}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3 text-sm font-mono text-white focus:outline-none ${
                      step1Errors.clipStart
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {step1Errors.clipStart && (
                    <p role="alert" className="text-xs text-rose-400">
                      {step1Errors.clipStart}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      {/* STEP 2: Release Assignment / Inline Creation & Credits */}
      {step === 2 && (
        <>
          <section className="py-5 sm:py-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Release placement
              </h3>
              <p className="text-xs text-slate-400">
                Keep as a standalone single, attach to an existing release, or create a new release now.
              </p>
            </div>

            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Release placement">
              <button
                type="button"
                role="radio"
                aria-checked={releaseMode === 'standalone'}
                onClick={() => {
                  setReleaseMode('standalone');
                  setAlbumId('');
                }}
                className={`min-h-[38px] rounded-lg border px-3.5 text-xs font-semibold cursor-pointer transition-colors ${
                  releaseMode === 'standalone'
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/12 bg-[#0D111A] text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                Standalone single
              </button>

              {albums.length > 0 && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={releaseMode === 'existing'}
                  onClick={() => {
                    setReleaseMode('existing');
                    if (!albumId && albums[0]) setAlbumId(albums[0].id);
                  }}
                  className={`min-h-[38px] rounded-lg border px-3.5 text-xs font-semibold cursor-pointer transition-colors ${
                    releaseMode === 'existing'
                      ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/12 bg-[#0D111A] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Existing release ({albums.length})
                </button>
              )}

              {onCreateAlbumInline && account && (
                <button
                  type="button"
                  role="radio"
                  aria-checked={releaseMode === 'new'}
                  onClick={() => setReleaseMode('new')}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold cursor-pointer transition-colors ${
                    releaseMode === 'new'
                      ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/12 bg-[#0D111A] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Disc3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Create new release
                </button>
              )}
            </div>

            {releaseMode === 'existing' && albums.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <label htmlFor="track-album-select" className="block text-xs font-medium text-slate-300">
                  Select release
                </label>
                <select
                  id="track-album-select"
                  value={albumId}
                  onChange={(e) => setAlbumId(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                >
                  {albums.map((al) => (
                    <option key={al.id} value={al.id}>
                      {al.title} ({al.releaseType.toUpperCase()} · {al.releaseYear})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {releaseMode === 'new' && (
              <div className="grid gap-4 pt-2 sm:grid-cols-2 border-l-2 border-cyan-400/50 pl-3.5">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="inline-release-title" className="block text-xs font-medium text-slate-300">
                    New release title *
                  </label>
                  <input
                    ref={newReleaseTitleRef}
                    id="inline-release-title"
                    type="text"
                    autoCapitalize="words"
                    maxLength={100}
                    value={newReleaseTitle}
                    onChange={(e) => setNewReleaseTitle(e.target.value)}
                    placeholder="e.g. Midnight Frequencies"
                    aria-invalid={Boolean(step2Errors.newReleaseTitle)}
                    aria-describedby={
                      step2Errors.newReleaseTitle ? 'inline-release-title-error' : undefined
                    }
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                      step2Errors.newReleaseTitle
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {step2Errors.newReleaseTitle && (
                    <p
                      id="inline-release-title-error"
                      role="alert"
                      className="text-xs text-rose-400"
                    >
                      {step2Errors.newReleaseTitle}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-300">Release type</span>
                  <div className="flex flex-wrap gap-2">
                    {(['single', 'ep', 'album'] as const).map((rt) => (
                      <button
                        key={rt}
                        type="button"
                        onClick={() => setNewReleaseType(rt)}
                        className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold uppercase cursor-pointer transition-colors ${
                          newReleaseType === rt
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
                  <label htmlFor="inline-release-year" className="block text-xs font-medium text-slate-300">
                    Release year
                  </label>
                  <input
                    id="inline-release-year"
                    type="number"
                    inputMode="numeric"
                    min={1900}
                    max={2100}
                    value={newReleaseYear}
                    onChange={(e) => setNewReleaseYear(e.target.value)}
                    aria-invalid={Boolean(step2Errors.newReleaseYear)}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm font-mono text-white focus:outline-none ${
                      step2Errors.newReleaseYear
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {step2Errors.newReleaseYear && (
                    <p role="alert" className="text-xs text-rose-400">
                      {step2Errors.newReleaseYear}
                    </p>
                  )}
                </div>
                <p className="text-xs text-slate-400 sm:col-span-2">
                  Uses {effectiveArtistName || 'selected artist'} ({genre}) and song cover artwork.
                </p>
              </div>
            )}
          </section>

          <section className="py-5 sm:py-6 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Credits &amp; identifiers (optional)
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="track-composers" className="block text-xs font-medium text-slate-300">
                  Composers / songwriters
                </label>
                <input
                  id="track-composers"
                  type="text"
                  autoCapitalize="words"
                  maxLength={200}
                  value={composers}
                  onChange={(e) => setComposers(e.target.value)}
                  placeholder="Comma-separated names"
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="track-producers" className="block text-xs font-medium text-slate-300">
                  Producers
                </label>
                <input
                  id="track-producers"
                  type="text"
                  autoCapitalize="words"
                  maxLength={200}
                  value={producers}
                  onChange={(e) => setProducers(e.target.value)}
                  placeholder="Comma-separated names"
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="track-performers" className="block text-xs font-medium text-slate-300">
                  Featured performers
                </label>
                <input
                  id="track-performers"
                  type="text"
                  autoCapitalize="words"
                  maxLength={200}
                  value={performers}
                  onChange={(e) => setPerformers(e.target.value)}
                  placeholder="Featured artists or session players"
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="track-label" className="block text-xs font-medium text-slate-300">
                  Label / imprint
                </label>
                <input
                  id="track-label"
                  type="text"
                  autoCapitalize="words"
                  maxLength={100}
                  value={labelName}
                  onChange={(e) => setLabelName(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="track-isrc" className="block text-xs font-medium text-slate-300">
                  ISRC
                </label>
                <input
                  id="track-isrc"
                  type="text"
                  autoCapitalize="characters"
                  maxLength={32}
                  value={isrc}
                  onChange={(e) => setIsrc(e.target.value.toUpperCase())}
                  placeholder="GH-A01-26-00001"
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm font-mono text-white placeholder:text-slate-600 focus:border-cyan-400/70 focus:outline-none"
                />
              </div>
            </div>
          </section>
        </>
      )}

      {/* STEP 3: Territory, Optional Revenue Splits & Rights */}
      {step === 3 && (
        <>
          <section className="py-5 sm:py-6 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Country availability
            </h3>
            <CountryAvailabilityPicker flat value={availability} onChange={setAvailability} />
            {step3Attempted && !availValidation.valid && (
              <p role="alert" className="text-xs text-rose-400">
                {availValidation.error || 'Fix country availability selection.'}
              </p>
            )}
          </section>

          {!existingTrack && (
            <section className="py-5 sm:py-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Collaborators &amp; revenue split (optional)
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Invite co-artists, producers, or writers and create the split sheet now.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={configureSplits}
                  aria-label="Enable collaborator revenue split"
                  onClick={() => setConfigureSplits((v) => !v)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                    configureSplits ? 'bg-cyan-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                      configureSplits ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {configureSplits && (
                <div className="space-y-4 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-300 tabular-nums">
                      Master: {masterTotal}% · Publishing: {publishingTotal}%
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSplitEntries((prev) => autoBalanceOwnerSplit(prev))}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 text-cyan-300 hover:border-cyan-400/40 cursor-pointer"
                      >
                        <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                        Auto-balance
                      </button>
                      <button
                        type="button"
                        onClick={addSplitRow}
                        disabled={splitEntries.length >= 20}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30 px-2.5 text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Add collaborator
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-white/10 border-t border-white/10">
                    {splitEntries.map((row, idx) => (
                      <div key={row.id} className="py-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-200">
                            {row.isOwner ? 'Primary owner' : `Collaborator ${idx + 1}`}
                          </span>
                          {!row.isOwner && splitEntries.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSplitEntries((prev) => prev.filter((item) => item.id !== row.id))
                              }
                              aria-label="Remove collaborator"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block space-y-1">
                            <span className="text-xs text-slate-400">Name</span>
                            <input
                              type="text"
                              autoCapitalize="words"
                              maxLength={80}
                              value={row.name}
                              onChange={(e) => updateSplitRow(row.id, 'name', e.target.value)}
                              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs text-slate-400">Email</span>
                            <input
                              type="email"
                              inputMode="email"
                              autoCapitalize="none"
                              autoCorrect="off"
                              spellCheck={false}
                              maxLength={200}
                              value={row.email}
                              onChange={(e) => updateSplitRow(row.id, 'email', e.target.value)}
                              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                            />
                          </label>
                          <label className="block space-y-1 sm:col-span-2">
                            <span className="text-xs text-slate-400">Role</span>
                            <select
                              value={row.role}
                              onChange={(e) =>
                                updateSplitRow(
                                  row.id,
                                  'role',
                                  e.target.value as MusicCollaborationRole
                                )
                              }
                              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                            >
                              {MUSIC_COLLABORATION_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {formatSplitRole(r)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs text-slate-400">Master %</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={100}
                              step="any"
                              value={row.masterPct}
                              onChange={(e) =>
                                updateSplitRow(row.id, 'masterPct', Number(e.target.value) || 0)
                              }
                              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm font-mono text-white focus:border-cyan-400/70 focus:outline-none"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs text-slate-400">Publishing %</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={100}
                              step="any"
                              value={row.publishingPct}
                              onChange={(e) =>
                                updateSplitRow(
                                  row.id,
                                  'publishingPct',
                                  Number(e.target.value) || 0
                                )
                              }
                              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm font-mono text-white focus:border-cyan-400/70 focus:outline-none"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>

                  {step3Attempted && !splitValidation.valid && (
                    <p role="alert" className="text-xs text-rose-400">
                      {splitValidation.error}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          <section className="py-5 sm:py-6 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Rights confirmation
            </h3>
            <label className="flex items-start gap-3 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={rightsConfirmed}
                onChange={(e) => setRightsConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-cyan-500 shrink-0"
              />
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  I confirm that I own or control the rights to this recording *
                </span>
                <p className="text-xs text-slate-400">
                  You have cleared all master recordings, samples, lyrics, and collaborator permissions required to distribute this track in Looma posts.
                </p>
              </div>
            </label>
            {step3Attempted && !rightsConfirmed && (
              <p role="alert" className="text-xs text-rose-400">
                Confirm that you own or control the rights to upload this song.
              </p>
            )}
          </section>
        </>
      )}
    </FullScreenModal>
  );
}
