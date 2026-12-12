import { useEffect, useRef, useState } from 'react';
import { Film, Music, Play, ZoomIn } from 'lucide-react';
import type { MediaGalleryEntry } from './MediaViewerModal';
import { ProgressiveImage } from './ProgressiveImage';
import { computePaginationSlice } from '../utils/performanceLogic';

interface MediaGalleryGridProps {
  entries: MediaGalleryEntry[];
  emptyMessage: string;
  onSelectEntry: (postId: string) => void;
}

const MEDIA_PAGE_SIZE = 12;

export function MediaGalleryGrid({
  entries,
  emptyMessage,
  onSelectEntry,
}: MediaGalleryGridProps) {
  const [visibleCount, setVisibleCount] = useState(MEDIA_PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setVisibleCount(MEDIA_PAGE_SIZE);
  }, [entries.length]);

  const { items, total, hasMore, remaining } = computePaginationSlice(
    entries,
    visibleCount,
    MEDIA_PAGE_SIZE
  );

  useEffect(() => {
    if (!hasMore || !sentinelRef.current || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (obsEntries) => {
        if (obsEntries[0]?.isIntersecting) {
          setVisibleCount((prev) => prev + MEDIA_PAGE_SIZE);
        }
      },
      { root: null, rootMargin: '260px' }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasMore, items.length]);

  if (entries.length === 0) {
    return (
      <div className="px-6 py-14 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        data-testid="media-gallery-grid"
        className="grid grid-cols-3 gap-[2px]"
      >
        {items.map(({ post, media }) => {
          const isVideo =
            media.kind === 'video' ||
            media.kind === 'youtube' ||
            media.kind === 'vimeo';
          const isAudio = media.kind === 'audio';

          return (
            <button
              key={post.id}
              type="button"
              onClick={() => onSelectEntry(post.id)}
              aria-label={`Open ${media.kind} from ${post.authorName}: ${media.title}`}
              className="group relative aspect-square overflow-hidden bg-slate-100 dark:bg-slate-900 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 cursor-pointer"
            >
              {media.kind === 'image' && (
                <ProgressiveImage
                  src={media.url}
                  alt={media.title}
                  priority={false}
                  containerClassName="relative w-full h-full overflow-hidden bg-slate-100 dark:bg-slate-900"
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300 block"
                />
              )}

              {isVideo && media.thumbnailUrl && (
                <ProgressiveImage
                  src={media.thumbnailUrl}
                  alt={media.title}
                  priority={false}
                  containerClassName="relative w-full h-full overflow-hidden bg-slate-100 dark:bg-slate-900"
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300 block"
                />
              )}

              {media.kind === 'video' && !media.thumbnailUrl && (
                <video
                  src={media.url}
                  muted
                  playsInline
                  preload="none"
                  className="w-full h-full object-cover object-center bg-black block"
                />
              )}

              {media.kind === 'vimeo' && !media.thumbnailUrl && (
                <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center gap-1.5 p-2 text-slate-200">
                  <Film className="w-6 h-6 text-blue-400" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-center line-clamp-2">
                    {media.title}
                  </span>
                </div>
              )}

              {isAudio && (
                <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex flex-col items-center justify-center gap-2 p-2.5 text-white">
                  <div className="w-9 h-9 rounded-full bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300">
                    <Music className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span className="text-[11px] font-semibold text-center line-clamp-2 text-slate-100">
                    {media.title}
                  </span>
                </div>
              )}

              {/* Hover overlay */}
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center pointer-events-none">
                <span className="opacity-0 group-hover:opacity-100 transition-opacity w-9 h-9 rounded-full bg-black/65 text-white flex items-center justify-center">
                  {isVideo || isAudio ? (
                    <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                  ) : (
                    <ZoomIn className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
              </div>

              {/* Compact kind indicator for video/audio */}
              {(isVideo || isAudio) && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center"
                >
                  {isVideo ? (
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  ) : (
                    <Music className="w-3 h-3" />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="py-2 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + MEDIA_PAGE_SIZE)}
            className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer tabular-nums"
          >
            Load more media ({remaining} remaining of {total})
          </button>
        </div>
      )}
    </div>
  );
}
