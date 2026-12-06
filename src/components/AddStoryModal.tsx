import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import type { BusinessProfile } from '../types/business';
import {
  deleteUploadedMedia,
  uploadMediaToCloudflareR2,
} from '../services/storage';
import {
  isNativePlatformRuntime,
  openPermissionSettings,
  requestPermission,
  type PermissionResult,
} from '../utils/permissions';
import { Avatar } from './Avatar';

interface AddStoryModalProps {
  open: boolean;
  activeBusinessProfile?: BusinessProfile | null;
  canPublishAsBusiness?: boolean;
  onClose: () => void;
  onCreateStory: (
    caption: string,
    imageUrl: string,
    targetBusinessProfile?: BusinessProfile | null
  ) => Promise<void>;
}

export function AddStoryModal({
  open,
  activeBusinessProfile = null,
  canPublishAsBusiness = Boolean(activeBusinessProfile),
  onClose,
  onCreateStory,
}: AddStoryModalProps) {
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mediaPermissionStatus, setMediaPermissionStatus] =
    useState<PermissionResult>('granted');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const captionTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = captionTextareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(56, el.scrollHeight)}px`;
  }, [caption, open]);

  if (!open) return null;

  const effectiveBusiness =
    canPublishAsBusiness && activeBusinessProfile ? activeBusinessProfile : null;
  const hasStoryContent = Boolean(caption.trim().length > 0 || imageUrl.trim());

  const handleClose = () => {
    void deleteUploadedMedia(imageUrl);
    setCaption('');
    setImageUrl('');
    setError(null);
    onClose();
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const previousUrl = imageUrl;
      const uploaded = await uploadMediaToCloudflareR2(file, 'stories');
      if (uploaded.kind !== 'image') {
        void deleteUploadedMedia(uploaded.url);
        setError(
          'Stories support image files only (PNG, JPG, WebP, GIF, or AVIF).'
        );
        return;
      }
      void deleteUploadedMedia(previousUrl);
      setImageUrl(uploaded.url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload story photo to Cloudflare R2.'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!hasStoryContent) {
      setError('Upload a photo or write a quick story note.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateStory(caption, imageUrl, effectiveBusiness);
      setCaption('');
      setImageUrl('');
      setError(null);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-story-title"
      data-testid="add-story-fullscreen"
      className="fixed inset-0 z-50 h-[100dvh] w-screen bg-slate-950 text-white flex flex-col justify-between overflow-hidden"
    >
      {/* Full-Screen Media Preview Canvas Behind Top & Bottom Controls */}
      <div className="absolute inset-0 z-0 flex items-center justify-center bg-slate-950 overflow-hidden px-4">
        {imageUrl ? (
          <>
            <div
              className="absolute inset-0 bg-cover bg-center blur-3xl opacity-45 scale-110 pointer-events-none"
              style={{ backgroundImage: `url(${imageUrl})` }}
            />
            <img
              src={imageUrl}
              alt="Story preview"
              referrerPolicy="no-referrer"
              className="relative z-10 w-full h-full object-cover sm:object-contain sm:max-w-[440px]"
            />
          </>
        ) : (
          <label
            htmlFor="story-file-upload"
            data-testid="add-story-dashed-upload"
            onClick={(e) => {
              if (!isNativePlatformRuntime()) return;
              e.preventDefault();
              void (async () => {
                const status = await requestPermission('media');
                setMediaPermissionStatus(status);
                if (status !== 'granted') {
                  setError(
                    status === 'blocked'
                      ? 'Photos and media access was denied. Enable media access in Settings to continue.'
                      : 'Photos and media access is needed to attach a story image.'
                  );
                  return;
                }
                fileRef.current?.click();
              })();
            }}
            className="relative z-20 w-full max-w-sm min-h-[180px] rounded-2xl border-2 border-dashed border-white/25 hover:border-blue-400 bg-white/5 p-6 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer transition-colors"
          >
            <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-slate-200">
              <ImagePlus className="w-6 h-6" aria-hidden="true" />
            </div>
            <p className="text-sm sm:text-base font-semibold text-white">
              {uploading ? 'Uploading...' : 'Image, video or audio'}
            </p>
          </label>
        )}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/40 to-transparent pointer-events-none z-10"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/95 via-black/70 to-transparent pointer-events-none z-10"
        />
      </div>

      {/* Top Controls Overlay with Safe-Area Top Padding: Back Arrow + Title Only */}
      <header className="relative z-20 looma-safe-header-bar min-h-[4rem] px-4 sm:px-6 border-b border-white/10 bg-slate-950/75 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close add story modal"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl flex items-center justify-center gap-2 text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-semibold">Back</span>
          </button>
          {effectiveBusiness && (
            <Avatar
              src={effectiveBusiness.logoUrl}
              name={effectiveBusiness.displayName}
              size="sm"
              shape="business"
            />
          )}
          <h2
            id="add-story-title"
            className="font-display text-base sm:text-lg font-bold text-white truncate"
          >
            {effectiveBusiness
              ? `Create Story · ${effectiveBusiness.displayName}`
              : 'Create Story'}
          </h2>
        </div>

        {imageUrl && (
          <button
            type="button"
            onClick={() => {
              void deleteUploadedMedia(imageUrl);
              setImageUrl('');
            }}
            aria-label="Remove story photo"
            className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Remove</span>
          </button>
        )}
      </header>

      {/* Bottom Tools & Action Buttons Overlay with Safe-Area Bottom Padding */}
      <form
        id="add-story-form"
        onSubmit={handleSubmit}
        className="relative z-20 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-3 looma-safe-footer-bar space-y-3 shrink-0"
      >
        <input
          ref={fileRef}
          id="story-file-upload"
          type="file"
          accept="image/*"
          onChange={handleUpload}
          className="hidden"
        />

        {caption.trim() && (
          <div className="text-center pointer-events-none pb-1">
            <p className="inline-block px-3.5 py-2 rounded-2xl bg-black/65 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-medium text-white leading-relaxed max-w-lg">
              {caption}
            </p>
          </div>
        )}

        <div className="rounded-2xl border border-white/15 bg-slate-950/85 backdrop-blur-xl p-3.5 sm:p-4 space-y-3 shadow-2xl">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-200 flex flex-wrap items-center justify-between gap-2"
            >
              <span>{error}</span>
              {(mediaPermissionStatus === 'denied' ||
                mediaPermissionStatus === 'blocked') && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        const status = await requestPermission('media');
                        setMediaPermissionStatus(status);
                        if (status === 'granted') {
                          setError(null);
                          fileRef.current?.click();
                        }
                      })();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
                  >
                    Try again
                  </button>
                  {(mediaPermissionStatus === 'blocked' ||
                    isNativePlatformRuntime()) && (
                    <button
                      type="button"
                      onClick={() => void openPermissionSettings()}
                      className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
                    >
                      Open Settings
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="story-caption-input" className="sr-only">
              Story caption
            </label>
            <textarea
              ref={captionTextareaRef}
              id="story-caption-input"
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write a story note..."
              maxLength={160}
              className="w-full min-h-[56px] p-3 rounded-xl border border-slate-800 bg-slate-900/90 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none overflow-hidden"
            />
            <div className="flex items-center justify-end">
              <span className="text-[11px] text-slate-400 tabular-nums">
                {caption.length}/160
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={handleClose}
              className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl border border-white/15 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading || !hasStoryContent}
              className="w-full sm:w-auto min-h-[44px] px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {(submitting || uploading) && (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Sharing...'
                  : uploading
                    ? 'Uploading...'
                    : 'Share Story'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
