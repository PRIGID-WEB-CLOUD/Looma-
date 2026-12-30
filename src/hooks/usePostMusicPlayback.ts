import { useCallback, useEffect, useMemo, useRef, useState, type RefObject, type SyntheticEvent } from 'react';
import type {
  AttachedMusicTrack,
  PostMusicRef,
  ResolvedMusicTrack,
  ResolvedMusicUnavailableReason,
} from '../types/music';
import { reportMusicEvent, resolvePostMusicTrack } from '../services/music';
import {
  claimActivePostAudio,
  getActivePostAudioId,
  getPostMusicSoundPreference,
  isAudioGestureUnlocked,
  isPostEligibleForAutoplay,
  isPostMusicAutoplayAllowed,
  isPostMusicExplicitlyMuted,
  isPostOutOfActiveViewport,
  markAudioGestureUnlocked,
  POST_VISIBILITY_THRESHOLDS,
  releaseActivePostAudio,
  setPostMusicSoundPreference,
  subscribePostMusicSoundPreference,
} from '../utils/activePostAudio';
import {
  applySafeAudioVolume,
  classifyAudioPlaybackError,
  configureInlineAudioElement,
  seekAudioIfReady,
  setAudioSourceIfChanged,
} from '../utils/musicPlayback';

export interface PlayablePostMusic {
  trackId: string;
  title: string;
  artist: string;
  artistId?: string;
  uploadedBy?: string;
  album?: string;
  coverUrl: string;
  audioUrl: string;
  durationSeconds?: number;
  clipStartSeconds: number;
  clipEndSeconds: number;
  explicit?: boolean;
  rightsConfirmed?: boolean;
  allowPosts?: boolean;
  isLegacy: boolean;
}

interface UsePostMusicPlaybackOptions {
  postId: string;
  containerRef: RefObject<HTMLElement | null>;
  musicRef?: PostMusicRef;
  legacyMusicTrack?: AttachedMusicTrack;
  /** True when the post displays a photo or video frame; false for text-only posts. */
  hasVisualMedia?: boolean;
  /** Optional explicit override for autoplay setting (falls back to global synced preference). */
  autoplayEnabled?: boolean;
  /** When false, pauses/resets playback and skips observers without clearing resolved track metadata. */
  playbackEnabled?: boolean;
  hasVideo?: boolean;
  videoRef?: RefObject<HTMLVideoElement | null>;
}

