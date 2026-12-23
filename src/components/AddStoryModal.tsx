import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { ArrowLeft, Camera, ImagePlus, Loader2, Music, Trash2, X } from 'lucide-react';
import type { BusinessProfile } from '../types/business';
import type { AttachedMusicTrack } from '../types/music';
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
import { SongDiscoveryModal } from './SongDiscoveryModal';
import { StoryMusicSticker } from './StoryMusicSticker';

interface AddStoryModalProps {
  open: boolean;
  activeBusinessProfile?: BusinessProfile | null;
  canPublishAsBusiness?: boolean;
  onClose: () => void;
  onCreateStory: (
    caption: string,
    imageUrl: string,
    targetBusinessProfile?: BusinessProfile | null,
    musicTrack?: AttachedMusicTrack | null
  ) => Promise<void>;
}

async function storyDataUrlToFile(
  dataUrl: string,
  format: string = 'jpeg'
): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const safeExt = format.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  const mime = blob.type || `image/${safeExt === 'jpg' ? 'jpeg' : safeExt}`;
  return new File([blob], `story_${Date.now()}.${safeExt}`, { type: mime });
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
  const [attachedMusicTrack, setAttachedMusicTrack] = useState<AttachedMusicTrack | null>(null);
  const [musicModalOpen, setMusicModalOpen] = useState(false);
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
    el.style.height = `${Math.min(112, Math.max(44, el.scrollHeight))}px`;
  }, [caption, open]);

  if (!open) return null;

  const effectiveBusiness =
    canPublishAsBusiness && activeBusinessProfile ? activeBusinessProfile : null;
  const hasStoryContent = Boolean(
    caption.trim().length > 0 || imageUrl.trim() || attachedMusicTrack
  );

  const handleClose = () => {
    void deleteUploadedMedia(imageUrl);
    setCaption('');
    setImageUrl('');
    setAttachedMusicTrack(null);
    setMusicModalOpen(false);
    setError(null);
    onClose();
  };

  const uploadStoryImageFile = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const previousUrl = imageUrl;
      const uploaded = await uploadMediaToCloudflareR2(file, 'stories');
      if (uploaded.kind !== 'image') {
        void deleteUploadedMedia(uploaded.url);
        setError('Stories support photos only (PNG, JPG, WebP, GIF, or AVIF).');
        return;
      }
      void deleteUploadedMedia(previousUrl);
      setImageUrl(uploaded.url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not upload story photo. Please try again.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadStoryImageFile(file);
  };

  const handlePickPhoto = async () => {
    if (uploading) return;
    setError(null);

    if (isNativePlatformRuntime()) {
      try {
        const photo = await CapacitorCamera.getPhoto({
          quality: 88,
          allowEditing: false,
          resultType: CameraResultType.DataUrl,
          source: CameraSource.Prompt,
          promptLabelHeader: 'Story photo',
          promptLabelPhoto: 'Choose from library',
          promptLabelPicture: 'Take photo',
        });
        if (!photo.dataUrl) return;
        const file = await storyDataUrlToFile(
          photo.dataUrl,
          photo.format || 'jpeg'
        );
        await uploadStoryImageFile(file);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message.toLowerCase() : '';
        if (
          msg.includes('cancel') ||
          msg.includes('no image picked') ||
          msg.includes('user denied')
        ) {
          return;
        }
        // Fall back cleanly to standard HTML file input
      }
    }

    const permission = await requestPermission('camera');
    setMediaPermissionStatus(permission);
    if (permission === 'denied' || permission === 'blocked') {
      setError(
        permission === 'blocked'
          ? 'Camera & photo permissions are blocked in device settings.'
          : 'Camera permission denied.'
      );
      return;
    }

    fileRef.current?.click();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting || uploading || !hasStoryContent) return;

    setError(null);
    setSubmitting(true);
    try {
      await onCreateStory(
        caption.trim(),
        imageUrl.trim(),
        effectiveBusiness,
        attachedMusicTrack
      );
      setCaption('');
      setImageUrl('');
      setAttachedMusicTrack(null);
      setMusicModalOpen(false);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not share story right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-story-title"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950 looma-safe-modal-container"
    >
      {/* Top Header Bar */}
      <header className="relative z-20 shrink-0 px-4 py-3 border-b border-white/10 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Back to feed"
              className="min-h-[44px] min-w-[44px] -ml-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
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
              className="font-display text-base font-semibold text-white truncate"
            >
              {effectiveBusiness
                ? `Create story · ${effectiveBusiness.displayName}`
                : 'Create story'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {attachedMusicTrack && (
              <button
                type="button"
                onClick={() => setMusicModalOpen(true)}
                title="Edit music clip or style"
                className="min-h-[36px] px-3 rounded-full bg-blue-600/30 border border-blue-400/40 text-blue-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:bg-blue-600/40 transition-colors"
              >
                <Music className="w-3.5 h-3.5" />
                <span>Music</span>
              </button>
            )}

            {imageUrl && (
              <button
                type="button"
                onClick={() => {
                  void deleteUploadedMedia(imageUrl);
                  setImageUrl('');
                }}
                aria-label="Remove story photo"
                className="min-h-[36px] px-3 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Flat Story Preview Canvas */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-slate-950 overflow-hidden px-4">
        {imageUrl ? (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center blur-3xl opacity-40 scale-110 pointer-events-none"
              style={{ backgroundImage: `url(${imageUrl})` }}
            />
            <img
              src={imageUrl}
              alt="Story preview"
              referrerPolicy="no-referrer"
              className="relative z-10 w-full h-full object-contain sm:max-w-[440px]"
            />
          </>
        ) : (
          <button
            type="button"
            data-testid="add-story-dashed-upload"
            disabled={uploading}
            onClick={() => void handlePickPhoto()}
            className="relative z-10 flex flex-col items-center justify-center text-center gap-3 px-6 py-8 rounded-2xl hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer disabled:opacity-60"
          >
            <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white">
              {uploading ? (
                <Loader2 className="w-7 h-7 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="w-7 h-7" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-base font-semibold text-white">
                {uploading ? 'Uploading photo...' : 'Add a photo'}
              </p>
              <p className="text-xs text-slate-400">
                Take a photo or choose from your library
              </p>
            </div>
          </button>
        )}

        {/* Facebook-style Interactive Music Sticker Overlay */}
        {attachedMusicTrack && (
          <div className="absolute top-8 z-30 flex flex-col items-center gap-1.5">
            <StoryMusicSticker
              track={attachedMusicTrack}
              isPlaying={false}
              onTap={() => setMusicModalOpen(true)}
            />
            <button
              type="button"
              onClick={() => setAttachedMusicTrack(null)}
              className="px-2 py-0.5 rounded-full bg-black/60 hover:bg-black/90 text-[10px] text-white/80 hover:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <X className="w-3 h-3" />
              <span>Remove song</span>
            </button>
          </div>
        )}

        {caption.trim() && (
          <div className="absolute inset-x-4 bottom-4 z-20 flex justify-center pointer-events-none">
            <p className="px-4 py-2 rounded-2xl bg-black/70 backdrop-blur-md text-sm font-medium text-white text-center leading-relaxed max-w-md">
              {caption}
            </p>
          </div>
        )}
      </div>

      {/* Flat Edge-to-Edge Bottom Composer Dock Above Android Gesture Bar */}
      <form
        id="add-story-form"
        onSubmit={handleSubmit}
        className="relative z-20 shrink-0 border-t border-white/10 bg-slate-950/95 backdrop-blur-md looma-safe-footer-bar"
      >
        <input
          ref={fileRef}
          id="story-file-upload"
          type="file"
          accept="image/*"
          onChange={handleUpload}
          className="hidden"
        />

        <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-3 space-y-3">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-950/70 border border-red-800/80 text-xs text-red-200 flex flex-wrap items-center justify-between gap-2"
            >
              <span>{error}</span>
              {(mediaPermissionStatus === 'denied' ||
                mediaPermissionStatus === 'blocked') && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handlePickPhoto()}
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

          <div className="space-y-1">
            <label htmlFor="story-caption-input" className="sr-only">
              Story caption
            </label>
            <textarea
              ref={captionTextareaRef}
              id="story-caption-input"
              rows={1}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption..."
              maxLength={160}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white/10 text-base text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none overflow-y-auto"
            />
            <div className="flex items-center justify-end">
              <span className="text-[11px] text-slate-400 tabular-nums">
                {caption.length}/160
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handlePickPhoto()}
              disabled={uploading}
              aria-label={imageUrl ? 'Change story photo' : 'Choose story photo'}
              title={imageUrl ? 'Change photo' : 'Add photo'}
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <ImagePlus className="w-5 h-5" aria-hidden="true" />
            </button>

            {/* Music Discovery Button (Facebook-Style) */}
            <button
              type="button"
              onClick={() => setMusicModalOpen(true)}
              aria-label="Add music to story"
              title="Add music"
              className={`min-h-[44px] px-3.5 rounded-full inline-flex items-center gap-2 text-xs font-semibold cursor-pointer transition-colors ${
                attachedMusicTrack
                  ? 'bg-blue-600/30 text-blue-200 border border-blue-400/50'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <Music className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              <span>{attachedMusicTrack ? 'Change song' : 'Add Music'}</span>
            </button>

            <button
              type="submit"
              disabled={submitting || uploading || !hasStoryContent}
              className="flex-1 min-h-[44px] px-6 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {(submitting || uploading) && (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Sharing...'
                  : uploading
                    ? 'Uploading...'
                    : 'Share story'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Song Discovery Modal */}
      <SongDiscoveryModal
        open={musicModalOpen}
        mode="story"
        initialSelectedTrack={attachedMusicTrack}
        onClose={() => setMusicModalOpen(false)}
        onSelectTrack={(track) => {
          setAttachedMusicTrack(track);
        }}
      />
    </div>
  );
}
