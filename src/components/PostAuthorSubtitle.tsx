import { useEffect, useRef, useState } from 'react';
import { Music } from 'lucide-react';
import {
  formatMusicAttributionText,
  hasValidMusicAttribution,
  subscribeActivePostReset,
} from '../utils/activePostAudio';
import { usePrefersReducedMotion } from '../hooks/useActiveVisiblePost';

export const AUTHOR_SUBTITLE_SWAP_DELAY_MS = 3000;
const MARQUEE_START_DELAY_MS = 320;
const MARQUEE_PX_PER_SEC = 32;

interface MusicBarsIconProps {
  className?: string;
}

/**
 * Animated equalizer bars icon shown in place of ♪ while a clip is playing.
 * Respects reduced-motion by rendering static staggered bars without animation.
 */
export function MusicBarsIcon({ className = '' }: MusicBarsIconProps) {
  return (
    <span
      data-testid="post-music-playing-bars"
      aria-hidden="true"
      className={`inline-flex items-end gap-[2px] h-3 w-3 shrink-0 ${className}`}
    >
      <span className="w-[2.5px] h-full rounded-full bg-current looma-music-bar [animation-delay:0ms] motion-reduce:animate-none motion-reduce:h-[55%]" />
      <span className="w-[2.5px] h-full rounded-full bg-current looma-music-bar [animation-delay:180ms] motion-reduce:animate-none motion-reduce:h-full" />
      <span className="w-[2.5px] h-full rounded-full bg-current looma-music-bar [animation-delay:360ms] motion-reduce:animate-none motion-reduce:h-[75%]" />
    </span>
  );
}

export interface PostAuthorSubtitleMusic {
  trackId: string;
  title: string;
  artist: string;
  explicit?: boolean;
}

interface PostAuthorSubtitleProps {
  authorName: string;
  authorHandle: string;
  createdAtLabel: string;
  edited?: boolean;
  music?: PostAuthorSubtitleMusic | null;
  isActive: boolean;
  isPlaying: boolean;
  showImmediateMusic?: boolean;
  onOpenAuthor?: () => void;
  onOpenAudioSheet?: () => void;
  handleTestId?: string;
  musicTestId?: string;
}

type MarqueePhase = 'idle' | 'marquee' | 'done';

/**
 * Second header line under the author's display name:
 * - Normally shows "@handle · time ago" (and opens author profile on tap).
 * - Posts without music never change.
 * - When a post with music is active (>= 60% visible and most visible), holds "@handle · time ago"
 *   for 3 seconds, then cross-fades (~200ms) to "♪ Song title · Artist" (+ explicit "E" badge).
 * - If the song text overflows, scrolls smoothly once (marquee), then stops with an ellipsis.
 * - Immediately switches back to "@handle · time ago" when inactive, on screen change, or backgrounding.
 * - Reserves exact line height (h-5) so the header never jumps; keeps both tap targets >= 44px tall.
 */
