import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Flag,
  Globe,
  MoreHorizontal,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { StoryGroup, StoryItem } from '../types/social';
import { reportAdEvent } from '../services/ads';
import {
  AD_VIEWABILITY_DWELL_MS,
  isStrictHttpsUrl,
  pickStoryAdAfterGroupIndex,
  sanitizeServedAd,
  type ServedAd,
} from '../utils/adFeedLogic';
import { formatRelativeTime } from '../utils/socialLogic';
import { Avatar } from './Avatar';
import type { AdReportReason } from './SponsoredFeedCard';
import { VerifiedBadge } from './VerifiedBadge';
import { StoryMusicSticker } from './StoryMusicSticker';

interface StoryViewerModalProps {
  groups: StoryGroup[];
  activeAuthorId: string | null;
  currentUid: string;
  canManageBusinessIds?: string[];
  storyAds?: ServedAd[];
  hiddenAdIds?: Set<string>;
  onHideAd?: (ad: ServedAd) => void;
  onClose: () => void;
  onSelectAuthor: (authorId: string) => void;
  onMarkViewed: (storyId: string) => void;
  onOpenAuthorProfile: (group: StoryGroup) => void;
  onReplyToStory: (group: StoryGroup, text: string) => Promise<void>;
  onDeleteStory?: (story: StoryItem) => Promise<void>;
}

