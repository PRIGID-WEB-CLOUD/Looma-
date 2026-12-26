import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AtSign,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Hash,
  ImagePlus,
  Loader2,
  Music,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { BusinessProfile } from '../types/business';
import type {
  PostMusicRef,
  ResolvedMusicTrackAvailable,
} from '../types/music';
import { formatClipRange } from '../utils/musicLogic';
import type { PostCategory, PostMediaItem, UserProfile } from '../types/social';
import {
  extractFirstUrl,
  extractHashtags,
  filterCreatorsForMention,
  filterHashtags,
  getHashtagQueryAtCursor,
  getMentionQueryAtCursor,
  mergeCategoryNames,
  mergeSavedHashtags,
  parseRichUrl,
  POPULAR_HASHTAGS,
  sanitizeMediaTitle,
  sanitizeUploadedFilenameTitle,
  validatePostInput,
  type CuratedGif,
} from '../utils/socialLogic';
import {
  deleteUploadedMedia,
  uploadMediaToCloudflareR2,
} from '../services/storage';
import { Avatar } from './Avatar';
import { GalleryPicker } from './GalleryPicker';
import { GifPickerModal } from './GifPickerModal';
import { SongDiscoveryModal } from './SongDiscoveryModal';
import { VerifiedBadge } from './VerifiedBadge';
import { VoiceNoteRecorderPanel } from './VoiceNoteRecorderPanel';

export interface CreatePostExtra {
  videoUrl?: string;
  audioUrl?: string;
  linkUrl?: string;
  mediaTitle?: string;
  mediaItems?: PostMediaItem[];
  musicRef?: PostMusicRef;
  attachedProductIds?: string[];
  businessAuthor?: {
    id: string;
    slug: string;
    displayName: string;
    logoUrl: string;
    verified: boolean;
  };
}

interface StagedMediaEntry {
  localId: string;
  kind: 'image' | 'video' | 'audio';
  previewUrl: string;
  uploadedUrl?: string;
  title?: string;
  file?: File;
  status: 'uploading' | 'ready' | 'error';
  progress: number;
  error?: string;
  isObjectUrl?: boolean;
  abortController?: AbortController;
}

export interface CreatePostScreenProps {
  profile: UserProfile;
  activeBusinessProfile?: BusinessProfile | null;
  canPublishAsBusiness?: boolean;
  communityUsers?: UserProfile[];
  savedHashtags?: string[];
  categories?: PostCategory[];
  voiceNotesEnabled?: boolean;
  initialMode?: 'text' | 'voice';
  initialPanel?: 'gallery' | null;
  initialMusic?: {
    ref: PostMusicRef;
    preview: ResolvedMusicTrackAvailable;
    openClipPicker?: boolean;
  } | null;
  onSaveHashtag?: (tag: string) => void | Promise<void>;
  onBack: () => void;
  onCreatePost: (
    caption: string,
    category: PostCategory,
    imageUrl: string,
    extra?: CreatePostExtra
  ) => Promise<void>;
}

const CHARACTER_LIMIT = 1200;
const CHARACTER_WARN_THRESHOLD = 1000;
const MAX_MEDIA_ITEMS = 8;

