import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Mic } from 'lucide-react';
import type { BusinessProfile, PlatformMode } from '../types/business';
import type {
  ChatThread,
  PodcastRoom,
  Post,
  PostCategory,
  PostComment,
  StoryGroup,
  UserProfile,
  VideoAutoplayPreference,
} from '../types/social';
import {
  filterAndSortFeed,
  filterMediaPosts,
  mergeCategoryNames,
  normalizeHashtag,
  POST_CATEGORIES,
} from '../utils/socialLogic';
import { planVideoPreloadTargets } from '../utils/performanceLogic';
import { syncVideoPreloadHints } from '../utils/routePrefetch';
import { shouldAutoplayVideo } from '../utils/settingsLogic';
import {
  setActivePostDisplayBlocked,
  stopAllActivePostAudio,
} from '../utils/activePostAudio';
import {
  computeRequiredFeedAdSlots,
  DEFAULT_FEED_AD_CADENCE,
  interleaveAdsIntoFeed,
  type ServedAd,
} from '../utils/adFeedLogic';
import {
  ensureFeedAdsForSlotCount,
  getCachedFeedAds,
  getSessionReelAds,
  loadHiddenAdIds,
  persistHiddenAdId,
} from '../services/ads';
import { Avatar } from './Avatar';
import { LivePodcastStrip } from './LivePodcastStrip';
import { MediaViewerModal } from './MediaViewerModal';
import type { PodcastLauncherMode } from './PodcastLauncherModal';
import { PostCard } from './PostCard';
import { FeedPostSkeleton } from './SkeletonScreens';
import type { ReportCategory } from '../../admin/adminLogic';
import { SponsoredFeedCard, type AdReportReason } from './SponsoredFeedCard';
import { StoriesStrip } from './StoriesStrip';

interface FeedViewProps {
  profile: UserProfile;
  platformMode?: PlatformMode;
  activeBusinessProfile?: BusinessProfile | null;
  posts: Post[];
  canManageBusinessIds?: string[];
  storyGroups: StoryGroup[];
  commentsByPost: Record<string, PostComment[]>;
  likedPostIds: string[];
  bookmarkedPostIds: string[];
  followedUserIds?: string[];
  shareThreads?: ChatThread[];
  categories?: string[];
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  onOpenComposer: (options?: {
    mode?: 'text' | 'voice';
    panel?: 'gallery';
  }) => void;
  onOpenStory: (group: StoryGroup) => void;
  onOpenAddStory: () => void;
  onToggleLike: (post: Post) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (post: Post, text: string) => Promise<void>;
  onOpenComments?: (post: Post, options?: { focusComments?: boolean }) => void;
  onUpdatePost?: (
    post: Post,
    updates: { caption: string; category: PostCategory }
  ) => Promise<void>;
  onDeletePost?: (post: Post) => Promise<void>;
  onDeleteComment?: (post: Post, commentId: string) => Promise<void>;
  onShareToStory?: (post: Post) => Promise<unknown> | void;
  onShareToChat?: (thread: ChatThread, post: Post) => Promise<void>;
  onReportPost?: (post: Post, category: ReportCategory, reason: string) => Promise<void>;
  onReportAd?: (ad: ServedAd, reason: AdReportReason, details: string) => Promise<void> | void;
  storiesEnabled?: boolean;
  dataSaver?: boolean;
  videoAutoplay?: VideoAutoplayPreference;
  onAuthorClick: (post: Post) => void;
  onMentionClick?: (handle: string) => void;
  onSelectHashtag?: (tag: string) => void;
  livePodcastRooms?: PodcastRoom[];
  activePodcastRoomId?: string | null;
  myHostedLiveRoom?: PodcastRoom | null;
  onJoinPodcastRoom?: (room: PodcastRoom) => void;
  onRejoinHostedPodcastRoom?: (room: PodcastRoom) => void;
  onEndHostedPodcastRoom?: (room: PodcastRoom) => void;
  onOpenPodcastLauncher?: (mode?: PodcastLauncherMode) => void;
}

const PAGE_SIZE = 4;

