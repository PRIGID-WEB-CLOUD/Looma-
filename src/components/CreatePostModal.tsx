import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  AtSign,
  ExternalLink,
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Music,
  Play,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { BusinessProfile } from '../types/business';
import type { AttachedMusicTrack } from '../types/music';
import type { PostCategory, UserProfile } from '../types/social';
import {
  extractFirstUrl,
  extractHashtags,
  filterCreatorsForMention,
  filterHashtags,
  getHashtagQueryAtCursor,
  getMentionQueryAtCursor,
  mergeCategoryNames,
  mergeSavedHashtags,
  normalizeHashtag,
  parseRichUrl,
  POPULAR_HASHTAGS,
  sanitizeMediaTitle,
  sanitizeUploadedFilenameTitle,
  validatePostInput,
  type CuratedGif,
} from '../utils/socialLogic';
import {
  fetchDerivedLinkPreview,
  type LinkPreviewMetadata,
} from '../utils/linkPreviewLogic';
import {
  deleteUploadedMedia,
  uploadMediaToCloudflareR2,
} from '../services/storage';
import { Avatar } from './Avatar';
import { GifPickerModal } from './GifPickerModal';
import { VerifiedBadge } from './VerifiedBadge';
import { SongDiscoveryModal } from './SongDiscoveryModal';

const DEFAULT_CATEGORY: PostCategory = 'General';

export interface CreatePostExtra {
  videoUrl?: string;
  audioUrl?: string;
  linkUrl?: string;
  mediaTitle?: string;
  musicTrack?: AttachedMusicTrack;
  attachedProductIds?: string[];
  businessAuthor?: {
    id: string;
    slug: string;
    displayName: string;
    logoUrl: string;
    verified: boolean;
  };
}

interface CreatePostModalProps {
  open: boolean;
  userProfile: UserProfile;
  activeBusinessProfile?: BusinessProfile | null;
  canPublishAsBusiness?: boolean;
  availableCategories?: PostCategory[];
  voiceNotesEnabled?: boolean;
  onClose: () => void;
  onCreatePost: (
    caption: string,
    category: PostCategory,
    imageUrl: string,
    extra?: CreatePostExtra
  ) => Promise<void>;
  onOpenLegal?: (docId: string) => void;
}

