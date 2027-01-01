import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Pause,
  Play,
  Radio,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  MusicMonetizationConfig,
  MusicPostUsage,
  MusicSplitSheet,
  MusicTrack,
  MusicTrackMonthStat,
} from '@/src/types/music';
import {
  DEFAULT_MUSIC_MONETIZATION_CONFIG,
  buildCsvReport,
  computeTrackStreamAndRevenueMetrics,
  normalizeMusicMonetizationConfig,
} from '@/src/utils/musicStudioAnalytics';
import defaultCoverImg from '../../src/assets/images/music_default_cover_1798161965224.jpg';

interface StreamsViewProps {
  tracks: MusicTrack[];
  posts: MusicPostUsage[];
  splitSheets: MusicSplitSheet[];
  monetizationConfig?: MusicMonetizationConfig | null;
  trackMonths?: MusicTrackMonthStat[];
  ownerEmail?: string;
  currentTrackId?: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: MusicTrack) => void;
  onUploadClick: () => void;
}

export function StreamsView({
  tracks,
  posts,
  splitSheets,
  monetizationConfig,
  trackMonths,
  ownerEmail,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onUploadClick,
}: StreamsViewProps) {
  const [searchText, setSearchText] = useState('');
  const [onlyVerifiedCatalog, setOnlyVerifiedCatalog] = useState(false);

  const policy = useMemo(
    () => normalizeMusicMonetizationConfig(monetizationConfig || DEFAULT_MUSIC_MONETIZATION_CONFIG),
    [monetizationConfig]
  );

  const metrics = useMemo(
    () =>
      computeTrackStreamAndRevenueMetrics({
        tracks,
        posts,
        splitSheets,
        ownerEmail,
        monetizationConfig: policy,
        trackMonths,
      }),
    [tracks, posts, splitSheets, ownerEmail, policy, trackMonths]
  );

  const visibleRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return metrics.rows.filter((row) => {
      const status = row.track.status || (row.track.isLegacy ? 'approved' : 'pending');
      if (onlyVerifiedCatalog && status !== 'approved' && !row.track.isLegacy) {
        return false;
      }
      if (q) {
        const hay = `${row.track.title} ${row.track.artist} ${row.track.genre}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [metrics.rows, searchText, onlyVerifiedCatalog]);

  const handleExportCsv = () => {
    const csv = buildCsvReport(
      [
        'Track Title',
        'Artist',
        'Status',
        'Total Plays',
        'Qualified Plays',
        'Verified Feed Plays',
        'Post Uses',
        'Verification Rate (%)',
      ],
      visibleRows.map((row) => [
        row.track.title,
        row.track.artist,
        row.track.status || (row.track.isLegacy ? 'approved' : 'pending'),
        row.rawPlays,
        row.qualifiedPlays,
        row.verifiedFeedPlays,
        row.postAttachments,
        row.verificationRatePct,
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `looma-streams-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (tracks.length === 0) {
    return (
      <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400">
          <Radio className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">No stream data yet</h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Qualified plays and verified feed playback metrics begin counting as soon as your approved songs play on Looma.
          </p>
        </div>
        <button
          type="button"
          onClick={onUploadClick}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Upload song
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Qualified plays</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums">
            {metrics.totalQualifiedPlays.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">Eligible verified catalog plays</p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Verified feed plays</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-cyan-300 tabular-nums">
            {metrics.totalVerifiedFeedPlays.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">Confirmed in-post engagements</p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Total catalog plays</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {metrics.totalRawPlays.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">All recorded play events</p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Verification rate</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {metrics.verificationRatePct}%
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">Approved &amp; verified share</p>
        </div>
      </div>

      {/* Explanation note */}
      <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 flex items-start gap-3 text-xs text-emerald-100">
        <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold text-white">Verified daily stream rules:</span> Paid streams require{' '}
          <span className="font-semibold text-white">{policy.minListenSeconds}s</span> active audible playback (or 80% for shorter clips), max{' '}
          <span className="font-semibold text-white">{policy.maxPaidPlaysPerUserPerTrackPerDay}</span> paid play per listener per song each day, and{' '}
          <span className="font-semibold text-white">{policy.maxPaidPlaysPerUserPerDay}</span> paid plays per listener daily across all tracks. Self-plays and pending/rejected songs earn $0.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center flex-1">
          <label className="relative flex items-center sm:max-w-xs w-full">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Filter songs..."
              className="w-full min-h-[38px] rounded-lg border border-white/10 bg-[#10151F] pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyVerifiedCatalog}
              onChange={(e) => setOnlyVerifiedCatalog(e.target.checked)}
              className="rounded border-white/20 bg-slate-900 accent-cyan-500"
            />
            Approved songs only
          </label>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white cursor-pointer transition-colors shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </button>
      </div>

      {/* Streams Table */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                <th className="px-4 py-3 sm:px-5">Song</th>
                <th className="px-4 py-3">Verification</th>
                <th className="px-4 py-3 text-right">Qualified</th>
                <th className="hidden sm:table-cell px-4 py-3 text-right">Feed verified</th>
                <th className="hidden md:table-cell px-4 py-3 text-right">Total plays</th>
                <th className="px-4 py-3 sm:px-5 text-right">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {visibleRows.map((row) => {
                const status = row.track.status || (row.track.isLegacy ? 'approved' : 'pending');
                const isVerified = status === 'approved' || Boolean(row.track.isLegacy);
                const isActive = currentTrackId === row.track.id && isPlaying;
                return (
                  <tr key={row.track.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 sm:px-5">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(row.track)}
                          aria-label={isActive ? `Pause ${row.track.title}` : `Play ${row.track.title}`}
                          className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-slate-900 cursor-pointer"
                        >
                          <img
                            src={row.track.coverUrl || defaultCoverImg}
                            alt={row.track.title}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.src = defaultCoverImg;
                            }}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                            {isActive ? (
                              <Pause className="h-3.5 w-3.5 fill-white" />
                            ) : (
                              <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                            )}
                          </span>
                        </button>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white max-w-[165px] sm:max-w-xs">
                            {row.track.title}
                          </p>
                          <p className="truncate text-xs text-slate-400">{row.track.artist}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Verified
                        </span>
                      ) : (
                        <span className="text-amber-300 font-medium capitalize">{status}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                      {row.qualifiedPlays.toLocaleString()}
                    </td>
                    <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-xs text-cyan-300 tabular-nums">
                      {row.verifiedFeedPlays.toLocaleString()}
                    </td>
                    <td className="hidden md:table-cell px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                      {row.rawPlays.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 sm:px-5 text-right font-mono text-xs text-slate-400 tabular-nums">
                      {row.verificationRatePct}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
