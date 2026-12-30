import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Building2,
  Check,
  ExternalLink,
  Flag,
  Globe,
  Lock,
  MoreVertical,
  Phone,
  Store,
  Video,
  X,
} from 'lucide-react';
import type { BusinessProfile } from '../types/business';
import type {
  ChatThread,
  ConnectionsTab,
  Post,
  PostCategory,
  PostComment,
  UserProfile,
} from '../types/social';
import { setActivePostDisplayBlocked } from '../utils/activePostAudio';
import {
  filterMediaPosts,
  isSafeExternalHttpUrl,
} from '../utils/socialLogic';
import {
  formatCountWithNoun,
  isMeaningfulLocation,
} from '../utils/screensRefactorLogic';
import { Avatar } from './Avatar';
import { MediaGalleryGrid } from './MediaGalleryGrid';
import { MediaViewerModal } from './MediaViewerModal';
import { PostCard } from './PostCard';
import {
  ProfileHeaderSection,
  type ProfileSubTab,
} from './ProfileHeaderSection';
import { VerifiedBadge } from './VerifiedBadge';
import { REPORT_CATEGORY_OPTIONS, type ReportCategory } from '../../admin/adminLogic';

interface PublicProfileViewProps {
  creator: UserProfile;
  currentUserId?: string;
  canManageBusinessIds?: string[];
  loading?: boolean;
  fullScreen?: boolean;
  ownerBusinesses?: BusinessProfile[];
  loadingBusinesses?: boolean;
  onOpenBusinessProfile?: (slug: string) => void;
  onOpenBusinessShop?: (slug: string) => void;
  isFollowing: boolean;
  followersCount?: number;
  followingCount?: number;
  friendsCount?: number;
  posts: Post[];
  likedPostIds: string[];
  bookmarkedPostIds: string[];
  commentsByPost: Record<string, PostComment[]>;
  shareThreads?: ChatThread[];
  categories?: string[];
  backLabel?: string;
  onOpenSettings?: () => void;
  onToggleFollow: (uid: string) => void;
  onMessage: (creator: UserProfile) => void;
  onStartCallWithUser?: (creator: UserProfile, isAudioOnly: boolean) => void;
  onOpenConnections: (tab: ConnectionsTab) => void;
  onBack: () => void;
  onToggleLike: (post: Post) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (post: Post, text: string) => Promise<void>;
  onUpdatePost?: (
    post: Post,
    updates: { caption: string; category: PostCategory }
  ) => Promise<void>;
  onDeletePost?: (post: Post) => Promise<void>;
  onDeleteComment?: (post: Post, commentId: string) => Promise<void>;
  onShareToStory?: (post: Post) => Promise<unknown> | void;
  onShareToChat?: (thread: ChatThread, post: Post) => Promise<void>;
  callsEnabled?: boolean;
  storiesEnabled?: boolean;
  onReportPost?: (
    post: Post,
    category: ReportCategory,
    reason: string
  ) => Promise<void>;
  onReportUser?: (
    creator: UserProfile,
    category: ReportCategory,
    reason: string
  ) => Promise<void>;
  onSelectHashtag?: (tag: string) => void;
  onMentionClick?: (handle: string) => void;
  onOpenComments?: (post: Post) => void;
  canViewContent?: boolean;
  canMessage?: boolean;
}

