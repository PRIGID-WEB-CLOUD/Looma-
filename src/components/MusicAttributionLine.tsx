import { Music } from 'lucide-react';
import {
  formatArtistSongLine,
  hasValidMusicAttribution,
} from '../utils/activePostAudio';

interface MusicBarsIconProps {
  className?: string;
}

/**
 * Small animated equalizer bars icon shown in place of the music note icon while a clip is playing.
 */
export function MusicBarsIcon({ className = '' }: MusicBarsIconProps) {
  return (
    <span
      data-testid="post-music-playing-bars"
      aria-hidden="true"
      className={`inline-flex items-end gap-[2px] h-3 w-3 shrink-0 ${className}`}
    >
      <span className="w-[2.5px] h-full rounded-full bg-current looma-music-bar [animation-delay:0ms] motion-reduce:animate-none" />
      <span className="w-[2.5px] h-full rounded-full bg-current looma-music-bar [animation-delay:180ms] motion-reduce:animate-none" />
      <span className="w-[2.5px] h-full rounded-full bg-current looma-music-bar [animation-delay:360ms] motion-reduce:animate-none" />
    </span>
  );
}

interface MusicAttributionLineProps {
  trackId?: string | null;
  title: string;
  artist: string;
  explicit?: boolean;
  isPlaying: boolean;
  /** Opens the audio bottom sheet. Never plays or pauses the song. */
  onClick: () => void;
  className?: string;
  testId?: string;
}

/**
 * Compact inline audio line displayed directly below the author's name and post metadata.
 * - Shows a music note icon (animated bars while playing), "Artist • Song title", and an "E" badge when explicit.
 * - Truncates cleanly with an ellipsis.
 * - Tapping always opens the audio bottom sheet (never toggles playback directly).
 * - Never renders album artwork, mute controls, or a large playback interface.
 */
export function MusicAttributionLine({
  trackId,
  title,
  artist,
  explicit = false,
  isPlaying,
  onClick,
  className = '',
  testId = 'post-music-attribution',
}: MusicAttributionLineProps) {
  if (!hasValidMusicAttribution(trackId, title, artist)) return null;
  const labelText = formatArtistSongLine(artist, title);
  if (!labelText) return null;

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={labelText}
      aria-label={`Open audio options for ${labelText}${explicit ? ' (Explicit)' : ''}`}
      className={`mt-0.5 min-h-[28px] py-0.5 max-w-full inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer text-left leading-tight ${className}`}
    >
      {isPlaying ? (
        <MusicBarsIcon className="text-blue-600 dark:text-blue-400" />
      ) : (
        <Music className="w-3 h-3 shrink-0" aria-hidden="true" />
      )}
      <span className="truncate min-w-0">{labelText}</span>
      {explicit && (
        <span
          aria-label="Explicit"
          title="Explicit"
          data-testid={`${testId}-explicit`}
          className="shrink-0 inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-slate-200 dark:bg-slate-700 text-[9px] font-bold text-slate-700 dark:text-slate-200 leading-none"
        >
          E
        </span>
      )}
    </button>
  );
}
