import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Disc3,
  Flame,
  Music,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AttachedMusicTrack,
  MusicGenre,
  MusicTrack,
  PostMusicRef,
  ResolvedMusicTrackAvailable,
  StoryMusicStickerStyle,
} from '../types/music';
import {
  DEFAULT_POST_CLIP_DURATION,
  MAX_POST_CLIP_SECONDS,
  MIN_POST_CLIP_SECONDS,
  MUSIC_GENRES,
} from '../types/music';
import {
  primeMusicResolveCache,
  reportMusicEvent,
  searchCatalogApi,
} from '../services/music';
import { createQualifiedPlayTracker } from '../utils/musicPlayTracker';
import {
  createAttachedMusicTrack,
  formatClipRange,
  formatPlayCount,
  formatTrackDuration,
  formatUseCount,
  generateWaveformPattern,
  sanitizeClipWindow,
  sanitizePostMusicRef,
} from '../utils/musicLogic';
import {
  applySafeAudioVolume,
  classifyAudioPlaybackError,
  configureInlineAudioElement,
  seekAudioIfReady,
  setAudioSourceIfChanged,
} from '../utils/musicPlayback';

export interface SongDiscoveryModalProps {
  open: boolean;
  mode?: 'story' | 'post';
  initialSelectedTrack?: AttachedMusicTrack | null;
  initialPostMusicRef?: PostMusicRef | null;
  initialPreviewTrack?: ResolvedMusicTrackAvailable | null;
  onClose: () => void;
  onSelectTrack?: (track: AttachedMusicTrack) => void;
  onSelectPostMusicRef?: (
    ref: PostMusicRef,
    preview: ResolvedMusicTrackAvailable
  ) => void;
}

