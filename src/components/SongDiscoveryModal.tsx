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
  StoryMusicStickerStyle,
} from '../types/music';
import { MUSIC_GENRES } from '../types/music';
import { fetchMusicCatalog, incrementTrackPlayCount } from '../services/music';
import {
  createAttachedMusicTrack,
  filterMusicTracks,
  formatPlayCount,
  formatTrackDuration,
  generateWaveformPattern,
  sanitizeClipWindow,
} from '../utils/musicLogic';

export interface SongDiscoveryModalProps {
  open: boolean;
  mode?: 'story' | 'post';
  initialSelectedTrack?: AttachedMusicTrack | null;
  onClose: () => void;
  onSelectTrack: (track: AttachedMusicTrack) => void;
}

export function SongDiscoveryModal({
  open,
  mode = 'story',
  initialSelectedTrack = null,
  onClose,
  onSelectTrack,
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
  const [stickerStyle, setStickerStyle] = useState<StoryMusicStickerStyle>('vinyl');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clipLoopTimerRef = useRef<number | null>(null);

  const clipDuration = mode === 'story' ? 15 : 30;

  // Load catalog on open
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetchMusicCatalog()
      .then((catalog) => {
        if (!active) return;
        setTracks(catalog);
        if (initialSelectedTrack) {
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

    return () => {
      active = false;
    };
  }, [open, initialSelectedTrack]);

  // Cleanup audio on modal unmount or close
  useEffect(() => {
    if (!open) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (clipLoopTimerRef.current) {
        window.clearTimeout(clipLoopTimerRef.current);
        clipLoopTimerRef.current = null;
      }
      setIsPlaying(false);
      setPreviewTrackId(null);
    }
  }, [open]);

  // Filtered tracks
  const filteredTracks = useMemo(() => {
    return filterMusicTracks(tracks, {
      query: searchQuery,
      genre: selectedGenre,
      onlyTrending: activeTab === 'trending',
      sortBy: activeTab === 'trending' ? 'trending' : 'plays',
    });
  }, [tracks, searchQuery, selectedGenre, activeTab]);

  // Audio preview playback handler
  const handleTogglePreview = (track: MusicTrack, forceStartOffset?: number) => {
    setAudioError(null);
    const audio = audioRef.current || new Audio();
    audioRef.current = audio;

    if (previewTrackId === track.id && isPlaying && forceStartOffset === undefined) {
      audio.pause();
      setIsPlaying(false);
      if (clipLoopTimerRef.current) {
        window.clearTimeout(clipLoopTimerRef.current);
        clipLoopTimerRef.current = null;
      }
      return;
    }

    // New track or resumption
    if (audio.src !== track.audioUrl) {
      audio.src = track.audioUrl;
      audio.preload = 'auto';
    }
    audio.muted = isMuted;

    const startSec = forceStartOffset ?? (track.clipStartSeconds || 0);
    audio.currentTime = startSec;

    audio
      .play()
      .then(() => {
        setPreviewTrackId(track.id);
        setIsPlaying(true);
        void incrementTrackPlayCount(track.id);

        // Schedule loop replay for clip window
        if (clipLoopTimerRef.current) {
          window.clearTimeout(clipLoopTimerRef.current);
        }
        clipLoopTimerRef.current = window.setTimeout(() => {
          if (audioRef.current && previewTrackId === track.id) {
            audioRef.current.currentTime = startSec;
            void audioRef.current.play().catch(() => {});
          }
        }, clipDuration * 1000);
      })
      .catch((err) => {
        console.warn('[SongDiscoveryModal] Audio playback failed:', err);
        setAudioError('Preview playback was blocked. Tap play again.');
        setIsPlaying(false);
      });
  };

  const handleSelectTrackForStaging = (track: MusicTrack) => {
    setStagedTrack(track);
    const sanitized = sanitizeClipWindow(
      track.clipStartSeconds || 0,
      clipDuration,
      track.durationSeconds
    );
    setClipStart(sanitized.clipStartSeconds);
    handleTogglePreview(track, sanitized.clipStartSeconds);
  };

  const handleScrubClip = (newStart: number) => {
    if (!stagedTrack) return;
    const sanitized = sanitizeClipWindow(
      newStart,
      clipDuration,
      stagedTrack.durationSeconds
    );
    setClipStart(sanitized.clipStartSeconds);
    if (audioRef.current) {
      audioRef.current.currentTime = sanitized.clipStartSeconds;
      if (!isPlaying) {
        handleTogglePreview(stagedTrack, sanitized.clipStartSeconds);
      }
    }
  };

  const handleConfirmAttachment = () => {
    if (!stagedTrack) return;
    const attached = createAttachedMusicTrack(stagedTrack, {
      clipStartSeconds: clipStart,
      clipDurationSeconds: clipDuration,
      stickerStyle,
    });
    onSelectTrack(attached);
    onClose();
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="song-discovery-title"
      className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] sm:max-h-[85vh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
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
                  if (audioRef.current) {
                    audioRef.current.muted = nextMuted;
                  }
                }}
                title={isMuted ? 'Unmute preview' : 'Mute preview'}
                aria-label={isMuted ? 'Unmute audio preview' : 'Mute audio preview'}
                className="w-9 h-9 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer transition-colors"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-red-500" />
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

          {/* Search bar */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs, artists, or genres..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick tab & genre chips */}
          <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setActiveTab('trending')}
              className={`min-h-[32px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                activeTab === 'trending'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Trending</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`min-h-[32px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                activeTab === 'all'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Browse All</span>
            </button>

            <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 shrink-0 mx-1" />

            <button
              type="button"
              onClick={() => setSelectedGenre('All')}
              className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                selectedGenre === 'All'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Genres
            </button>
            {MUSIC_GENRES.map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                  selectedGenre === genre
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {genre}
              </button>
            ))}
          </div>
        </header>

        {/* Tracks List */}
        <div className="flex-1 overflow-y-auto min-h-[220px] p-2 sm:p-4 divide-y divide-slate-100 dark:divide-slate-800/60">
          {audioError && (
            <div className="m-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:amber-200 text-center">
              {audioError}
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs">Loading music catalog...</p>
            </div>
          ) : filteredTracks.length === 0 ? (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400 space-y-2">
              <p className="text-sm font-semibold">No songs found</p>
              <p className="text-xs">Try searching with a different title or genre.</p>
            </div>
          ) : (
            filteredTracks.map((track) => {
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
                  {/* Album Cover & Play Icon */}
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
                      className="absolute inset-0 bg-black/40 hover:bg-black/60 flex items-center justify-center text-white transition-colors"
                    >
                      {isCurrentPlaying ? (
                        <Pause className="w-5 h-5 fill-white" />
                      ) : (
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      )}
                    </button>
                  </div>

                  {/* Track Meta */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {track.title}
                      </p>
                      {track.isTrending && (
                        <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400">
                          HOT
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {track.artist} · {track.genre}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatTrackDuration(track.durationSeconds)}
                      </span>
                      <span className="text-[11px] text-slate-400">·</span>
                      <span className="text-[11px] text-slate-400">
                        {formatPlayCount(track.playCount)}
                      </span>
                    </div>
                  </div>

                  {/* Equalizer animation or Select Button */}
                  <div className="flex items-center gap-2 shrink-0">
                    {isCurrentPlaying ? (
                      <div className="flex items-end gap-0.5 h-5 px-2">
                        {waveform.map((h, i) => (
                          <span
                            key={i}
                            className="w-1 bg-blue-600 dark:bg-blue-400 rounded-full animate-pulse"
                            style={{
                              height: `${h * 100}%`,
                              animationDelay: `${i * 120}ms`,
                              animationDuration: '600ms',
                            }}
                          />
                        ))}
                      </div>
                    ) : null}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectTrackForStaging(track);
                      }}
                      className={`min-h-[32px] px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {isSelected ? 'Selected' : 'Use'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Selected Track Customizer Drawer */}
        {stagedTrack && (
          <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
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
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {stagedTrack.artist}
                  </p>
                </div>
              </div>

              {/* Story Sticker Style Picker */}
              {mode === 'story' && (
                <div className="flex items-center gap-1 shrink-0 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setStickerStyle('vinyl')}
                    title="Vinyl Disc style"
                    className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      stickerStyle === 'vinyl'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Disc3 className="w-3.5 h-3.5" />
                    <span>Vinyl</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStickerStyle('tag')}
                    title="Compact Tag style"
                    className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      stickerStyle === 'tag'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Music className="w-3.5 h-3.5" />
                    <span>Tag</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStickerStyle('waveform')}
                    title="Waveform style"
                    className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      stickerStyle === 'waveform'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Wave</span>
                  </button>
                </div>
              )}
            </div>

            {/* Clip Scrubber Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Clip offset: {formatTrackDuration(clipStart)}</span>
                <span>
                  {clipDuration}s clip ({formatTrackDuration(clipStart)} –{' '}
                  {formatTrackDuration(clipStart + clipDuration)})
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, stagedTrack.durationSeconds - clipDuration)}
                step={1}
                value={clipStart}
                onChange={(e) => handleScrubClip(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>

            {/* Attach Action */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleTogglePreview(stagedTrack, clipStart)}
                className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay clip</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmAttachment}
                className="flex-1 min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>
                  {mode === 'story' ? 'Attach to Story' : 'Attach to Post'}
                </span>
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
}
