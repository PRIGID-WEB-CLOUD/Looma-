import { Disc3, Music } from 'lucide-react';
import type { AttachedMusicTrack } from '../types/music';
import { generateWaveformPattern } from '../utils/musicLogic';

export interface StoryMusicStickerProps {
  track: AttachedMusicTrack;
  isPlaying?: boolean;
  onTap?: () => void;
  className?: string;
}

export function StoryMusicSticker({
  track,
  isPlaying = true,
  onTap,
  className = '',
}: StoryMusicStickerProps) {
  const style = track.stickerStyle || 'vinyl';
  const waveform = generateWaveformPattern(track.trackId, 6);

  if (style === 'tag') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onTap}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTap?.();
          }
        }}
        aria-label={`Music sticker: ${track.title} by ${track.artist}`}
        className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/20 text-white shadow-xl cursor-pointer select-none transition-transform active:scale-95 ${className}`}
      >
        <div className="w-6 h-6 rounded-lg overflow-hidden shrink-0 bg-slate-800">
          <img
            src={track.coverUrl}
            alt={track.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="min-w-0 max-w-[180px] sm:max-w-[240px]">
          <p className="text-xs font-bold leading-tight truncate">{track.title}</p>
          <p className="text-[10px] text-slate-300 leading-tight truncate">
            {track.artist}
          </p>
        </div>

        {isPlaying && (
          <div className="flex items-end gap-0.5 h-3.5 shrink-0 ml-0.5">
            {waveform.map((h, i) => (
              <span
                key={i}
                className="w-0.5 bg-white rounded-full animate-pulse"
                style={{
                  height: `${Math.max(25, h * 100)}%`,
                  animationDelay: `${i * 140}ms`,
                  animationDuration: '550ms',
                }}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (style === 'waveform') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onTap}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onTap?.();
          }
        }}
        aria-label={`Music sticker: ${track.title} by ${track.artist}`}
        className={`flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-900/80 to-purple-900/80 hover:from-blue-900 hover:to-purple-900 backdrop-blur-md border border-white/25 text-white shadow-2xl cursor-pointer select-none transition-transform active:scale-95 ${className}`}
      >
        <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
          <Music className="w-4 h-4 text-white" />
        </div>

        <div className="min-w-0 max-w-[160px] sm:max-w-[220px]">
          <p className="text-xs font-bold leading-tight truncate">{track.title}</p>
          <p className="text-[10px] text-blue-200 leading-tight truncate">
            {track.artist}
          </p>
        </div>

        <div className="flex items-end gap-1 h-5 shrink-0">
          {waveform.map((h, i) => (
            <span
              key={i}
              className={`w-1 rounded-full transition-all ${
                isPlaying
                  ? 'bg-gradient-to-t from-cyan-400 to-white animate-pulse'
                  : 'bg-white/40'
              }`}
              style={{
                height: `${Math.max(30, h * 100)}%`,
                animationDelay: `${i * 120}ms`,
                animationDuration: '500ms',
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  // Default: Vinyl disc sticker
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onTap}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap?.();
        }
      }}
      aria-label={`Music sticker: ${track.title} by ${track.artist}`}
      className={`inline-flex items-center gap-3 px-3.5 py-2.5 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/20 text-white shadow-2xl cursor-pointer select-none transition-transform active:scale-95 ${className}`}
    >
      {/* Vinyl Disc with Rotating Grooves */}
      <div className="relative w-10 h-10 rounded-full bg-slate-950 border-2 border-slate-700 p-1 flex items-center justify-center shadow-lg shrink-0">
        <div
          className={`w-full h-full rounded-full overflow-hidden ${
            isPlaying ? 'animate-spin' : ''
          }`}
          style={{ animationDuration: '4s' }}
        >
          <img
            src={track.coverUrl}
            alt={track.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover rounded-full"
          />
        </div>
        {/* Center vinyl pin */}
        <div className="absolute inset-0 m-auto w-2.5 h-2.5 rounded-full bg-black border border-white/40 pointer-events-none" />
      </div>

      <div className="min-w-0 max-w-[150px] sm:max-w-[200px]">
        <div className="flex items-center gap-1">
          <Disc3 className="w-3 h-3 text-cyan-400 shrink-0" />
          <p className="text-xs font-bold leading-tight truncate">{track.title}</p>
        </div>
        <p className="text-[10px] text-slate-300 leading-tight truncate ml-4">
          {track.artist}
        </p>
      </div>

      {isPlaying && (
        <div className="flex items-end gap-0.5 h-3.5 shrink-0 ml-1">
          {waveform.slice(0, 4).map((h, i) => (
            <span
              key={i}
              className="w-0.5 bg-cyan-400 rounded-full animate-pulse"
              style={{
                height: `${Math.max(25, h * 100)}%`,
                animationDelay: `${i * 150}ms`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