export function SongDiscoveryModal({
  open,
  mode = 'story',
  initialSelectedTrack = null,
  initialPostMusicRef = null,
  initialPreviewTrack = null,
  onClose,
  onSelectTrack,
  onSelectPostMusicRef,
}: SongDiscoveryModalProps) {
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<MusicGenre | 'All'>('All');
  const [activeTab, setActiveTab] = useState<'trending' | 'all'>('trending');

  // Currently auditioning/playing track
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  // Selected track & clip settings
  const [stagedTrack, setStagedTrack] = useState<MusicTrack | null>(null);
  const [clipStart, setClipStart] = useState<number>(0);
  const [postClipLength, setPostClipLength] = useState<number>(DEFAULT_POST_CLIP_DURATION);
  const [stickerStyle, setStickerStyle] = useState<StoryMusicStickerStyle>('vinyl');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clipBoundsRef = useRef<{ start: number; end: number }>({ start: 0, end: 30 });
  const pendingSeekRef = useRef<number | null>(null);
  const playRequestIdRef = useRef(0);
  const reportedPlayIdsRef = useRef<Set<string>>(new Set());

  const activeClipLength = useMemo(() => {
    if (mode === 'story') {
      return stagedTrack ? Math.min(15, stagedTrack.durationSeconds) : 15;
    }
    if (!stagedTrack) return DEFAULT_POST_CLIP_DURATION;
    const minLen = Math.min(MIN_POST_CLIP_SECONDS, stagedTrack.durationSeconds);
    const maxLen = Math.min(MAX_POST_CLIP_SECONDS, stagedTrack.durationSeconds);
    return Math.min(maxLen, Math.max(minLen, postClipLength));
  }, [mode, stagedTrack, postClipLength]);

  useEffect(() => {
    clipBoundsRef.current = {
      start: clipStart,
      end: clipStart + activeClipLength,
    };
  }, [clipStart, activeClipLength]);

  // Immediately stage an explicitly supplied preview track (e.g. from Audio Details "Use audio")
  useEffect(() => {
    if (!open || !initialPreviewTrack || stagedTrack) return;
    const totalDur = Math.max(1, initialPreviewTrack.durationSeconds || 120);
    const desiredClipStart = Math.max(
      0,
      Math.min(
        Math.max(0, totalDur - DEFAULT_POST_CLIP_DURATION),
        initialPostMusicRef?.clipStartSeconds ?? initialPreviewTrack.clipStartSeconds ?? 0
      )
    );
    const desiredClipLen = initialPostMusicRef
      ? Math.max(
          MIN_POST_CLIP_SECONDS,
          Math.min(
            MAX_POST_CLIP_SECONDS,
            initialPostMusicRef.clipEndSeconds - initialPostMusicRef.clipStartSeconds
          )
        )
      : Math.min(DEFAULT_POST_CLIP_DURATION, totalDur);

    setStagedTrack({
      id: initialPreviewTrack.trackId,
      title: initialPreviewTrack.title,
      artist: initialPreviewTrack.artist,
      artistId: initialPreviewTrack.artistId,
      album: initialPreviewTrack.album,
      genre: (initialPreviewTrack.genre as MusicGenre) || 'Pop',
      mood: initialPreviewTrack.mood as MusicTrack['mood'],
      durationSeconds: totalDur,
      coverUrl: initialPreviewTrack.coverUrl,
      audioUrl: initialPreviewTrack.audioUrl,
      clipStartSeconds: desiredClipStart,
      clipDurationSeconds: desiredClipLen,
      credits: initialPreviewTrack.credits,
      rightsConfirmed: initialPreviewTrack.rightsConfirmed ?? true,
      allowPosts: initialPreviewTrack.allowPosts,
      explicit: initialPreviewTrack.explicit,
      status: 'approved',
      isLegacy: initialPreviewTrack.isLegacy,
      isTrending: initialPreviewTrack.isTrending,
      playCount: initialPreviewTrack.playCount || 0,
      useCount: initialPreviewTrack.useCount || 0,
      uploadedBy: initialPreviewTrack.uploadedBy,
      createdAtMs: 0,
      updatedAtMs: 0,
    });
    setClipStart(desiredClipStart);
    setPostClipLength(desiredClipLen);
  }, [open, initialPreviewTrack, initialPostMusicRef, stagedTrack]);

  // Search/load approved geo-filtered songs via Worker Catalog API
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);

    const timer = window.setTimeout(() => {
      void searchCatalogApi({
        query: searchQuery,
        genre: selectedGenre,
        trending: activeTab === 'trending',
        limit: 60,
      })
        .then((catalog) => {
          if (!active) return;
          setTracks(catalog);
          if (initialPostMusicRef && !stagedTrack && !initialPreviewTrack) {
            const match = catalog.find((t) => t.id === initialPostMusicRef.trackId);
            if (match) {
              setStagedTrack(match);
              setClipStart(initialPostMusicRef.clipStartSeconds);
              setPostClipLength(
                Math.max(
                  MIN_POST_CLIP_SECONDS,
                  Math.min(
                    MAX_POST_CLIP_SECONDS,
                    initialPostMusicRef.clipEndSeconds - initialPostMusicRef.clipStartSeconds
                  )
                )
              );
            }
          } else if (initialSelectedTrack && !stagedTrack && !initialPreviewTrack) {
            const match = catalog.find((t) => t.id === initialSelectedTrack.trackId);
            if (match) {
              setStagedTrack(match);
              setClipStart(initialSelectedTrack.clipStartSeconds);
              if (initialSelectedTrack.stickerStyle) {
                setStickerStyle(initialSelectedTrack.stickerStyle);
              }
            }
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, searchQuery ? 200 : 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, searchQuery, selectedGenre, activeTab, initialPostMusicRef, initialSelectedTrack, initialPreviewTrack, stagedTrack]);

  // Cleanup audio on close
  useEffect(() => {
    if (!open) {
      playRequestIdRef.current += 1;
      pendingSeekRef.current = null;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.removeAttribute('data-track-src');
      }
      setIsPlaying(false);
      setPreviewTrackId(null);
      setStagedTrack(null);
      setAudioError(null);
      reportedPlayIdsRef.current.clear();
    }
  }, [open]);

  const ensureAudio = (): HTMLAudioElement => {
    if (!audioRef.current) {
      audioRef.current = configureInlineAudioElement(new Audio());
    }
    return configureInlineAudioElement(audioRef.current);
  };

  const handleTogglePreview = (track: MusicTrack, forceStartOffset?: number, forceEndOffset?: number) => {
    setAudioError(null);
    const audio = ensureAudio();

    if (previewTrackId === track.id && isPlaying && forceStartOffset === undefined) {
      playRequestIdRef.current += 1;
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (!track.audioUrl?.trim()) {
      setAudioError('This track does not have a playable audio URL.');
      setIsPlaying(false);
      return;
    }

    const requestId = ++playRequestIdRef.current;
    const sourceChanged = setAudioSourceIfChanged(audio, track.audioUrl);
    applySafeAudioVolume(audio, 1, isMuted);

    const startSec = Math.max(0, forceStartOffset ?? (track.clipStartSeconds || 0));
    const endSec =
      forceEndOffset ??
      Math.min(track.durationSeconds, startSec + (mode === 'story' ? 15 : activeClipLength));
    clipBoundsRef.current = { start: startSec, end: endSec };

    if (!sourceChanged && seekAudioIfReady(audio, startSec)) {
      pendingSeekRef.current = null;
    } else {
      pendingSeekRef.current = startSec;
    }

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      void playPromise
        .then(() => {
          if (playRequestIdRef.current !== requestId) return;
          if (pendingSeekRef.current !== null && seekAudioIfReady(audio, pendingSeekRef.current)) {
            pendingSeekRef.current = null;
          }
          setPreviewTrackId(track.id);
          setIsPlaying(true);
          setAudioError(null);
        })
        .catch((err: unknown) => {
          if (playRequestIdRef.current !== requestId) return;
          const classified = classifyAudioPlaybackError(err);
          if (classified.ignored) return;
          setAudioError(classified.message);
          setIsPlaying(false);
        });
    } else {
      setPreviewTrackId(track.id);
      setIsPlaying(true);
    }
  };

  const activePreviewDuration = useMemo(() => {
    const start = clipBoundsRef.current.start;
    const end = clipBoundsRef.current.end;
    return end > start ? end - start : activeClipLength;
  }, [previewTrackId, activeClipLength]);

  useEffect(() => {
    if (!isPlaying || isMuted || !previewTrackId) return;
    if (reportedPlayIdsRef.current.has(previewTrackId)) return;
    const track = tracks.find((t) => t.id === previewTrackId) || stagedTrack;
    const durationSeconds = track?.durationSeconds || activePreviewDuration;
    const tracker = createQualifiedPlayTracker({
      durationSeconds,
      clipDurationSeconds: activePreviewDuration,
    });
    const timer = window.setInterval(() => {
      const audio = audioRef.current;
      const audible = Boolean(audio && !audio.paused && !audio.ended && !audio.muted && audio.volume > 0);
      const visible = typeof document === 'undefined' ? true : document.visibilityState === 'visible';
      const step = tracker.tick({
        nowMs: Date.now(),
        isPlaying: audible,
        isMuted: !audible,
        isVisible: visible,
      });
      if (step.reached && !reportedPlayIdsRef.current.has(previewTrackId)) {
        reportedPlayIdsRef.current.add(previewTrackId);
        void reportMusicEvent(previewTrackId, 'play', {
          listenedSeconds: step.listenedSeconds,
          clipDurationSeconds: activePreviewDuration,
        });
        window.clearInterval(timer);
      }
    }, 1000);
    return () => {
      tracker.pause();
      window.clearInterval(timer);
    };
  }, [isPlaying, isMuted, previewTrackId, activePreviewDuration, tracks, stagedTrack]);

  const handleSelectTrackForStaging = (track: MusicTrack) => {
    setStagedTrack(track);
    if (mode === 'post') {
      const desiredLen = Math.min(
        Math.min(MAX_POST_CLIP_SECONDS, track.durationSeconds),
        Math.max(Math.min(MIN_POST_CLIP_SECONDS, track.durationSeconds), postClipLength)
      );
      setPostClipLength(desiredLen);
      const ref = sanitizePostMusicRef(
        track.id,
        track.clipStartSeconds || 0,
        (track.clipStartSeconds || 0) + desiredLen,
        track.durationSeconds
      );
      setClipStart(ref.clipStartSeconds);
      handleTogglePreview(track, ref.clipStartSeconds, ref.clipEndSeconds);
    } else {
      const sanitized = sanitizeClipWindow(
        track.clipStartSeconds || 0,
        15,
        track.durationSeconds
      );
      setClipStart(sanitized.clipStartSeconds);
      handleTogglePreview(
        track,
        sanitized.clipStartSeconds,
        sanitized.clipStartSeconds + sanitized.clipDurationSeconds
      );
    }
  };

  const handleScrubClipStart = (newStart: number) => {
    if (!stagedTrack) return;
    if (mode === 'post') {
      const ref = sanitizePostMusicRef(
        stagedTrack.id,
        newStart,
        newStart + activeClipLength,
        stagedTrack.durationSeconds
      );
      setClipStart(ref.clipStartSeconds);
      clipBoundsRef.current = { start: ref.clipStartSeconds, end: ref.clipEndSeconds };
      if (audioRef.current) {
        if (!seekAudioIfReady(audioRef.current, ref.clipStartSeconds)) {
          pendingSeekRef.current = ref.clipStartSeconds;
        }
        if (!isPlaying) {
          handleTogglePreview(stagedTrack, ref.clipStartSeconds, ref.clipEndSeconds);
        }
      }
    } else {
      const sanitized = sanitizeClipWindow(newStart, 15, stagedTrack.durationSeconds);
      setClipStart(sanitized.clipStartSeconds);
      clipBoundsRef.current = {
        start: sanitized.clipStartSeconds,
        end: sanitized.clipStartSeconds + sanitized.clipDurationSeconds,
      };
      if (audioRef.current) {
        if (!seekAudioIfReady(audioRef.current, sanitized.clipStartSeconds)) {
          pendingSeekRef.current = sanitized.clipStartSeconds;
        }
        if (!isPlaying) {
          handleTogglePreview(
            stagedTrack,
            sanitized.clipStartSeconds,
            sanitized.clipStartSeconds + sanitized.clipDurationSeconds
          );
        }
      }
    }
  };

  const handleChangePostClipLength = (newLen: number) => {
    if (!stagedTrack) return;
    const minLen = Math.min(MIN_POST_CLIP_SECONDS, stagedTrack.durationSeconds);
    const maxLen = Math.min(MAX_POST_CLIP_SECONDS, stagedTrack.durationSeconds);
    const clampedLen = Math.min(maxLen, Math.max(minLen, Math.round(newLen)));
    setPostClipLength(clampedLen);
    const ref = sanitizePostMusicRef(
      stagedTrack.id,
      clipStart,
      clipStart + clampedLen,
      stagedTrack.durationSeconds
    );
    setClipStart(ref.clipStartSeconds);
    clipBoundsRef.current = { start: ref.clipStartSeconds, end: ref.clipEndSeconds };
  };

  const handleConfirmAttachment = () => {
    if (!stagedTrack) return;
    if (mode === 'post' && onSelectPostMusicRef) {
      const ref = sanitizePostMusicRef(
        stagedTrack.id,
        clipStart,
        clipStart + activeClipLength,
        stagedTrack.durationSeconds
      );
      const preview: ResolvedMusicTrackAvailable = {
        trackId: stagedTrack.id,
        available: true,
        title: stagedTrack.title,
        artist: stagedTrack.artist,
        ...(stagedTrack.album ? { album: stagedTrack.album } : {}),
        genre: stagedTrack.genre,
        ...(stagedTrack.mood ? { mood: stagedTrack.mood } : {}),
        coverUrl: stagedTrack.coverUrl,
        audioUrl: stagedTrack.audioUrl,
        durationSeconds: stagedTrack.durationSeconds,
        ...(stagedTrack.credits ? { credits: stagedTrack.credits } : {}),
        isTrending: Boolean(stagedTrack.isTrending),
        isLegacy: Boolean(stagedTrack.isLegacy),
        playCount: stagedTrack.playCount || 0,
        useCount: stagedTrack.useCount || 0,
        status: 'approved',
      };
      primeMusicResolveCache(preview);
      onSelectPostMusicRef(ref, preview);
      onClose();
      return;
    }

    if (onSelectTrack) {
      const attached = createAttachedMusicTrack(stagedTrack, {
        clipStartSeconds: clipStart,
        clipDurationSeconds: activeClipLength,
        stickerStyle,
      });
      onSelectTrack(attached);
    }
    onClose();
  };

  if (!open) return null;

  const stagedMinClip = stagedTrack
    ? Math.min(MIN_POST_CLIP_SECONDS, stagedTrack.durationSeconds)
    : MIN_POST_CLIP_SECONDS;
  const stagedMaxClip = stagedTrack
    ? Math.min(MAX_POST_CLIP_SECONDS, stagedTrack.durationSeconds)
    : MAX_POST_CLIP_SECONDS;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="song-discovery-title"
      className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        className="w-full sm:max-w-xl max-h-[92dvh] sm:max-h-[86dvh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        <audio
          ref={audioRef}
          playsInline
          preload="metadata"
          className="hidden"
          onLoadedMetadata={(e) => {
            if (pendingSeekRef.current !== null && seekAudioIfReady(e.currentTarget, pendingSeekRef.current)) {
              pendingSeekRef.current = null;
            }
          }}
          onCanPlay={(e) => {
            if (pendingSeekRef.current !== null && seekAudioIfReady(e.currentTarget, pendingSeekRef.current)) {
              pendingSeekRef.current = null;
            }
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            const { start, end } = clipBoundsRef.current;
            if (end > start && el.currentTime >= end) {
              seekAudioIfReady(el, start);
            }
          }}
          onError={(e) => {
            if (!e.currentTarget.getAttribute('src')) return;
            setIsPlaying(false);
            setAudioError('This audio preview could not be loaded.');
          }}
          onPause={() => {
            if (!audioRef.current || audioRef.current.paused) {
              setIsPlaying(false);
            }
          }}
        />
        {/* Header */}
        <header className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Music className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2
                id="song-discovery-title"
                className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
              >
                {mode === 'story' ? 'Add Music to Story' : 'Add Music to Post'}
              </h2>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !isMuted;
                  setIsMuted(nextMuted);
                  if (audioRef.current) audioRef.current.muted = nextMuted;
                }}
                aria-label={isMuted ? 'Unmute audio preview' : 'Mute audio preview'}
                className="w-9 h-9 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-rose-500" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close music selector"
                className="w-9 h-9 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search approved songs, artists, or genres..."
              className="w-full pl-10 pr-8 py-2 text-sm rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setActiveTab('trending')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                activeTab === 'trending'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Trending
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                activeTab === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Browse All
            </button>

            <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 shrink-0 mx-1" />

            <button
              type="button"
              onClick={() => setSelectedGenre('All')}
              className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer ${
                selectedGenre === 'All'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              All Genres
            </button>
            {MUSIC_GENRES.map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer ${
                  selectedGenre === genre
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {genre}
              </button>
            ))}
          </div>
        </header>

        {/* Tracks List */}
        <div className="flex-1 overflow-y-auto min-h-[200px] p-2 sm:p-4 divide-y divide-slate-100 dark:divide-slate-800/60">
          {audioError && (
            <div className="m-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 text-center">
              {audioError}
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs">Loading approved songs...</p>
            </div>
          ) : tracks.length === 0 ? (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400 space-y-1">
              <p className="text-sm font-semibold">No songs available</p>
              <p className="text-xs">Try a different search or genre.</p>
            </div>
          ) : (
            tracks.map((track) => {
              const isSelected = stagedTrack?.id === track.id;
              const isCurrentPlaying = previewTrackId === track.id && isPlaying;
              const waveform = generateWaveformPattern(track.id, 8);

              return (
                <div
                  key={track.id}
                  onClick={() => handleSelectTrackForStaging(track)}
                  className={`flex items-center justify-between gap-3 p-2.5 sm:p-3 rounded-2xl cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/80'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-800">
                    <img
                      src={track.coverUrl}
                      alt={track.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTogglePreview(track);
                      }}
                      aria-label={isCurrentPlaying ? 'Pause preview' : 'Play preview'}
                      className="absolute inset-0 bg-black/40 hover:bg-black/60 flex items-center justify-center text-white"
                    >
                      {isCurrentPlaying ? (
                        <Pause className="w-5 h-5 fill-white" />
                      ) : (
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {track.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {track.artist} · {track.genre}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatTrackDuration(track.durationSeconds)} · {formatPlayCount(track.playCount)} · {formatUseCount(track.useCount)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isCurrentPlaying && (
                      <div className="flex items-end gap-0.5 h-5 px-1">
                        {waveform.map((h, i) => (
                          <span
                            key={i}
                            className="w-1 bg-blue-600 dark:bg-blue-400 rounded-full animate-pulse"
                            style={{
                              height: `${Math.round(h * 100)}%`,
                              animationDelay: `${i * 120}ms`,
                              animationDuration: '600ms',
                            }}
                          />
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectTrackForStaging(track);
                      }}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Select'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Clip Selector Drawer */}
        {stagedTrack && (
          <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 sm:p-4 looma-safe-bottom space-y-3 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <img
                  src={stagedTrack.coverUrl}
                  alt={stagedTrack.title}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {stagedTrack.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {stagedTrack.artist} · {formatClipRange(clipStart, clipStart + activeClipLength)}
                  </p>
                </div>
              </div>

              {mode === 'story' && (
                <div className="flex items-center gap-1 shrink-0 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setStickerStyle('vinyl')}
                    className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      stickerStyle === 'vinyl'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Disc3 className="w-3.5 h-3.5" />
                    Vinyl
                  </button>
                  <button
                    type="button"
                    onClick={() => setStickerStyle('tag')}
                    className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      stickerStyle === 'tag'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5" />
                    Tag
                  </button>
                  <button
                    type="button"
                    onClick={() => setStickerStyle('waveform')}
                    className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      stickerStyle === 'waveform'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Wave
                  </button>
                </div>
              )}
            </div>

            {/* Clip Start Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Clip start: {formatTrackDuration(clipStart)}</span>
                <span>End: {formatTrackDuration(clipStart + activeClipLength)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, stagedTrack.durationSeconds - activeClipLength)}
                step={1}
                value={clipStart}
                onChange={(e) => handleScrubClipStart(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            {/* 15–60s Clip Duration Selector (Posts only) */}
            {mode === 'post' && stagedMaxClip > stagedMinClip && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Clip length (15–60s)</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {activeClipLength}s
                  </span>
                </div>
                <input
                  type="range"
                  min={stagedMinClip}
                  max={stagedMaxClip}
                  step={1}
                  value={activeClipLength}
                  onChange={(e) => handleChangePostClipLength(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
            )}

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  handleTogglePreview(
                    stagedTrack,
                    clipStart,
                    clipStart + activeClipLength
                  )
                }
                className="min-h-[40px] shrink-0 px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay clip
              </button>

              <button
                type="button"
                onClick={handleConfirmAttachment}
                className="flex-1 min-w-[160px] min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {mode === 'story' ? 'Attach to Story' : 'Attach clip to Post'}
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