export function StoryViewerModal({
  groups,
  activeAuthorId,
  currentUid,
  canManageBusinessIds = [],
  storyAds = [],
  hiddenAdIds,
  onHideAd,
  onClose,
  onSelectAuthor,
  onMarkViewed,
  onOpenAuthorProfile,
  onReplyToStory,
  onDeleteStory,
}: StoryViewerModalProps) {
  const [frameIndex, setFrameIndex] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sentNotice, setSentNotice] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletingStory, setDeletingStory] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Story background audio playback state
  const [storyAudioMuted, setStoryAudioMuted] = useState(false);
  const storyAudioRef = useRef<HTMLAudioElement | null>(null);

  const [activeStoryAd, setActiveStoryAd] = useState<{
    ad: ServedAd;
    afterGroupIndex: number;
  } | null>(null);
  const [adMenuOpen, setAdMenuOpen] = useState(false);
  const [adReportOpen, setAdReportOpen] = useState(false);
  const [adReportReason, setAdReportReason] = useState<AdReportReason>('misleading');
  const [adReportDetails, setAdReportDetails] = useState('');
  const [adVideoMuted, setAdVideoMuted] = useState(true);
  const adVideoRef = useRef<HTMLVideoElement | null>(null);
  const adMenuRef = useRef<HTMLDivElement | null>(null);
  const shownAdGroupsRef = useRef<Set<number>>(new Set());

  const validStoryAds = useMemo(
    () =>
      storyAds
        .map((ad) => sanitizeServedAd(ad))
        .filter((ad): ad is ServedAd => Boolean(ad)),
    [storyAds]
  );

  const groupIndex = groups.findIndex((g) => g.authorId === activeAuthorId);
  const activeGroup = groupIndex >= 0 ? groups[groupIndex] : null;
  const activeItem = activeGroup
    ? activeGroup.items[Math.min(frameIndex, activeGroup.items.length - 1)]
    : null;

  // Manage story attached music playback
  useEffect(() => {
    const audio = storyAudioRef.current || new Audio();
    storyAudioRef.current = audio;

    if (!activeItem || !activeItem.musicTrack) {
      audio.pause();
      audio.currentTime = 0;
      return;
    }

    const music = activeItem.musicTrack;
    audio.src = music.audioUrl;
    audio.preload = 'auto';
    audio.muted = storyAudioMuted;
    audio.currentTime = music.clipStartSeconds || 0;

    void audio.play().catch((err) => {
      console.warn('[StoryViewerModal] Background story music playback blocked:', err);
    });

    const clipDurationMs = (music.clipDurationSeconds || 15) * 1000;
    const timer = window.setTimeout(() => {
      if (storyAudioRef.current && activeItem?.musicTrack) {
        storyAudioRef.current.currentTime = music.clipStartSeconds || 0;
        void storyAudioRef.current.play().catch(() => {});
      }
    }, clipDurationMs);

    return () => {
      window.clearTimeout(timer);
      if (storyAudioRef.current) {
        storyAudioRef.current.pause();
      }
    };
  }, [activeItem, storyAudioMuted]);

  useEffect(() => {
    setFrameIndex(0);
    setReplyText('');
    setSentNotice(false);
    setImgFailed(false);
    setConfirmingDelete(false);
    setDeleteError(null);
    setAdMenuOpen(false);
    setAdReportOpen(false);
  }, [activeAuthorId]);

  useEffect(() => {
    if (!activeAuthorId) {
      setActiveStoryAd(null);
      shownAdGroupsRef.current.clear();
      if (storyAudioRef.current) {
        storyAudioRef.current.pause();
      }
    }
  }, [activeAuthorId]);

  useEffect(() => {
    if (activeItem && !activeStoryAd) {
      onMarkViewed(activeItem.id);
      setImgFailed(false);
      setConfirmingDelete(false);
      setDeleteError(null);
    }
  }, [activeItem, activeStoryAd, onMarkViewed]);

  // Story ad 1.5s continuous viewability timer + video autoplay/pause management
  useEffect(() => {
    if (!activeStoryAd) {
      if (adVideoRef.current && !adVideoRef.current.paused) {
        adVideoRef.current.pause();
      }
      return;
    }

    const currentAd = activeStoryAd.ad;
    const vid = adVideoRef.current;
    if (vid && document.visibilityState === 'visible') {
      vid.muted = adVideoMuted;
      void vid.play().catch(() => {});
    }

    let timerId: number | null = window.setTimeout(() => {
      timerId = null;
      if (document.visibilityState === 'visible') {
        void reportAdEvent({
          type: 'view',
          token: currentAd.tracking?.impressionToken,
          requestId: currentAd.requestId,
        });
      }
    }, AD_VIEWABILITY_DWELL_MS);

    const onVisibilityChange = () => {
      const el = adVideoRef.current;
      if (document.visibilityState !== 'visible') {
        if (timerId !== null) {
          window.clearTimeout(timerId);
          timerId = null;
        }
        if (el && !el.paused) el.pause();
      } else if (el) {
        el.muted = adVideoMuted;
        void el.play().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (timerId !== null) window.clearTimeout(timerId);
      if (adVideoRef.current && !adVideoRef.current.paused) {
        adVideoRef.current.pause();
      }
    };
  }, [activeStoryAd, adVideoMuted]);

  useEffect(() => {
    if (!adMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (adMenuRef.current && !adMenuRef.current.contains(e.target as Node)) {
        setAdMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [adMenuOpen]);

  const advancePastStoryAd = (afterGroupIndex: number) => {
    setActiveStoryAd(null);
    setAdMenuOpen(false);
    setAdReportOpen(false);
    if (afterGroupIndex + 1 < groups.length) {
      onSelectAuthor(groups[afterGroupIndex + 1].authorId);
    } else {
      onClose();
    }
  };

  const handleNext = () => {
    if (activeStoryAd) {
      advancePastStoryAd(activeStoryAd.afterGroupIndex);
      return;
    }
    if (!activeGroup) return;
    if (frameIndex + 1 < activeGroup.items.length) {
      setFrameIndex(frameIndex + 1);
      return;
    }
    if (groupIndex + 1 < groups.length) {
      const candidateAd = pickStoryAdAfterGroupIndex(
        groupIndex,
        groups.length,
        validStoryAds,
        hiddenAdIds
      );
      if (candidateAd && !shownAdGroupsRef.current.has(groupIndex)) {
        shownAdGroupsRef.current.add(groupIndex);
        setActiveStoryAd({ ad: candidateAd, afterGroupIndex: groupIndex });
        return;
      }
      onSelectAuthor(groups[groupIndex + 1].authorId);
      return;
    }
    onClose();
  };

  const handlePrev = () => {
    if (activeStoryAd) {
      setActiveStoryAd(null);
      setAdMenuOpen(false);
      setAdReportOpen(false);
      return;
    }
    if (!activeGroup) return;
    if (frameIndex > 0) {
      setFrameIndex(frameIndex - 1);
      return;
    }
    if (groupIndex > 0) {
      onSelectAuthor(groups[groupIndex - 1].authorId);
    }
  };

  useEffect(() => {
    if (!activeGroup && !activeStoryAd) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') handleNext();
      else if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (activeStoryAd) {
    const { ad, afterGroupIndex } = activeStoryAd;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Sponsored story by ${ad.advertiserName}`}
        data-testid="story-sponsored-ad"
        className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between h-[100dvh] w-screen overflow-hidden select-none"
      >
        <header className="relative z-30 px-4 looma-safe-overlay-top pb-4 sm:px-6 bg-gradient-to-b from-black/90 via-black/65 to-transparent space-y-3 shrink-0">
          <div className="flex items-center gap-1.5 max-w-3xl mx-auto w-full">
            <div className="h-1.5 flex-1 rounded-full bg-white" />
          </div>
          <div className="flex items-center justify-between gap-3 max-w-3xl mx-auto w-full">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar
                src={ad.advertiserAvatarUrl}
                name={ad.advertiserName}
                size="md"
              />
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-semibold text-white inline-flex items-center gap-1 max-w-full min-w-0">
                  <span className="truncate">{ad.advertiserName}</span>
                  <VerifiedBadge size={14} />
                  <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white/90">
                    Sponsored
                  </span>
                </p>
                <p className="text-xs text-slate-300 truncate">
                  Promoted Story · {ad.ctaText || 'Learn More'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 relative">
              {ad.mediaType === 'video' && (
                <button
                  type="button"
                  onClick={() => setAdVideoMuted((m) => !m)}
                  aria-label={adVideoMuted ? 'Unmute video' : 'Mute video'}
                  className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  {adVideoMuted ? (
                    <VolumeX className="w-5 h-5 text-red-400" />
                  ) : (
                    <Volume2 className="w-5 h-5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setAdMenuOpen((o) => !o)}
                aria-label="Ad options"
                className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close stories"
                className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {adMenuOpen && (
                <div
                  ref={adMenuRef}
                  className="absolute right-0 top-12 w-56 rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl py-2 z-40 text-slate-100 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAdMenuOpen(false);
                      if (onHideAd) onHideAd(ad);
                      advancePastStoryAd(afterGroupIndex);
                    }}
                    className="w-full px-4 py-2.5 text-left flex items-center gap-2.5 hover:bg-slate-800 transition-colors cursor-pointer text-amber-300"
                  >
                    <EyeOff className="w-4 h-4 shrink-0" />
                    <span>Hide this ad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdMenuOpen(false);
                      setAdReportOpen(true);
                    }}
                    className="w-full px-4 py-2.5 text-left flex items-center gap-2.5 hover:bg-slate-800 transition-colors cursor-pointer text-red-300"
                  >
                    <Flag className="w-4 h-4 shrink-0" />
                    <span>Report ad</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="relative flex-1 min-h-0 bg-slate-950 flex items-center justify-center overflow-hidden">
          {ad.mediaType === 'video' && ad.videoUrl ? (
            <video
              ref={adVideoRef}
              src={ad.videoUrl}
              autoPlay
              playsInline
              muted={adVideoMuted}
              loop
              className="w-full h-full object-contain"
            />
          ) : ad.mediaType === 'image' && ad.imageUrl ? (
            <img
              src={ad.imageUrl}
              alt={ad.advertiserName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="p-8 text-center space-y-3">
              <p className="font-display text-2xl font-bold">{ad.advertiserName}</p>
              <p className="text-sm text-slate-300 max-w-md">{ad.caption}</p>
            </div>
          )}

          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous story"
            className="md:hidden absolute inset-y-4 left-0 w-1/4 z-20 cursor-pointer bg-transparent"
          />
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next story"
            className="md:hidden absolute inset-y-4 right-0 w-1/4 z-20 cursor-pointer bg-transparent"
          />

          <div className="absolute bottom-[calc(1.5rem+var(--looma-safe-bottom,0px))] inset-x-4 sm:inset-x-12 z-30 flex flex-col items-center gap-3">
            {ad.caption && (
              <p className="px-4 py-2.5 rounded-2xl bg-black/60 backdrop-blur-md border border-white/15 text-sm font-medium text-white text-center max-w-xl shadow-lg">
                {ad.caption}
              </p>
            )}
            {ad.targetUrl && isStrictHttpsUrl(ad.targetUrl) && (
              <a
                href={ad.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  e.stopPropagation();
                  void reportAdEvent({
                    type: 'click',
                    token: ad.tracking?.clickToken,
                    requestId: ad.requestId,
                  });
                }}
                className="min-h-[44px] px-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-2xl transition-all active:scale-95"
              >
                <span>{ad.ctaText || 'Learn More'}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>

        {adReportOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Report ad dialog"
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 space-y-4 text-white">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold">Report Sponsored Story</h3>
                <button
                  type="button"
                  onClick={() => setAdReportOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-slate-300 font-medium">Reason for reporting</label>
                {(
                  [
                    ['misleading', 'Misleading or false claim'],
                    ['inappropriate', 'Inappropriate or offensive content'],
                    ['spam', 'Spam or scam'],
                    ['copyright', 'Copyright infringement'],
                    ['other', 'Other reason'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-800 cursor-pointer text-xs font-medium"
                  >
                    <input
                      type="radio"
                      name="story-ad-report-reason"
                      checked={adReportReason === key}
                      onChange={() => setAdReportReason(key)}
                      className="text-blue-600 focus:ring-blue-500"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>

              <div className="space-y-1">
                <label className="text-xs text-slate-300 font-medium">Additional details (optional)</label>
                <textarea
                  rows={2}
                  value={adReportDetails}
                  onChange={(e) => setAdReportDetails(e.target.value)}
                  placeholder="Tell us what is wrong with this ad..."
                  className="w-full p-2.5 rounded-xl bg-slate-800 text-xs text-white placeholder:text-slate-500 border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdReportOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void reportAdEvent({
                      type: 'report',
                      token: ad.tracking?.reportToken,
                      requestId: ad.requestId,
                      reason: adReportReason,
                      details: adReportDetails.trim() || undefined,
                    });
                    setAdReportOpen(false);
                    if (onHideAd) onHideAd(ad);
                    advancePastStoryAd(afterGroupIndex);
                  }}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold cursor-pointer"
                >
                  Submit Report
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!activeGroup || !activeItem) return null;

  const isBusinessStory =
    activeGroup.authorType === 'business' || Boolean(activeGroup.businessProfileId);
  const isOwnStory =
    activeGroup.authorId === currentUid ||
    activeItem.actorUid === currentUid ||
    canManageBusinessIds.includes(activeGroup.authorId);

  const handleConfirmDeleteStory = async () => {
    if (!onDeleteStory || !activeItem || deletingStory) return;
    setDeletingStory(true);
    setDeleteError(null);
    try {
      await onDeleteStory(activeItem);
      if (activeGroup.items.length <= 1) {
        onClose();
      } else if (frameIndex >= activeGroup.items.length - 1) {
        setFrameIndex(Math.max(0, activeGroup.items.length - 2));
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not delete story. Please try again.'
      );
    } finally {
      setDeletingStory(false);
      setConfirmingDelete(false);
    }
  };

  const handleSubmitReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    const txt = replyText.trim();
    setReplyText('');
    try {
      await onReplyToStory(activeGroup, txt);
      setSentNotice(true);
      setTimeout(() => setSentNotice(false), 2500);
    } catch (err) {
      console.warn('Failed replying to story:', err);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-viewer-title"
      data-testid="story-viewer-modal"
      className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col justify-between h-[100dvh] w-screen overflow-hidden select-none"
    >
      <header className="relative z-30 px-4 looma-safe-overlay-top pb-3 sm:px-6 bg-gradient-to-b from-black/90 via-black/60 to-transparent space-y-3 shrink-0">
        <h2 id="story-viewer-title" className="sr-only">
          Story viewer from {activeGroup.authorName}
        </h2>

        {/* Progress Bars */}
        <div className="flex items-center gap-1 max-w-3xl mx-auto w-full pt-2">
          {activeGroup.items.map((it, idx) => (
            <button
              key={it.id}
              type="button"
              onClick={() => setFrameIndex(idx)}
              aria-label={`Jump to story item ${idx + 1}`}
              className="h-1.5 flex-1 rounded-full bg-white/25 overflow-hidden cursor-pointer"
            >
              <div
                className={`h-full rounded-full transition-all ${
                  idx <= frameIndex ? 'w-full bg-white' : 'w-0 bg-white'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 max-w-3xl mx-auto w-full">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAuthorProfile(activeGroup);
            }}
            className="flex items-center gap-3 min-w-0 text-left cursor-pointer group min-h-[44px]"
          >
            <Avatar
              src={activeGroup.authorAvatar}
              name={activeGroup.authorName}
              size="md"
              shape={isBusinessStory ? 'business' : 'circle'}
            />
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-base font-semibold text-white inline-flex items-center gap-1 max-w-full min-w-0 group-hover:underline">
                <span className="truncate">{activeGroup.authorName}</span>
                {activeGroup.authorVerified && <VerifiedBadge size={14} />}
              </p>
              <p className="text-xs text-slate-300 truncate tabular-nums">
                @{activeGroup.authorHandle} ·{' '}
                {formatRelativeTime(activeItem.createdAtMs)} ·{' '}
                {frameIndex + 1}/{activeGroup.items.length}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            {/* Story Audio Mute / Unmute Toggle */}
            {activeItem.musicTrack && (
              <button
                type="button"
                onClick={() => setStoryAudioMuted((m) => !m)}
                aria-label={storyAudioMuted ? 'Unmute background music' : 'Mute background music'}
                title={storyAudioMuted ? 'Unmute music' : 'Mute music'}
                className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                {storyAudioMuted ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-cyan-400 animate-pulse" />
                )}
              </button>
            )}

            {isOwnStory && onDeleteStory && (
              confirmingDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deletingStory}
                    onClick={handleConfirmDeleteStory}
                    className="min-h-[40px] px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {deletingStory ? 'Deleting...' : 'Delete'}
                  </button>
                  <button
                    type="button"
                    disabled={deletingStory}
                    onClick={() => {
                      setConfirmingDelete(false);
                      setDeleteError(null);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="Delete story"
                  title="Delete story"
                  className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white/90 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close story viewer"
              className="w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {groups.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1 pb-1">
            {groups.map((grp, gIdx) => {
              const isActiveGrp = grp.authorId === activeAuthorId;
              const grpIsBiz = grp.authorType === 'business' || Boolean(grp.businessProfileId);
              const grpShortName = grp.authorName.split(' ')[0] || grp.authorName;
              return (
                <button
                  key={grp.authorId}
                  type="button"
                  onClick={() => onSelectAuthor(grp.authorId)}
                  aria-label={`View ${grp.authorName}'s stories`}
                  className={`min-h-[34px] px-2.5 rounded-full inline-flex items-center gap-2 shrink-0 cursor-pointer transition-all ${
                    isActiveGrp
                      ? 'bg-white text-slate-950 font-bold shadow-lg scale-105'
                      : 'bg-black/40 hover:bg-black/60 text-white font-medium border border-white/15'
                  }`}
                >
                  <Avatar
                    src={grp.authorAvatar}
                    name={grp.authorName}
                    size="sm"
                    shape={grpIsBiz ? 'business' : 'circle'}
                  />
                  <span className="text-xs inline-flex items-center gap-1 max-w-[128px] min-w-0">
                    <span className="truncate">{grpShortName}</span>
                    {grp.authorVerified && <VerifiedBadge size={11} />}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {deleteError && (
          <p
            role="alert"
            className="max-w-3xl mx-auto text-xs text-red-200 bg-red-950/80 border border-red-800 rounded-xl px-3 py-2"
          >
            {deleteError}
          </p>
        )}
      </header>

      {/* Edge-to-Edge Full-Screen Visual Frame */}
      <div className="relative flex-1 min-h-0 bg-slate-950 flex items-center justify-center overflow-hidden">
        {!imgFailed && activeItem.imageUrl ? (
          <>
            <div
              className="absolute inset-0 bg-cover bg-center filter blur-3xl opacity-45 scale-110 pointer-events-none"
              style={{ backgroundImage: `url(${activeItem.imageUrl})` }}
            />
            <img
              src={activeItem.imageUrl}
              alt={`${activeGroup.authorName}'s story`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="relative z-10 w-full h-full object-contain px-0 sm:px-14"
            />
          </>
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950 flex items-center justify-center p-8 sm:p-14 text-center">
            <p className="font-display text-2xl sm:text-4xl font-bold text-white text-balance max-w-2xl leading-snug">
              {activeItem.caption || activeGroup.authorName}
            </p>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/90 via-black/50 to-transparent pointer-events-none z-20" />

        {/* Facebook-style Interactive Music Sticker Overlay */}
        {activeItem.musicTrack && (
          <div className="absolute top-20 sm:top-24 left-0 right-0 z-30 flex justify-center px-4">
            <StoryMusicSticker
              track={activeItem.musicTrack}
              isPlaying={!storyAudioMuted}
              onTap={() => {
                setStoryAudioMuted((m) => !m);
              }}
            />
          </div>
        )}

        {/* Mobile Tap Navigation Zones */}
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous story"
          className="md:hidden absolute inset-y-4 left-0 w-1/4 z-20 cursor-pointer bg-transparent"
        />
        <button
          type="button"
          onClick={handleNext}
          aria-label="Next story"
          className="md:hidden absolute inset-y-4 right-0 w-1/4 z-20 cursor-pointer bg-transparent"
        />

        {/* Desktop & Visible Prev / Next Overlay Controls */}
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous story"
          className="hidden md:flex absolute left-5 top-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-full bg-black/55 hover:bg-black/85 border border-white/15 text-white items-center justify-center cursor-pointer transition-colors shadow-xl"
        >
          <ChevronLeft className="w-6 h-6" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handleNext}
          aria-label="Next story"
          className="hidden md:flex absolute right-5 top-1/2 -translate-y-1/2 z-30 w-12 h-12 rounded-full bg-black/55 hover:bg-black/85 border border-white/15 text-white items-center justify-center cursor-pointer transition-colors shadow-xl"
        >
          <ChevronRight className="w-6 h-6" aria-hidden="true" />
        </button>

        {activeItem.caption && activeItem.imageUrl && !imgFailed && (
          <div className="absolute bottom-[calc(1.25rem+var(--looma-safe-bottom,0px))] sm:bottom-6 left-4 right-4 sm:left-16 sm:right-16 z-30 text-center pointer-events-none">
            <p className="inline-block px-4 py-2.5 rounded-2xl bg-black/55 backdrop-blur-md border border-white/10 text-sm sm:text-base font-medium text-white leading-relaxed shadow-lg max-w-2xl">
              {activeItem.caption}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Reply Bar */}
      {!isOwnStory && (
        <footer className="relative z-40 px-4 pt-3.5 looma-safe-footer-bar sm:px-6 bg-black/90 border-t border-white/10 shrink-0">
          <form
            onSubmit={handleSubmitReply}
            className="max-w-2xl mx-auto flex items-center gap-3"
          >
            <div className="relative flex-1 min-w-0">
              <label htmlFor="story-reply-input" className="sr-only">
                Reply to story
              </label>
              <input
                id="story-reply-input"
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to ${activeGroup.authorName}...`}
                maxLength={200}
                className="w-full min-h-[44px] pl-4 pr-12 rounded-full bg-white/10 text-sm sm:text-base text-white placeholder:text-slate-400 border border-white/15 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors"
              />
              {sentNotice && (
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full bg-emerald-600 text-[11px] font-bold text-white shadow-md animate-in fade-in">
                  Sent!
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!replyText.trim()}
              aria-label="Send reply"
              className="min-h-[44px] min-w-[44px] rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-lg"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </footer>
      )}
    </div>
  );
}
