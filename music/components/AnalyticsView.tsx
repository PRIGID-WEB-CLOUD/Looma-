import { useMemo } from 'react';
import { BarChart3, Globe, Music, Upload } from 'lucide-react';
import type { MusicSplitSheet, MusicTrack } from '@/src/types/music';
import { formatPlayCount, formatUseCount } from '@/src/utils/musicLogic';
import { computeAttributedCount } from '@/src/utils/musicSplitsLogic';

interface AnalyticsViewProps {
  tracks: MusicTrack[];
  splitSheets?: MusicSplitSheet[];
  onUploadClick: () => void;
}

export function AnalyticsView({ tracks, splitSheets = [], onUploadClick }: AnalyticsViewProps) {
  const summary = useMemo(() => {
    const totalPlays = tracks.reduce((sum, t) => sum + (t.playCount || 0), 0);
    const totalUses = tracks.reduce((sum, t) => sum + (t.useCount || 0), 0);
    const approved = tracks.filter((t) => t.status === 'approved').length;
    const pending = tracks.filter((t) => (t.status || 'pending') === 'pending').length;
    const rejected = tracks.filter((t) => t.status === 'rejected').length;
    const removed = tracks.filter((t) => t.status === 'removed').length;

    const topTracks = [...tracks]
      .sort((a, b) => (b.playCount || 0) + (b.useCount || 0) * 10 - ((a.playCount || 0) + (a.useCount || 0) * 10))
      .slice(0, 8);
    const maxPlay = Math.max(1, ...topTracks.map((t) => t.playCount || 0));

    const genreMap = new Map<string, { genre: string; plays: number; uses: number; count: number }>();
    for (const t of tracks) {
      const existing = genreMap.get(t.genre) || { genre: t.genre, plays: 0, uses: 0, count: 0 };
      existing.plays += t.playCount || 0;
      existing.uses += t.useCount || 0;
      existing.count += 1;
      genreMap.set(t.genre, existing);
    }
    const genres = Array.from(genreMap.values()).sort((a, b) => b.plays - a.plays);

    let worldwide = 0;
    let allowListed = 0;
    let blockListed = 0;
    for (const t of tracks) {
      const mode = t.countryAvailability?.mode || 'worldwide';
      if (mode === 'allow') allowListed += 1;
      else if (mode === 'block') blockListed += 1;
      else worldwide += 1;
    }

    const trackMap = new Map(tracks.map((t) => [t.id, t]));
    const reachMap = new Map<
      string,
      { name: string; label: string; tracks: number; plays: number; uses: number }
    >();
    for (const sheet of splitSheets) {
      const tr = trackMap.get(sheet.trackId);
      if (!tr) continue;
      for (const entry of sheet.entries) {
        const key = entry.email ? entry.email.toLowerCase() : entry.name.toLowerCase();
        const prev = reachMap.get(key) || {
          name: entry.name,
          label: entry.email || 'Rights holder',
          tracks: 0,
          plays: 0,
          uses: 0,
        };
        prev.tracks += 1;
        prev.plays += computeAttributedCount(tr.playCount || 0, entry.masterPct);
        prev.uses += computeAttributedCount(tr.useCount || 0, entry.masterPct);
        reachMap.set(key, prev);
      }
    }
    const artistReachMap = new Map<
      string,
      { name: string; label: string; tracks: number; plays: number; uses: number }
    >();
    for (const tr of tracks) {
      const key = tr.artist.trim().toLowerCase();
      const prev = artistReachMap.get(key) || {
        name: tr.artist,
        label: 'Catalog artist',
        tracks: 0,
        plays: 0,
        uses: 0,
      };
      prev.tracks += 1;
      prev.plays += tr.playCount || 0;
      prev.uses += tr.useCount || 0;
      artistReachMap.set(key, prev);
    }

    const collaboratorReach = Array.from(
      reachMap.size > 0 ? reachMap.values() : artistReachMap.values()
    ).sort((a, b) => b.plays - a.plays || b.uses - a.uses);

    return {
      totalPlays,
      totalUses,
      approved,
      pending,
      rejected,
      removed,
      topTracks,
      maxPlay,
      genres,
      territory: { worldwide, allowListed, blockListed },
      collaboratorReach,
      usingSplitAttribution: reachMap.size > 0,
    };
  }, [tracks, splitSheets]);

  if (tracks.length === 0) {
    return (
      <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400">
          <BarChart3 className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">No analytics yet</h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Upload your first track to see real clip plays, Looma post uses, genre breakdown, and country availability metrics.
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

  const approvalTotal = Math.max(1, tracks.length);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Total clip plays</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {summary.totalPlays.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">From Looma feed &amp; previews</p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Post attachments</p>
          <p className="mt-2 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
            {summary.totalUses.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Active clips inside posts</p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Approval rate</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {Math.round((summary.approved / approvalTotal) * 100)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.approved} of {tracks.length} live
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Avg. plays per song</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {Math.round(summary.totalPlays / approvalTotal).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across {tracks.length} tracks</p>
        </div>
      </div>

      {/* Top Performing Tracks Horizontal Bar Chart */}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
        <section className="min-w-0 rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-white">Top performing tracks</h3>
              <p className="text-xs text-slate-400">Ranked by combined clip plays and post attachments</p>
            </div>
            <Music className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
          </div>

          <div className="space-y-4">
            {summary.topTracks.map((track) => {
              const pct = Math.max(2, Math.round(((track.playCount || 0) / summary.maxPlay) * 100));
              return (
                <div key={track.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2 min-w-0 flex-1">
                      <span className="text-sm font-semibold text-white truncate">{track.title}</span>
                      <span className="text-xs text-slate-500 truncate shrink-0 max-w-[40%]">{track.artist}</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono text-xs tabular-nums">
                      <span className="text-slate-300">{formatPlayCount(track.playCount || 0)}</span>
                      <span className="text-cyan-300">{formatUseCount(track.useCount || 0)}</span>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-cyan-500/85 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Territory & Approval Summary */}
        <div className="min-w-0 space-y-6">
          <section className="rounded-xl border border-white/8 bg-[#10151F] p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-white">Review pipeline</h3>
            <div className="divide-y divide-white/6 text-sm">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-300">Approved</span>
                <span className="font-mono font-semibold text-emerald-400 tabular-nums">{summary.approved}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-300">Pending review</span>
                <span className="font-mono font-semibold text-amber-400 tabular-nums">{summary.pending}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-300">Rejected</span>
                <span className="font-mono font-semibold text-rose-400 tabular-nums">{summary.rejected}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-300">Removed</span>
                <span className="font-mono font-semibold text-slate-400 tabular-nums">{summary.removed}</span>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-white/8 bg-[#10151F] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Territory coverage</h3>
              <Globe className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </div>
            <div className="divide-y divide-white/6 text-sm">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-300">Worldwide</span>
                <span className="font-mono font-semibold text-white tabular-nums">{summary.territory.worldwide}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-300">Allow-list only</span>
                <span className="font-mono font-semibold text-white tabular-nums">{summary.territory.allowListed}</span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-300">Block-listed</span>
                <span className="font-mono font-semibold text-white tabular-nums">{summary.territory.blockListed}</span>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Genre Breakdown Table */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
        <div className="border-b border-white/8 px-6 py-4">
          <h3 className="font-display text-base font-bold text-white">Performance by genre</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                <th className="px-6 py-3">Genre</th>
                <th className="px-6 py-3 text-right">Songs</th>
                <th className="px-6 py-3 text-right">Plays</th>
                <th className="px-6 py-3 text-right">Post uses</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {summary.genres.map((g) => (
                <tr key={g.genre} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-6 py-3 font-medium text-white">{g.genre}</td>
                  <td className="px-6 py-3 text-right font-mono text-slate-300 tabular-nums">{g.count}</td>
                  <td className="px-6 py-3 text-right font-mono text-slate-200 tabular-nums">{g.plays.toLocaleString()}</td>
                  <td className="px-6 py-3 text-right font-mono text-cyan-300 tabular-nums">{g.uses.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Collaborator & Artist Reach Table */}
      {summary.collaboratorReach.length > 0 && (
        <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
          <div className="border-b border-white/8 px-6 py-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="font-display text-base font-bold text-white">
              {summary.usingSplitAttribution ? 'Collaborator reach (by split %)' : 'Artist reach'}
            </h3>
            <span className="text-xs text-slate-400">
              {summary.usingSplitAttribution
                ? 'Real clip plays & post uses attributed from master split sheets'
                : 'Add revenue split sheets to attribute plays to collaborators'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                  <th className="px-6 py-3">Name</th>
                  <th className="px-6 py-3 text-right">Songs</th>
                  <th className="px-6 py-3 text-right">Attr. plays</th>
                  <th className="px-6 py-3 text-right">Attr. post uses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {summary.collaboratorReach.slice(0, 12).map((row) => (
                  <tr
                    key={`${row.name}-${row.label}`}
                    className="hover:bg-white/[0.02] transition-colors"
                  >
                    <td className="px-6 py-3">
                      <p className="font-medium text-white">{row.name}</p>
                      <p className="text-xs text-slate-500">{row.label}</p>
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-slate-300 tabular-nums">
                      {row.tracks}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-slate-200 tabular-nums">
                      {row.plays.toLocaleString()}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-cyan-300 tabular-nums">
                      {row.uses.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
