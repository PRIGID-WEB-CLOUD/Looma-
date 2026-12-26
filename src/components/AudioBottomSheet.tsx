import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Disc3, Flag, Info, Music } from 'lucide-react';
import type { PostMusicRef, ResolvedMusicTrack, ResolvedMusicTrackAvailable } from '../types/music';
import { DEFAULT_POST_CLIP_DURATION } from '../types/music';
import { resolvePostMusicTrack } from '../services/music';
import {
  dispatchOpenMusicDetail,
  stopAllActivePostAudio,
  type OpenMusicDetailPayload,
} from '../utils/activePostAudio';
import { normalizeAssetUrl } from '../utils/socialLogic';
import { ReportAudioModal } from './ReportAudioModal';

interface AudioBottomSheetProps {
  payload: OpenMusicDetailPayload | null;
  onClose: () => void;
  onOpenArtist: (track: {
    trackId: string;
    artist: string;
    artistId?: string;
    uploadedBy?: string;
  }) => void;
  onUseAudio: (ref: PostMusicRef, preview: ResolvedMusicTrackAvailable) => void;
}

export function AudioBottomSheet({
  payload,
  onClose,
  onOpenArtist,
  onUseAudio,
}: AudioBottomSheetProps) {
  const [resolved, setResolved] = useState<ResolvedMusicTrack | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);

  const dragStartYRef = useRef<number | null>(null);
  const dragDeltaRef = useRef(0);

  useEffect(() => {
    if (!payload?.trackId) {
      setResolved(null);
      setReportOpen(false);
      setDragOffsetY(0);
      setDragging(false);
      return;
    }
    let active = true;
    setResolved(null);
    setReportOpen(false);
    setDragOffsetY(0);
    setDragging(false);

    void resolvePostMusicTrack(payload.trackId).then((res) => {
      if (active) setResolved(res);
    });

    return () => {
      active = false;
    };
  }, [payload?.trackId]);

  // Escape key closes report modal first, then the sheet
  useEffect(() => {
    if (!payload) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (reportOpen) {
          setReportOpen(false);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [payload, reportOpen, onClose]);

  // Android back button closes report modal first, then closes the bottom sheet
  useEffect(() => {
    if (!payload || typeof window === 'undefined') return;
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
          if (reportOpen) {
            setReportOpen(false);
            return;
          }
          onClose();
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
  }, [payload, reportOpen, onClose]);

  if (!payload) return null;

  const live = resolved?.available ? resolved : null;
  const unavailable = resolved && !resolved.available ? resolved : null;

  const title = live?.title || payload.title || 'Untitled audio';
  const artist = live?.artist || payload.artist || 'Unknown artist';
  const artistId = live?.artistId ?? payload.artistId;
  const uploadedBy = live?.uploadedBy ?? payload.uploadedBy;
  const coverUrl = live?.coverUrl || payload.coverUrl || '';
  const audioUrl = live?.audioUrl || payload.audioUrl || '';
  const explicit = Boolean(live?.explicit ?? payload.explicit);
  const rightsConfirmed = live?.rightsConfirmed ?? payload.rightsConfirmed;
  const allowPosts = live?.allowPosts ?? payload.allowPosts;
  const licensedForPosts =
    !unavailable && rightsConfirmed !== false && allowPosts !== false && Boolean(audioUrl);

  const clipStart = Math.max(0, live?.clipStartSeconds ?? payload.clipStartSeconds ?? 0);
  const clipDuration = Math.max(
    1,
    Math.min(
      DEFAULT_POST_CLIP_DURATION,
      live?.clipDurationSeconds ??
        (payload.clipEndSeconds && payload.clipEndSeconds > clipStart
          ? payload.clipEndSeconds - clipStart
          : DEFAULT_POST_CLIP_DURATION)
    )
  );
  const totalDuration = Math.max(
    clipStart + clipDuration,
    live?.durationSeconds ?? payload.durationSeconds ?? clipStart + clipDuration
  );

  const handleDragStart = (clientY: number) => {
    dragStartYRef.current = clientY;
    dragDeltaRef.current = 0;
    setDragging(true);
  };

  const handleDragMove = (clientY: number) => {
    if (dragStartYRef.current === null) return;
    const delta = Math.max(0, clientY - dragStartYRef.current);
    dragDeltaRef.current = delta;
    setDragOffsetY(delta);
  };

  const handleDragEnd = () => {
    if (dragStartYRef.current === null) return;
    const shouldClose = dragDeltaRef.current > 90;
    dragStartYRef.current = null;
    dragDeltaRef.current = 0;
    setDragging(false);
    setDragOffsetY(0);
    if (shouldClose) {
      onClose();
    }
  };

  const handleUseAudio = () => {
    if (!licensedForPosts) return;
    const preview: ResolvedMusicTrackAvailable = live
      ? live
      : {
          trackId: payload.trackId,
          available: true,
          title,
          artist,
          artistId,
          uploadedBy,
          album: payload.album,
          genre: 'Music',
          coverUrl,
          audioUrl,
          durationSeconds: totalDuration,
          clipStartSeconds: clipStart,
          clipDurationSeconds: clipDuration,
          explicit,
          rightsConfirmed: true,
          allowPosts: true,
          isTrending: false,
          isLegacy: Boolean(payload.isLegacy),
          playCount: 0,
          useCount: 0,
          status: 'approved',
        };
    const ref: PostMusicRef = {
      trackId: preview.trackId,
      clipStartSeconds: Math.round(clipStart),
      clipEndSeconds: Math.round(Math.min(totalDuration, clipStart + clipDuration)),
    };
    stopAllActivePostAudio();
    onClose();
    onUseAudio(ref, preview);
  };

  const handleViewDetails = () => {
    const nextPayload: OpenMusicDetailPayload = {
      trackId: payload.trackId,
      title,
      artist,
      artistId,
      uploadedBy,
      album: live?.album || payload.album,
      coverUrl,
      audioUrl,
      durationSeconds: totalDuration,
      clipStartSeconds: clipStart,
      clipEndSeconds: Math.min(totalDuration, clipStart + clipDuration),
      explicit,
      rightsConfirmed,
      allowPosts,
      isLegacy: live?.isLegacy ?? payload.isLegacy,
    };
    onClose();
    dispatchOpenMusicDetail(nextPayload);
  };

  const handleOpenArtist = () => {
    stopAllActivePostAudio();
    onClose();
    onOpenArtist({
      trackId: payload.trackId,
      artist,
      artistId,
      uploadedBy,
    });
  };

  return (
    <>
      <div
        role="presentation"
        data-testid="audio-bottom-sheet-backdrop"
        className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[1px] flex items-end justify-center"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Audio options for ${title}`}
          data-testid="audio-bottom-sheet"
          onClick={(e) => e.stopPropagation()}
          style={{
            transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
            transition: dragging ? 'none' : 'transform 180ms ease-out',
            paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          }}
          className="w-full max-w-lg rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl px-4 pt-2"
        >
          {/* Drag handle area */}
          <div
            data-testid="audio-bottom-sheet-handle"
            onTouchStart={(e) => {
              if (e.touches[0]) handleDragStart(e.touches[0].clientY);
            }}
            onTouchMove={(e) => {
              if (e.touches[0]) handleDragMove(e.touches[0].clientY);
            }}
            onTouchEnd={handleDragEnd}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture?.(e.pointerId);
              handleDragStart(e.clientY);
            }}
            onPointerMove={(e) => handleDragMove(e.clientY)}
            onPointerUp={handleDragEnd}
            onPointerCancel={handleDragEnd}
            className="w-full py-2.5 flex justify-center cursor-grab active:cursor-grabbing touch-none"
          >
            <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
          </div>

          {/* Top card: ~64px art, title, blue artist link */}
          <div className="flex items-center gap-3.5 py-2">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
              {coverUrl ? (
                <img
                  src={normalizeAssetUrl(coverUrl)}
                  alt={title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3 className="w-7 h-7 text-slate-400" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {title}
                </h2>
                {explicit && (
                  <span
                    aria-label="Explicit"
                    title="Explicit"
                    className="shrink-0 inline-flex items-center justify-center w-4 h-4 rounded-[3px] bg-slate-200 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 leading-none"
                  >
                    E
                  </span>
                )}
              </div>

              <button
                type="button"
                data-testid="audio-sheet-artist-link"
                onClick={handleOpenArtist}
                className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline truncate block max-w-full text-left cursor-pointer"
              >
                {artist}
              </button>
            </div>
          </div>

          {/* Primary action (no fake "Add" button since no playlist/library endpoint exists) */}
          <div className="pt-2 pb-3">
            {licensedForPosts ? (
              <button
                type="button"
                data-testid="audio-sheet-use-button"
                onClick={handleUseAudio}
                className="w-full min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Music className="w-4 h-4" aria-hidden="true" />
                <span>Use audio</span>
              </button>
            ) : (
              <p
                role="note"
                data-testid="audio-sheet-unlicensed-note"
                className="text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-center"
              >
                This audio can&apos;t be used in posts
              </p>
            )}
          </div>

          {/* Action list */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-1.5 space-y-0.5">
            <button
              type="button"
              data-testid="audio-sheet-view-details"
              onClick={handleViewDetails}
              className="w-full min-h-[48px] px-2.5 rounded-xl flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-3">
                <Info className="w-5 h-5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <span>View audio details</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              data-testid="audio-sheet-report"
              onClick={() => setReportOpen(true)}
              className="w-full min-h-[48px] px-2.5 rounded-xl flex items-center justify-between text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-3">
                <Flag className="w-5 h-5" aria-hidden="true" />
                <span>Report audio</span>
              </span>
              <ChevronRight className="w-4 h-4 text-rose-300 dark:text-rose-700" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      <ReportAudioModal
        open={reportOpen}
        trackId={payload.trackId}
        trackTitle={title}
        trackArtist={artist}
        targetAuthorUid={uploadedBy}
        onClose={() => setReportOpen(false)}
      />
    </>
  );
}
