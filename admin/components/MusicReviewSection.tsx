import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Globe,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { MusicTrack, MusicTrackStatus } from '../../src/types/music';
import {
  formatCountryAvailabilitySummary,
  formatPlayCount,
  formatTrackDuration,
  formatUseCount,
} from '../../src/utils/musicLogic';

interface MusicReviewSectionProps {
  tracks: MusicTrack[];
  loading?: boolean;
  onRefresh?: () => Promise<void>;
  onReviewTrack: (
    trackId: string,
    decision: {
      status: MusicTrackStatus;
      reviewNote?: string;
      isTrending?: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
}

const FILTER_TABS: Array<{ id: MusicTrackStatus | 'all'; label: string }> = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'removed', label: 'Removed' },
  { id: 'all', label: 'All' },
];

function statusLabelClass(status: MusicTrackStatus): string {
  switch (status) {
    case 'approved':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'rejected':
      return 'text-rose-700 dark:text-rose-300';
    case 'removed':
      return 'text-slate-500 dark:text-slate-400';
    default:
      return 'text-amber-700 dark:text-amber-300';
  }
}

export function MusicReviewSection({
  tracks,
  loading = false,
  onRefresh,
  onReviewTrack,
}: MusicReviewSectionProps) {
  const [filter, setFilter] = useState<MusicTrackStatus | 'all'>('pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioProgress, setAudioProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
  }, []);

  const counts = useMemo(() => {
    const map: Record<MusicTrackStatus | 'all', number> = {
      pending: 0,
      approved: 0,
      rejected: 0,
      removed: 0,
      all: tracks.length,
    };
    for (const t of tracks) {
      const s = t.status || (t.isLegacy ? 'approved' : 'pending');
      map[s] = (map[s] || 0) + 1;
    }
    return map;
  }, [tracks]);

  const filtered = useMemo(() => {
    if (filter === 'all') return tracks;
    return tracks.filter((t) => (t.status || (t.isLegacy ? 'approved' : 'pending')) === filter);
  }, [tracks, filter]);

  const toggleAudio = (track: MusicTrack) => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'metadata';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.ontimeupdate = () => {
        if (el.duration > 0) {
          setAudioProgress((el.currentTime / el.duration) * 100);
        }
      };
      el.onended = () => {
        setPlayingId(null);
        setAudioProgress(0);
      };
      el.onerror = () => {
        setPlayingId(null);
        setErrorMsg('Unable to audition this audio URL.');
      };
      audioRef.current = el;
    }
    const el = audioRef.current;
    setErrorMsg(null);
    if (playingId === track.id) {
      el.pause();
      setPlayingId(null);
      return;
    }
    el.src = track.audioUrl;
    setAudioProgress(0);
    setPlayingId(track.id);
    void el.play().catch((err: unknown) => {
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name?: string }).name) : '';
      if (name === 'AbortError') return;
      setPlayingId(null);
      setErrorMsg(
        name === 'NotAllowedError'
          ? 'Playback was paused by your browser. Tap play again to listen.'
          : 'This audio preview could not be loaded.'
      );
    });
  };

  const applyDecision = async (
    trackId: string,
    decision: { status: MusicTrackStatus; reviewNote?: string; isTrending?: boolean }
  ) => {
    setBusyId(trackId);
    setErrorMsg(null);
    try {
      const res = await onReviewTrack(trackId, decision);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to update song status.');
      } else {
        setRejectingId(null);
        setRejectNote('');
        if ((decision.status === 'removed' || decision.status === 'rejected') && playingId === trackId) {
          audioRef.current?.pause();
          setPlayingId(null);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Music className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Music Catalog Review
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Approve, reject, or remove uploaded tracks. Removed songs go silent in Looma posts.
          </p>
        </div>

        {onRefresh && (
          <button
            type="button"
            disabled={loading}
            onClick={() => void onRefresh()}
            className="w-full sm:w-auto justify-center min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 pb-2">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] shrink-0 rounded-lg px-3.5 text-sm font-semibold cursor-pointer transition-colors tabular-nums ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label} ({counts[tab.id]})
            </button>
          );
        })}
      </div>

      {/* Queue List */}
      {loading && tracks.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading submitted songs...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-14 text-center">
          <p className="font-semibold text-slate-900 dark:text-white">
            No {filter === 'all' ? '' : `${filter} `}songs in queue
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            New uploads from Looma Music Studio appear here for review.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((track) => {
            const effectiveStatus: MusicTrackStatus =
              track.status || (track.isLegacy ? 'approved' : 'pending');
            const isPlaying = playingId === track.id;
            const isBusy = busyId === track.id;
            const rightsDate = track.rightsConfirmedAtMs
              ? new Date(track.rightsConfirmedAtMs).toLocaleDateString()
              : 'Legacy';

            return (
              <div
                key={track.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleAudio(track)}
                      className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                      title={isPlaying ? 'Pause preview' : 'Audition song'}
                    >
                      <img
                        src={track.coverUrl}
                        alt={track.title}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        {isPlaying ? (
                          <Pause className="h-5 w-5 text-white" />
                        ) : (
                          <Play className="h-5 w-5 text-white ml-0.5" />
                        )}
                      </div>
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                          {track.title}
                        </h3>
                        <span className={`text-xs font-semibold capitalize ${statusLabelClass(effectiveStatus)}`}>
                          {effectiveStatus}
                        </span>
                        {track.isTrending && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 dark:text-orange-400">
                            <Flame className="h-3.5 w-3.5" />
                            Trending
                          </span>
                        )}
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ''}
                        {` · ${track.genre}`}
                        {` · ${formatTrackDuration(track.durationSeconds)}`}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3.5 w-3.5" />
                          {formatCountryAvailabilitySummary(track.countryAvailability)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          Rights confirmed {rightsDate}
                        </span>
                        <span>{formatPlayCount(track.playCount || 0)}</span>
                        <span>{formatUseCount(track.useCount || 0)}</span>
                      </div>

                      {(track.credits?.composers ||
                        track.credits?.producers ||
                        track.credits?.isrc ||
                        track.credits?.labelName) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {[
                            track.credits.composers ? `Comp: ${track.credits.composers}` : null,
                            track.credits.producers ? `Prod: ${track.credits.producers}` : null,
                            track.credits.labelName ? `Label: ${track.credits.labelName}` : null,
                            track.credits.isrc ? `ISRC: ${track.credits.isrc}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}

                      {track.reviewNote && (
                        <p className="text-xs text-rose-700 dark:text-rose-300">
                          Note: {track.reviewNote}
                        </p>
                      )}

                      {isPlaying && (
                        <div className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700 mt-1">
                          <div
                            className="h-full bg-blue-600 dark:bg-blue-400 transition-all"
                            style={{ width: `${audioProgress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {effectiveStatus !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void applyDecision(track.id, { status: 'approved' })}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </button>
                    )}

                    {effectiveStatus === 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void applyDecision(track.id, {
                            status: 'approved',
                            isTrending: !track.isTrending,
                          })
                        }
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          track.isTrending
                            ? 'border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Flame className="h-3.5 w-3.5" />
                        {track.isTrending ? 'Unpin trending' : 'Mark trending'}
                      </button>
                    )}

                    {effectiveStatus !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingId(rejectingId === track.id ? null : track.id);
                          setRejectNote(track.reviewNote || '');
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}

                    {effectiveStatus !== 'removed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void applyDecision(track.id, {
                            status: 'removed',
                            reviewNote: 'Removed by Looma Admin.',
                          })
                        }
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline rejection note form */}
                {rejectingId === track.id && (
                  <div className="flex flex-col gap-2 border-t border-slate-200 dark:border-slate-800 pt-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Reason for rejection (visible to the uploader)..."
                      maxLength={500}
                      className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy || !rejectNote.trim()}
                        onClick={() =>
                          void applyDecision(track.id, {
                            status: 'rejected',
                            reviewNote: rejectNote.trim(),
                          })
                        }
                        className="min-h-[38px] rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer disabled:opacity-50"
                      >
                        Confirm reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectNote('');
                        }}
                        className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