export function CreatePostScreen({
  profile,
  activeBusinessProfile = null,
  canPublishAsBusiness = Boolean(activeBusinessProfile),
  communityUsers = [],
  savedHashtags = [],
  categories = [],
  voiceNotesEnabled = false,
  initialMode = 'text',
  initialPanel = null,
  initialMusic = null,
  onSaveHashtag,
  onBack,
  onCreatePost,
}: CreatePostScreenProps) {
  const categoryOptions = useMemo(
    () => mergeCategoryNames(categories),
    [categories]
  );

  const [caption, setCaption] = useState('');
  const [cursorPos, setCursorPos] = useState(0);
  // Category must NOT be preselected; only saved if user explicitly picks one
  const [selectedCategory, setSelectedCategory] = useState<PostCategory>('');
  const [categoryExpanded, setCategoryExpanded] = useState(false);

  const [stagedMedia, setStagedMedia] = useState<StagedMediaEntry[]>([]);
  const [attachedMusicRef, setAttachedMusicRef] = useState<PostMusicRef | null>(
    () => initialMusic?.ref || null
  );
  const [attachedMusicPreview, setAttachedMusicPreview] =
    useState<ResolvedMusicTrackAvailable | null>(
      () => initialMusic?.preview || null
    );

  const [galleryOpen, setGalleryOpen] = useState<boolean>(
    () => initialPanel === 'gallery'
  );
  const [voicePanelOpen, setVoicePanelOpen] = useState<boolean>(
    () => initialMode === 'voice'
  );
  const [musicModalOpen, setMusicModalOpen] = useState<boolean>(
    () => Boolean(initialMusic?.openClipPicker)
  );
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

  const [dismissedCaptionUrl, setDismissedCaptionUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Keyboard-aware height tracking via visualViewport
  const [viewportHeight, setViewportHeight] = useState<number | null>(() =>
    typeof window !== 'undefined' && window.visualViewport
      ? Math.round(window.visualViewport.height)
      : null
  );

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const stagedMediaRef = useRef<StagedMediaEntry[]>([]);
  stagedMediaRef.current = stagedMedia;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const sync = () => {
      setViewportHeight(Math.round(vv.height));
    };
    sync();
    vv.addEventListener('resize', sync);
    vv.addEventListener('scroll', sync);
    return () => {
      vv.removeEventListener('resize', sync);
      vv.removeEventListener('scroll', sync);
    };
  }, []);

  // Hydrate initialMusic if changed while mounted
  useEffect(() => {
    if (!initialMusic) return;
    setAttachedMusicRef(initialMusic.ref);
    setAttachedMusicPreview(initialMusic.preview);
    if (initialMusic.openClipPicker) {
      setMusicModalOpen(true);
    }
  }, [initialMusic]);

  // Auto-focus textarea when opened in text mode without sub-sheets
  useEffect(() => {
    if (initialMode === 'text' && initialPanel !== 'gallery' && !initialMusic?.openClipPicker) {
      const timer = window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [initialMode, initialPanel, initialMusic?.openClipPicker]);

  // Sync gallery/voice mode when route params update on mount
  useEffect(() => {
    if (initialPanel === 'gallery') setGalleryOpen(true);
  }, [initialPanel]);
  useEffect(() => {
    if (initialMode === 'voice') setVoicePanelOpen(true);
  }, [initialMode]);

  // Auto-grow caption textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(110, el.scrollHeight)}px`;
  }, [caption]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const item of stagedMediaRef.current) {
        item.abortController?.abort();
        if (item.isObjectUrl && item.previewUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(item.previewUrl);
          } catch {
            // ignore
          }
        }
      }
    };
  }, []);

  const activeBusinessAuthor =
    canPublishAsBusiness && activeBusinessProfile ? activeBusinessProfile : null;

  const mentionMatch = useMemo(
    () => getMentionQueryAtCursor(caption, cursorPos),
    [caption, cursorPos]
  );
  const hashtagMatch = useMemo(
    () => getHashtagQueryAtCursor(caption, cursorPos),
    [caption, cursorPos]
  );
  const mentionSuggestions = useMemo(() => {
    if (!mentionMatch) return [];
    return filterCreatorsForMention(mentionMatch.query, communityUsers);
  }, [mentionMatch, communityUsers]);
  const allAvailableHashtags = useMemo(
    () => mergeSavedHashtags(POPULAR_HASHTAGS, savedHashtags),
    [savedHashtags]
  );
  const hashtagSuggestions = useMemo(() => {
    if (!hashtagMatch) return [];
    return filterHashtags(hashtagMatch.query, allAvailableHashtags);
  }, [hashtagMatch, allAvailableHashtags]);

  const captionDetectedUrl = extractFirstUrl(caption);
  const derivedLinkPreview = useMemo(() => {
    if (
      !captionDetectedUrl ||
      captionDetectedUrl === dismissedCaptionUrl ||
      stagedMedia.length > 0
    ) {
      return null;
    }
    return parseRichUrl(captionDetectedUrl);
  }, [captionDetectedUrl, dismissedCaptionUrl, stagedMedia.length]);

  const isUploadingAny = stagedMedia.some((m) => m.status === 'uploading');
  const hasReadyMedia = stagedMedia.some((m) => m.status === 'ready' && m.uploadedUrl);
  const hasAnyErrorMedia = stagedMedia.some((m) => m.status === 'error');

  const isDirty = Boolean(
    caption.trim() ||
      stagedMedia.length > 0 ||
      attachedMusicRef ||
      selectedCategory
  );

  const cleanupUnpublishedUploads = useCallback(() => {
    for (const item of stagedMediaRef.current) {
      item.abortController?.abort();
      if (item.uploadedUrl && !item.uploadedUrl.startsWith('data:') && !item.uploadedUrl.startsWith('blob:')) {
        void deleteUploadedMedia(item.uploadedUrl).catch(() => {});
      }
      if (item.isObjectUrl && item.previewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(item.previewUrl);
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const handleConfirmDiscard = useCallback(() => {
    setDiscardDialogOpen(false);
    cleanupUnpublishedUploads();
    onBack();
  }, [cleanupUnpublishedUploads, onBack]);

  const requestCloseComposer = useCallback(() => {
    if (submitting) return;
    if (isDirty) {
      setDiscardDialogOpen(true);
      return;
    }
    cleanupUnpublishedUploads();
    onBack();
  }, [cleanupUnpublishedUploads, isDirty, onBack, submitting]);

  // Android hardware back button handling
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as Window & {
      Capacitor?: { isNativePlatform?: () => boolean };
    };
    if (!win.Capacitor?.isNativePlatform?.()) return;

    let disposed = false;
    let handlePromise: Promise<{ remove: () => Promise<void> }> | undefined;
    try {
      handlePromise = import('@capacitor/app').then(({ App }) => {
        if (disposed) return { remove: async () => {} };
        return App.addListener('backButton', () => {
          if (discardDialogOpen) {
            setDiscardDialogOpen(false);
            return;
          }
          if (musicModalOpen) {
            setMusicModalOpen(false);
            return;
          }
          if (gifPickerOpen) {
            setGifPickerOpen(false);
            return;
          }
          if (galleryOpen) {
            setGalleryOpen(false);
            return;
          }
          if (voicePanelOpen) {
            setVoicePanelOpen(false);
            return;
          }
          requestCloseComposer();
        });
      });
    } catch {
      // ignore if Capacitor App plugin unavailable
    }

    return () => {
      disposed = true;
      void handlePromise?.then((h) => h.remove()).catch(() => {});
    };
  }, [
    discardDialogOpen,
    galleryOpen,
    gifPickerOpen,
    musicModalOpen,
    requestCloseComposer,
    voicePanelOpen,
  ]);

  const runUploadForEntry = (entryId: string, file: File) => {
    const controller = new AbortController();
    setStagedMedia((prev) =>
      prev.map((m) =>
        m.localId === entryId
          ? {
              ...m,
              status: 'uploading',
              progress: 4,
              error: undefined,
              abortController: controller,
            }
          : m
      )
    );

    void uploadMediaToCloudflareR2(file, 'posts', {
      signal: controller.signal,
      onProgress: (pct) => {
        setStagedMedia((prev) =>
          prev.map((m) =>
            m.localId === entryId && m.status === 'uploading'
              ? { ...m, progress: pct }
              : m
          )
        );
      },
    })
      .then((uploaded) => {
        setStagedMedia((prev) =>
          prev.map((m) =>
            m.localId === entryId
              ? {
                  ...m,
                  kind: uploaded.kind,
                  uploadedUrl: uploaded.url,
                  status: 'ready',
                  progress: 100,
                  error: undefined,
                  abortController: undefined,
                }
              : m
          )
        );
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const message =
          err instanceof Error ? err.message : 'Upload failed. Check your connection and retry.';
        setStagedMedia((prev) =>
          prev.map((m) =>
            m.localId === entryId
              ? {
                  ...m,
                  status: 'error',
                  progress: 0,
                  error: message,
                  abortController: undefined,
                }
              : m
          )
        );
      });
  };

  const enqueueFiles = (files: File[]) => {
    setError(null);
    const availableSlots = Math.max(0, MAX_MEDIA_ITEMS - stagedMediaRef.current.length);
    const incoming = files.slice(0, availableSlots);
    if (incoming.length === 0) return;

    const newEntries: StagedMediaEntry[] = incoming.map((file) => {
      const lowerName = file.name.toLowerCase();
      const isVideo =
        file.type.startsWith('video/') ||
        /\.(mp4|mov|webm|m4v|ogv)$/.test(lowerName);
      const isAudio =
        file.type.startsWith('audio/') ||
        /\.(mp3|wav|ogg|m4a|aac|flac)$/.test(lowerName);
      const kind: 'image' | 'video' | 'audio' = isAudio
        ? 'audio'
        : isVideo
          ? 'video'
          : 'image';
      const localId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const previewUrl = URL.createObjectURL(file);
      return {
        localId,
        kind,
        previewUrl,
        title: isAudio ? sanitizeUploadedFilenameTitle(file.name) : sanitizeMediaTitle(file.name),
        file,
        status: 'uploading',
        progress: 0,
        isObjectUrl: true,
      };
    });

    // If attaching audio, keep single audio cleanly or replace non-audio if needed
    setStagedMedia((prev) => {
      const hasAudioIncoming = newEntries.some((e) => e.kind === 'audio');
      if (hasAudioIncoming) {
        for (const old of prev) {
          old.abortController?.abort();
          if (old.uploadedUrl) void deleteUploadedMedia(old.uploadedUrl).catch(() => {});
          if (old.isObjectUrl && old.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(old.previewUrl);
          }
        }
        return [newEntries[0]];
      }
      const nonAudioPrev = prev.filter((item) => item.kind !== 'audio');
      return [...nonAudioPrev, ...newEntries].slice(0, MAX_MEDIA_ITEMS);
    });

    for (const entry of newEntries) {
      if (entry.file) {
        runUploadForEntry(entry.localId, entry.file);
      }
    }
  };

  const handleRemoveStagedItem = (localId: string) => {
    setStagedMedia((prev) => {
      const target = prev.find((m) => m.localId === localId);
      if (target) {
        target.abortController?.abort();
        if (target.uploadedUrl && !target.uploadedUrl.startsWith('data:') && !target.uploadedUrl.startsWith('blob:')) {
          void deleteUploadedMedia(target.uploadedUrl).catch(() => {});
        }
        if (target.isObjectUrl && target.previewUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(target.previewUrl);
          } catch {
            // ignore
          }
        }
      }
      return prev.filter((m) => m.localId !== localId);
    });
  };

  const handleRetryStagedItem = (localId: string) => {
    const target = stagedMediaRef.current.find((m) => m.localId === localId);
    if (!target?.file) return;
    runUploadForEntry(localId, target.file);
  };

  const handleSelectGif = (gif: CuratedGif) => {
    setError(null);
    const entry: StagedMediaEntry = {
      localId: `gif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'image',
      previewUrl: gif.url,
      uploadedUrl: gif.url,
      title: sanitizeMediaTitle(gif.title || 'GIF'),
      status: 'ready',
      progress: 100,
    };
    setStagedMedia((prev) => [
      ...prev.filter((item) => item.kind !== 'audio').slice(0, MAX_MEDIA_ITEMS - 1),
      entry,
    ]);
    setGifPickerOpen(false);
  };

  const insertTokenAtMatch = (
    startIndex: number,
    endIndex: number,
    tokenText: string
  ) => {
    const before = caption.slice(0, startIndex);
    const after = caption.slice(endIndex);
    const needsSpace = after.length === 0 || !after.startsWith(' ');
    const insertion = `${tokenText}${needsSpace ? ' ' : ''}`;
    const nextCaption = `${before}${insertion}${after}`;
    const nextPos = before.length + insertion.length;
    setCaption(nextCaption);
    setCursorPos(nextPos);
    window.setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(nextPos, nextPos);
    }, 0);
  };

  const insertPrefixAtCursor = (prefix: '@' | '#') => {
    const before = caption.slice(0, cursorPos);
    const after = caption.slice(cursorPos);
    const space = before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n') ? ' ' : '';
    const next = `${before}${space}${prefix}${after}`;
    const nextPos = before.length + space.length + 1;
    setCaption(next);
    setCursorPos(nextPos);
    window.setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(nextPos, nextPos);
    }, 0);
  };

  const canSubmit =
    !submitting &&
    !isUploadingAny &&
    !hasAnyErrorMedia &&
    Boolean(
      caption.trim() ||
        hasReadyMedia ||
        (captionDetectedUrl && captionDetectedUrl !== dismissedCaptionUrl) ||
        attachedMusicRef
    );

  const handleSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;

    const readyItems = stagedMedia
      .filter((m) => m.status === 'ready' && m.uploadedUrl)
      .map<PostMediaItem>((m) => ({
        url: m.uploadedUrl!,
        kind: m.kind,
        ...(m.title ? { title: m.title } : {}),
      }));

    let finalImageUrl = readyItems.find((i) => i.kind === 'image')?.url || '';
    let finalVideoUrl = readyItems.find((i) => i.kind === 'video')?.url || '';
    let finalAudioUrl = readyItems.find((i) => i.kind === 'audio')?.url || '';
    let finalLinkUrl = '';
    let finalMediaTitle = readyItems.find((i) => i.title)?.title || '';

    if (
      readyItems.length === 0 &&
      captionDetectedUrl &&
      captionDetectedUrl !== dismissedCaptionUrl
    ) {
      const detectedParsed = parseRichUrl(captionDetectedUrl);
      if (detectedParsed) {
        if (
          detectedParsed.kind === 'youtube' ||
          detectedParsed.kind === 'vimeo' ||
          detectedParsed.kind === 'video'
        ) {
          finalVideoUrl = detectedParsed.url;
        } else if (detectedParsed.kind === 'audio') {
          finalAudioUrl = detectedParsed.url;
        } else if (detectedParsed.kind === 'image') {
          finalImageUrl = detectedParsed.url;
        } else {
          finalLinkUrl = detectedParsed.url;
        }
        if (!finalMediaTitle) {
          finalMediaTitle = sanitizeMediaTitle(
            derivedLinkPreview?.displayTitle || detectedParsed.displayTitle
          );
        }
      }
    }

    const hasAttachment = Boolean(
      readyItems.length > 0 ||
        finalImageUrl ||
        finalVideoUrl ||
        finalAudioUrl ||
        finalLinkUrl ||
        attachedMusicRef
    );
    const check = validatePostInput(
      caption,
      selectedCategory,
      hasAttachment,
      categoryOptions
    );
    if (!check.valid) {
      setError(check.error || 'Write text or attach media before posting.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onCreatePost(caption, selectedCategory, finalImageUrl, {
        videoUrl: finalVideoUrl,
        audioUrl: finalAudioUrl,
        linkUrl: finalLinkUrl,
        mediaTitle: finalMediaTitle,
        ...(readyItems.length > 1 ? { mediaItems: readyItems } : {}),
        ...(attachedMusicRef ? { musicRef: attachedMusicRef } : {}),
        ...(activeBusinessAuthor
          ? {
              businessAuthor: {
                id: activeBusinessAuthor.id,
                slug: activeBusinessAuthor.slug,
                displayName: activeBusinessAuthor.displayName,
                logoUrl: activeBusinessAuthor.logoUrl,
                verified: activeBusinessAuthor.verified,
              },
            }
          : {}),
      });

      if (onSaveHashtag) {
        for (const tag of extractHashtags(caption)) {
          void onSaveHashtag(tag);
        }
      }

      onBack();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to publish post right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const nearLimit = caption.length >= CHARACTER_WARN_THRESHOLD;
  const remainingChars = CHARACTER_LIMIT - caption.length;

  return (
    <div
      data-testid="create-post-screen"
      style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
      className="fixed inset-x-0 top-0 z-50 h-[100dvh] bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden"
    >
      {/* Top Header: X | Create post | Post */}
      <header className="looma-safe-header-bar shrink-0 h-14 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 flex items-center justify-between gap-3 bg-white dark:bg-slate-950">
        <button
          type="button"
          onClick={requestCloseComposer}
          aria-label="Close create post"
          data-testid="create-post-close-btn"
          className="min-h-[44px] min-w-[44px] -ml-1 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        <h1 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
          {activeBusinessAuthor
            ? `Create post · ${activeBusinessAuthor.displayName}`
            : 'Create post'}
        </h1>

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!canSubmit}
          data-testid="create-post-submit-btn"
          className="min-h-[38px] px-4 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors shrink-0"
        >
          {submitting && (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          )}
          <span>{submitting ? 'Posting...' : 'Post'}</span>
        </button>
      </header>

      {/* Scrollable Composer Body */}
      <form
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 max-w-2xl w-full mx-auto"
      >
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-900 dark:text-red-200"
          >
            {error}
          </div>
        )}

        {/* Author Row */}
        <div className="flex items-center gap-3">
          <Avatar
            src={
              activeBusinessAuthor
                ? activeBusinessAuthor.logoUrl
                : profile.avatarUrl
            }
            name={
              activeBusinessAuthor
                ? activeBusinessAuthor.displayName
                : profile.displayName
            }
            size="md"
            shape={activeBusinessAuthor ? 'business' : 'circle'}
          />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 max-w-full">
              <span className="truncate">
                {activeBusinessAuthor
                  ? activeBusinessAuthor.displayName
                  : profile.displayName}
              </span>
              {(activeBusinessAuthor?.verified || profile.isVerified) && (
                <VerifiedBadge size={14} />
              )}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              @{activeBusinessAuthor ? activeBusinessAuthor.slug : profile.handle}
            </p>
          </div>
        </div>

        {/* Auto-growing Caption Textbox */}
        <div className="relative space-y-2">
          <label htmlFor="create-post-caption-textarea" className="sr-only">
            Post caption
          </label>
          <textarea
            ref={textareaRef}
            id="create-post-caption-textarea"
            autoFocus={
              initialMode === 'text' &&
              initialPanel !== 'gallery' &&
              !initialMusic?.openClipPicker
            }
            rows={4}
            value={caption}
            onChange={(e) => {
              setCaption(e.target.value);
              setCursorPos(e.target.selectionStart || 0);
            }}
            onSelect={(e) => setCursorPos(e.currentTarget.selectionStart || 0)}
            placeholder={
              activeBusinessAuthor
                ? `Share an update as ${activeBusinessAuthor.displayName}...`
                : `What's on your mind, ${profile.displayName.split(' ')[0]}?`
            }
            maxLength={CHARACTER_LIMIT}
            className="w-full min-h-[110px] py-1 bg-transparent text-base sm:text-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none"
          />

          {nearLimit && (
            <div className="flex justify-end">
              <span
                data-testid="create-post-char-counter"
                className={`text-xs font-medium tabular-nums ${
                  remainingChars <= 0
                    ? 'text-red-600 dark:text-red-400'
                    : remainingChars <= 100
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {caption.length}/{CHARACTER_LIMIT}
              </span>
            </div>
          )}

          {mentionMatch && mentionSuggestions.length > 0 && (
            <div
              role="listbox"
              aria-label="Mention suggestions"
              className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden divide-y divide-slate-100 dark:divide-slate-800"
            >
              {mentionSuggestions.map((user) => (
                <button
                  key={user.uid}
                  type="button"
                  role="option"
                  onClick={() =>
                    insertTokenAtMatch(
                      mentionMatch.startIndex,
                      cursorPos,
                      `@${user.handle}`
                    )
                  }
                  className="w-full px-3.5 py-2.5 flex items-center gap-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <Avatar src={user.avatarUrl} name={user.displayName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 max-w-full">
                      <span className="truncate">{user.displayName}</span>
                      {user.isVerified && <VerifiedBadge size={12} />}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      @{user.handle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {!mentionMatch && hashtagMatch && hashtagSuggestions.length > 0 && (
            <div
              role="listbox"
              aria-label="Hashtag suggestions"
              className="flex flex-wrap gap-1.5 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg"
            >
              {hashtagSuggestions.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  role="option"
                  onClick={() =>
                    insertTokenAtMatch(
                      hashtagMatch.startIndex,
                      cursorPos,
                      `#${tag}`
                    )
                  }
                  className="min-h-[32px] px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-100 dark:hover:bg-blue-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer transition-colors"
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Voice-note recorder panel when opened via Feed mic or Voice mode */}
        {voicePanelOpen && (
          <VoiceNoteRecorderPanel
            autoStart={initialMode === 'voice'}
            onAttachAudioFile={(audioFile) => {
              setVoicePanelOpen(false);
              enqueueFiles([audioFile]);
            }}
            onClose={() => setVoicePanelOpen(false)}
          />
        )}

        {/* Attached Music Banner */}
        {attachedMusicRef && attachedMusicPreview && (
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 bg-slate-800">
                <img
                  src={attachedMusicPreview.coverUrl}
                  alt={attachedMusicPreview.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                  <Music className="w-4 h-4 text-cyan-300" />
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {attachedMusicPreview.title}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate tabular-nums">
                  {attachedMusicPreview.artist} ·{' '}
                  {formatClipRange(
                    attachedMusicRef.clipStartSeconds,
                    attachedMusicRef.clipEndSeconds
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMusicModalOpen(true)}
                className="min-h-[34px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Change
              </button>
              <button
                type="button"
                onClick={() => {
                  setAttachedMusicRef(null);
                  setAttachedMusicPreview(null);
                }}
                aria-label="Remove attached song"
                className="min-h-[34px] min-w-[34px] rounded-xl text-slate-500 hover:text-red-500 hover:bg-white/70 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Attached Media Preview Grid (replaces Add media row once attached) */}
        {stagedMedia.length > 0 ? (
          <div data-testid="create-post-media-grid" className="space-y-2.5">
            <div
              className={
                stagedMedia.length === 1
                  ? 'grid grid-cols-1 gap-2'
                  : 'grid grid-cols-2 gap-2'
              }
            >
              {stagedMedia.map((item) => (
                <div
                  key={item.localId}
                  className={`relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 ${
                    item.kind === 'audio'
                      ? 'p-4'
                      : stagedMedia.length === 1
                        ? 'max-h-80'
                        : 'aspect-square'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleRemoveStagedItem(item.localId)}
                    aria-label="Remove media item"
                    data-testid={`remove-media-item-${item.localId}`}
                    className="absolute top-2.5 right-2.5 z-20 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center cursor-pointer shadow-md"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {item.kind === 'image' && (
                    <img
                      src={item.uploadedUrl || item.previewUrl}
                      alt={item.title || 'Selected photo'}
                      referrerPolicy="no-referrer"
                      className={`w-full ${
                        stagedMedia.length === 1 ? 'max-h-80 object-contain' : 'h-full object-cover'
                      }`}
                    />
                  )}

                  {item.kind === 'video' && (
                    <video
                      src={item.uploadedUrl || item.previewUrl}
                      controls
                      playsInline
                      className={`w-full ${
                        stagedMedia.length === 1 ? 'max-h-80 object-contain' : 'h-full object-cover'
                      }`}
                    />
                  )}

                  {item.kind === 'audio' && (
                    <div className="space-y-2 pr-8">
                      <div className="flex items-center gap-2 text-white">
                        <Music className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
                        <span className="text-sm font-semibold truncate">
                          {item.title || 'Audio track'}
                        </span>
                      </div>
                      <audio
                        src={item.uploadedUrl || item.previewUrl}
                        controls
                        className="w-full"
                      />
                    </div>
                  )}

                  {item.status === 'uploading' && (
                    <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center gap-2 px-4 text-white">
                      <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                      <div className="w-full max-w-[160px] h-1.5 rounded-full bg-white/25 overflow-hidden">
                        <div
                          className="h-full bg-blue-500 transition-all"
                          style={{ width: `${Math.max(8, item.progress)}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-semibold tabular-nums">
                        Uploading {item.progress}%
                      </span>
                    </div>
                  )}

                  {item.status === 'error' && (
                    <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2 px-4 text-center text-white">
                      <p className="text-xs text-red-200 line-clamp-2">
                        {item.error || 'Upload failed'}
                      </p>
                      {item.file && (
                        <button
                          type="button"
                          onClick={() => handleRetryStagedItem(item.localId)}
                          data-testid={`retry-media-item-${item.localId}`}
                          className="min-h-[34px] px-3.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {stagedMedia[0]?.kind !== 'audio' && stagedMedia.length < MAX_MEDIA_ITEMS && (
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add more</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Rich link preview when a URL is detected in caption */}
            {captionDetectedUrl && captionDetectedUrl !== dismissedCaptionUrl && (
              <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 p-3 pr-12 text-white">
                <button
                  type="button"
                  onClick={() => setDismissedCaptionUrl(captionDetectedUrl)}
                  aria-label="Dismiss link preview"
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0">
                    <ExternalLink className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {derivedLinkPreview?.displayTitle || captionDetectedUrl}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {captionDetectedUrl}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Empty state: compact single row that opens Gallery */}
            {!voicePanelOpen && (
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                data-testid="create-post-empty-media-row"
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                  <ImagePlus className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                  <span>
                    {voiceNotesEnabled
                      ? 'Add photo, video, or audio'
                      : 'Add photo or video'}
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              </button>
            )}
          </>
        )}

        {/* Collapsed Optional Category Row (no preselected category) */}
        {categoryOptions.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <button
              type="button"
              onClick={() => setCategoryExpanded((open) => !open)}
              aria-expanded={categoryExpanded}
              data-testid="create-post-category-row"
              className="w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60 cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <Tag className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                <span>Category</span>
              </span>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className={selectedCategory ? 'text-blue-600 dark:text-blue-400' : ''}>
                  {selectedCategory || 'Optional'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${
                    categoryExpanded ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </span>
            </button>

            {categoryExpanded && (
              <div
                role="radiogroup"
                aria-label="Choose optional category"
                className="px-3.5 pb-3 pt-1 flex flex-wrap gap-1.5 border-t border-slate-100 dark:border-slate-800"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedCategory === ''}
                  onClick={() => {
                    setSelectedCategory('');
                    setCategoryExpanded(false);
                  }}
                  className={`min-h-[32px] px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    selectedCategory === ''
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  None
                </button>
                {categoryOptions.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setSelectedCategory(active ? '' : cat);
                        setCategoryExpanded(false);
                      }}
                      className={`min-h-[32px] px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </form>

      {/* Bottom Toolbar above Keyboard & Android Gesture Bar */}
      <footer className="looma-safe-footer-bar shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-2xl mx-auto px-2 sm:px-6 pt-2 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            aria-label="Photo or video"
            data-testid="create-toolbar-photo-video"
            className="flex-1 min-h-[44px] px-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
          >
            <ImagePlus className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline truncate">Photo/Video</span>
          </button>

          <button
            type="button"
            onClick={() => setMusicModalOpen(true)}
            aria-label="Attach music"
            data-testid="create-toolbar-music"
            className={`flex-1 min-h-[44px] px-2 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              attachedMusicRef
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
            }`}
          >
            <Music className="w-5 h-5 text-cyan-500 shrink-0" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline truncate">Music</span>
          </button>

          <button
            type="button"
            onClick={() => setGifPickerOpen(true)}
            aria-label="Choose GIF"
            data-testid="create-toolbar-gif"
            className="flex-1 min-h-[44px] px-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors"
          >
            <Sparkles className="w-5 h-5 text-pink-500 shrink-0" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline">GIF</span>
          </button>

          <button
            type="button"
            onClick={() => insertPrefixAtCursor('@')}
            aria-label="Mention someone"
            data-testid="create-toolbar-mention"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center cursor-pointer transition-colors"
          >
            <AtSign className="w-5 h-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => insertPrefixAtCursor('#')}
            aria-label="Add hashtag"
            data-testid="create-toolbar-hashtag"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center cursor-pointer transition-colors"
          >
            <Hash className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </footer>

      <GalleryPicker
        open={galleryOpen}
        maxSelect={Math.max(1, MAX_MEDIA_ITEMS - stagedMedia.filter((m) => m.kind !== 'audio').length)}
        onClose={() => setGalleryOpen(false)}
        onConfirmFiles={(files) => enqueueFiles(files)}
        onPickAudioFile={(audioFile) => enqueueFiles([audioFile])}
      />

      <GifPickerModal
        open={gifPickerOpen}
        onClose={() => setGifPickerOpen(false)}
        onSelectGif={handleSelectGif}
      />

      <SongDiscoveryModal
        open={musicModalOpen}
        mode="post"
        initialPostMusicRef={attachedMusicRef}
        initialPreviewTrack={
          attachedMusicPreview &&
          attachedMusicRef &&
          attachedMusicPreview.trackId === attachedMusicRef.trackId
            ? attachedMusicPreview
            : null
        }
        onClose={() => setMusicModalOpen(false)}
        onSelectPostMusicRef={(ref, preview) => {
          setAttachedMusicRef(ref);
          setAttachedMusicPreview(preview);
        }}
      />

      {/* Discard unsaved changes confirmation */}
      {discardDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-post-title"
          data-testid="discard-post-confirm"
          className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <div className="space-y-1">
              <h2 id="discard-post-title" className="font-display text-base font-bold text-slate-900 dark:text-white">
                Discard post?
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Your unsaved text and attachments will be lost.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDiscardDialogOpen(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={handleConfirmDiscard}
                data-testid="confirm-discard-post-btn"
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