export function usePostMusicPlayback({
  postId,
  containerRef,
  musicRef,
  legacyMusicTrack,
  hasVisualMedia = false,
  autoplayEnabled,
  playbackEnabled = true,
  hasVideo = false,
  videoRef,
}: UsePostMusicPlaybackOptions) {
  const hasAttachment = Boolean(musicRef?.trackId || legacyMusicTrack?.audioUrl);
  const [resolved, setResolved] = useState<ResolvedMusicTrack | null>(null);
  const [loading, setLoading] = useState(Boolean(musicRef?.trackId));
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(() =>
    hasVisualMedia ? !getPostMusicSoundPreference() : isPostMusicExplicitlyMuted()
  );
  const [autoplayBlockedSound, setAutoplayBlockedSound] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [musicVolume, setMusicVolume] = useState(hasVideo ? 0.35 : 0.85);
  const [videoVolume, setVideoVolume] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const playRequestIdRef = useRef(0);
  const playReportedRef = useRef(false);
  const inAutoplayZoneRef = useRef(false);
  const manuallyPausedRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  const musicVolumeRef = useRef(musicVolume);
  const clipStartRef = useRef(0);
  const isPlayingRef = useRef(false);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    musicVolumeRef.current = musicVolume;
  }, [musicVolume]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Resolve musicRef live against geo-filtered Worker Catalog API
  useEffect(() => {
    if (!musicRef?.trackId) {
      setResolved(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    playReportedRef.current = false;
    void resolvePostMusicTrack(musicRef.trackId)
      .then((result) => {
        if (active) setResolved(result);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [musicRef?.trackId]);

  const musicRefTrackId = musicRef?.trackId;
  const musicRefClipStart = musicRef?.clipStartSeconds ?? 0;
  const musicRefClipEnd = musicRef?.clipEndSeconds ?? 0;
  const legacyTrackId = legacyMusicTrack?.trackId;
  const legacyTitle = legacyMusicTrack?.title;
  const legacyArtist = legacyMusicTrack?.artist;
  const legacyCoverUrl = legacyMusicTrack?.coverUrl;
  const legacyAudioUrl = legacyMusicTrack?.audioUrl;
  const legacyClipStart = legacyMusicTrack?.clipStartSeconds;
  const legacyClipDuration = legacyMusicTrack?.clipDurationSeconds;

  const playable: PlayablePostMusic | null = useMemo(() => {
    if (musicRefTrackId) {
      if (!resolved || !resolved.available) return null;
      return {
        trackId: resolved.trackId,
        title: resolved.title,
        artist: resolved.artist,
        artistId: resolved.artistId,
        uploadedBy: resolved.uploadedBy,
        album: resolved.album,
        coverUrl: resolved.coverUrl,
        audioUrl: resolved.audioUrl,
        durationSeconds: resolved.durationSeconds,
        clipStartSeconds: Math.max(0, musicRefClipStart),
        clipEndSeconds: Math.max(musicRefClipStart + 1, musicRefClipEnd),
        explicit: Boolean(resolved.explicit),
        rightsConfirmed: resolved.rightsConfirmed,
        allowPosts: resolved.allowPosts,
        isLegacy: Boolean(resolved.isLegacy),
      };
    }
    if (legacyAudioUrl && legacyTrackId) {
      const start = Math.max(0, legacyClipStart || 0);
      const dur = Math.max(1, legacyClipDuration || 30);
      return {
        trackId: legacyTrackId,
        title: legacyTitle || '',
        artist: legacyArtist || '',
        coverUrl: legacyCoverUrl || '',
        audioUrl: legacyAudioUrl,
        clipStartSeconds: start,
        clipEndSeconds: start + dur,
        isLegacy: true,
      };
    }
    return null;
  }, [
    musicRefTrackId,
    musicRefClipStart,
    musicRefClipEnd,
    resolved,
    legacyTrackId,
    legacyTitle,
    legacyArtist,
    legacyCoverUrl,
    legacyAudioUrl,
    legacyClipStart,
    legacyClipDuration,
  ]);

  clipStartRef.current = playable ? playable.clipStartSeconds : 0;

  const unavailableReason: ResolvedMusicUnavailableReason | null =
    musicRef && !loading && resolved && !resolved.available ? resolved.reason : null;

  /**
   * Stops playback completely AND resets position back to the start of the selected clip.
   * Never leaves the track paused in the middle.
   */
  const stopAndResetInternal = useCallback(
    (releaseSlot: boolean) => {
      playRequestIdRef.current += 1;
      const audio = audioRef.current;
      const resetTo = clipStartRef.current;
      if (audio) {
        try {
          audio.pause();
        } catch {
          // Ignore environments without HTMLMediaElement.pause
        }
        if (!seekAudioIfReady(audio, resetTo)) {
          pendingSeekRef.current = resetTo;
        } else {
          pendingSeekRef.current = null;
        }
      }
      if (hasVideo && videoRef?.current && !videoRef.current.paused) {
        try {
          videoRef.current.pause();
        } catch {
          // Ignore environments without HTMLMediaElement.pause
        }
      }
      setIsPlaying(false);
      setAutoplayBlockedSound(false);
      if (releaseSlot) {
        releaseActivePostAudio(postId);
      }
    },
    [postId, hasVideo, videoRef]
  );

  // Immediately stop and reset if playback is temporarily disabled (e.g. a full-post modal takes over)
  useEffect(() => {
    if (!playbackEnabled) {
      inAutoplayZoneRef.current = false;
      stopAndResetInternal(true);
    }
  }, [playbackEnabled, stopAndResetInternal]);

  const attemptClipPlay = useCallback(
    (options: { fromUserGesture: boolean; startMuted: boolean }) => {
      if (!playable || !playbackEnabled) return;
      const audio = audioRef.current;
      if (!audio) return;

      configureInlineAudioElement(audio);
      setPlaybackError(null);

      // Guarantee strictly ONE post plays at a time; preempted post stops & resets to clip start.
      claimActivePostAudio(postId, () => {
        stopAndResetInternal(false);
      });

      const sourceChanged = setAudioSourceIfChanged(audio, playable.audioUrl);
      if (
        sourceChanged ||
        audio.currentTime < playable.clipStartSeconds ||
        audio.currentTime >= playable.clipEndSeconds
      ) {
        if (!seekAudioIfReady(audio, playable.clipStartSeconds)) {
          pendingSeekRef.current = playable.clipStartSeconds;
        } else {
          pendingSeekRef.current = null;
        }
      }

      const desiredMuted = options.startMuted;
      const targetVolume = musicVolumeRef.current;
      applySafeAudioVolume(audio, targetVolume, desiredMuted);
      if (options.fromUserGesture) {
        setAutoplayBlockedSound(false);
      }

      const requestId = ++playRequestIdRef.current;
      void audio
        .play()
        .then(() => {
          if (playRequestIdRef.current !== requestId) return;
          if (pendingSeekRef.current !== null && seekAudioIfReady(audio, pendingSeekRef.current)) {
            pendingSeekRef.current = null;
          }
          setIsPlaying(true);
          setIsMuted(desiredMuted);
          if (!desiredMuted) setAutoplayBlockedSound(false);
          setPlaybackError(null);
          if (!playReportedRef.current && playable.trackId) {
            playReportedRef.current = true;
            void reportMusicEvent(playable.trackId, 'play');
          }
        })
        .catch((err: unknown) => {
          if (playRequestIdRef.current !== requestId) return;
          const classified = classifyAudioPlaybackError(err);
          if (classified.ignored) return;

          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: string }).name)
              : '';

          // If browser / Android blocked unmuted autoplay, fallback silently to muted autoplay.
          if (!options.fromUserGesture && !desiredMuted && errName === 'NotAllowedError') {
            applySafeAudioVolume(audio, musicVolumeRef.current, true);
            const fallbackReqId = ++playRequestIdRef.current;
            void audio
              .play()
              .then(() => {
                if (playRequestIdRef.current !== fallbackReqId) return;
                setIsMuted(true);
                setIsPlaying(true);
                setAutoplayBlockedSound(true);
                setPlaybackError(null);
              })
              .catch(() => {
                if (playRequestIdRef.current !== fallbackReqId) return;
                setIsMuted(true);
                setIsPlaying(false);
                setAutoplayBlockedSound(true);
              });
            return;
          }

          if (options.fromUserGesture) {
            setPlaybackError(classified.message);
          }
          setIsPlaying(false);
        });
    },
    [playable, playbackEnabled, postId, stopAndResetInternal]
  );

  // Sync volume & mute to audio element
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      applySafeAudioVolume(audio, musicVolume, isMuted);
    }
  }, [isMuted, musicVolume]);

  // Sync volume & mute to video element when present
  useEffect(() => {
    if (!hasVideo || !videoRef?.current) return;
    applySafeAudioVolume(videoRef.current, videoVolume, isMuted);
  }, [hasVideo, videoRef, videoVolume, isMuted]);

  // Keep mute/unmute synchronized across all mounted posts and Android hardware volume events
  useEffect(() => {
    return subscribePostMusicSoundPreference((unmuted) => {
      setIsMuted(!unmuted);
      if (!unmuted) return;
      setAutoplayBlockedSound(false);
      if (!playable || !playbackEnabled) return;
      const activeId = getActivePostAudioId();
      const shouldStartOrRetry =
        inAutoplayZoneRef.current &&
        !manuallyPausedRef.current &&
        (!isPlayingRef.current || activeId === postId) &&
        (activeId === postId || activeId === null);
      if (shouldStartOrRetry && !isPlayingRef.current) {
        attemptClipPlay({ fromUserGesture: true, startMuted: false });
      }
    });
  }, [playable, playbackEnabled, postId, attemptClipPlay]);

  // Sync music play/stop with direct video element playback when present
  useEffect(() => {
    if (!hasVideo || !playable) return;
    const vid = videoRef?.current;
    if (!vid) return;

    const handleVideoPlay = () => {
      if (!inAutoplayZoneRef.current && !isAudioGestureUnlocked()) return;
      manuallyPausedRef.current = false;
      const shouldStartMuted = !getPostMusicSoundPreference();
      attemptClipPlay({
        fromUserGesture: false,
        startMuted: shouldStartMuted,
      });
    };
    const handleVideoPause = () => {
      stopAndResetInternal(true);
    };

    vid.addEventListener('play', handleVideoPlay);
    vid.addEventListener('pause', handleVideoPause);
    return () => {
      vid.removeEventListener('play', handleVideoPlay);
      vid.removeEventListener('pause', handleVideoPause);
    };
  }, [hasVideo, hasVisualMedia, videoRef, playable, attemptClipPlay, stopAndResetInternal]);

  // IntersectionObserver for BOTH auto-play (photo/video >= 60% or >= 60% viewport height) AND auto-stop & reset (ALL posts < 30%)
  useEffect(() => {
    if (!playable || !playbackEnabled) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visibilityInput = {
          isIntersecting: entry.isIntersecting,
          intersectionRatio: entry.intersectionRatio,
          visibleHeightPx: entry.intersectionRect?.height || 0,
          viewportHeightPx: typeof window !== 'undefined' ? window.innerHeight || 0 : 0,
        };

        // Auto-stop and reset to clip start whenever less than 30% of the post is visible in either direction
        // (unless a very tall post still occupies at least 50% of the viewport height)
        if (isPostOutOfActiveViewport(visibilityInput)) {
          inAutoplayZoneRef.current = false;
          manuallyPausedRef.current = false;
          if (
            isPlayingRef.current ||
            audioRef.current?.paused === false ||
            (hasVideo && videoRef?.current?.paused === false)
          ) {
            stopAndResetInternal(true);
          }
          return;
        }

        // All posts with music (photo, video, and text-only): autoplay when >= 60% visible
        // (or >= 60% viewport height for tall posts) and allowed by user's autoplay setting
        if (isPostEligibleForAutoplay(visibilityInput)) {
          if (!inAutoplayZoneRef.current) {
            inAutoplayZoneRef.current = true;
            const allowAutoplay =
              typeof autoplayEnabled === 'boolean'
                ? autoplayEnabled
                : isPostMusicAutoplayAllowed();
            if (allowAutoplay && !manuallyPausedRef.current) {
              // Photo/video posts start muted until unmuted; text-only posts autoplay with sound unless explicitly muted.
              const startMuted = hasVisualMedia
                ? !getPostMusicSoundPreference()
                : isPostMusicExplicitlyMuted();
              attemptClipPlay({
                fromUserGesture: false,
                startMuted,
              });
            }
          }
        }
      },
      {
        root: null,
        threshold: POST_VISIBILITY_THRESHOLDS,
      }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
      inAutoplayZoneRef.current = false;
    };
  }, [playable, playbackEnabled, containerRef, hasVisualMedia, hasVideo, videoRef, autoplayEnabled, attemptClipPlay, stopAndResetInternal]);

  // Cleanup observer references & release audio object completely on unmount
  useEffect(() => {
    return () => {
      playRequestIdRef.current += 1;
      releaseActivePostAudio(postId);
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // Ignore environments without HTMLMediaElement controls
        }
        audio.removeAttribute('src');
        audio.removeAttribute('data-track-src');
        try {
          audio.load();
        } catch {
          // Ignore jsdom / unsupported load()
        }
      }
    };
  }, [postId]);

  const toggleMute = useCallback(() => {
    markAudioGestureUnlocked();
    if (!playable) return;
    if (isMutedRef.current || autoplayBlockedSound || !isPlayingRef.current) {
      setPostMusicSoundPreference(true);
      manuallyPausedRef.current = false;
      setIsMuted(false);
      setAutoplayBlockedSound(false);
      if (!isPlayingRef.current || autoplayBlockedSound) {
        attemptClipPlay({ fromUserGesture: true, startMuted: false });
      }
      return;
    }
    setPostMusicSoundPreference(false);
    setIsMuted(true);
  }, [playable, autoplayBlockedSound, attemptClipPlay]);

  const togglePlay = useCallback(() => {
    markAudioGestureUnlocked();
    if (!playable) return;
    if (isPlayingRef.current) {
      manuallyPausedRef.current = true;
      stopAndResetInternal(true);
      return;
    }
    manuallyPausedRef.current = false;
    setPostMusicSoundPreference(true);
    setIsMuted(false);
    setAutoplayBlockedSound(false);
    attemptClipPlay({ fromUserGesture: true, startMuted: false });
  }, [playable, stopAndResetInternal, attemptClipPlay]);

  const audioProps = {
    onLoadedMetadata: (e: SyntheticEvent<HTMLAudioElement>) => {
      if (pendingSeekRef.current !== null && seekAudioIfReady(e.currentTarget, pendingSeekRef.current)) {
        pendingSeekRef.current = null;
      }
    },
    onCanPlay: (e: SyntheticEvent<HTMLAudioElement>) => {
      if (pendingSeekRef.current !== null && seekAudioIfReady(e.currentTarget, pendingSeekRef.current)) {
        pendingSeekRef.current = null;
      }
    },
    onTimeUpdate: (e: SyntheticEvent<HTMLAudioElement>) => {
      if (playable && e.currentTarget.currentTime >= playable.clipEndSeconds) {
        seekAudioIfReady(e.currentTarget, playable.clipStartSeconds);
      }
    },
    onEnded: (e: SyntheticEvent<HTMLAudioElement>) => {
      if (!playable || !playbackEnabled || !isPlayingRef.current || getActivePostAudioId() !== postId) {
        return;
      }
      seekAudioIfReady(e.currentTarget, playable.clipStartSeconds);
      void e.currentTarget.play().catch(() => setIsPlaying(false));
    },
    onError: (e: SyntheticEvent<HTMLAudioElement>) => {
      if (!e.currentTarget.getAttribute('src')) return;
      setIsPlaying(false);
      setPlaybackError('This audio clip could not be loaded.');
    },
  };

  return {
    hasAttachment,
    playable,
    loading,
    unavailableReason,
    isPlaying,
    isMuted,
    autoplayBlockedSound,
    playbackError,
    musicVolume,
    videoVolume,
    stopAndReset: () => stopAndResetInternal(true),
    setMusicVolume: (val: number) => {
      markAudioGestureUnlocked();
      setPostMusicSoundPreference(true);
      setIsMuted(false);
      setAutoplayBlockedSound(false);
      setMusicVolume(val);
    },
    setVideoVolume: (val: number) => {
      markAudioGestureUnlocked();
      setPostMusicSoundPreference(true);
      setIsMuted(false);
      setAutoplayBlockedSound(false);
      setVideoVolume(val);
    },
    toggleMute,
    togglePlay,
    audioRef,
    audioProps,
  };
}
