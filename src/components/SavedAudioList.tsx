import { Bookmark, Disc3, Trash2 } from 'lucide-react';
import { dispatchOpenMusicDetail } from '../utils/activePostAudio';
import { useSavedAudio } from '../utils/savedAudioStore';
import { normalizeAssetUrl } from '../utils/socialLogic';

interface SavedAudioListProps {
  compact?: boolean;
  onOpenAudio?: (trackId: string) => void;
}

export function SavedAudioList({ compact = false, onOpenAudio }: SavedAudioListProps) {
  const { entries, removeSave } = useSavedAudio();

  if (entries.length === 0) {
    if (compact) return null;
    return (
      <div
        data-testid="saved-audio-empty"
        className="px-6 py-14 text-center space-y-2"
      >
        <Bookmark className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          No saved audio yet
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
          Tap Save audio on any audio details screen to find it here.
        </p>
      </div>
    );
  }

  return (
    <div data-testid="saved-audio-list" className={compact ? 'space-y-2' : 'space-y-2.5'}>
      {compact && (
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1">
          Saved audio ({entries.length})
        </h3>
      )}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
        {entries.map((item) => (
          <div
            key={item.trackId}
            className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
          >
            <button
              type="button"
              onClick={() => {
                if (onOpenAudio) {
                  onOpenAudio(item.trackId);
                } else {
                  dispatchOpenMusicDetail({
                    trackId: item.trackId,
                    title: item.title,
                    artist: item.artist,
                    coverUrl: item.coverUrl,
                    explicit: item.explicit,
                  });
                }
              }}
              className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
            >
              <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center border border-slate-200 dark:border-slate-700">
                {item.coverUrl ? (
                  <img
                    src={normalizeAssetUrl(item.coverUrl)}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Disc3 className="w-5 h-5 text-slate-400" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </span>
                  {item.explicit && (
                    <span
                      aria-label="Explicit"
                      className="shrink-0 inline-flex items-center justify-center w-3.5 h-3.5 rounded-[3px] bg-slate-200 dark:bg-slate-700 text-[9px] font-bold text-slate-700 dark:text-slate-200 leading-none"
                    >
                      E
                    </span>
                  )}
                </div>
                {item.artist && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.artist}
                  </p>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => removeSave(item.trackId)}
              aria-label={`Remove ${item.title} from saved audio`}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