export function FeedView({
  profile,
  platformMode = 'normal',
  activeBusinessProfile = null,
  posts,
  canManageBusinessIds = [],
  storyGroups,
  commentsByPost,
  likedPostIds,
  bookmarkedPostIds,
  followedUserIds = [],
  shareThreads = [],
  categories = [],
  searchQuery: externalSearchQuery,
  onSearchQueryChange,
  onOpenComposer,
  onOpenStory,
  onOpenAddStory,
  onToggleLike,
  onToggleBookmark,
  onAddComment,
  onOpenComments,
  onUpdatePost,
  onDeletePost,
  onDeleteComment,
  onShareToStory,
  onShareToChat,
  onReportPost,
  onReportAd,
  storiesEnabled = true,
  dataSaver = false,
  videoAutoplay = 'wifi',
  onAuthorClick,
  onMentionClick,
  onSelectHashtag,
  livePodcastRooms = [],
  activePodcastRoomId = null,
  myHostedLiveRoom = null,
  onJoinPodcastRoom,
  onRejoinHostedPodcastRoom,
  onEndHostedPodcastRoom,
  onOpenPodcastLauncher,
}: FeedViewProps) {
  const [internalQuery, setInternalQuery] = useState('');
  const searchQuery = externalSearchQuery !== undefined ? externalSearchQuery : internalQuery;
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const setSearchQuery = (q: string) => {
    if (onSearchQueryChange) onSearchQueryChange(q);
    else setInternalQuery(q);
  };
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [activeFeedIndex, setActiveFeedIndex] = useState(0);
  const [activeMediaPostId, setActiveMediaPostId] = useState<string | null>(null);
  const [feedAds, setFeedAds] = useState<ServedAd[]>(() => getCachedFeedAds());
  const [reelAds, setReelAds] = useState<ServedAd[]>([]);
  const [hiddenAdIds, setHiddenAdIds] = useState<Set<string>>(() => loadHiddenAdIds());
  const fetchedAdSlotTargetRef = useRef(0);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const snapStreamRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef(false);
  const loadMoreTimerRef = useRef<number | null>(null);

  const { items, filteredTotal, hasMore } = useMemo(
    () =>
      filterAndSortFeed({
        posts,
        pageSize: PAGE_SIZE,
        visibleCount,
        filter: 'All',
        sortOrder: 'latest',
        searchQuery: deferredSearchQuery,
        followedUserIds,
        currentUserId: profile.uid,
      }),
    [
      posts,
      visibleCount,
      deferredSearchQuery,
      followedUserIds,
      profile.uid,
    ]
  );

  const mediaEntries = useMemo(() => filterMediaPosts(posts), [posts]);

  const videoPreloadPlan = useMemo(() => {
    if (dataSaver) {
      return { tierByPostId: {} as Record<string, 'none' | 'metadata' | 'auto'>, preloadUrls: [] as string[] };
    }
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; type?: string } })
            .connection || null
        : null;
    return planVideoPreloadTargets(items, activeFeedIndex, {
      lookahead: 2,
      connection: conn,
    });
  }, [items, activeFeedIndex, dataSaver]);

  const requiredFeedAdSlots = computeRequiredFeedAdSlots(
    items.length,
    DEFAULT_FEED_AD_CADENCE
  );

  // Fetch ads once per newly unlocked page of posts (not on unrelated post-count changes)
  useEffect(() => {
    if (requiredFeedAdSlots <= fetchedAdSlotTargetRef.current) return;
    fetchedAdSlotTargetRef.current = requiredFeedAdSlots;
    let cancelled = false;
    void ensureFeedAdsForSlotCount(requiredFeedAdSlots, 'general').then((ads) => {
      if (!cancelled) {
        setFeedAds(ads);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [requiredFeedAdSlots]);

  // Fetch session Reel/Media ads once when MediaViewerModal opens & block background feed music swap
  useEffect(() => {
    const blocked = Boolean(activeMediaPostId);
    setActivePostDisplayBlocked('feed-media-viewer', blocked);
    return () => {
      setActivePostDisplayBlocked('feed-media-viewer', false);
    };
  }, [activeMediaPostId]);

  useEffect(() => {
    if (!activeMediaPostId || reelAds.length > 0) return;
    let cancelled = false;
    void getSessionReelAds().then((ads) => {
      if (!cancelled && ads.length > 0) {
        setReelAds(ads);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeMediaPostId, reelAds.length]);

  const timelineEntries = useMemo(
    () =>
      interleaveAdsIntoFeed(
        items,
        feedAds,
        DEFAULT_FEED_AD_CADENCE,
        hiddenAdIds
      ),
    [items, feedAds, hiddenAdIds]
  );

  const handleHideAd = (ad: ServedAd) => {
    const nextHidden = persistHiddenAdId(ad.campaignId);
    setHiddenAdIds(new Set(nextHidden));
    setFeedAds((prev) => prev.filter((item) => item.campaignId !== ad.campaignId));
    setReelAds((prev) => prev.filter((item) => item.campaignId !== ad.campaignId));
  };

  const handleReportAd = async (
    ad: ServedAd,
    reason: AdReportReason,
    details: string
  ) => {
    await onReportAd?.(ad, reason, details);
  };

  useEffect(() => {
    syncVideoPreloadHints(videoPreloadPlan.preloadUrls);
    return () => {
      syncVideoPreloadHints([]);
    };
  }, [videoPreloadPlan.preloadUrls]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setActiveFeedIndex(0);
    loadingMoreRef.current = false;
    setLoadingMore(false);
    if (loadMoreTimerRef.current !== null) {
      window.clearTimeout(loadMoreTimerRef.current);
      loadMoreTimerRef.current = null;
    }
  }, [deferredSearchQuery]);

  useEffect(() => {
    return () => {
      if (loadMoreTimerRef.current !== null) {
        window.clearTimeout(loadMoreTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hasMore) return;

    const triggerLoadMore = () => {
      if (loadingMoreRef.current) return;
      loadingMoreRef.current = true;
      setLoadingMore(true);
      if (loadMoreTimerRef.current !== null) {
        window.clearTimeout(loadMoreTimerRef.current);
      }
      loadMoreTimerRef.current = window.setTimeout(() => {
        setVisibleCount((prev) => Math.min(filteredTotal, prev + PAGE_SIZE));
        loadingMoreRef.current = false;
        setLoadingMore(false);
        loadMoreTimerRef.current = null;
      }, 100);
    };

    const checkSentinelPosition = () => {
      const node = sentinelRef.current;
      if (!node || loadingMoreRef.current) return;
      const rect = node.getBoundingClientRect();
      const viewportHeight =
        window.innerHeight || document.documentElement.clientHeight || 800;
      if (rect.top <= viewportHeight + 360) {
        triggerLoadMore();
      }
    };

    checkSentinelPosition();

    const node = sentinelRef.current;
    let observer: IntersectionObserver | null = null;
    if (node && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            triggerLoadMore();
          }
        },
        { root: null, rootMargin: '360px 0px', threshold: 0 }
      );
      observer.observe(node);
    }

    window.addEventListener('scroll', checkSentinelPosition, { passive: true });
    window.addEventListener('resize', checkSentinelPosition, { passive: true });

    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('scroll', checkSentinelPosition);
      window.removeEventListener('resize', checkSentinelPosition);
    };
  }, [hasMore, items.length, filteredTotal]);

  // Track active post index in viewport for smart lookahead video preloading
  useEffect(() => {
    const container = snapStreamRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;
    const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-feed-index]'));
    if (cards.length === 0) return;

    const cardObserver = new IntersectionObserver(
      (entries) => {
        let bestIdx: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idx = Number((entry.target as HTMLElement).dataset.feedIndex);
            if (Number.isFinite(idx)) {
              bestRatio = entry.intersectionRatio;
              bestIdx = idx;
            }
          }
        }
        if (bestIdx !== null) {
          setActiveFeedIndex(bestIdx);
        }
      },
      { root: null, threshold: [0.35, 0.65] }
    );

    for (const card of cards) {
      cardObserver.observe(card);
    }
    return () => cardObserver.disconnect();
  }, [items.length]);

  const allowAutoplay = useMemo(() => {
    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { connection?: { type?: string; effectiveType?: string; saveData?: boolean } })
            .connection
        : undefined;
    return shouldAutoplayVideo({
      dataSaver,
      videoAutoplay,
      connectionType: conn?.type || null,
      effectiveType: conn?.effectiveType || null,
      systemSaveData: Boolean(conn?.saveData),
    });
  }, [dataSaver, videoAutoplay]);

  useEffect(() => {
    const container = snapStreamRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;
    const videos = Array.from(
      container.querySelectorAll<HTMLVideoElement>('video:not([data-sponsored-video="true"])')
    );
    if (videos.length === 0) return;

    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { connection?: { type?: string; effectiveType?: string; saveData?: boolean } })
            .connection
        : undefined;
    const allowAutoplay = shouldAutoplayVideo({
      dataSaver,
      videoAutoplay,
      connectionType: conn?.type || null,
      effectiveType: conn?.effectiveType || null,
      systemSaveData: Boolean(conn?.saveData),
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const video = entry.target as HTMLVideoElement;
          if (allowAutoplay && entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            video.muted = true;
            void video.play().catch(() => {});
          } else if (!video.paused) {
            video.pause();
          }
        }
      },
      { root: null, threshold: [0.25, 0.65] }
    );

    for (const v of videos) {
      observer.observe(v);
    }
    return () => observer.disconnect();
  }, [items, allowAutoplay]);

  const categoryList = useMemo(
    () => mergeCategoryNames(categories, []),
    [categories]
  );

  const hasActiveSearch = Boolean(searchQuery.trim());

  const activeHashtag = searchQuery.trim().startsWith('#')
    ? normalizeHashtag(searchQuery)
    : '';

  const applyHashtagFilter = (tag: string) => {
    const clean = normalizeHashtag(tag);
    setSearchQuery(clean ? `#${clean}` : '');
    onSelectHashtag?.(clean || tag);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const activeComposerAvatar =
    platformMode === 'business' && activeBusinessProfile
      ? activeBusinessProfile.logoUrl
      : profile.avatarUrl;
  const activeComposerName =
    platformMode === 'business' && activeBusinessProfile
      ? activeBusinessProfile.displayName
      : profile.displayName;

  return (
    <section aria-label="Community Post Feed" className="space-y-0 md:space-y-4">
      {/* Homefeed Stories Rail (Personal & Business identities) */}
      {storiesEnabled && (
        <StoriesStrip
          profile={profile}
          activeBusinessProfile={
            platformMode === 'business' ? activeBusinessProfile : null
          }
          storyGroups={storyGroups}
          onOpenStory={onOpenStory}
          onOpenAddStory={onOpenAddStory}
        />
      )}

      {/* Active Live Audio Rooms (hidden when no rooms are live) */}
      {onJoinPodcastRoom && onOpenPodcastLauncher && (
        <LivePodcastStrip
          rooms={livePodcastRooms}
          viewerUid={profile.uid}
          activeRoomId={activePodcastRoomId}
          myHostedLiveRoom={myHostedLiveRoom}
          onJoinRoom={onJoinPodcastRoom}
          onRejoinHostedRoom={onRejoinHostedPodcastRoom}
          onOpenStartRoom={() => onOpenPodcastLauncher('create')}
          onOpenJoinPrivate={() => onOpenPodcastLauncher('join-private')}
        />
      )}

      {/* Quick Post Prompt */}
      <div className="bg-white dark:bg-slate-950 md:dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800/80 md:rounded-2xl md:border px-4 py-3 flex items-center gap-2 sm:gap-3">
        <Avatar
          src={activeComposerAvatar}
          name={activeComposerName}
          size="md"
          shape={
            platformMode === 'business' && activeBusinessProfile
              ? 'business'
              : 'circle'
          }
        />
        <button
          type="button"
          onClick={() => onOpenComposer({ mode: 'text' })}
          data-testid="feed-composer-prompt-btn"
          className="flex-1 min-w-0 min-h-[44px] px-4 rounded-full bg-slate-100/80 dark:bg-slate-900 md:bg-slate-50 md:dark:bg-slate-950 md:border md:border-slate-200 md:dark:border-slate-800 text-left text-sm text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer truncate"
        >
          {platformMode === 'business' && activeBusinessProfile
            ? `Share an update as ${activeBusinessProfile.displayName}...`
            : `What's on your mind, ${profile.displayName.split(' ')[0]}?`}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onOpenComposer({ panel: 'gallery' })}
            data-testid="feed-composer-gallery-btn"
            aria-label="Open gallery picker"
            className="min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ImagePlus className="w-5 h-5" aria-hidden="true" />
          </button>
          {onOpenPodcastLauncher && (
            <button
              type="button"
              onClick={() => onOpenPodcastLauncher('create')}
              data-testid="feed-start-podcast-btn"
              aria-label="Start or join live audio room"
              title="Live audio room"
              className={`min-h-[44px] min-w-[44px] shrink-0 flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                activePodcastRoomId
                  ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Mic className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {activeHashtag && (
        <div
          data-testid="active-hashtag-filter"
          className="border-b border-blue-200/80 dark:border-blue-900/60 md:border md:rounded-xl bg-blue-50/80 dark:bg-blue-950/30 px-4 md:px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-blue-700 dark:text-blue-300 truncate">
              #{activeHashtag}
            </span>
            <span className="text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
              {filteredTotal} {filteredTotal === 1 ? 'post' : 'posts'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="text-blue-700 dark:text-blue-300 font-semibold hover:underline cursor-pointer shrink-0"
          >
            Clear filter
          </button>
        </div>
      )}

      {/* Feed Stream */}
      {items.length === 0 ? (
        <div className="px-6 py-14 md:rounded-2xl md:bg-white md:dark:bg-slate-900 md:border md:border-slate-200 md:dark:border-slate-800 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {posts.length === 0 ? 'No posts yet' : 'No matching posts'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
            {posts.length === 0
              ? 'Be the first to share a note, photo, video, or link with the community.'
              : 'Try clearing your search to see all posts.'}
          </p>
          {posts.length === 0 ? (
            <button
              type="button"
              onClick={() => onOpenComposer({ mode: 'text' })}
              className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 text-white text-sm font-semibold cursor-pointer"
            >
              Create first post
            </button>
          ) : hasActiveSearch ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold cursor-pointer"
            >
              Show all posts
            </button>
          ) : null}
        </div>
      ) : (
        <div
          ref={snapStreamRef}
          data-testid="snap-feed-container"
          className="divide-y divide-slate-200/80 dark:divide-slate-800/80 md:divide-y-0 md:space-y-5"
        >
          {timelineEntries.map((entry) =>
            entry.kind === 'ad' ? (
              <div key={`ad-${entry.ad.requestId}-${entry.slotIndex}`}>
                <SponsoredFeedCard
                  ad={entry.ad}
                  onHideAd={handleHideAd}
                  onReportAd={handleReportAd}
                />
              </div>
            ) : (
              <div key={entry.post.id} data-feed-index={entry.postIndex}>
                <PostCard
                  post={entry.post}
                  isPriorityImage={entry.postIndex === 0}
                  videoPreloadTier={
                    dataSaver
                      ? 'none'
                      : videoPreloadPlan.tierByPostId[entry.post.id] || 'metadata'
                  }
                  autoplayEnabled={allowAutoplay}
                  textMusicAutoplayEnabled={!dataSaver && videoAutoplay !== 'never'}
                  currentUserId={profile.uid}
                  canManageBusinessIds={canManageBusinessIds}
                  canManagePost={
                    entry.post.authorId === profile.uid ||
                    (entry.post.authorType === 'business' &&
                      Boolean(entry.post.businessProfileId) &&
                      canManageBusinessIds.includes(entry.post.businessProfileId!))
                  }
                  categories={categoryList}
                  isLiked={likedPostIds.includes(entry.post.id)}
                  isBookmarked={bookmarkedPostIds.includes(entry.post.id)}
                  comments={commentsByPost[entry.post.id] || []}
                  shareThreads={shareThreads}
                  onToggleLike={onToggleLike}
                  onToggleBookmark={onToggleBookmark}
                  onAddComment={onAddComment}
                  onOpenComments={onOpenComments}
                  onUpdatePost={onUpdatePost}
                  onDeletePost={onDeletePost}
                  onDeleteComment={onDeleteComment}
                  onShareToStory={storiesEnabled ? onShareToStory : undefined}
                  onShareToChat={onShareToChat}
                  onReportPost={onReportPost}
                  onAuthorClick={onAuthorClick}
                  onSelectHashtag={applyHashtagFilter}
                  onMentionClick={onMentionClick}
                  onOpenMedia={(clickedPost) => {
                    stopAllActivePostAudio();
                    setActiveMediaPostId(clickedPost.id);
                  }}
                />
              </div>
            )
          )}

          {loadingMore && <FeedPostSkeleton />}

          {/* Infinite Scroll Sentinel */}
          {hasMore && (
            <div
              ref={sentinelRef}
              data-testid="feed-infinite-sentinel"
              className="py-5 px-4 text-center"
            >
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                className="min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer tabular-nums"
              >
                {loadingMore
                  ? 'Loading more posts...'
                  : `Load more (${items.length} of ${filteredTotal})`}
              </button>
            </div>
          )}
        </div>
      )}

      <MediaViewerModal
        open={Boolean(activeMediaPostId)}
        entries={mediaEntries}
        activePostId={activeMediaPostId}
        currentUserId={profile.uid}
        canManageBusinessIds={canManageBusinessIds}
        likedPostIds={likedPostIds}
        bookmarkedPostIds={bookmarkedPostIds}
        reelAds={reelAds}
        hiddenAdIds={hiddenAdIds}
        onHideAd={handleHideAd}
        onClose={() => setActiveMediaPostId(null)}
        onSelectPostId={(postId) => setActiveMediaPostId(postId)}
        onToggleLike={onToggleLike}
        onToggleBookmark={onToggleBookmark}
        onShareToStory={storiesEnabled ? onShareToStory : undefined}
        onAuthorClick={onAuthorClick}
        onSelectHashtag={applyHashtagFilter}
        onMentionClick={onMentionClick}
      />
    </section>
  );
}