export function PostAuthorSubtitle({
  authorName,
  authorHandle,
  createdAtLabel,
  edited = false,
  music = null,
  isActive,
  isPlaying,
  showImmediateMusic = false,
  onOpenAuthor,
  onOpenAudioSheet,
  handleTestId = 'post-author-handle-line',
  musicTestId = 'post-music-attribution',
}: PostAuthorSubtitleProps) {
  const hasMusic = Boolean(
    music && hasValidMusicAttribution(music.trackId, music.title, music.artist)
  );
  const songText =
    hasMusic && music ? formatMusicAttributionText(music.title, music.artist) : '';
  const explicit = Boolean(music?.explicit);
  const trackKey = music?.trackId ? `${music.trackId}:${songText}` : '';

  const prefersReducedMotion = usePrefersReducedMotion();
  const [showMusicLine, setShowMusicLine] = useState(false);
  const [marqueePhase, setMarqueePhase] = useState<MarqueePhase>('idle');

  const viewportRef = useRef<HTMLSpanElement | null>(null);
  const measureRef = useRef<HTMLSpanElement | null>(null);
  const trackRef = useRef<HTMLSpanElement | null>(null);
  const firstCopyRef = useRef<HTMLSpanElement | null>(null);
  const spacerRef = useRef<HTMLSpanElement | null>(null);

  // Immediately reset on screen/focus reset broadcasts
  useEffect(() => {
    return subscribeActivePostReset(() => {
      setShowMusicLine(false);
      setMarqueePhase('idle');
    });
  }, []);

  // 3-second hold before swapping from handle -> song text (swaps immediately when actively playing); immediate reset when inactive
  useEffect(() => {
    if (!isActive || !hasMusic || !songText) {
      setShowMusicLine(false);
      setMarqueePhase('idle');
      return;
    }

    if (isPlaying || showImmediateMusic) {
      setShowMusicLine(true);
      return;
    }

    const timer = window.setTimeout(() => {
      setShowMusicLine(true);
    }, AUTHOR_SUBTITLE_SWAP_DELAY_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isActive, hasMusic, songText, trackKey, isPlaying, showImmediateMusic]);

  const effectiveShowMusic = Boolean(
    showMusicLine && isActive && hasMusic && songText
  );

  // Check for text overflow once song line appears; trigger single-pass marquee unless reduced motion
  useEffect(() => {
    if (!effectiveShowMusic) {
      setMarqueePhase('idle');
      return;
    }
    if (prefersReducedMotion) {
      setMarqueePhase('done');
      return;
    }

    setMarqueePhase('idle');
    const measureTimer = window.setTimeout(() => {
      const el = measureRef.current;
      const vp = viewportRef.current;
      if (!el || !vp) {
        setMarqueePhase('done');
        return;
      }
      if (el.scrollWidth > vp.clientWidth + 2) {
        setMarqueePhase('marquee');
      } else {
        setMarqueePhase('done');
      }
    }, MARQUEE_START_DELAY_MS);

    return () => {
      window.clearTimeout(measureTimer);
    };
  }, [effectiveShowMusic, songText, prefersReducedMotion]);

  // Run GPU-composited single-pass marquee animation and stop cleanly with ellipsis
  useEffect(() => {
    if (!effectiveShowMusic || marqueePhase !== 'marquee' || prefersReducedMotion) {
      return;
    }

    const trackEl = trackRef.current;
    const copyEl = firstCopyRef.current;
    if (!trackEl || !copyEl || typeof trackEl.animate !== 'function') {
      setMarqueePhase('done');
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let safetyTimer: number | null = null;
    let animation: Animation | null = null;

    rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const copyWidth = copyEl.getBoundingClientRect().width;
      const gapWidth = spacerRef.current?.getBoundingClientRect().width || 32;
      const shiftPx = copyWidth + gapWidth;
      if (!Number.isFinite(shiftPx) || shiftPx <= 32) {
        setMarqueePhase('done');
        return;
      }

      const durationMs = Math.max(
        2600,
        Math.round((shiftPx / MARQUEE_PX_PER_SEC) * 1000)
      );

      let settled = false;
      const finishOnce = () => {
        if (settled || cancelled) return;
        settled = true;
        setMarqueePhase('done');
      };

      try {
        animation = trackEl.animate(
          [
            { transform: 'translate3d(0px, 0px, 0px)' },
            { transform: `translate3d(-${shiftPx}px, 0px, 0px)` },
          ],
          {
            duration: durationMs,
            easing: 'linear',
            fill: 'forwards',
            iterations: 1,
          }
        );
        animation.onfinish = finishOnce;
        animation.oncancel = () => {
          settled = true;
        };
      } catch {
        finishOnce();
        return;
      }

      safetyTimer = window.setTimeout(finishOnce, durationMs + 200);
    });

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (safetyTimer !== null) window.clearTimeout(safetyTimer);
      if (animation) {
        try {
          animation.cancel();
        } catch {
          // Ignore environments without Animation.cancel
        }
      }
    };
  }, [effectiveShowMusic, marqueePhase, prefersReducedMotion]);

  const handleTransitionClass = prefersReducedMotion
    ? 'transition-none'
    : effectiveShowMusic
      ? 'transition-opacity duration-200 ease-out'
      : 'transition-none';

  const handleSubtitleText = (
    <span className="h-5 w-full inline-flex items-center text-xs text-slate-500 dark:text-slate-400 truncate group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">
      <span className="truncate">@{authorHandle}</span>
      <span className="mx-1.5 shrink-0" aria-hidden="true">
        ·
      </span>
      <span className="shrink-0">{createdAtLabel}</span>
      {edited && (
        <>
          <span className="mx-1.5 shrink-0" aria-hidden="true">
            ·
          </span>
          <span className="shrink-0">Edited</span>
        </>
      )}
    </span>
  );

  // Posts without music never change
  if (!hasMusic || !songText) {
    return (
      <div className="relative h-5 w-full mt-0.5">
        <button
          type="button"
          onClick={() => onOpenAuthor?.()}
          aria-label={`View ${authorName}'s profile`}
          data-testid={handleTestId}
          className="absolute inset-x-0 top-0 min-h-[44px] pb-6 text-left flex items-start cursor-pointer group max-w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          {handleSubtitleText}
        </button>
      </div>
    );
  }

  return (
    <div className="relative h-5 w-full mt-0.5" data-testid="post-author-subtitle-slot">
      {/* Normal state: "@handle · time ago" (tapping opens author profile) */}
      <button
        type="button"
        onClick={() => onOpenAuthor?.()}
        aria-label={`View ${authorName}'s profile`}
        aria-hidden={effectiveShowMusic ? true : undefined}
        tabIndex={effectiveShowMusic ? -1 : 0}
        data-testid={handleTestId}
        className={`absolute inset-x-0 top-0 min-h-[44px] pb-6 text-left flex items-start max-w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${handleTransitionClass} ${
          effectiveShowMusic
            ? 'opacity-0 pointer-events-none z-0'
            : 'opacity-100 pointer-events-auto z-10 cursor-pointer group'
        }`}
      >
        {handleSubtitleText}
      </button>

      {/* Active music state: "♪ Song title · Artist [E]" (tapping opens audio bottom sheet) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenAudioSheet?.();
        }}
        title={songText}
        aria-label={`Open audio options for ${songText}${explicit ? ' (Explicit)' : ''}`}
        aria-hidden={effectiveShowMusic ? undefined : true}
        tabIndex={effectiveShowMusic ? 0 : -1}
        data-testid={musicTestId}
        className={`absolute inset-x-0 top-0 min-h-[44px] pb-6 text-left flex items-start max-w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${handleTransitionClass} ${
          effectiveShowMusic
            ? 'opacity-100 pointer-events-auto z-10 cursor-pointer'
            : 'opacity-0 pointer-events-none z-0'
        }`}
      >
        <span className="h-5 w-full inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors leading-tight min-w-0">
          {isPlaying ? (
            <MusicBarsIcon className="text-blue-600 dark:text-blue-400" />
          ) : (
            <Music className="w-3 h-3 shrink-0" aria-hidden="true" />
          )}

          <span ref={viewportRef} className="min-w-0 max-w-full overflow-hidden">
            {marqueePhase === 'marquee' && !prefersReducedMotion ? (
              <span
                ref={trackRef}
                data-testid="post-music-marquee-track"
                className="inline-flex items-center whitespace-nowrap will-change-transform"
              >
                <span ref={firstCopyRef}>{songText}</span>
                <span
                  ref={spacerRef}
                  className="inline-block w-8 shrink-0"
                  aria-hidden="true"
                />
                <span aria-hidden="true">{songText}</span>
              </span>
            ) : (
              <span ref={measureRef} className="block truncate">
                {songText}
              </span>
            )}
          </span>

          {explicit && (
            <span
              aria-label="Explicit"
              title="Explicit"
              data-testid={`${musicTestId}-explicit`}
              className="shrink-0 inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-slate-200 dark:bg-slate-700 text-[9px] font-bold text-slate-700 dark:text-slate-200 leading-none"
            >
              E
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
