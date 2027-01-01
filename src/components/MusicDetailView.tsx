import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Disc3,
  Eye,
  Flag,
  Info,
  MoreVertical,
  Music,
  Pause,
  Play,
  Share2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Post } from '../types/social';
import type {
  MusicTrackCredits,
  PostMusicRef,
  ResolvedMusicTrack,
  ResolvedMusicTrackAvailable,
} from '../types/music';
import { DEFAULT_POST_CLIP_DURATION } from '../types/music';
import {
  fetchPostsByTrackId,
  reportMusicEvent,
  resolvePostMusicTrack,
} from '../services/music';
import { formatClipRange, formatTrackDuration } from '../utils/musicLogic';
import { createQualifiedPlayTracker } from '../utils/musicPlayTracker';
import {
  applySafeAudioVolume,
  classifyAudioPlaybackError,
  configureInlineAudioElement,
  seekAudioIfReady,
  setAudioSourceIfChanged,
} from '../utils/musicPlayback';
import {
  claimActivePostAudio,
  releaseActivePostAudio,
  stopAllActivePostAudio,
  type OpenMusicDetailPayload,
} from '../utils/activePostAudio';
import { useSavedAudio } from '../utils/savedAudioStore';
import { normalizeAssetUrl } from '../utils/socialLogic';
import { ReportAudioModal } from './ReportAudioModal';

export type AudioDetailPost = Post & { viewsCount?: number };

export interface MusicDetailViewProps {
  trackId: string;
  fallback?: OpenMusicDetailPayload | null;
  posts: Post[];
  onBack: () => void;
  onOpenPost: (post: Post) => void;
  onOpenArtist?: (track: ResolvedMusicTrackAvailable) => void;
  onUseAudio?: (ref: PostMusicRef, preview: ResolvedMusicTrackAvailable) => void;
}

interface AudioDisplayTrack {
  trackId: string;
  title: string;
  artist: string;
  artistId?: string;
  uploadedBy?: string;
  album?: string;
  genre: string;
  mood?: string;
  coverUrl: string;
  audioUrl: string;
  durationSeconds: number;
  clipStartSeconds: number;
  clipDurationSeconds: number;
  explicit: boolean;
  licensedForPosts: boolean;
  rightsConfirmed?: boolean;
  allowPosts?: boolean;
  playCount: number;
  useCount: number;
  credits?: MusicTrackCredits;
  isLegacy: boolean;
}

const POSTS_PAGE_SIZE = 12;

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(count);
}

