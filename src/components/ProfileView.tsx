import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ReportCategory } from '../../admin/adminLogic';
import type {
  ChatThread,
  ConnectionsTab,
  Post,
  PostCategory,
  PostComment,
  UserProfile,
} from '../types/social';
import { setActivePostDisplayBlocked } from '../utils/activePostAudio';
import { filterMediaPosts } from '../utils/socialLogic';
import { MediaGalleryGrid } from './MediaGalleryGrid';
import { MediaViewerModal } from './MediaViewerModal';
import { PostCard } from './PostCard';
import { SavedAudioList } from './SavedAudioList';
import {
  ProfileHeaderSection,
  type ProfileSubTab,
} from './ProfileHeaderSection';

interface ProfileViewProps {
  profile: UserProfile;
  initialTab?: ProfileSubTab;
  profileSwitcherSlot?: ReactNode;
  posts: Post[];
  canManageBusinessIds?: string[];
  followersCount?: number;
  followingCount?: number;
  friendsCount: number;
  likedPostIds: string[];
  bookmarkedPostIds: string[];
  commentsByPost: Record<string, PostComment[]>;
  shareThreads?: ChatThread[];
  categories?: string[];
  onToggleLike: (post: Post) => void;
  onToggleBookmark: (postId: string) => void;
  onAddComment: (post: Post, text: string) => Promise<void>;
  onOpenComments?: (post: Post) => void;
  onUpdatePost?: (
    post: Post,
    updates: { caption: string; category: PostCategory }
  ) => Promise<void>;
  onDeletePost?: (post: Post) => Promise<void>;
  onDeleteComment?: (post: Post, commentId: string) => Promise<void>;
  onShareToStory?: (post: Post) => Promise<unknown> | void;
  onShareToChat?: (thread: ChatThread, post: Post) => Promise<void>;
  onReportPost?: (
    post: Post,
    category: ReportCategory,
    reason: string
  ) => Promise<void>;
  storiesEnabled?: boolean;
  onOpenSettings: () => void;
  onOpenConnections: (tab: ConnectionsTab) => void;
  onAuthorClick: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
  onMentionClick?: (handle: string) => void;
}

export function ProfileView({
  profile,
  initialTab,
  profileSwitcherSlot,
  posts,
  canManageBusinessIds = [],
  followersCount,
  followingCount,
  friendsCount,
  likedPostIds,
  bookmarkedPostIds,
  commentsByPost,
  shareThreads = [],
  categories,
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
  storiesEnabled = true,
  onOpenSettings,
  onOpenConnections,
  onAuthorClick,
  onSelectHashtag,
  onMentionClick,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>(initialTab || 'posts');
  const [activeMediaPostId, setActiveMediaPostId] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      setSubTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    setActivePostDisplayBlocked('profile-media-viewer', Boolean(activeMediaPostId));
    return () => {
      setActivePostDisplayBlocked('profile-media-viewer', false);
    };
  }, [activeMediaPostId]);

  // Strictly Personal Profile posts only (Business posts live inside Business Platform / Public Business Profile)
  const myPosts = useMemo(
    () =>
      posts.filter(
        (p) => p.authorId === profile.uid && p.authorType !== 'business'
      ),
    [posts, profile.uid]
  );
  const myMediaEntries = useMemo(() => filterMediaPosts(myPosts), [myPosts]);
  const savedPosts = useMemo(
    () => posts.filter((p) => bookmarkedPostIds.includes(p.id)),
    [bookmarkedPostIds, posts]
  );
  const savedMediaEntries = useMemo(() => filterMediaPosts(savedPosts), [savedPosts]);
  const activeGalleryEntries =
    subTab === 'saved' ? savedMediaEntries : myMediaEntries;
  const displayedPosts = subTab === 'posts' ? myPosts : savedPosts;

  const displayedFollowers =
    typeof followersCount === 'number' ? followersCount : profile.followersCount;
  const displayedFollowing =
    typeof followingCount === 'number' ? followingCount : profile.followingCount;

  return (
    <section
      aria-label="Personal Profile"
      data-testid="profile-screen"
      className="w-full min-h-full md:min-h-[calc(100vh-2.5rem)] bg-white dark:bg-slate-950 md:border-x md:border-slate-200/80 md:dark:border-slate-800/80"
    >
      <ProfileHeaderSection
        profile={profile}
        isOwner={true}
        postsCount={myPosts.length}
        followersCount={displayedFollowers}
        followingCount={displayedFollowing}
        mutualCount={friendsCount}
        activeTab={subTab}
        onSelectTab={setSubTab}
        onOpenConnections={onOpenConnections}
        onEditProfile={onOpenSettings}
        onOpenSettings={onOpenSettings}
        onSelectHashtag={onSelectHashtag}
        onMentionClick={onMentionClick}
        profileSwitcherSlot={profileSwitcherSlot}
      />

      {subTab === 'media' ? (
        <div className="pt-[2px]">
          <MediaGalleryGrid
            entries={myMediaEntries}
            emptyMessage="No posted photos, videos, or audio tracks yet."
            onSelectEntry={(postId) => setActiveMediaPostId(postId)}
          />
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="px-3 sm:px-4 py-4 space-y-4">
          {subTab === 'saved' && <SavedAudioList compact />}
          <div
            data-testid="profile-empty-state"
            className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400"
          >
            {subTab === 'posts'
              ? 'You have not published any personal posts yet. Share a note or photo from your Feed.'
              : 'No saved posts yet. Bookmark posts in your feed to find them here.'}
          </div>
        </div>
      ) : (
        <div className="px-3 sm:px-4 py-4 space-y-4 bg-slate-50/70 dark:bg-slate-950">
          {subTab === 'saved' && <SavedAudioList compact />}
          {displayedPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserId={profile.uid}
              canManageBusinessIds={canManageBusinessIds}
              canManagePost={post.authorId === profile.uid}
              categories={categories}
              isLiked={likedPostIds.includes(post.id)}
              isBookmarked={bookmarkedPostIds.includes(post.id)}
              comments={commentsByPost[post.id] || []}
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
              onSelectHashtag={onSelectHashtag}
              onMentionClick={onMentionClick}
              onOpenMedia={(clickedPost) => setActiveMediaPostId(clickedPost.id)}
            />
          ))}
        </div>
      )}

      <MediaViewerModal
        open={Boolean(activeMediaPostId)}
        entries={activeGalleryEntries}
        activePostId={activeMediaPostId}
        currentUserId={profile.uid}
        canManageBusinessIds={canManageBusinessIds}
        likedPostIds={likedPostIds}
        bookmarkedPostIds={bookmarkedPostIds}
        onClose={() => setActiveMediaPostId(null)}
        onSelectPostId={(postId) => setActiveMediaPostId(postId)}
        onToggleLike={onToggleLike}
        onToggleBookmark={onToggleBookmark}
        onShareToStory={onShareToStory}
        onAuthorClick={onAuthorClick}
        onSelectHashtag={onSelectHashtag}
        onMentionClick={onMentionClick}
      />
    </section>
  );
}
