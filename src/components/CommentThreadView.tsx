import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BusinessProfile, PlatformMode } from '../types/business';
import type { Post, PostComment, UserProfile } from '../types/social';
import {
  buildNestedCommentTree,
  type CommentSortOrder,
} from '../utils/identityResolver';
import {
  getCommentThreadReplyDisplay,
  isViewerOwnComment,
} from '../utils/screensRefactorLogic';
import { formatRelativeTime, normalizeAssetUrl } from '../utils/socialLogic';
import { usePostMusicPlayback } from '../hooks/usePostMusicPlayback';
import {
  claimActivePostAudio,
  dispatchOpenAudioSheet,
  releaseActivePostAudio,
  stopAllActivePostAudio,
} from '../utils/activePostAudio';
import { Avatar } from './Avatar';
import { MusicAttributionLine } from './MusicAttributionLine';
import { PullToRefreshIndicator, usePullToRefresh } from './PullToRefresh';
import { RichText } from './RichText';
import { VerifiedBadge } from './VerifiedBadge';

interface CommentThreadViewProps {
  post: Post | null;
  comments: PostComment[];
  currentProfile: UserProfile;
  platformMode: PlatformMode;
  activeBusinessProfile: BusinessProfile | null;
  canCommentAsBusiness?: boolean;
  hasMultipleProfiles?: boolean;
  highlightCommentText?: string | null;
  onBack: () => void;
  onSubscribeComments: (postId: string) => () => void;
  onAddComment: (
    post: Post,
    text: string,
    options?: {
      parentCommentId?: string;
      asBusinessProfile?: BusinessProfile | null;
    }
  ) => Promise<void>;
  onUpdateComment: (
    postId: string,
    commentId: string,
    nextText: string
  ) => Promise<void>;
  onDeleteComment: (post: Post, commentId: string) => Promise<void>;
  onToggleCommentLike: (postId: string, commentId: string) => Promise<void>;
  onOpenAuthor?: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
  onMentionClick?: (handle: string) => void;
  onRefresh?: () => Promise<void> | void;
}

