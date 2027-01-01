import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  Maximize2,
  MessageCircle,
  MoreHorizontal,
  Music,
  Pencil,
  PlusCircle,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BusinessProfile, PlatformMode } from '../types/business';
import type {
  ChatThread,
  Post,
  PostCategory,
  PostComment,
  UserProfile,
} from '../types/social';
import {
  buildNestedCommentTree,
  type CommentSortOrder,
} from '../utils/identityResolver';
import {
  getCommentThreadReplyDisplay,
  isViewerOwnComment,
} from '../utils/screensRefactorLogic';
import {
  canSharePostToStory,
  formatRelativeTime,
  normalizeAssetUrl,
  parseRichUrl,
  resolvePostLinkPreview,
  resolvePostMediaDescriptor,
  sanitizeMediaTitle,
} from '../utils/socialLogic';
import {
  fetchDerivedLinkPreview,
  type LinkPreviewMetadata,
} from '../utils/linkPreviewLogic';
import { usePostMusicPlayback } from '../hooks/usePostMusicPlayback';
import {
  claimActivePostAudio,
  dispatchOpenAudioSheet,
  releaseActivePostAudio,
  stopAllActivePostAudio,
} from '../utils/activePostAudio';
import { REPORT_CATEGORY_OPTIONS, type ReportCategory } from '../../admin/adminLogic';
import { Avatar } from './Avatar';
import { ExpandablePostText } from './ExpandablePostText';
import { MediaViewerModal } from './MediaViewerModal';
import { PostAuthorSubtitle } from './PostAuthorSubtitle';
import { PullToRefreshIndicator, usePullToRefresh } from './PullToRefresh';
import { RichText } from './RichText';
import { VerifiedBadge } from './VerifiedBadge';

interface PostDetailViewProps {
  post: Post | null;
  comments: PostComment[];
  currentProfile: UserProfile;
  platformMode: PlatformMode;
  activeBusinessProfile: BusinessProfile | null;
  canManageBusinessIds?: string[];
  canCommentAsBusiness?: boolean;
  hasMultipleProfiles?: boolean;
  isLiked?: boolean;
  isBookmarked?: boolean;
  shareThreads?: ChatThread[];
  highlightCommentText?: string | null;
  focusCommentsOnOpen?: boolean;
  onFocusCommentsHandled?: () => void;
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
  onToggleLike?: (post: Post) => void;
  onToggleBookmark?: (postId: string) => void;
  onUpdatePost?: (
    post: Post,
    updates: { caption: string; category: PostCategory }
  ) => Promise<void>;
  onDeletePost?: (post: Post) => Promise<void>;
  onShareToStory?: (post: Post) => Promise<unknown> | void;
  onShareToChat?: (thread: ChatThread, post: Post) => Promise<void>;
  onReportPost?: (
    post: Post,
    category: ReportCategory,
    reason: string
  ) => Promise<void>;
  onOpenAuthor?: (post: Post) => void;
  onSelectHashtag?: (tag: string) => void;
  onMentionClick?: (handle: string) => void;
  onRefresh?: () => Promise<void> | void;
}