export function MusicDetailView({
  trackId,
  fallback = null,
  posts,
  onBack,
  onOpenPost,
  onOpenArtist,
  onUseAudio,
}: MusicDetailViewProps) {
  const [resolved, setResolved] = useState<ResolvedMusicTrack | null>(null);
  const [loading, setLoading] = useState(true);
  const [remotePosts, setRemotePosts] = useState<AudioDetailPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(POSTS_PAGE_SIZE);

  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedInClip, setElapsedInClip] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const savedAudio = useSavedAudio();
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const playRequestIdRef = useRef(0);
  const playReportedRef = useRef(false);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string) => {
    setActionNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setActionNotice(null);
      noticeTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Stop any feed post audio when opening this audio page
  useEffect(() => {
    stopAllActivePostAudio();
  }, [trackId]);

  // Fetch live track metadata from the geo-filtered Catalog API
  useEffect(() => {
    let active = true;
    setLoading(true);
    setPlaybackError(null);
    setIsPlaying(false);
    setElapsedInClip(0);
    setMediaDuration(0);
    setMenuOpen(false);
    setDetailsModalOpen(false);
    setReportModalOpen(false);
    setVisibleCount(POSTS_PAGE_SIZE);
    playReportedRef.current = false;

    void resolvePostMusicTrack(trackId)
      .then((result) => {
        if (active) setResolved(result);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [trackId]);

  // Fetch real posts using this trackId from Firestore
  useEffect(() => {
    let active = true;
    setPostsLoading(true);
    void fetchPostsByTrackId(trackId)
      .then((rows) => {
        if (active) {
          setRemotePosts(rows as AudioDetailPost[]);
        }
      })
      .finally(() => {
        if (active) setPostsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [trackId]);

  // Cleanup audio element cleanly on unmount or track switch
  useEffect(() => {
    return () => {
      playRequestIdRef.current += 1;
      releaseActivePostAudio('music-detail');
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {}
        audio.removeAttribute('src');
        audio.removeAttribute('data-track-src');
        try {
          audio.load();
        } catch {}
      }
    };
  }, [trackId]);

  // Close dropdown menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  // Support Android hardware / gesture back button via Capacitor App
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    };
    if (!win.Capacitor?.isNativePlatform?.()) return;

    let disposed = false;
    let removeHandle: (() => void) | null = null;

    void import('@capacitor/app')
      .then(({ App }) => {
        if (disposed) return;
        return App.addListener('backButton', () => {
          if (detailsModalOpen) {
            setDetailsModalOpen(false);
            return;
          }
          if (reportModalOpen) {
            setReportModalOpen(false);
            return;
          }
          if (menuOpen) {
            setMenuOpen(false);
            return;
          }
          stopAllActivePostAudio();
          onBack();
        });
      })
      .then((handle) => {
        if (!handle) return;
        if (disposed) {
          void handle.remove();
        } else {
          removeHandle = () => {
            void handle.remove();
          };
        }
      })
      .catch(() => {});

    return () => {
      disposed = true;
      removeHandle?.();
    };
  }, [detailsModalOpen, reportModalOpen, menuOpen, onBack]);

  const track: AudioDisplayTrack | null = useMemo(() => {
    if (resolved?.available) {
      const totalDur = Math.max(1, resolved.durationSeconds || 120);
      const rawClipStart = Math.max(
        0,
        resolved.clipStartSeconds ?? fallback?.clipStartSeconds ?? 0
      );
      const rawClipDur = Math.max(
        1,
        Math.min(
          DEFAULT_POST_CLIP_DURATION,
          resolved.clipDurationSeconds ?? DEFAULT_POST_CLIP_DURATION
        )
      );
      const clipStartSeconds = Math.min(rawClipStart, Math.max(0, totalDur - 1));
      const clipDurationSeconds = Math.min(
        rawClipDur,
        Math.max(1, totalDur - clipStartSeconds)
      );
      const licensedForPosts =
        resolved.rightsConfirmed !== false && resolved.allowPosts !== false;

      return {
        trackId: resolved.trackId,
        title: resolved.title,
        artist: resolved.artist,
        artistId: resolved.artistId,
        uploadedBy: resolved.uploadedBy,
        album: resolved.album,
        genre: resolved.genre || 'Music',
        mood: resolved.mood,
        coverUrl: resolved.coverUrl,
        audioUrl: resolved.audioUrl,
        durationSeconds: totalDur,
        clipStartSeconds,
        clipDurationSeconds,
        explicit: Boolean(resolved.explicit),
        licensedForPosts,
        rightsConfirmed: resolved.rightsConfirmed,
        allowPosts: resolved.allowPosts,
        playCount: resolved.playCount || 0,
        useCount: resolved.useCount || 0,
        credits: resolved.credits,
        isLegacy: Boolean(resolved.isLegacy),
      };
    }

    // Legacy fallback is only allowed when not removed or geo-restricted
    const allowLegacyFallback =
      !resolved || (!resolved.available && resolved.reason === 'not_found');

    if (
      allowLegacyFallback &&
      fallback &&
      fallback.trackId === trackId &&
      fallback.isLegacy &&
      (fallback.title || fallback.artist)
    ) {
      const clipStartSeconds = Math.max(0, fallback.clipStartSeconds || 0);
      const rawDur =
        fallback.clipEndSeconds && fallback.clipEndSeconds > clipStartSeconds
          ? fallback.clipEndSeconds - clipStartSeconds
          : DEFAULT_POST_CLIP_DURATION;
      const clipDurationSeconds = Math.max(
        1,
        Math.min(DEFAULT_POST_CLIP_DURATION, rawDur)
      );

      return {
        trackId: fallback.trackId,
        title: fallback.title || 'Untitled track',
        artist: fallback.artist || 'Unknown artist',
        album: fallback.album,
        genre: 'Music',
        coverUrl: fallback.coverUrl || '',
        audioUrl: fallback.audioUrl || '',
        durationSeconds: clipStartSeconds + clipDurationSeconds,
        clipStartSeconds,
        clipDurationSeconds,
        explicit: Boolean(fallback.explicit),
        licensedForPosts: Boolean(fallback.audioUrl),
        rightsConfirmed: true,
        playCount: 0,
        useCount: 0,
        isLegacy: true,
      };
    }

    return null;
  }, [resolved, fallback, trackId]);

  const clipStart = track?.clipStartSeconds ?? 0;
  const clipDuration = useMemo(() => {
    if (!track) return DEFAULT_POST_CLIP_DURATION;
    if (mediaDuration > 0) {
      const maxRemaining = Math.max(1, mediaDuration - Math.min(clipStart, Math.max(0, mediaDuration - 1)));
      return Math.min(track.clipDurationSeconds, maxRemaining);
    }
    return track.clipDurationSeconds;
  }, [track, mediaDuration, clipStart]);
  const clipEnd = clipStart + clipDuration;

  // Combine in-memory loaded posts with Firestore-fetched posts using this trackId, deduplicated by id
  const postsUsingTrack = useMemo<AudioDetailPost[]>(() => {
    const cleanId = trackId.trim();
    if (!cleanId) return [];
    const byId = new Map<string, AudioDetailPost>();
    for (const p of posts) {
      if (p.musicRef?.trackId === cleanId || p.musicTrack?.trackId === cleanId) {
        byId.set(p.id, p as AudioDetailPost);
      }
    }
    for (const p of remotePosts) {
      if (!byId.has(p.id)) {
        byId.set(p.id, p);
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [posts, remotePosts, trackId]);

  const visiblePosts = useMemo(
    () => postsUsingTrack.slice(0, visibleCount),
    [postsUsingTrack, visibleCount]
  );
  const hasMorePosts = visibleCount < postsUsingTrack.length;

  useEffect(() => {
    if (!isPlaying || !track?.trackId || playReportedRef.current) return;
    const tracker = createQualifiedPlayTracker({
      durationSeconds: track.durationSeconds || clipDuration,
      clipDurationSeconds: clipDuration,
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
      if (step.reached && !playReportedRef.current) {
        playReportedRef.current = true;
        void reportMusicEvent(track.trackId, 'play', {
          listenedSeconds: step.listenedSeconds,
          clipDurationSeconds: clipDuration,
        });
        window.clearInterval(timer);
      }
    }, 1000);
    return () => {
      tracker.pause();
      window.clearInterval(timer);
    };
  }, [isPlaying, track?.trackId, track?.durationSeconds, clipDuration]);

  // Load more tiles on scroll via IntersectionObserver sentinel
  useEffect(() => {
    if (!hasMorePosts) return;
    const node = sentinelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) =>
            Math.min(postsUsingTrack.length, prev + POSTS_PAGE_SIZE)
          );
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMorePosts, postsUsingTrack.length]);

  const stopClipPlayback = useCallback((releaseSlot: boolean) => {
    playRequestIdRef.current += 1;
    const el = audioRef.current;
    if (el) {
      try {
        el.pause();
      } catch {}
      seekAudioIfReady(el, clipStart);
    }
    setIsPlaying(false);
    setElapsedInClip(0);
    if (releaseSlot) {
      releaseActivePostAudio('music-detail');
    }
  }, [clipStart]);

  const togglePlay = () => {
    if (!track?.audioUrl) return;
    const audio = audioRef.current;
    if (!audio) return;

    configureInlineAudioElement(audio);
    setPlaybackError(null);

    if (isPlaying) {
      playRequestIdRef.current += 1;
      audio.pause();
      setIsPlaying(false);
      releaseActivePostAudio('music-detail');
      return;
    }

    // Register with global coordinator so calls, rooms, stories, navigation,
    // and Android Capacitor App pause events immediately stop and reset this player.
    claimActivePostAudio('music-detail', () => {
      stopClipPlayback(false);
    });

    const sourceChanged = setAudioSourceIfChanged(audio, track.audioUrl);
    const targetStart =
      sourceChanged ||
      audio.currentTime < clipStart ||
      audio.currentTime >= clipEnd - 0.1
        ? clipStart
        : audio.currentTime;
    seekAudioIfReady(audio, targetStart);
    applySafeAudioVolume(audio, 1, false);

    const reqId = ++playRequestIdRef.current;
    void audio
      .play()
      .then(() => {
        if (playRequestIdRef.current !== reqId) return;
        // Re-ensure playback starts strictly within the licensed clip window once metadata is ready
        if (audio.currentTime < clipStart || audio.currentTime >= clipEnd) {
          seekAudioIfReady(audio, clipStart);
        }
        setIsPlaying(true);
        setPlaybackError(null);
      })
      .catch((err: unknown) => {
        if (playRequestIdRef.current !== reqId) return;
        const classified = classifyAudioPlaybackError(err);
        if (classified.ignored) return;
        releaseActivePostAudio('music-detail');
        setPlaybackError(classified.message);
        setIsPlaying(false);
      });
  };

  const handleSeek = (nextOffsetSec: number) => {
    const audio = audioRef.current;
    const clampedOffset = Math.max(0, Math.min(clipDuration, nextOffsetSec));
    setElapsedInClip(clampedOffset);
    if (audio) {
      seekAudioIfReady(audio, clipStart + clampedOffset);
    }
  };

  const isSaved = savedAudio.isSaved(trackId);

  const handleToggleSave = () => {
    const cleanId = trackId.trim();
    if (!cleanId) return;
    const nowSaved = savedAudio.toggleSave({
      trackId: cleanId,
      title: track?.title || fallback?.title || 'Untitled audio',
      artist: track?.artist || fallback?.artist || '',
      coverUrl: track?.coverUrl || fallback?.coverUrl || '',
      explicit: Boolean(track?.explicit ?? fallback?.explicit),
    });
    showNotice(
      nowSaved
        ? 'Saved to Saved audio'
        : 'Removed from Saved audio'
    );
  };

  const handleShare = async () => {
    setMenuOpen(false);
    if (!track) return;
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/audio/${encodeURIComponent(track.trackId)}`
        : `/audio/${encodeURIComponent(track.trackId)}`;
    const shareTitle = `${track.title} · ${track.artist}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title: shareTitle, url: shareUrl });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showNotice('Link copied to clipboard');
        return;
      }
    } catch {
      // User cancelled share sheet or clipboard denied
    }
  };

  const toResolvedAvailable = (): ResolvedMusicTrackAvailable | null => {
    if (!track) return null;
    return {
      trackId: track.trackId,
      available: true,
      title: track.title,
      artist: track.artist,
      album: track.album,
      genre: track.genre,
      mood: track.mood,
      coverUrl: track.coverUrl,
      audioUrl: track.audioUrl,
      durationSeconds: track.durationSeconds,
      clipStartSeconds: track.clipStartSeconds,
      clipDurationSeconds: track.clipDurationSeconds,
      artistId: track.artistId,
      uploadedBy: track.uploadedBy,
      explicit: track.explicit,
      rightsConfirmed: track.rightsConfirmed,
      allowPosts: track.allowPosts,
      credits: track.credits,
      isTrending: resolved?.available ? resolved.isTrending : false,
      isLegacy: track.isLegacy,
      playCount: track.playCount,
      useCount: track.useCount,
      status: 'approved',
    };
  };

  const handleUseAudio = () => {
    const preview = toResolvedAvailable();
    if (!preview || !track || !track.licensedForPosts) return;
    stopClipPlayback(true);
    const ref: PostMusicRef = {
      trackId: track.trackId,
      clipStartSeconds: Math.round(clipStart),
      clipEndSeconds: Math.round(clipEnd),
    };
    onUseAudio?.(ref, preview);
  };

  const handleArtistClick = () => {
    const preview = toResolvedAvailable();
    if (!preview) return;
    stopClipPlayback(true);
    onOpenArtist?.(preview);
  };

  const creditEntries = track?.credits
    ? (
        [
          ['Composers', track.credits.composers],
          ['Producers', track.credits.producers],
          ['Performers', track.credits.performers],
          ['Label', track.credits.labelName],
          ['ISRC', track.credits.isrc],
        ] as Array<[string, string | undefined]>
      ).filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()))
    : [];

  const realPostCount = postsUsingTrack.length;

  return (
    <section
      aria-label="Audio details"
      data-testid="music-detail-page"
      className="relative w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-950 overflow-hidden"
    >
      {/* Header: back arrow + centered title "Audio" */}
      <header className="looma-safe-top shrink-0 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 z-20">
        <div className="max-w-2xl mx-auto h-14 px-2 sm:px-4 grid grid-cols-[44px_1fr_44px] items-center">
          <button
            type="button"
            onClick={() => {
              stopClipPlayback(true);
              onBack();
            }}
            aria-label="Go back"
            data-testid="music-detail-back-button"
            className="w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white text-center truncate">
            Audio
          </h1>
          <div aria-hidden="true" />
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        <div className="max-w-2xl mx-auto pb-[calc(6rem+var(--looma-safe-bottom,0px))]">
          {loading && !track ? (
            <div className="px-4 py-6 animate-pulse space-y-5">
              <div className="flex items-center gap-4">
                <div className="w-[100px] h-[100px] rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3.5 w-1/4 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
              <div className="h-10 w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
              <div className="h-12 w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
            </div>
          ) : !track ? (
            <div className="px-4 py-16 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-900 text-slate-400 flex items-center justify-center">
                <VolumeX className="w-7 h-7" aria-hidden="true" />
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {resolved && !resolved.available && resolved.reason === 'restricted'
                  ? 'Audio unavailable in your country'
                  : 'Audio unavailable'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                This audio may have been removed or is not currently available to play.
              </p>
            </div>
          ) : (
            <>
              <audio
                ref={audioRef}
                playsInline
                preload="metadata"
                className="hidden"
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) {
                    setMediaDuration(d);
                    if (e.currentTarget.currentTime < clipStart) {
                      seekAudioIfReady(e.currentTarget, clipStart);
                    }
                  }
                }}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  if (t >= clipEnd) {
                    stopClipPlayback(true);
                    return;
                  }
                  setElapsedInClip(Math.max(0, Math.min(clipDuration, t - clipStart)));
                }}
                onEnded={() => {
                  stopClipPlayback(true);
                }}
                onError={(e) => {
                  if (!e.currentTarget.getAttribute('src')) return;
                  setIsPlaying(false);
                  releaseActivePostAudio('music-detail');
                  setPlaybackError('This audio clip could not be loaded.');
                }}
              />

              {/* Info Row */}
              <div className="px-4 pt-5 pb-4 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-[100px] h-[100px] rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0 flex items-center justify-center">
                    {track.coverUrl ? (
                      <img
                        src={normalizeAssetUrl(track.coverUrl)}
                        alt={track.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Disc3 className="w-9 h-9 text-slate-400" aria-hidden="true" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white leading-tight truncate">
                        {track.title}
                      </h2>
                      {track.explicit && (
                        <span
                          aria-label="Explicit"
                          title="Explicit"
                          className="shrink-0 inline-flex items-center justify-center w-4 h-4 rounded-[3px] bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 leading-none"
                        >
                          E
                        </span>
                      )}
                    </div>

                    {onOpenArtist ? (
                      <button
                        type="button"
                        onClick={handleArtistClick}
                        className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate block max-w-full text-left cursor-pointer"
                      >
                        {track.artist}
                      </button>
                    ) : (
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                        {track.artist}
                      </p>
                    )}

                    <p
                      data-testid="audio-detail-post-count"
                      className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums"
                    >
                      {postsLoading && realPostCount === 0
                        ? 'Loading posts...'
                        : `${formatCompactCount(realPostCount)} ${
                            realPostCount === 1 ? 'post' : 'posts'
                          }`}
                    </p>
                  </div>
                </div>

                {/* Actions: full-width Save audio + small dropdown menu */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="audio-detail-save-button"
                    onClick={handleToggleSave}
                    aria-pressed={isSaved}
                    className={`flex-1 min-h-[42px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      isSaved
                        ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Bookmark
                      className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{isSaved ? 'Saved' : 'Save audio'}</span>
                  </button>

                  <div ref={menuRef} className="relative shrink-0">
                    <button
                      type="button"
                      data-testid="audio-detail-menu-button"
                      onClick={() => setMenuOpen((prev) => !prev)}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      aria-label="More audio options"
                      className="w-[42px] h-[42px] rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <MoreVertical className="w-4 h-4" aria-hidden="true" />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        aria-label="Audio options"
                        className="absolute right-0 top-full mt-1.5 w-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-1.5 z-30 space-y-0.5"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleShare()}
                          className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Share2 className="w-4 h-4 text-slate-500" aria-hidden="true" />
                          <span>Share</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            setDetailsModalOpen(true);
                          }}
                          className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Info className="w-4 h-4 text-slate-500" aria-hidden="true" />
                          <span>View audio details</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            setReportModalOpen(true);
                          }}
                          className="w-full min-h-[40px] px-3 rounded-xl text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Flag className="w-4 h-4" aria-hidden="true" />
                          <span>Report audio</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Clip-only Player */}
                {track.audioUrl && (
                  <div className="pt-2 space-y-1.5">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        data-testid="music-detail-play-button"
                        onClick={togglePlay}
                        aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                        className="h-10 w-10 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        {isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 flex items-center gap-2.5">
                        {(() => {
                          const maxSeek = Math.max(1, clipDuration);
                          const clamped = Math.max(0, Math.min(elapsedInClip, maxSeek));
                          const pct = (clamped / maxSeek) * 100;
                          return (
                            <div className="relative flex-1 h-7 flex items-center">
                              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden pointer-events-none">
                                <div
                                  className="h-full rounded-full bg-slate-900 dark:bg-white"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <div
                                aria-hidden="true"
                                className="w-4 h-4 rounded-full bg-slate-900 dark:bg-white border-2 border-white dark:border-slate-950 shadow-md absolute top-1/2 -translate-y-1/2 -translate-x-1/2 pointer-events-none"
                                style={{ left: `${pct}%` }}
                              />
                              <input
                                type="range"
                                min={0}
                                max={maxSeek}
                                step={0.1}
                                value={clamped}
                                onChange={(e) => handleSeek(Number(e.target.value))}
                                aria-label="Seek licensed audio clip"
                                data-testid="audio-detail-seek-input"
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              />
                            </div>
                          );
                        })()}
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums shrink-0 min-w-[36px] text-right">
                          {formatTrackDuration(elapsedInClip)}
                        </span>
                      </div>
                    </div>

                    {playbackError && (
                      <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">
                        {playbackError}
                      </p>
                    )}
                  </div>
                )}

                {!track.licensedForPosts && (
                  <p
                    role="note"
                    data-testid="audio-detail-unlicensed-note"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-center"
                  >
                    This audio can&apos;t be used in posts
                  </p>
                )}
              </div>

              {/* 3-Column Posts Grid */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-[2px]">
                {postsLoading && postsUsingTrack.length === 0 ? (
                  <div className="grid grid-cols-3 gap-[2px]" aria-label="Loading posts">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="aspect-[3/4] bg-slate-100 dark:bg-slate-900 animate-pulse"
                      />
                    ))}
                  </div>
                ) : postsUsingTrack.length === 0 ? (
                  <div
                    data-testid="audio-detail-empty-posts"
                    className="py-16 px-4 text-center space-y-2"
                  >
                    <Music className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      No posts use this audio yet
                    </p>
                  </div>
                ) : (
                  <>
                    <div
                      data-testid="audio-detail-posts-grid"
                      className="grid grid-cols-3 gap-[2px]"
                    >
                      {visiblePosts.map((post) => {
                        const hasImg = Boolean(post.imageUrl && post.imageUrl.trim());
                        const hasVid = Boolean(post.videoUrl && post.videoUrl.trim());
                        const viewCount =
                          typeof post.viewsCount === 'number' && Number.isFinite(post.viewsCount)
                            ? post.viewsCount
                            : null;

                        return (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => {
                              stopClipPlayback(true);
                              onOpenPost(post);
                            }}
                            aria-label={`Open post by ${post.authorName}`}
                            className="relative aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-slate-900 text-left cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-inset"
                          >
                            {hasImg ? (
                              <img
                                src={normalizeAssetUrl(post.imageUrl)}
                                alt={post.caption || `Post by ${post.authorName}`}
                                loading="lazy"
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                              />
                            ) : hasVid ? (
                              <video
                                src={normalizeAssetUrl(post.videoUrl!)}
                                muted
                                playsInline
                                preload="metadata"
                                className="w-full h-full object-cover bg-black"
                              />
                            ) : (
                              <div className="w-full h-full p-2.5 flex flex-col justify-between bg-slate-50 dark:bg-slate-900">
                                <p className="text-[11px] sm:text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-5 leading-snug break-words">
                                  {post.caption || 'Post'}
                                </p>
                                <span className="text-[10px] font-medium text-slate-400 truncate">
                                  @{post.authorHandle || post.authorName}
                                </span>
                              </div>
                            )}

                            {(hasImg || hasVid) && viewCount !== null && (
                              <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/65 to-transparent pointer-events-none" />
                            )}

                            {viewCount !== null && (
                              <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-white drop-shadow-sm tabular-nums">
                                <Eye className="w-3 h-3" aria-hidden="true" />
                                {formatCompactCount(viewCount)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {hasMorePosts && (
                      <div
                        ref={sentinelRef}
                        className="py-5 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        Loading more posts...
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Floating "Use audio" pill button */}
      {track && track.licensedForPosts && onUseAudio && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-[calc(1.25rem+var(--looma-safe-bottom,0px))]">
          <button
            type="button"
            data-testid="audio-detail-use-button"
            onClick={handleUseAudio}
            className="pointer-events-auto h-12 px-6 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold shadow-xl inline-flex items-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Music className="w-4 h-4" aria-hidden="true" />
            <span>Use audio</span>
          </button>
        </div>
      )}

      {/* Subtle inline notice banner */}
      {actionNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[calc(5.25rem+var(--looma-safe-bottom,0px))] z-40 px-4 py-2 rounded-full bg-slate-900/95 dark:bg-slate-800 text-white text-xs font-medium shadow-lg max-w-[90vw] truncate"
        >
          {actionNotice}
        </div>
      )}

      {/* View Audio Details Modal */}
      {detailsModalOpen && track && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Audio details"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setDetailsModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl pb-[calc(1.25rem+var(--looma-safe-bottom,0px))] sm:pb-5"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Audio details
              </h2>
              <button
                type="button"
                onClick={() => setDetailsModalOpen(false)}
                aria-label="Close audio details"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <dl className="px-4 py-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Title</dt>
                <dd className="font-semibold text-slate-900 dark:text-white text-right">
                  {track.title}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Artist</dt>
                <dd className="font-medium text-slate-900 dark:text-white text-right">
                  {track.artist}
                </dd>
              </div>
              {track.album && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Album</dt>
                  <dd className="font-medium text-slate-900 dark:text-white text-right">
                    {track.album}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Genre</dt>
                <dd className="font-medium text-slate-900 dark:text-white text-right">
                  {track.genre}
                </dd>
              </div>
              {track.mood && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Mood</dt>
                  <dd className="font-medium text-slate-900 dark:text-white text-right">
                    {track.mood}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Full duration</dt>
                <dd className="font-medium text-slate-900 dark:text-white tabular-nums text-right">
                  {formatTrackDuration(track.durationSeconds)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Licensed clip</dt>
                <dd className="font-medium text-slate-900 dark:text-white tabular-nums text-right">
                  {formatClipRange(clipStart, clipEnd)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Posts using audio</dt>
                <dd className="font-medium text-slate-900 dark:text-white tabular-nums text-right">
                  {realPostCount.toLocaleString()}
                </dd>
              </div>
              {!track.isLegacy && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Plays</dt>
                  <dd className="font-medium text-slate-900 dark:text-white tabular-nums text-right">
                    {track.playCount.toLocaleString()}
                  </dd>
                </div>
              )}
              {track.isLegacy && (
                <p className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  Play counts for starter catalog tracks are not shown here because they are seeded placeholders.
                </p>
              )}
              {creditEntries.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Credits
                  </p>
                  {creditEntries.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                      <dd className="font-medium text-slate-900 dark:text-white text-right break-words">
                        {value}
                      </dd>
                    </div>
                  ))}
                </div>
              )}
            </dl>
          </div>
        </div>
      )}

      <ReportAudioModal
        open={reportModalOpen}
        trackId={trackId}
        trackTitle={track?.title || fallback?.title || 'Untitled audio'}
        trackArtist={track?.artist || fallback?.artist || ''}
        targetAuthorUid={track?.uploadedBy || fallback?.uploadedBy}
        onClose={() => setReportModalOpen(false)}
      />
    </section>
  );
}