export function CommentThreadView({
  post,
  comments,
  currentProfile,
  platformMode,
  activeBusinessProfile,
  canCommentAsBusiness = Boolean(platformMode === 'business' && activeBusinessProfile),
  hasMultipleProfiles = false,
  highlightCommentText = null,
  onBack,
  onSubscribeComments,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onToggleCommentLike,
  onOpenAuthor,
  onSelectHashtag,
  onMentionClick,
  onRefresh,
}: CommentThreadViewProps) {
  const [sortOrder, setSortOrder] = useState<CommentSortOrder>('top');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [draftText, setDraftText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteComment, setConfirmDeleteComment] = useState<PostComment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [showFullPostModal, setShowFullPostModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const pullState = usePullToRefresh({
    mode: 'container',
    containerRef: scrollContainerRef,
    onRefresh,
  });

  // Compact preview has no large media frame, so it follows text-only manual tap rules
  // (never autoplays, no mute icon, animated bars when playing, stops/resets on <30% visibility or unmount).
  const previewMusic = usePostMusicPlayback({
    postId: `detail-preview-${post?.id || 'none'}`,
    containerRef: previewCardRef,
    musicRef: post?.musicRef,
    legacyMusicTrack: post?.musicTrack,
    hasVisualMedia: false,
    playbackEnabled: !showFullPostModal,
  });

  useEffect(() => {
    if (!post?.id) return;
    return onSubscribeComments(post.id);
  }, [onSubscribeComments, post?.id]);

  // Close comment action menu when clicking outside or pressing Escape
  useEffect(() => {
    if (!openMenuId) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-comment-menu-root="true"]')) return;
      setOpenMenuId(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const threadNodes = useMemo(
    () => buildNestedCommentTree(comments, sortOrder),
    [comments, sortOrder]
  );

  const highlightedCommentId = useMemo(() => {
    const target = (highlightCommentText || '').trim().toLowerCase();
    if (!target) return null;
    const exact = comments.find((c) => c.text.trim().toLowerCase() === target);
    if (exact) return exact.id;
    const partial = comments.find(
      (c) =>
        c.text.trim().toLowerCase().includes(target) ||
        target.includes(c.text.trim().toLowerCase())
    );
    return partial?.id || null;
  }, [comments, highlightCommentText]);

  // Automatically expand reply thread if the highlighted comment is a reply
  useEffect(() => {
    if (!highlightedCommentId) return;
    const parentNode = threadNodes.find((n) =>
      n.replies.some((r) => r.id === highlightedCommentId)
    );
    if (parentNode && !expandedThreads[parentNode.comment.id]) {
      setExpandedThreads((prev) => ({ ...prev, [parentNode.comment.id]: true }));
    }
  }, [expandedThreads, highlightedCommentId, threadNodes]);

  const actingBusiness =
    canCommentAsBusiness && platformMode === 'business' && activeBusinessProfile
      ? activeBusinessProfile
      : null;

  const handleSubmitComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!post || !draftText.trim() || submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const targetParentId = replyTo?.parentCommentId || replyTo?.id;
      await onAddComment(post, draftText.trim(), {
        parentCommentId: targetParentId,
        asBusinessProfile: actingBusiness,
      });
      if (targetParentId) {
        setExpandedThreads((prev) => ({ ...prev, [targetParentId]: true }));
      }
      setDraftText('');
      setReplyTo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!post || !editDraft.trim() || savingEdit) return;
    setError(null);
    setSavingEdit(true);
    try {
      await onUpdateComment(post.id, commentId, editDraft.trim());
      setEditingId(null);
      setEditDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update comment.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!post || !confirmDeleteComment || deleting) return;
    setError(null);
    setDeleting(true);
    try {
      await onDeleteComment(post, confirmDeleteComment.id);
      setConfirmDeleteComment(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete comment.');
    } finally {
      setDeleting(false);
    }
  };

  const renderHeader = (count: number) => (
    <header
      data-testid="comments-screen-header"
      className="looma-safe-top shrink-0 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 z-20"
    >
      <div className="max-w-2xl mx-auto h-14 px-2 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            data-testid="comments-back-button"
            className="w-10 h-10 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white truncate tabular-nums">
            Comments ({count})
          </h1>
        </div>

        <div className="relative shrink-0">
          <label htmlFor="comments-sort-select" className="sr-only">
            Sort comments
          </label>
          <select
            id="comments-sort-select"
            data-testid="comments-sort-select"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as CommentSortOrder)}
            className="appearance-none min-h-[34px] pl-3 pr-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
          >
            <option value="top">Top</option>
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>
      </div>
    </header>
  );

  if (!post) {
    return (
      <section
        aria-label="Post Comments"
        data-testid="comment-thread-page"
        className="w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-950"
      >
        {renderHeader(0)}
        <div className="flex-1 flex items-center justify-center px-6">
          <div className="text-center space-y-2 max-w-xs">
            <MessageCircle
              className="w-8 h-8 text-slate-400 mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Post unavailable
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              This post could not be found or is still loading.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const renderCommentRow = (cmt: PostComment, isReply = false) => {
    const isEditing = editingId === cmt.id;
    const likesCount = Number(cmt.likesCount || 0);
    const isOwn = isViewerOwnComment(cmt, currentProfile.uid, actingBusiness?.id);
    const isHighlighted = highlightedCommentId === cmt.id;

    return (
      <div
        key={cmt.id}
        data-testid={isReply ? 'comment-reply-row' : 'comment-row'}
        className={`flex items-start gap-2.5 sm:gap-3 ${
          isReply ? 'pt-3' : 'py-3.5'
        } ${
          isHighlighted
            ? 'bg-blue-50/70 dark:bg-blue-950/30 -mx-4 px-4 rounded-xl transition-colors'
            : ''
        }`}
      >
        <div className="shrink-0 pt-0.5">
          <Avatar
            src={cmt.authorAvatar}
            name={cmt.authorName}
            size={isReply ? 'xs' : 'sm'}
            shape={cmt.authorType === 'business' ? 'business' : 'circle'}
          />
        </div>

        <div className="min-w-0 flex-1">
          {/* Line 1: Display name (full width) + verified badge + own ⋯ menu */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-sm font-semibold text-slate-900 dark:text-white leading-snug break-words">
                  {cmt.authorName}
                </span>
                {cmt.authorVerified && <VerifiedBadge size={13} />}
              </div>
              {/* Line 2: @handle · date (with edited appended here) */}
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 tabular-nums">
                @{cmt.authorHandle} · {formatRelativeTime(cmt.createdAtMs)}
                {cmt.edited ? ' · edited' : ''}
              </p>
            </div>

            {isOwn && !isEditing && (
              <div className="relative shrink-0" data-comment-menu-root="true">
                <button
                  type="button"
                  onClick={() =>
                    setOpenMenuId((prev) => (prev === cmt.id ? null : cmt.id))
                  }
                  aria-label="Comment options"
                  aria-expanded={openMenuId === cmt.id}
                  data-testid="comment-options-button"
                  className="w-8 h-8 -mr-1.5 -mt-1 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>

                {openMenuId === cmt.id && (
                  <div
                    role="menu"
                    className="absolute right-0 top-8 z-30 w-36 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        setEditingId(cmt.id);
                        setEditDraft(cmt.text);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuId(null);
                        setConfirmDeleteComment(cmt);
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Comment body or inline editor */}
          {isEditing ? (
            <div className="mt-2 space-y-2">
              <textarea
                rows={2}
                maxLength={500}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                aria-label="Edit comment text"
                className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setEditDraft('');
                  }}
                  className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingEdit || !editDraft.trim()}
                  onClick={() => void handleSaveEdit(cmt.id)}
                  className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-800 dark:text-slate-200 mt-1.5 leading-relaxed break-words">
              <RichText
                text={cmt.text}
                onHashtagClick={onSelectHashtag}
                onMentionClick={onMentionClick}
              />
            </div>
          )}

          {/* Actions: ONLY Like (with count) and Reply */}
          {!isEditing && (
            <div className="flex items-center gap-5 mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => void onToggleCommentLike(post.id, cmt.id)}
                className={`inline-flex items-center gap-1.5 py-0.5 cursor-pointer tabular-nums transition-colors ${
                  cmt.likedByCurrentUser
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : 'hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${cmt.likedByCurrentUser ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
                <span>Like{likesCount > 0 ? ` · ${likesCount}` : ''}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReplyTo(cmt);
                  inputRef.current?.focus();
                }}
                className="py-0.5 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                Reply
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Comments"
      data-testid="comment-thread-page"
      className="w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-950 overflow-hidden"
    >
      {renderHeader(comments.length)}

      {/* Normal scrolling area: compact post preview + comments list (no extra card border) */}
      <div
        ref={scrollContainerRef}
        data-testid="comment-thread-scroll-container"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
      >
        <PullToRefreshIndicator state={pullState} />
        <div className="max-w-2xl mx-auto w-full">
          {/* Compact Post Preview (tap to open full post) */}
          <div
            ref={previewCardRef}
            data-testid="compact-post-preview"
            onClick={() => {
              stopAllActivePostAudio();
              setShowFullPostModal(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                stopAllActivePostAudio();
                setShowFullPostModal(true);
              }
            }}
            role="button"
            tabIndex={0}
            className="w-full text-left px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:bg-slate-100/80 dark:hover:bg-slate-900 transition-colors flex items-center gap-3 cursor-pointer"
          >
            {previewMusic.playable && !showFullPostModal && (
              <audio
                ref={previewMusic.audioRef}
                playsInline
                preload="metadata"
                muted={previewMusic.isMuted}
                className="hidden"
                {...previewMusic.audioProps}
              />
            )}
            <Avatar
              src={post.authorAvatar}
              name={post.authorName}
              size="sm"
              shape={post.authorType === 'business' ? 'business' : 'circle'}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs min-w-0">
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {post.authorName}
                </span>
                {post.authorVerified && <VerifiedBadge size={13} />}
                {post.authorHandle ? (
                  <span className="text-slate-500 dark:text-slate-400 truncate">
                    @{post.authorHandle}
                  </span>
                ) : null}
                <span className="text-slate-400 shrink-0 tabular-nums">
                  · {formatRelativeTime(post.createdAtMs)}
                </span>
              </div>
              {previewMusic.playable && !showFullPostModal ? (
                <MusicAttributionLine
                  trackId={previewMusic.playable.trackId}
                  title={previewMusic.playable.title}
                  artist={previewMusic.playable.artist}
                  explicit={Boolean(previewMusic.playable.explicit)}
                  isPlaying={previewMusic.isPlaying}
                  onClick={() => {
                    if (!previewMusic.playable) return;
                    dispatchOpenAudioSheet({
                      trackId: previewMusic.playable.trackId,
                      title: previewMusic.playable.title,
                      artist: previewMusic.playable.artist,
                      artistId: previewMusic.playable.artistId,
                      uploadedBy: previewMusic.playable.uploadedBy,
                      album: previewMusic.playable.album,
                      coverUrl: previewMusic.playable.coverUrl,
                      audioUrl: previewMusic.playable.audioUrl,
                      durationSeconds: previewMusic.playable.durationSeconds,
                      clipStartSeconds: previewMusic.playable.clipStartSeconds,
                      clipEndSeconds: previewMusic.playable.clipEndSeconds,
                      explicit: previewMusic.playable.explicit,
                      rightsConfirmed: previewMusic.playable.rightsConfirmed,
                      allowPosts: previewMusic.playable.allowPosts,
                      isLegacy: previewMusic.playable.isLegacy,
                    });
                  }}
                  testId="detail-preview-music-attribution"
                />
              ) : null}
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2 leading-snug">
                {post.caption || (post.imageUrl ? 'Photo post' : 'View full post')}
              </p>
            </div>
            {post.imageUrl && (
              <img
                src={normalizeAssetUrl(post.imageUrl)}
                alt="Post preview"
                className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-800"
              />
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {/* Comments List */}
          <div className="px-4 pb-6">
            {threadNodes.length === 0 ? (
              <div className="py-14 text-center space-y-1.5">
                <MessageCircle
                  className="w-7 h-7 text-slate-400 mx-auto"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No comments yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Be the first to share a thought.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {threadNodes.map((node) => {
                  const isExpanded = Boolean(expandedThreads[node.comment.id]);
                  const replyDisplay = getCommentThreadReplyDisplay(
                    node.replies,
                    isExpanded
                  );

                  return (
                    <div key={node.comment.id} className="pb-1">
                      {renderCommentRow(node.comment, false)}

                      {node.replies.length > 0 && (
                        <div className="pl-[24px] pb-2">
                          {replyDisplay.visibleReplies.map((reply) =>
                            renderCommentRow(reply, true)
                          )}

                          {replyDisplay.toggleLabel && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedThreads((prev) => ({
                                  ...prev,
                                  [node.comment.id]: !isExpanded,
                                }))
                              }
                              data-testid="toggle-replies-button"
                              className="mt-2 inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 py-1 cursor-pointer"
                            >
                              <span
                                aria-hidden="true"
                                className="w-5 h-px bg-slate-300 dark:bg-slate-700"
                              />
                              <span>{replyDisplay.toggleLabel}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pinned Bottom Comment Input (respects safe-area-inset-bottom) */}
      <form
        onSubmit={handleSubmitComment}
        data-testid="comment-composer-card"
        className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 sm:px-4 pt-2.5"
        style={{ paddingBottom: 'calc(0.625rem + var(--looma-safe-bottom, 0px))' }}
      >
        <div className="max-w-2xl mx-auto w-full space-y-2">
          {hasMultipleProfiles && (
            <p
              data-testid="commenting-as-label"
              className="text-[11px] text-slate-500 dark:text-slate-400 truncate"
            >
              Commenting as{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {actingBusiness
                  ? actingBusiness.displayName
                  : currentProfile.displayName}
              </span>
            </p>
          )}

          {replyTo && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300">
              <span className="truncate">
                Replying to <strong>@{replyTo.authorHandle}</strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="shrink-0 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2.5">
            <Avatar
              src={actingBusiness ? actingBusiness.logoUrl : currentProfile.avatarUrl}
              name={actingBusiness ? actingBusiness.displayName : currentProfile.displayName}
              size="sm"
              shape={actingBusiness ? 'business' : 'circle'}
            />
            <div className="flex-1 min-w-0 flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-3.5 pr-1.5 py-1 focus-within:ring-2 focus-within:ring-blue-600 focus-within:border-transparent">
              <input
                ref={inputRef}
                type="text"
                maxLength={500}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={
                  replyTo
                    ? `Reply to @${replyTo.authorHandle}...`
                    : 'Add a comment...'
                }
                aria-label="Write a comment"
                className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none py-1.5"
              />
              <button
                type="submit"
                disabled={submitting || !draftText.trim()}
                aria-label="Post comment"
                className="w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 transition-opacity"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Full Post Modal when tapping compact post preview */}
      {showFullPostModal && (
        <FullPostDetailModal
          post={post}
          commentsCount={comments.length}
          onClose={() => {
            stopAllActivePostAudio();
            setShowFullPostModal(false);
          }}
          onOpenAuthor={onOpenAuthor}
          onSelectHashtag={onSelectHashtag}
          onMentionClick={onMentionClick}
        />
      )}

      {/* Delete Comment Confirmation Dialog */}
      {confirmDeleteComment && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-comment-title"
          data-testid="delete-comment-dialog"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deleting && setConfirmDeleteComment(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h2
                id="delete-comment-title"
                className="text-base font-bold text-slate-900 dark:text-white"
              >
                Delete comment?
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This comment will be permanently removed.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteComment(null)}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

interface FullPostDetailModalProps {
  post: Post;
  commentsCount: number;
  onClose: () => void;
  onOpenAuthor?: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
  onMentionClick?: (handle: string) => void;
}

function FullPostDetailModal({
  post,
  commentsCount,
  onClose,
  onOpenAuthor,
  onSelectHashtag,
  onMentionClick,
}: FullPostDetailModalProps) {
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasPhoto = Boolean(post.imageUrl && post.imageUrl.trim());
  const hasVideo = Boolean(post.videoUrl && post.videoUrl.trim());
  const hasVisualMedia = hasPhoto || hasVideo;

  const music = usePostMusicPlayback({
    postId: `detail-modal-${post.id}`,
    containerRef: modalCardRef,
    musicRef: post.musicRef,
    legacyMusicTrack: post.musicTrack,
    hasVisualMedia,
    hasVideo,
    videoRef,
  });

  const hasPlayableMusic = Boolean(music.playable);
  const modalSlotId = `detail-modal-${post.id}`;

  useEffect(() => {
    return () => {
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {}
      }
      releaseActivePostAudio(modalSlotId);
    };
  }, [modalSlotId]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full post"
      data-testid="full-post-modal"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 looma-safe-top looma-safe-bottom"
      onClick={onClose}
    >
      <div
        ref={modalCardRef}
        className="w-full max-w-lg max-h-[85dvh] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {music.playable && (
          <audio
            ref={music.audioRef}
            playsInline
            preload="metadata"
            muted={music.isMuted}
            className="hidden"
            {...music.audioProps}
          />
        )}

        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuthor?.(post);
              }}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <Avatar
                src={post.authorAvatar}
                name={post.authorName}
                size="sm"
                shape={post.authorType === 'business' ? 'business' : 'circle'}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {post.authorName}
                  </span>
                  {post.authorVerified && <VerifiedBadge size={14} />}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  @{post.authorHandle} · {formatRelativeTime(post.createdAtMs)}
                </p>
              </div>
            </button>

            {music.playable ? (
              <div className="pl-[42px]">
                <MusicAttributionLine
                  trackId={music.playable.trackId}
                  title={music.playable.title}
                  artist={music.playable.artist}
                  explicit={Boolean(music.playable.explicit)}
                  isPlaying={music.isPlaying}
                  onClick={() => {
                    if (!music.playable) return;
                    dispatchOpenAudioSheet({
                      trackId: music.playable.trackId,
                      title: music.playable.title,
                      artist: music.playable.artist,
                      artistId: music.playable.artistId,
                      uploadedBy: music.playable.uploadedBy,
                      album: music.playable.album,
                      coverUrl: music.playable.coverUrl,
                      audioUrl: music.playable.audioUrl,
                      durationSeconds: music.playable.durationSeconds,
                      clipStartSeconds: music.playable.clipStartSeconds,
                      clipEndSeconds: music.playable.clipEndSeconds,
                      explicit: music.playable.explicit,
                      rightsConfirmed: music.playable.rightsConfirmed,
                      allowPosts: music.playable.allowPosts,
                      isLegacy: music.playable.isLegacy,
                    });
                  }}
                  testId="detail-modal-music-attribution"
                />
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close full post"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {music.playbackError && (
            <p role="alert" className="text-[11px] text-amber-700 dark:text-amber-300">
              {music.playbackError}
            </p>
          )}

          {post.caption && (
            <div className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
              <RichText
                text={post.caption}
                onHashtagClick={(tag) => {
                  onClose();
                  onSelectHashtag?.(tag);
                }}
                onMentionClick={(handle) => {
                  onClose();
                  onMentionClick?.(handle);
                }}
              />
            </div>
          )}

          {hasPhoto && (
            <div className="relative rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950">
              <img
                src={normalizeAssetUrl(post.imageUrl!)}
                alt={post.caption || 'Post image'}
                className="w-full max-h-[55dvh] rounded-xl object-contain bg-slate-100 dark:bg-slate-950 block"
              />
              {music.playable && (
                <button
                  type="button"
                  data-testid="detail-photo-music-mute"
                  onClick={(e) => {
                    e.stopPropagation();
                    music.toggleMute();
                  }}
                  aria-label={
                    music.isMuted || music.autoplayBlockedSound || !music.isPlaying
                      ? 'Unmute attached music'
                      : 'Mute attached music'
                  }
                  className="absolute bottom-3 right-3 z-10 h-9 w-9 rounded-full bg-black/65 hover:bg-black/80 text-white backdrop-blur-sm flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                >
                  {music.isMuted || music.autoplayBlockedSound || !music.isPlaying ? (
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          )}

          {hasVideo && (
            <div className="relative rounded-xl overflow-hidden bg-black">
              <video
                ref={videoRef}
                src={normalizeAssetUrl(post.videoUrl!)}
                controls
                muted={music.playable ? music.isMuted : undefined}
                playsInline
                onPlay={() => {
                  if (hasPlayableMusic) return;
                  claimActivePostAudio(modalSlotId, () => {
                    if (videoRef.current && !videoRef.current.paused) {
                      try {
                        videoRef.current.pause();
                      } catch {}
                    }
                  });
                }}
                onPause={() => {
                  if (!hasPlayableMusic) {
                    releaseActivePostAudio(modalSlotId);
                  }
                }}
                onEnded={() => {
                  if (!hasPlayableMusic) {
                    releaseActivePostAudio(modalSlotId);
                  }
                }}
                className="w-full max-h-[55dvh] rounded-xl bg-black block"
              />
              {music.playable && (
                <button
                  type="button"
                  data-testid="detail-video-music-mute"
                  onClick={(e) => {
                    e.stopPropagation();
                    music.toggleMute();
                  }}
                  aria-label={
                    music.isMuted || music.autoplayBlockedSound || !music.isPlaying
                      ? 'Unmute attached music'
                      : 'Mute attached music'
                  }
                  className="absolute bottom-14 right-3 z-10 h-9 w-9 rounded-full bg-black/65 hover:bg-black/80 text-white backdrop-blur-sm flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                >
                  {music.isMuted || music.autoplayBlockedSound || !music.isPlaying ? (
                    <VolumeX className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{post.likesCount} likes</span>
            <span>{commentsCount} comments</span>
          </div>
        </div>
      </div>
    </div>
  );
}