export function PublicProfileView({
  creator,
  currentUserId = '',
  canManageBusinessIds = [],
  loading = false,
  fullScreen = false,
  ownerBusinesses = [],
  loadingBusinesses = false,
  onOpenBusinessProfile,
  onOpenBusinessShop,
  isFollowing,
  followersCount,
  followingCount,
  friendsCount,
  posts,
  likedPostIds,
  bookmarkedPostIds,
  commentsByPost,
  shareThreads = [],
  categories,
  backLabel = 'Back',
  onOpenSettings,
  onToggleFollow,
  onMessage,
  onStartCallWithUser,
  onOpenConnections,
  onBack,
  onToggleLike,
  onToggleBookmark,
  onAddComment,
  onUpdatePost,
  onDeletePost,
  onDeleteComment,
  onShareToStory,
  onShareToChat,
  callsEnabled = true,
  storiesEnabled = true,
  onReportPost,
  onReportUser,
  onSelectHashtag,
  onMentionClick,
  onOpenComments,
  canViewContent = true,
  canMessage = true,
}: PublicProfileViewProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>('posts');
  const [activeMediaPostId, setActiveMediaPostId] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [reportUserOpen, setReportUserOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<ReportCategory>('harassment');
  const [reportReason, setReportReason] = useState('');
  const [reportingUser, setReportingUser] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const isSelf = Boolean(currentUserId) && creator.uid === currentUserId;
  const effectiveTab: ProfileSubTab =
    !isSelf && subTab === 'saved' ? 'posts' : subTab;

  const creatorPosts = useMemo(
    () => posts.filter((p) => p.authorId === creator.uid),
    [posts, creator.uid]
  );
  const creatorMediaEntries = useMemo(
    () => filterMediaPosts(creatorPosts),
    [creatorPosts]
  );
  const savedPosts = useMemo(
    () => (isSelf ? posts.filter((p) => bookmarkedPostIds.includes(p.id)) : []),
    [isSelf, posts, bookmarkedPostIds]
  );
  const savedMediaEntries = useMemo(
    () => filterMediaPosts(savedPosts),
    [savedPosts]
  );
  const activeGalleryEntries =
    effectiveTab === 'saved' ? savedMediaEntries : creatorMediaEntries;
  const displayedPosts = effectiveTab === 'saved' ? savedPosts : creatorPosts;

  const displayedFollowers =
    typeof followersCount === 'number'
      ? followersCount
      : creator.followersCount + (isFollowing ? 1 : 0);
  const displayedFollowing =
    typeof followingCount === 'number' ? followingCount : creator.followingCount;

  const canCallCreator = Boolean(onStartCallWithUser && callsEnabled && canMessage);
  const hasOverflowActions =
    !isSelf && Boolean(canCallCreator || onReportUser);

  useEffect(() => {
    setSubTab('posts');
    setMoreMenuOpen(false);
  }, [creator.uid]);

  useEffect(() => {
    setActivePostDisplayBlocked(
      'public-profile-media-viewer',
      Boolean(activeMediaPostId || reportUserOpen)
    );
    return () => {
      setActivePostDisplayBlocked('public-profile-media-viewer', false);
    };
  }, [activeMediaPostId, reportUserOpen]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-public-profile-menu-root="true"]')) return;
      setMoreMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen]);

  const headerRightExtraSlot = hasOverflowActions ? (
    <div className="relative" data-public-profile-menu-root="true">
      <button
        type="button"
        onClick={() => setMoreMenuOpen((prev) => !prev)}
        aria-label={`More options for ${creator.displayName}`}
        aria-expanded={moreMenuOpen}
        data-testid="public-profile-more-button"
        className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
      >
        <MoreVertical className="w-5 h-5" aria-hidden="true" />
      </button>

      {moreMenuOpen && (
        <div
          role="menu"
          data-testid="public-profile-more-menu"
          className="absolute right-0 top-11 z-40 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1"
        >
          {canCallCreator && onStartCallWithUser && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onStartCallWithUser(creator, true);
                }}
                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Audio call</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMoreMenuOpen(false);
                  onStartCallWithUser(creator, false);
                }}
                className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Video className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>Video call</span>
              </button>
            </>
          )}
          {onReportUser && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMoreMenuOpen(false);
                setReportError(null);
                setReportSuccess(false);
                setReportUserOpen(true);
              }}
              className="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
            >
              <Flag className="w-4 h-4" aria-hidden="true" />
              <span>Report user</span>
            </button>
          )}
        </div>
      )}
    </div>
  ) : undefined;

  const businessSubMetaSlot =
    creator.accountType === 'business' ? (
      <p
        data-testid="public-profile-unified-business-meta"
        className="mt-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1"
      >
        <span className="inline-flex items-center gap-1 font-semibold">
          <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Business</span>
        </span>
        {creator.businessCategory && (
          <>
            <span aria-hidden="true">·</span>
            <span className="text-slate-600 dark:text-slate-300">
              {creator.businessCategory}
            </span>
          </>
        )}
        {isSafeExternalHttpUrl(creator.businessWebsiteUrl) && (
          <>
            <span aria-hidden="true">·</span>
            <a
              href={creator.businessWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Website</span>
              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </a>
          </>
        )}
      </p>
    ) : undefined;

  return (
    <section
      aria-label={`${creator.displayName} public profile`}
      data-testid={fullScreen ? 'public-profile-fullscreen' : 'public-profile-screen'}
      className={
        fullScreen
          ? 'w-full max-w-2xl mx-auto min-h-full md:min-h-[calc(100vh-2.5rem)] bg-white dark:bg-slate-950 md:border-x md:border-slate-200/80 md:dark:border-slate-800/80'
          : 'w-full min-h-full md:min-h-[calc(100vh-2.5rem)] bg-white dark:bg-slate-950 md:border-x md:border-slate-200/80 md:dark:border-slate-800/80'
      }
    >
      <ProfileHeaderSection
        profile={creator}
        isOwner={isSelf}
        loadingBio={loading}
        isFollowing={isFollowing}
        postsCount={creatorPosts.length}
        followersCount={displayedFollowers}
        followingCount={displayedFollowing}
        mutualCount={friendsCount}
        activeTab={effectiveTab}
        onSelectTab={setSubTab}
        onOpenConnections={onOpenConnections}
        onEditProfile={isSelf ? onOpenSettings : undefined}
        onOpenSettings={isSelf ? onOpenSettings : undefined}
        onBack={onBack}
        backAriaLabel={backLabel}
        onToggleFollow={!isSelf ? () => onToggleFollow(creator.uid) : undefined}
        onMessage={!isSelf ? () => onMessage(creator) : undefined}
        onSelectHashtag={onSelectHashtag}
        onMentionClick={onMentionClick}
        headerRightExtraSlot={headerRightExtraSlot}
        subMetaSlot={businessSubMetaSlot}
        disableConnections={!isSelf && !canViewContent}
        hideTabs={!isSelf && !canViewContent}
        messageDisabledReason={
          !isSelf && !canMessage
            ? `Only people @${creator.handle} follows can message them.`
            : null
        }
      />

      {/* Linked Business Storefronts (flat divider section when present) */}
      {(loadingBusinesses || ownerBusinesses.length > 0) && (
        <div
          data-testid="public-profile-business-info"
          className="px-4 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Businesses
              </h2>
            </div>
            {!loadingBusinesses && ownerBusinesses.length > 0 && (
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {ownerBusinesses.length}{' '}
                {ownerBusinesses.length === 1 ? 'store' : 'stores'}
              </span>
            )}
          </div>

          {loadingBusinesses && ownerBusinesses.length === 0 ? (
            <div className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {ownerBusinesses.map((biz) => {
                const bizLocation = isMeaningfulLocation(biz.location)
                  ? (biz.location || '').trim()
                  : '';
                return (
                  <div
                    key={biz.id}
                    data-testid={`public-business-card-${biz.id}`}
                    className="py-3 first:pt-0 last:pb-0 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={biz.logoUrl}
                          name={biz.displayName}
                          size="md"
                          shape="business"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 max-w-full">
                            <span className="truncate">{biz.displayName}</span>
                            {biz.verified && <VerifiedBadge size={14} />}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {biz.category} · {formatCountWithNoun(biz.followersCount, 'follower')}
                            {bizLocation ? ` · ${bizLocation}` : ''}
                          </p>
                        </div>
                      </div>

                      {(onOpenBusinessProfile || onOpenBusinessShop) && (
                        <div className="flex items-center gap-2 shrink-0">
                          {onOpenBusinessShop && (
                            <button
                              type="button"
                              onClick={() => onOpenBusinessShop(biz.slug)}
                              className="min-h-[36px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <Store className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Shop</span>
                            </button>
                          )}
                          {onOpenBusinessProfile && (
                            <button
                              type="button"
                              onClick={() => onOpenBusinessProfile(biz.slug)}
                              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            >
                              <span>View page</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {biz.bio && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                        {biz.bio}
                      </p>
                    )}

                    {isSafeExternalHttpUrl(biz.websiteUrl) && (
                      <a
                        href={biz.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Website</span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!isSelf && !canViewContent ? (
        <div
          data-testid="public-profile-private-gate"
          className="border-t border-slate-200/80 dark:border-slate-800 px-6 py-14 text-center flex flex-col items-center gap-2.5"
        >
          <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-500 dark:text-slate-400">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            This profile is for followers only
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs">
            Follow @{creator.handle} to see their posts and media.
          </p>
        </div>
      ) : effectiveTab === 'media' ? (
        <div className="pt-[2px]">
          <MediaGalleryGrid
            entries={creatorMediaEntries}
            emptyMessage={`${creator.displayName} has not shared any photos, videos, or audio yet.`}
            onSelectEntry={(postId) => setActiveMediaPostId(postId)}
          />
        </div>
      ) : displayedPosts.length === 0 ? (
        <div
          data-testid="public-profile-empty-state"
          className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400"
        >
          {effectiveTab === 'saved'
            ? 'No saved posts yet. Bookmark posts in your feed to find them here.'
            : 'No public posts shared yet.'}
        </div>
      ) : (
        <div className="px-3 sm:px-4 py-4 space-y-4 bg-slate-50/70 dark:bg-slate-950">
          {displayedPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={currentUserId}
              canManageBusinessIds={canManageBusinessIds}
              categories={categories}
              isLiked={likedPostIds.includes(post.id)}
              isBookmarked={bookmarkedPostIds.includes(post.id)}
              comments={commentsByPost[post.id] || []}
              shareThreads={shareThreads}
              onToggleLike={onToggleLike}
              onToggleBookmark={onToggleBookmark}
              onAddComment={onAddComment}
              onUpdatePost={onUpdatePost}
              onDeletePost={onDeletePost}
              onDeleteComment={onDeleteComment}
              onShareToStory={storiesEnabled ? onShareToStory : undefined}
              onShareToChat={onShareToChat}
              onReportPost={onReportPost}
              onSelectHashtag={onSelectHashtag}
              onMentionClick={onMentionClick}
              onOpenMedia={(clickedPost) => setActiveMediaPostId(clickedPost.id)}
              onOpenComments={onOpenComments}
            />
          ))}
        </div>
      )}

      <MediaViewerModal
        open={Boolean(activeMediaPostId)}
        entries={activeGalleryEntries}
        activePostId={activeMediaPostId}
        currentUserId={currentUserId}
        canManageBusinessIds={canManageBusinessIds}
        likedPostIds={likedPostIds}
        bookmarkedPostIds={bookmarkedPostIds}
        onClose={() => setActiveMediaPostId(null)}
        onSelectPostId={(postId) => setActiveMediaPostId(postId)}
        onToggleLike={onToggleLike}
        onToggleBookmark={onToggleBookmark}
        onSelectHashtag={onSelectHashtag}
        onMentionClick={onMentionClick}
      />

      {reportUserOpen && onReportUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Report ${creator.displayName}`}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Report @{creator.handle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReportUserOpen(false)}
                aria-label="Close report modal"
                className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {reportSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Report submitted to the Looma Safety &amp; Trust queue.</span>
              </div>
            ) : (
              <form
                onSubmit={async (e: FormEvent) => {
                  e.preventDefault();
                  setReportError(null);
                  if (!reportReason.trim()) {
                    setReportError('Please enter a brief explanation for moderators.');
                    return;
                  }
                  setReportingUser(true);
                  try {
                    await onReportUser(creator, reportCategory, reportReason.trim());
                    setReportReason('');
                    setReportSuccess(true);
                  } catch (err) {
                    setReportError(
                      err instanceof Error ? err.message : 'Unable to submit report.'
                    );
                  } finally {
                    setReportingUser(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label
                    htmlFor="report-user-cat"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="report-user-cat"
                    value={reportCategory}
                    onChange={(e) =>
                      setReportCategory(e.target.value as ReportCategory)
                    }
                    className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {REPORT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="report-user-reason"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Details
                  </label>
                  <textarea
                    id="report-user-reason"
                    rows={3}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Share context for platform moderators..."
                    maxLength={500}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                {reportError && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {reportError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportUserOpen(false)}
                    className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reportingUser}
                    className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {reportingUser ? 'Submitting...' : 'Submit Report'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