export function CreatePostModal({
  open,
  userProfile,
  activeBusinessProfile = null,
  canPublishAsBusiness = Boolean(activeBusinessProfile),
  availableCategories = [],
  voiceNotesEnabled = false,
  onClose,
  onCreatePost,
  onOpenLegal,
}: CreatePostModalProps) {
  const categoryOptions = useMemo(
    () => mergeCategoryNames(availableCategories),
    [availableCategories]
  );

  const [caption, setCaption] = useState('');
  const [cursorPos, setCursorPos] = useState(0);
  const [category, setCategory] = useState<PostCategory>(
    () => categoryOptions[0] || DEFAULT_CATEGORY
  );

  useEffect(() => {
    if (categoryOptions.length > 0 && !categoryOptions.includes(category)) {
      setCategory(categoryOptions[0]);
    } else if (categoryOptions.length === 0 && category !== DEFAULT_CATEGORY) {
      setCategory(DEFAULT_CATEGORY);
    }
  }, [category, categoryOptions]);

  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [mediaTitle, setMediaTitle] = useState('');
  const [attachedMusicTrack, setAttachedMusicTrack] = useState<AttachedMusicTrack | null>(null);
  const [musicModalOpen, setMusicModalOpen] = useState(false);

  const [dismissedCaptionUrl, setDismissedCaptionUrl] = useState<string | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [identitySwitchWarning, setIdentitySwitchWarning] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevAuthorKeyRef = useRef<string>('');

  const activeBusinessAuthor =
    canPublishAsBusiness && activeBusinessProfile ? activeBusinessProfile : null;

  const currentAuthorKey = activeBusinessAuthor
    ? `biz:${activeBusinessAuthor.id}`
    : `user:${userProfile.uid}`;

  useEffect(() => {
    if (!open) {
      prevAuthorKeyRef.current = currentAuthorKey;
      setIdentitySwitchWarning(false);
      return;
    }
    if (prevAuthorKeyRef.current && prevAuthorKeyRef.current !== currentAuthorKey) {
      const isDirty = Boolean(caption.trim() || imageUrl || videoUrl || audioUrl || attachedMusicTrack);
      if (isDirty) {
        setIdentitySwitchWarning(true);
      }
      prevAuthorKeyRef.current = currentAuthorKey;
    }
  }, [open, currentAuthorKey, caption, imageUrl, videoUrl, audioUrl, attachedMusicTrack]);

  useEffect(() => {
    if (!open) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(160, Math.max(72, el.scrollHeight))}px`;
  }, [caption, open]);

  if (!open) return null;

  const handleClose = () => {
    cleanupStagedUrls([imageUrl, videoUrl, audioUrl]);
    setCaption('');
    setImageUrl('');
    setVideoUrl('');
    setAudioUrl('');
    setMediaTitle('');
    setAttachedMusicTrack(null);
    setMusicModalOpen(false);
    setDismissedCaptionUrl(null);
    setError(null);
    setIdentitySwitchWarning(false);
    onClose();
  };

  const cleanupStagedUrls = (urls: string[]) => {
    for (const u of urls) {
      if (u && !u.startsWith('data:') && !u.startsWith('blob:')) {
        void deleteUploadedMedia(u).catch(() => {});
      }
    }
  };

  const uploadFileObject = async (file: File) => {
    setError(null);
    setUploading(true);
    setUploadProgress(0);
    try {
      const isVid = file.type.startsWith('video/');
      const isAud = file.type.startsWith('audio/');
      const folder = isVid ? 'videos' : isAud ? 'audio' : 'posts';

      const previousUrls = [imageUrl, videoUrl, audioUrl].filter(Boolean);
      const uploaded = await uploadMediaToCloudflareR2(file, folder, {
        onProgress: (pct) => setUploadProgress(pct),
      });

      cleanupStagedUrls(previousUrls);

      if (uploaded.kind === 'video') {
        setVideoUrl(uploaded.url);
        setImageUrl('');
        setAudioUrl('');
      } else if (uploaded.kind === 'audio') {
        setAudioUrl(uploaded.url);
        setMediaTitle(sanitizeUploadedFilenameTitle(file.name));
        setImageUrl('');
        setVideoUrl('');
      } else {
        setImageUrl(uploaded.url);
        setVideoUrl('');
        setAudioUrl('');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Upload failed. Please try again.'
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadFileObject(file);
  };

  const handleTriggerMediaKeyDown = (e: KeyboardEvent<HTMLLabelElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!uploading) fileInputRef.current?.click();
    }
  };

  const captionDetectedUrl = extractFirstUrl(caption);
  const derivedLinkPreview = useMemo(() => {
    if (!captionDetectedUrl || imageUrl || videoUrl || audioUrl) return null;
    return parseRichUrl(captionDetectedUrl);
  }, [captionDetectedUrl, imageUrl, videoUrl, audioUrl]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || uploading) return;

    let finalImageUrl = imageUrl.trim();
    let finalVideoUrl = videoUrl.trim();
    let finalAudioUrl = audioUrl.trim();
    let finalLinkUrl = '';
    let finalMediaTitle = sanitizeMediaTitle(mediaTitle);

    if (
      !finalImageUrl &&
      !finalVideoUrl &&
      !finalAudioUrl &&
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
            derivedLinkPreview?.title || detectedParsed.displayTitle
          );
        }
      }
    }

    const hasAttachment = Boolean(
      finalImageUrl || finalVideoUrl || finalAudioUrl || finalLinkUrl || attachedMusicTrack
    );
    const check = validatePostInput(
      caption,
      category,
      hasAttachment,
      categoryOptions
    );
    if (!check.valid) {
      setError(check.error || 'Write a caption or attach a file before posting.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onCreatePost(caption, category, finalImageUrl, {
        videoUrl: finalVideoUrl,
        audioUrl: finalAudioUrl,
        linkUrl: finalLinkUrl,
        mediaTitle: finalMediaTitle,
        ...(attachedMusicTrack ? { musicTrack: attachedMusicTrack } : {}),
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
      setCaption('');
      setCategory(
        categoryOptions.includes(DEFAULT_CATEGORY)
          ? DEFAULT_CATEGORY
          : categoryOptions[0] || DEFAULT_CATEGORY
      );
      setImageUrl('');
      setVideoUrl('');
      setAudioUrl('');
      setMediaTitle('');
      setAttachedMusicTrack(null);
      setMusicModalOpen(false);
      setDismissedCaptionUrl(null);
      onClose();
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

  const parsedPreview = useMemo(() => {
    if (imageUrl) return { kind: 'image' as const, url: imageUrl };
    if (videoUrl) return { kind: 'video' as const, url: videoUrl };
    if (audioUrl) return { kind: 'audio' as const, url: audioUrl };
    if (captionDetectedUrl && captionDetectedUrl !== dismissedCaptionUrl) {
      const parsed = parseRichUrl(captionDetectedUrl);
      if (parsed) return { kind: parsed.kind, url: parsed.url };
      return { kind: 'link' as const, url: captionDetectedUrl };
    }
    return null;
  }, [imageUrl, videoUrl, audioUrl, captionDetectedUrl, dismissedCaptionUrl]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-post-title"
      data-testid="create-post-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex flex-col justify-end sm:justify-center sm:items-center p-0 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        className="w-full sm:max-w-2xl max-h-[94vh] sm:max-h-[90vh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar
              src={activeBusinessAuthor ? activeBusinessAuthor.logoUrl : userProfile.avatarUrl}
              name={activeBusinessAuthor ? activeBusinessAuthor.displayName : userProfile.displayName}
              size="md"
              shape={activeBusinessAuthor ? 'business' : 'circle'}
            />
            <div className="min-w-0">
              <h2
                id="create-post-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white truncate"
              >
                {activeBusinessAuthor
                  ? `Create post as ${activeBusinessAuthor.displayName}`
                  : 'Create post'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeBusinessAuthor ? `@${activeBusinessAuthor.slug}` : `@${userProfile.handle}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close create post modal"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {identitySwitchWarning && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3"
            >
              <span>You switched publishing identity while drafting a post.</span>
              <button
                type="button"
                onClick={() => setIdentitySwitchWarning(false)}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-900 dark:text-red-200"
            >
              {error}
            </div>
          )}

          {/* Category Selector */}
          {categoryOptions.length > 0 && (
            <div className="space-y-1.5">
              <label
                id="create-post-category-label"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Category
              </label>
              <div
                role="radiogroup"
                aria-labelledby="create-post-category-label"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1"
              >
                {categoryOptions.map((cat) => {
                  const isSelected = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setCategory(cat)}
                      className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Caption Textarea */}
          <div className="space-y-1">
            <label htmlFor="create-post-caption-textarea" className="sr-only">
              Post caption
            </label>
            <textarea
              ref={textareaRef}
              id="create-post-caption-textarea"
              rows={3}
              value={caption}
              onChange={(e) => {
                setCaption(e.target.value);
                setCursorPos(e.target.selectionStart || 0);
              }}
              onSelect={(e) => setCursorPos(e.currentTarget.selectionStart || 0)}
              placeholder="What's happening in Looma today?"
              maxLength={1200}
              className="w-full min-h-[96px] p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-base text-slate-900 dark:text-white placeholder:text-slate-400 border border-slate-200 dark:border-slate-700/80 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
            />
            <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
              <span>Markdown & hashtags supported</span>
              <span>{caption.length}/1200</span>
            </div>
          </div>

          {/* Attached Music Banner (Facebook-Style) */}
          {attachedMusicTrack && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 bg-slate-800">
                  <img
                    src={attachedMusicTrack.coverUrl}
                    alt={attachedMusicTrack.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center text-white">
                    <Music className="w-4 h-4 text-cyan-400" />
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {attachedMusicTrack.title}
                    </p>
                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300">
                      Music
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {attachedMusicTrack.artist}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setMusicModalOpen(true)}
                  className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Change
                </button>
                <button
                  type="button"
                  onClick={() => setAttachedMusicTrack(null)}
                  aria-label="Remove attached song"
                  className="p-1.5 rounded-xl text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Media Preview Box */}
          {parsedPreview && (
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 p-2">
              <button
                type="button"
                onClick={() => {
                  cleanupStagedUrls([imageUrl, videoUrl, audioUrl]);
                  setImageUrl('');
                  setVideoUrl('');
                  setAudioUrl('');
                  setMediaTitle('');
                }}
                aria-label="Remove media"
                className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer shadow-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              {parsedPreview.kind === 'image' && (
                <img
                  src={parsedPreview.url}
                  alt="Post preview"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-72 object-contain rounded-xl"
                />
              )}

              {parsedPreview.kind === 'video' && (
                <video
                  src={parsedPreview.url}
                  controls
                  playsInline
                  className="w-full max-h-72 object-contain rounded-xl"
                />
              )}

              {parsedPreview.kind === 'audio' && (
                <div className="p-4 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <Music className="w-5 h-5 text-blue-400" />
                    <p className="text-sm font-semibold text-white truncate">
                      {mediaTitle || 'Audio Track'}
                    </p>
                  </div>
                  <audio src={parsedPreview.url} controls className="w-full" />
                </div>
              )}
            </div>
          )}

          {/* Dotted Upload Dropzone */}
          {!imageUrl && !videoUrl && !audioUrl && (
            <div className="relative">
              <input
                ref={fileInputRef}
                id="all-in-one-file-upload"
                type="file"
                accept={voiceNotesEnabled ? 'image/*,video/*,audio/*' : 'image/*,video/*'}
                onChange={handleFileChange}
                className="hidden"
              />
              <label
                htmlFor="all-in-one-file-upload"
                role="button"
                tabIndex={0}
                onKeyDown={handleTriggerMediaKeyDown}
                aria-disabled={uploading}
                className={`flex items-center gap-3 p-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 bg-slate-50/50 dark:bg-slate-800/30 transition-colors cursor-pointer ${
                  uploading ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {uploading
                      ? `Uploading${uploadProgress > 0 ? ` ${uploadProgress}%` : '...'}`
                      : voiceNotesEnabled
                        ? 'Add photo, video, or audio'
                        : 'Add photo or video'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Attach media from your device
                  </p>
                </div>
              </label>

              {uploading && (
                <div className="space-y-1.5 mt-2">
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{ width: `${Math.max(8, uploadProgress)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Uploading media ({uploadProgress}%)
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Thumb-Zone Toolbar & Publish Dock Above Android Gesture Bar */}
        <footer className="looma-safe-footer-bar shrink-0 border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-950">
          <div className="max-w-2xl mx-auto px-3 sm:px-6 pt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5 min-w-0">
              <label
                htmlFor="all-in-one-file-upload"
                role="button"
                tabIndex={uploading ? -1 : 0}
                onKeyDown={handleTriggerMediaKeyDown}
                aria-disabled={uploading}
                aria-label="Attach photo, video, or audio"
                title="Attach media"
                data-testid="create-post-toolbar-upload"
                className={`min-h-[44px] min-w-[44px] rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center transition-colors ${
                  uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                }`}
              >
                <ImagePlus className="w-5 h-5" aria-hidden="true" />
              </label>

              {/* Music Discovery Button (Facebook-Style) */}
              <button
                type="button"
                onClick={() => setMusicModalOpen(true)}
                aria-label="Add music to post"
                title="Add music"
                className={`min-h-[44px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  attachedMusicTrack
                    ? 'bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                <Music className="w-4 h-4 text-cyan-500" aria-hidden="true" />
                <span>{attachedMusicTrack ? 'Music Attached' : 'Music'}</span>
              </button>

              <button
                type="button"
                onClick={() => setGifPickerOpen(true)}
                aria-label="Choose GIF"
                title="Choose GIF"
                className="min-h-[44px] min-w-[44px] px-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Sparkles className="w-4 h-4 text-pink-600 dark:text-pink-400" aria-hidden="true" />
                <span>GIF</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const before = caption.slice(0, cursorPos);
                  const after = caption.slice(cursorPos);
                  const space = before.length > 0 && !before.endsWith(' ') ? ' ' : '';
                  const next = `${before}${space}@${after}`;
                  setCaption(next);
                  const nextPos = before.length + space.length + 1;
                  setCursorPos(nextPos);
                  setTimeout(() => {
                    textareaRef.current?.focus();
                    textareaRef.current?.setSelectionRange(nextPos, nextPos);
                  }, 0);
                }}
                aria-label="Mention someone"
                title="Mention"
                className="min-h-[44px] min-w-[44px] rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center cursor-pointer transition-colors"
              >
                <AtSign className="w-5 h-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  const before = caption.slice(0, cursorPos);
                  const after = caption.slice(cursorPos);
                  const space = before.length > 0 && !before.endsWith(' ') ? ' ' : '';
                  const next = `${before}${space}#${after}`;
                  setCaption(next);
                  const nextPos = before.length + space.length + 1;
                  setCursorPos(nextPos);
                  setTimeout(() => {
                    textareaRef.current?.focus();
                    textareaRef.current?.setSelectionRange(nextPos, nextPos);
                  }, 0);
                }}
                aria-label="Add hashtag"
                title="Hashtag"
                className="min-h-[44px] min-w-[44px] rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center cursor-pointer transition-colors"
              >
                <Hash className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center gap-2 pb-2.5 pt-1">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="min-h-[44px] px-4 rounded-full text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || uploading || (!caption.trim() && !imageUrl && !videoUrl && !audioUrl && !attachedMusicTrack)}
                className="min-h-[44px] px-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-md transition-colors"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{submitting ? 'Posting...' : 'Post'}</span>
              </button>
            </div>
          </div>
        </footer>
      </div>

      {gifPickerOpen && (
        <GifPickerModal
          onClose={() => setGifPickerOpen(false)}
          onSelectGif={(gif) => {
            setImageUrl(gif.url);
            setVideoUrl('');
            setAudioUrl('');
            setGifPickerOpen(false);
          }}
        />
      )}

      <SongDiscoveryModal
        open={musicModalOpen}
        mode="post"
        initialSelectedTrack={attachedMusicTrack}
        onClose={() => setMusicModalOpen(false)}
        onSelectTrack={(track) => {
          setAttachedMusicTrack(track);
        }}
      />
    </div>
  );
}