export function PostDetailView({
  post,
  comments,
  currentProfile,
  platformMode,
  activeBusinessProfile,
  canManageBusinessIds = [],
  canCommentAsBusiness = Boolean(platformMode === 'business' && activeBusinessProfile),
  hasMultipleProfiles = false,
  isLiked = false,
  isBookmarked = false,
  shareThreads = [],
  highlightCommentText = null,
  focusCommentsOnOpen = false,
  onFocusCommentsHandled,
  onBack,
  onSubscribeComments,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onToggleCommentLike,
  onToggleLike,
  onToggleBookmark,
  onUpdatePost,
  onDeletePost,
  onShareToStory,
  onShareToChat,
  onReportPost,
  onOpenAuthor,
  onSelectHashtag,
  onMentionClick,
  onRefresh,
}: PostDetailViewProps) {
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
  const [error, setError] = useState<string | null>(null);

  const [postMenuOpen, setPostMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [mediaViewerOpen, setMediaViewerOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareSearch, setShareSearch] = useState('');
  const [sharingChatId, setSharingChatId] = useState<string | null>(null);
  const [sharedChatIds, setSharedChatIds] = useState<string[]>([]);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [sharingToStory, setSharingToStory] = useState(false);
  const [sharedToStory, setSharedToStory] = useState(false);

  const [editingPost, setEditingPost] = useState(false);
  const [editCaption, setEditCaption] = useState(post?.caption || '');
  const [savingPostEdit, setSavingPostEdit] = useState(false);
  const [confirmDeletePost, setConfirmDeletePost] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportCategory, setReportCategory] = useState<ReportCategory>('spam');
  const [reportReason, setReportReason] = useState('');
  const [reportingPost, setReportingPost] = useState(false);
  const [reportSubmitted, setReportSubmitted] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const [derivedLinkMeta, setDerivedLinkMeta] = useState<LinkPreviewMetadata | null>(null);
  const [derivedImgFailed, setDerivedImgFailed] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible'
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const commentsSectionRef = useRef<HTMLDivElement | null>(null);
  const postContainerRef = useRef<HTMLElement | null>(null);
  const postMenuRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const standaloneAudioRef = useRef<HTMLAudioElement | null>(null);

  const pullState = usePullToRefresh({
    mode: 'container',
    containerRef: scrollContainerRef,
    onRefresh,
  });

  useEffect(() => {
    setEditCaption(post?.caption || '');
    setEditingPost(false);
  }, [post?.id, post?.caption]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setIsPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const hasPhoto = Boolean(post?.imageUrl && post.imageUrl.trim());
  const hasVideo = Boolean(post?.videoUrl && post.videoUrl.trim());
  const hasAudio = Boolean(post?.audioUrl && post.audioUrl.trim());
  const multiMediaItems = useMemo(
    () =>
      Array.isArray(post?.mediaItems) && post.mediaItems.length >= 2
        ? post.mediaItems.filter((item) => Boolean(item?.url))
        : [],
    [post?.mediaItems]
  );
  const hasMultiMedia = multiMediaItems.length >= 2;
  const hasUploadedMedia = hasPhoto || hasVideo || hasAudio || hasMultiMedia;
  const hasVisualMedia = hasPhoto || hasVideo || hasMultiMedia;

  const parsedVideo = useMemo(() => {
    if (!post || !hasVideo) return null;
    return parseRichUrl(normalizeAssetUrl(post.videoUrl!), post.mediaTitle || undefined);
  }, [hasVideo, post]);

  const parsedAudio = useMemo(() => {
    if (!post || !hasAudio) return null;
    return parseRichUrl(normalizeAssetUrl(post.audioUrl!), post.mediaTitle || undefined);
  }, [hasAudio, post]);

  const parsedLink = useMemo(() => {
    if (!post || hasUploadedMedia) return null;
    return resolvePostLinkPreview(post);
  }, [hasUploadedMedia, post]);

  useEffect(() => {
    if (!parsedLink || parsedLink.kind !== 'link') {
      setDerivedLinkMeta(null);
      setDerivedImgFailed(false);
      return;
    }
    let active = true;
    setDerivedImgFailed(false);
    void fetchDerivedLinkPreview(parsedLink.url)
      .then((meta) => {
        if (active) setDerivedLinkMeta(meta);
      })
      .catch(() => {
        if (active) setDerivedLinkMeta(null);
      });
    return () => {
      active = false;
    };
  }, [parsedLink]);

  const postSlotId = `post-detail-${post?.id || 'none'}`;
  const music = usePostMusicPlayback({
    postId: postSlotId,
    containerRef: postContainerRef,
    musicRef: post?.musicRef,
    legacyMusicTrack: post?.musicTrack,
    hasVisualMedia,
    hasVideo:
      hasVideo && parsedVideo?.kind !== 'youtube' && parsedVideo?.kind !== 'vimeo',
    videoRef,
    playbackEnabled: isPageVisible && !mediaViewerOpen,
  });

  const mediaEntries = useMemo(() => {
    if (!post) return [];
    const descriptor = resolvePostMediaDescriptor(post);
    return descriptor ? [{ post, media: descriptor }] : [];
  }, [post]);

  const canNavigateToAuthor = Boolean(
    post &&
      onOpenAuthor &&
      (platformMode !== 'business' ||
        (post.authorType === 'business' && Boolean(post.authorHandle)))
  );

  const isOwnPost = Boolean(
    post &&
      canSharePostToStory(
        post.authorId,
        currentProfile.uid,
        post.businessProfileId,
        canManageBusinessIds
      )
  );

  const actingBusiness =
    canCommentAsBusiness && platformMode === 'business' && activeBusinessProfile
      ? activeBusinessProfile
      : null;

  useEffect(() => {
    if (!post?.id) return;
    return onSubscribeComments(post.id);
  }, [onSubscribeComments, post?.id]);

  // Clean up media on unmount
  useEffect(() => {
    return () => {
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {}
      }
      if (standaloneAudioRef.current) {
        try {
          standaloneAudioRef.current.pause();
        } catch {}
      }
      releaseActivePostAudio(postSlotId);
    };
  }, [postSlotId]);

  // When opened via comment icon, scroll to comments section and focus the input
  useEffect(() => {
    if (!post || !focusCommentsOnOpen) return;
    const timer = window.setTimeout(() => {
      commentsSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      inputRef.current?.focus();
      onFocusCommentsHandled?.();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusCommentsOnOpen, onFocusCommentsHandled, post]);

  // Close menus on outside click or Escape
  useEffect(() => {
    if (!openMenuId && !postMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (openMenuId && !target?.closest('[data-comment-menu-root="true"]')) {
        setOpenMenuId(null);
      }
      if (
        postMenuOpen &&
        postMenuRef.current &&
        !postMenuRef.current.contains(target)
      ) {
        setPostMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setPostMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId, postMenuOpen]);

  // Android hardware / gesture back closes overlays first, then returns to feed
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
          if (mediaViewerOpen) {
            setMediaViewerOpen(false);
            return;
          }
          if (shareOpen) {
            setShareOpen(false);
            return;
          }
          if (reportOpen) {
            setReportOpen(false);
            return;
          }
          if (confirmDeletePost) {
            setConfirmDeletePost(false);
            return;
          }
          if (confirmDeleteComment) {
            setConfirmDeleteComment(null);
            return;
          }
          if (postMenuOpen) {
            setPostMenuOpen(false);
            return;
          }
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
  }, [
    confirmDeleteComment,
    confirmDeletePost,
    mediaViewerOpen,
    onBack,
    postMenuOpen,
    reportOpen,
    shareOpen,
  ]);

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

  useEffect(() => {
    if (!highlightedCommentId) return;
    const parentNode = threadNodes.find((n) =>
      n.replies.some((r) => r.id === highlightedCommentId)
    );
    if (parentNode && !expandedThreads[parentNode.comment.id]) {
      setExpandedThreads((prev) => ({ ...prev, [parentNode.comment.id]: true }));
    }
  }, [expandedThreads, highlightedCommentId, threadNodes]);

  const totalCommentsCount = Math.max(post?.commentsCount || 0, comments.length);

  const stopAllLocalMedia = () => {
    if (videoRef.current && !videoRef.current.paused) {
      try {
        videoRef.current.pause();
      } catch {}
    }
    if (standaloneAudioRef.current && !standaloneAudioRef.current.paused) {
      try {
        standaloneAudioRef.current.pause();
      } catch {}
    }
    stopAllActivePostAudio();
  };

  const handleOpenAuthorProfile = () => {
    if (!post || !canNavigateToAuthor || !onOpenAuthor) return;
    stopAllLocalMedia();
    onOpenAuthor(post);
  };

  const handleCopyPostLink = async () => {
    if (!post || typeof window === 'undefined') return;
    const shareUrl = `${window.location.origin}/post/${encodeURIComponent(post.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setShareStatus('Link copied');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setShareStatus(shareUrl);
    }
  };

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

  const handleConfirmDeleteComment = async () => {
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

  const handleSavePostEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!post || !onUpdatePost || savingPostEdit) return;
    setSavingPostEdit(true);
    setError(null);
    try {
      await onUpdatePost(post, {
        caption: editCaption.trim(),
        category: post.category,
      });
      setEditingPost(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update post.');
    } finally {
      setSavingPostEdit(false);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!post || !onDeletePost || deletingPost) return;
    setDeletingPost(true);
    setError(null);
    try {
      await onDeletePost(post);
      setConfirmDeletePost(false);
      onBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete post.');
    } finally {
      setDeletingPost(false);
    }
  };

  const handleShareToStoryClick = async () => {
    if (!post || !onShareToStory || sharingToStory) return;
    setSharingToStory(true);
    try {
      await onShareToStory(post);
      setSharedToStory(true);
    } finally {
      setSharingToStory(false);
    }
  };

  const handleSubmitReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!post || !onReportPost || reportingPost) return;
    setReportingPost(true);
    setReportError(null);
    try {
      await onReportPost(post, reportCategory, reportReason.trim());
      setReportSubmitted(true);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setReportingPost(false);
    }
  };

  const focusCommentsAndInput = () => {
    commentsSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    inputRef.current?.focus();
  };

  const openFullScreenViewer = () => {
    if (mediaEntries.length === 0) return;
    stopAllLocalMedia();
    setMediaViewerOpen(true);
  };

  const filteredShareThreads = useMemo(() => {
    const q = shareSearch.trim().toLowerCase();
    if (!q) return shareThreads;
    return shareThreads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.partnerHandle.toLowerCase().includes(q)
    );
  }, [shareSearch, shareThreads]);

  const renderHeader = () => (
    <header
      data-testid="post-detail-header"
      className="looma-safe-top shrink-0 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 z-20"
    >
      <div className="max-w-2xl mx-auto h-14 px-2 sm:px-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopAllLocalMedia();
              onBack();
            }}
            aria-label="Go back"
            data-testid="post-detail-back-button"
            className="w-11 h-11 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="text-base font-bold text-slate-900 dark:text-white truncate">
            Post
          </h1>
        </div>

        {post && (
          <div className="relative shrink-0" ref={postMenuRef}>
            <button
              type="button"
              onClick={() => setPostMenuOpen((prev) => !prev)}
              aria-label="Post options"
              aria-expanded={postMenuOpen}
              data-testid="post-detail-menu-button"
              className="w-11 h-11 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            </button>

            {postMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-12 z-30 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg py-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPostMenuOpen(false);
                    void handleCopyPostLink();
                  }}
                  className="w-full min-h-[44px] px-3.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{copiedLink ? 'Link copied' : 'Copy link'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPostMenuOpen(false);
                    setShareStatus(null);
                    setShareOpen(true);
                  }}
                  className="w-full min-h-[44px] px-3.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" aria-hidden="true" />
                  <span>Share post</span>
                </button>

                {isOwnPost && onShareToStory && (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={sharingToStory}
                    onClick={() => {
                      setPostMenuOpen(false);
                      void handleShareToStoryClick();
                    }}
                    className="w-full min-h-[44px] px-3.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer disabled:opacity-60"
                  >
                    <PlusCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <span>{sharedToStory ? 'Added to Story' : 'Share to Story'}</span>
                  </button>
                )}

                {isOwnPost && onUpdatePost && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPostMenuOpen(false);
                      setEditCaption(post.caption);
                      setEditingPost(true);
                    }}
                    className="w-full min-h-[44px] px-3.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                    <span>Edit post</span>
                  </button>
                )}

                {!isOwnPost && onReportPost && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPostMenuOpen(false);
                      setReportError(null);
                      setReportSubmitted(false);
                      setReportOpen(true);
                    }}
                    className="w-full min-h-[44px] px-3.5 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Flag className="w-4 h-4" aria-hidden="true" />
                    <span>Report post</span>
                  </button>
                )}

                {isOwnPost && onDeletePost && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setPostMenuOpen(false);
                      setConfirmDeletePost(true);
                    }}
                    className="w-full min-h-[44px] px-3.5 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Delete post</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );

  if (!post) {
    return (
      <section
        aria-label="Post"
        data-testid="post-detail-page"
        className="w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-950"
      >
        {renderHeader()}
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
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 flex-wrap">
                <span className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  {cmt.authorName}
                </span>
                {cmt.authorVerified && <VerifiedBadge size={13} />}
              </div>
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
            <div
              className="text-sm text-slate-800 dark:text-slate-200 mt-1.5 leading-relaxed whitespace-pre-wrap"
              style={{ overflowWrap: 'break-word', wordBreak: 'normal' }}
            >
              <RichText
                text={cmt.text}
                onHashtagClick={onSelectHashtag}
                onMentionClick={onMentionClick}
              />
            </div>
          )}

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
      aria-label="Post"
      data-testid="post-detail-page"
      className="w-full flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-950 overflow-hidden"
    >
      {renderHeader()}

      <div
        ref={scrollContainerRef}
        data-testid="post-detail-scroll-container"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain"
      >
        <PullToRefreshIndicator state={pullState} />

        <div className="max-w-2xl mx-auto w-full">
          {/* Full Post Article */}
          <article
            ref={postContainerRef}
            data-testid="post-detail-article"
            className="px-4 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800"
          >
            {music.playable && (
              <audio
                ref={music.audioRef}
                playsInline
                preload="auto"
                className="hidden"
                {...music.audioProps}
              />
            )}

            {/* Post header row: avatar aligned to top-left */}
            <div className="flex items-start gap-3">
              {canNavigateToAuthor ? (
                <button
                  type="button"
                  onClick={handleOpenAuthorProfile}
                  aria-label={`View ${post.authorName}'s profile`}
                  className="shrink-0 rounded-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Avatar
                    src={post.authorAvatar}
                    name={post.authorName}
                    size="md"
                    shape={post.authorType === 'business' ? 'business' : 'circle'}
                  />
                </button>
              ) : (
                <div className="shrink-0">
                  <Avatar
                    src={post.authorAvatar}
                    name={post.authorName}
                    size="md"
                    shape={post.authorType === 'business' ? 'business' : 'circle'}
                  />
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 min-w-0">
                  {canNavigateToAuthor ? (
                    <button
                      type="button"
                      onClick={handleOpenAuthorProfile}
                      className="text-sm font-bold text-slate-900 dark:text-white truncate hover:underline cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      {post.authorName}
                    </button>
                  ) : (
                    <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {post.authorName}
                    </span>
                  )}
                  {post.authorVerified && <VerifiedBadge size={14} />}
                </div>
                <PostAuthorSubtitle
                  authorName={post.authorName}
                  authorHandle={post.authorHandle}
                  createdAtLabel={formatRelativeTime(post.createdAtMs)}
                  edited={Boolean(post.updatedAtMs && post.updatedAtMs > post.createdAtMs)}
                  music={
                    music.playable
                      ? {
                          trackId: music.playable.trackId,
                          title: music.playable.title,
                          artist: music.playable.artist,
                          explicit: Boolean(music.playable.explicit),
                        }
                      : null
                  }
                  isActive={isPageVisible && !mediaViewerOpen}
                  isPlaying={music.isPlaying}
                  showImmediateMusic={!hasVisualMedia && music.autoplayBlockedSound}
                  handleTestId="post-detail-handle-line"
                  musicTestId="post-detail-music-attribution"
                  onOpenAuthor={canNavigateToAuthor ? handleOpenAuthorProfile : undefined}
                  onOpenAudioSheet={() => {
                    if (!music.playable) return;
                    if (!hasVisualMedia && (!music.isPlaying || music.isMuted || music.autoplayBlockedSound)) {
                      music.togglePlay();
                      return;
                    }
                    stopAllLocalMedia();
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
                />
              </div>
            </div>

            {music.playbackError && (
              <p role="alert" className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                {music.playbackError}
              </p>
            )}

            {/* Post Body / Inline Edit */}
            {editingPost ? (
              <form
                onSubmit={handleSavePostEdit}
                className="mt-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-slate-50 dark:bg-slate-900 p-3 space-y-2.5"
              >
                <textarea
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  rows={4}
                  maxLength={1200}
                  aria-label="Edit post text"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={savingPostEdit}
                    onClick={() => setEditingPost(false)}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPostEdit}
                    className="min-h-[38px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {savingPostEdit ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </form>
            ) : (
              post.caption && (
                <div className="mt-3 relative z-20">
                  <ExpandablePostText
                    text={post.caption}
                    maxLines={6}
                    onHashtagClick={onSelectHashtag}
                    onMentionClick={onMentionClick}
                  />
                </div>
              )
            )}

            {/* Full-width Media below text */}
            {hasMultiMedia && (
              <div className="relative mt-3.5 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-800">
                <div
                  className={`grid gap-0.5 ${
                    multiMediaItems.length === 2 ? 'grid-cols-2' : 'grid-cols-2'
                  }`}
                >
                  {multiMediaItems.slice(0, 4).map((item, idx) => (
                    <button
                      key={`${item.url}-${idx}`}
                      type="button"
                      onClick={openFullScreenViewer}
                      aria-label={`Open media ${idx + 1} full screen`}
                      className="relative aspect-square bg-slate-900 overflow-hidden cursor-pointer block"
                    >
                      {item.kind === 'video' ? (
                        <video
                          src={normalizeAssetUrl(item.url)}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={normalizeAssetUrl(item.url)}
                          alt={post.mediaTitle || `Post media ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      )}
                      {idx === 3 && multiMediaItems.length > 4 && (
                        <div className="absolute inset-0 bg-black/55 text-white font-bold text-lg flex items-center justify-center">
                          +{multiMediaItems.length - 4}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!hasMultiMedia && hasPhoto && (
              <div className="relative mt-3.5 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <button
                  type="button"
                  onClick={openFullScreenViewer}
                  aria-label="Open image full screen"
                  className="w-full block cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <img
                    src={normalizeAssetUrl(post.imageUrl!)}
                    alt={
                      sanitizeMediaTitle(post.mediaTitle) ||
                      `Photo post by ${post.authorName}`
                    }
                    className="w-full max-h-[70dvh] object-cover block"
                  />
                </button>
                {music.playable && (
                  <button
                    type="button"
                    data-testid="post-detail-photo-music-mute"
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

            {!hasMultiMedia && hasVideo && (
              <div className="relative mt-3.5 rounded-xl overflow-hidden bg-black border border-slate-200/70 dark:border-slate-800">
                {parsedVideo &&
                (parsedVideo.kind === 'youtube' || parsedVideo.kind === 'vimeo') &&
                parsedVideo.embedUrl ? (
                  <div className="aspect-video bg-black">
                    <iframe
                      src={parsedVideo.embedUrl}
                      title={parsedVideo.displayTitle}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  </div>
                ) : (
                  <div className="relative bg-black">
                    <video
                      ref={videoRef}
                      src={normalizeAssetUrl(post.videoUrl!)}
                      controls
                      muted={music.playable ? music.isMuted : undefined}
                      playsInline
                      onPlay={() => {
                        if (music.playable) return;
                        claimActivePostAudio(postSlotId, () => {
                          if (videoRef.current && !videoRef.current.paused) {
                            try {
                              videoRef.current.pause();
                            } catch {}
                          }
                        });
                      }}
                      onPause={() => {
                        if (!music.playable) releaseActivePostAudio(postSlotId);
                      }}
                      onEnded={() => {
                        if (!music.playable) releaseActivePostAudio(postSlotId);
                      }}
                      className="w-full max-h-[70dvh] bg-black block"
                    />
                    <button
                      type="button"
                      onClick={openFullScreenViewer}
                      aria-label="Open video full screen"
                      className="absolute top-2.5 right-2.5 h-8 w-8 rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    {music.playable && (
                      <button
                        type="button"
                        data-testid="post-detail-video-music-mute"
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
              </div>
            )}

            {parsedAudio && (
              <div
                data-testid="post-detail-audio-player"
                className="mt-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Music className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {post.mediaTitle ||
                      (parsedAudio.displayTitle &&
                      parsedAudio.displayTitle !== 'Audio Track'
                        ? parsedAudio.displayTitle
                        : 'Audio Note')}
                  </p>
                </div>
                <audio
                  ref={standaloneAudioRef}
                  src={parsedAudio.url}
                  controls
                  preload="metadata"
                  onPlay={() => {
                    claimActivePostAudio(postSlotId, () => {
                      if (
                        standaloneAudioRef.current &&
                        !standaloneAudioRef.current.paused
                      ) {
                        try {
                          standaloneAudioRef.current.pause();
                        } catch {}
                      }
                    });
                  }}
                  onPause={() => releaseActivePostAudio(postSlotId)}
                  onEnded={() => releaseActivePostAudio(postSlotId)}
                  className="w-full"
                />
              </div>
            )}

            {!hasUploadedMedia && parsedLink && (
              <div
                data-testid="post-detail-link-preview"
                className="mt-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 overflow-hidden"
              >
                {(parsedLink.kind === 'youtube' || parsedLink.kind === 'vimeo') &&
                parsedLink.embedUrl ? (
                  <div className="aspect-video bg-black">
                    <iframe
                      src={parsedLink.embedUrl}
                      title={parsedLink.displayTitle}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  </div>
                ) : derivedLinkMeta?.embedUrl ? (
                  <div className="aspect-video bg-black">
                    <iframe
                      src={derivedLinkMeta.embedUrl}
                      title={derivedLinkMeta.title || parsedLink.displayTitle}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  </div>
                ) : derivedLinkMeta?.imageUrl && !derivedImgFailed ? (
                  <a
                    href={parsedLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block bg-slate-100 dark:bg-slate-900 overflow-hidden"
                  >
                    <img
                      src={derivedLinkMeta.imageUrl}
                      alt={derivedLinkMeta.title || parsedLink.displayTitle}
                      onError={() => setDerivedImgFailed(true)}
                      className="w-full max-h-72 object-cover block"
                    />
                  </a>
                ) : null}
                <a
                  href={parsedLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-3.5 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                    <span className="inline-flex items-center gap-1.5 truncate uppercase tracking-wider font-semibold">
                      <Globe
                        className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                        aria-hidden="true"
                      />
                      {derivedLinkMeta?.siteName || parsedLink.hostname}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {derivedLinkMeta?.title || parsedLink.displayTitle}
                  </p>
                  {derivedLinkMeta?.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                      {derivedLinkMeta.description}
                    </p>
                  )}
                </a>
              </div>
            )}

            {/* Action row: Like, Comment, Share, Save (>= 44px tap targets) */}
            <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  data-testid="post-detail-like-button"
                  onClick={() => onToggleLike?.(post)}
                  aria-label={isLiked ? 'Unlike post' : 'Like post'}
                  className={`min-h-[44px] min-w-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    isLiked
                      ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 shrink-0 ${isLiked ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{post.likesCount}</span>
                </button>

                <button
                  type="button"
                  data-testid="post-detail-comment-button"
                  onClick={focusCommentsAndInput}
                  aria-label={`Comments (${totalCommentsCount})`}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 tabular-nums transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{totalCommentsCount}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="post-detail-share-button"
                  onClick={() => {
                    setShareStatus(null);
                    setShareOpen(true);
                  }}
                  aria-label="Share post"
                  className="min-h-[44px] min-w-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Share</span>
                </button>

                <button
                  type="button"
                  data-testid="post-detail-save-button"
                  onClick={() => onToggleBookmark?.(post.id)}
                  aria-label={isBookmarked ? 'Remove saved post' : 'Save post'}
                  className={`min-h-[44px] min-w-[44px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isBookmarked
                      ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Bookmark
                    className={`w-4 h-4 shrink-0 ${isBookmarked ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">
                    {isBookmarked ? 'Saved' : 'Save'}
                  </span>
                </button>
              </div>
            </div>
          </article>

          {error && (
            <div
              role="alert"
              className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {/* Comments Section */}
          <div ref={commentsSectionRef} data-testid="post-detail-comments-section">
            <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                Comments ({comments.length})
              </h2>

              {comments.length >= 2 && (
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
              )}
            </div>

            <div className="px-4 pb-6">
              {threadNodes.length === 0 ? (
                <div className="py-12 text-center space-y-1.5">
                  <MessageCircle
                    className="w-7 h-7 text-slate-400 mx-auto"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                    No comments yet. Be the first to share a thought.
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
              name={
                actingBusiness ? actingBusiness.displayName : currentProfile.displayName
              }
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

      {/* Full-screen Media Viewer */}
      {mediaViewerOpen && mediaEntries.length > 0 && (
        <MediaViewerModal
          open={mediaViewerOpen}
          entries={mediaEntries}
          activePostId={post.id}
          currentUserId={currentProfile.uid}
          canManageBusinessIds={canManageBusinessIds}
          likedPostIds={isLiked ? [post.id] : []}
          bookmarkedPostIds={isBookmarked ? [post.id] : []}
          onClose={() => setMediaViewerOpen(false)}
          onSelectPostId={() => {}}
          onToggleLike={onToggleLike}
          onToggleBookmark={onToggleBookmark}
          onShareToStory={onShareToStory}
          onAuthorClick={canNavigateToAuthor ? handleOpenAuthorProfile : undefined}
          onSelectHashtag={onSelectHashtag}
          onMentionClick={onMentionClick}
        />
      )}

      {/* Share Sheet */}
      {shareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share post"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-4 space-y-3"
            style={{ paddingBottom: 'calc(1rem + var(--looma-safe-bottom, 0px))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Share post
              </h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share dialog"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyPostLink()}
              className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{copiedLink ? 'Link copied' : 'Copy link'}</span>
            </button>

            {onShareToChat && shareThreads.length > 0 && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={shareSearch}
                  onChange={(e) => setShareSearch(e.target.value)}
                  placeholder="Send to chat..."
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredShareThreads.map((thread) => {
                    const alreadySent = sharedChatIds.includes(thread.id);
                    return (
                      <div
                        key={thread.id}
                        className="py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            src={thread.partnerAvatar}
                            name={thread.title}
                            size="sm"
                          />
                          <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {thread.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={alreadySent || sharingChatId === thread.id}
                          onClick={async () => {
                            setSharingChatId(thread.id);
                            try {
                              await onShareToChat(thread, post);
                              setSharedChatIds((prev) => [...prev, thread.id]);
                            } finally {
                              setSharingChatId(null);
                            }
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {alreadySent
                            ? 'Sent'
                            : sharingChatId === thread.id
                              ? 'Sending...'
                              : 'Send'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {shareStatus && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {shareStatus}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Report Post Dialog */}
      {reportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report post"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !reportingPost && setReportOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Report post
            </h3>
            {reportSubmitted ? (
              <div className="space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Thanks for letting us know. Our team will review this post.
                </p>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="w-full min-h-[42px] rounded-xl bg-blue-600 text-white text-sm font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitReport} className="space-y-3">
                <select
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value as ReportCategory)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  {REPORT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm resize-none"
                />
                {reportError && (
                  <p role="alert" className="text-xs text-rose-600">
                    {reportError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={reportingPost}
                    onClick={() => setReportOpen(false)}
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={reportingPost}
                    className="min-h-[38px] px-4 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {reportingPost ? 'Sending...' : 'Submit report'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Delete Post Confirmation Dialog */}
      {confirmDeletePost && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Delete post?"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deletingPost && setConfirmDeletePost(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Delete post?
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This post will be permanently removed.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingPost}
                onClick={() => setConfirmDeletePost(false)}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingPost}
                onClick={() => void handleConfirmDeletePost()}
                className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {deletingPost ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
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
                onClick={() => void handleConfirmDeleteComment()}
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
