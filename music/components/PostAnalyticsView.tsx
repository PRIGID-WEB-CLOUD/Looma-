import { useMemo } from 'react';
import { BarChart3, Clock, FileText, Image as ImageIcon, Layers, Music, Video } from 'lucide-react';
import type { MusicPostUsage, MusicTrack } from '@/src/types/music';
import { computePostAnalyticsSummary } from '@/src/utils/musicStudioAnalytics';
import { formatTrackDuration } from '@/src/utils/musicLogic';
import defaultCoverImg from '../../src/assets/images/music_default_cover_1798161965224.jpg';

interface PostAnalyticsViewProps {
  posts: MusicPostUsage[];
  tracks: MusicTrack[];
  onNavigatePosts: () => void;
}

export function PostAnalyticsView({
  posts,
  tracks,
  onNavigatePosts,
}: PostAnalyticsViewProps) {
  const analytics = useMemo(() => computePostAnalyticsSummary(posts), [posts]);
  const totalTrackPostUses = useMemo(
    () => tracks.reduce((sum, t) => sum + (t.useCount || 0), 0),
    [tracks]
  );

  const maxTrackPosts = Math.max(
    1,
    ...analytics.topTracksByUsage.map((item) => item.postsCount)
  );
  const totalFormatCount = Math.max(1, analytics.totalPosts);

  const formatRows = [
    {
      label: 'Photo posts',
      count: analytics.byMediaType.photo,
      icon: ImageIcon,
      barClass: 'bg-sky-400',
    },
    {
      label: 'Video posts',
      count: analytics.byMediaType.video,
      icon: Video,
      barClass: 'bg-purple-400',
    },
    {
      label: 'Text posts',
      count: analytics.byMediaType.text,
      icon: FileText,
      barClass: 'bg-emerald-400',
    },
    {
      label: 'Audio posts',
      count: analytics.byMediaType.audio,
      icon: Music,
      barClass: 'bg-cyan-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Music posts indexed</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {Math.max(analytics.totalPosts, totalTrackPostUses).toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {analytics.totalPosts} live feed placements matched
          </p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Post engagement</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-cyan-300 tabular-nums">
            {analytics.totalEngagement.toLocaleString()}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate tabular-nums">
            {analytics.totalLikes.toLocaleString()} likes · {analytics.totalComments.toLocaleString()} comments
          </p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Songs adopted</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums">
            {analytics.uniqueTracksUsed}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            Of {tracks.length} songs in catalog
          </p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Avg. clip length</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums">
            {analytics.avgClipDurationSec > 0 ? `${analytics.avgClipDurationSec}s` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">Selected by creators</p>
        </div>
      </div>

      {analytics.totalPosts === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-14 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 text-slate-400">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="font-display text-base font-bold text-white">No post usage analytics yet</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            As soon as Looma members attach your songs to photo, video, or text posts, format breakdowns, clip durations, and top post placements appear here automatically.
          </p>
          <button
            type="button"
            onClick={onNavigatePosts}
            className="min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-white/12 px-4 text-xs font-semibold text-white hover:border-white/25 cursor-pointer transition-colors"
          >
            View Music posts
          </button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          {/* Song Adoption Across Posts */}
          <section className="min-w-0 rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Music usage across posts
                </h3>
                <p className="text-xs text-slate-400">
                  Post volume, engagement, and average clip duration per song
                </p>
              </div>
              <Layers className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            </div>

            <div className="space-y-4">
              {analytics.topTracksByUsage.map((item) => {
                const widthPct = Math.max(4, Math.round((item.postsCount / maxTrackPosts) * 100));
                return (
                  <div key={item.trackId} className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img
                          src={item.trackCoverUrl || defaultCoverImg}
                          alt={item.trackTitle}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = defaultCoverImg;
                          }}
                          className="h-9 w-9 shrink-0 rounded-md object-cover border border-white/10"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {item.trackTitle}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {item.engagement.toLocaleString()} engagements · Avg{' '}
                            {item.avgClipDurationSec}s clip
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-cyan-300 tabular-nums shrink-0">
                        {item.postsCount} {item.postsCount === 1 ? 'post' : 'posts'}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full bg-cyan-500/85"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Post Format Breakdown */}
          <section className="min-w-0 rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">By post format</h3>
                <p className="text-xs text-slate-400">Where listeners hear your clips</p>
              </div>
              <Clock className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            </div>

            <div className="space-y-4">
              {formatRows.map((row) => {
                const Icon = row.icon;
                const pct = Math.round((row.count / totalFormatCount) * 100);
                return (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-slate-200 font-medium">
                        <Icon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {row.label}
                      </span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                      <div
                        className={`h-full rounded-full ${row.barClass}`}
                        style={{ width: `${row.count > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Top Performing Posts Table */}
      {analytics.topPosts.length > 0 && (
        <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
          <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">Top music post placements</h3>
              <p className="text-xs text-slate-400">Highest engagement posts using your catalog</p>
            </div>
            <button
              type="button"
              onClick={onNavigatePosts}
              className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer shrink-0"
            >
              Browse all →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                  <th className="px-5 py-3">Post creator</th>
                  <th className="px-4 py-3">Song</th>
                  <th className="hidden sm:table-cell px-4 py-3">Clip window</th>
                  <th className="px-4 py-3 text-right">Likes</th>
                  <th className="px-5 py-3 text-right">Comments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {analytics.topPosts.map((post) => (
                  <tr key={post.postId} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-5 py-3">
                      <p className="font-medium text-white truncate max-w-[160px]">{post.authorName}</p>
                      <p className="text-xs text-slate-500 capitalize">{post.mediaType}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-200 truncate max-w-[180px]">{post.trackTitle}</p>
                    </td>
                    <td className="hidden sm:table-cell px-4 py-3 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                      {formatTrackDuration(post.clipStartSeconds)}–{formatTrackDuration(post.clipEndSeconds)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-rose-300 tabular-nums">
                      {post.likesCount.toLocaleString()}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-cyan-300 tabular-nums">
                      {post.commentsCount.toLocaleString()}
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
