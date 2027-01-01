import { useMemo } from 'react';
import { ArrowRight, Megaphone } from 'lucide-react';
import type { Post } from '../../src/types/social';
import {
  type ExtendedWorkspaceMetrics,
  type PlatformAnnouncement,
} from '../adminLogic';
import type { AdminSectionId } from '../AdminView';

interface OverviewAnalyticsSectionProps {
  metrics: ExtendedWorkspaceMetrics;
  posts: Post[];
  hiddenSet: Set<string>;
  announcements: PlatformAnnouncement[];
  pendingVerificationsCount?: number;
  pendingMusicCount?: number;
  pendingOrdersCount?: number;
  onNavigateSection: (section: AdminSectionId) => void;
}

function getPostFormatLabel(post: Post): 'Video' | 'Photo' | 'Audio' | 'Music' | 'Text' {
  if (post.videoUrl?.trim()) return 'Video';
  if (post.imageUrl?.trim() || (post.mediaItems && post.mediaItems.length > 0)) return 'Photo';
  if (post.audioUrl?.trim()) return 'Audio';
  if (post.musicRef?.trackId || post.musicTrack?.audioUrl) return 'Music';
  return 'Text';
}

export function OverviewAnalyticsSection({
  metrics,
  posts,
  hiddenSet,
  announcements,
  pendingVerificationsCount = 0,
  pendingMusicCount = 0,
  pendingOrdersCount = 0,
  onNavigateSection,
}: OverviewAnalyticsSectionProps) {
  const activeBanners = useMemo(
    () => announcements.filter((a) => a.active),
    [announcements]
  );

  const activationRate =
    metrics.totalMembers > 0
      ? Math.round((metrics.onboardedMembers / metrics.totalMembers) * 100)
      : 0;

  const formatBreakdown = useMemo(() => {
    const counts = {
      Photo: 0,
      Video: 0,
      Music: 0,
      Audio: 0,
      Text: 0,
    };
    let musicAttachedCount = 0;

    for (const post of posts) {
      const fmt = getPostFormatLabel(post);
      counts[fmt] += 1;
      if (post.musicRef?.trackId || post.musicTrack?.audioUrl) {
        musicAttachedCount += 1;
      }
    }

    const total = posts.length || 1;
    return {
      total: posts.length,
      musicAttachedCount,
      rows: [
        { label: 'Photo posts', count: counts.Photo, pct: Math.round((counts.Photo / total) * 100) },
        { label: 'Video posts', count: counts.Video, pct: Math.round((counts.Video / total) * 100) },
        { label: 'Text with music', count: counts.Music, pct: Math.round((counts.Music / total) * 100) },
        { label: 'Voice / audio', count: counts.Audio, pct: Math.round((counts.Audio / total) * 100) },
        { label: 'Plain text', count: counts.Text, pct: Math.round((counts.Text / total) * 100) },
      ],
    };
  }, [posts]);

  const queueRows: Array<{
    label: string;
    count: number;
    section: AdminSectionId;
    urgent?: boolean;
  }> = [
    {
      label: 'Open reports',
      count: metrics.openReports,
      section: 'reports',
      urgent: metrics.criticalReports > 0,
    },
    {
      label: 'Pending appeals',
      count: metrics.pendingAppeals,
      section: 'reports',
    },
    {
      label: 'Verification requests',
      count: pendingVerificationsCount,
      section: 'verification',
    },
    {
      label: 'Music pending review',
      count: pendingMusicCount,
      section: 'music',
    },
    {
      label: 'Pending orders',
      count: pendingOrdersCount,
      section: 'commerce',
    },
    {
      label: 'Access inquiries',
      count: metrics.pendingInquiries,
      section: 'governance',
    },
  ];

  const recentPosts = useMemo(
    () =>
      [...posts]
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0))
        .slice(0, 8),
    [posts]
  );

  return (
    <div className="space-y-6">
      {/* Unified KPI Strip (single elevation, hairline dividers) */}
      <section
        aria-label="Key platform metrics"
        className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden"
      >
        <button
          type="button"
          onClick={() => onNavigateSection('users')}
          className="text-left p-5 border-b border-r lg:border-b-0 border-slate-200/70 dark:border-slate-800/70 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Community members
          </p>
          <p className="font-display text-2xl sm:text-[28px] font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums tracking-tight">
            {metrics.totalMembers.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {metrics.onlineMembers} online · {activationRate}% onboarded
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('moderation')}
          className="text-left p-5 border-b lg:border-b-0 lg:border-r border-slate-200/70 dark:border-slate-800/70 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Posts &amp; stories
          </p>
          <p className="font-display text-2xl sm:text-[28px] font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums tracking-tight">
            {metrics.totalPosts.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {metrics.hiddenPosts} hidden · {metrics.activeStoryAuthors} story authors
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('reports')}
          className="text-left p-5 border-r border-slate-200/70 dark:border-slate-800/70 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Open reports
          </p>
          <p
            className={`font-display text-2xl sm:text-[28px] font-bold mt-1.5 tabular-nums tracking-tight ${
              metrics.criticalReports > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {metrics.openReports.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {metrics.criticalReports} urgent · {metrics.pendingAppeals} appeals
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection('users')}
          className="text-left p-5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
        >
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Enforced accounts
          </p>
          <p className="font-display text-2xl sm:text-[28px] font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums tracking-tight">
            {(metrics.restrictedMembers + metrics.suspendedMembers).toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {metrics.restrictedMembers} restricted · {metrics.suspendedMembers} suspended
          </p>
        </button>
      </section>

      {/* Content Format Breakdown + Action Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Content mix
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {formatBreakdown.total} total posts · {formatBreakdown.musicAttachedCount} with music attached · {metrics.totalEngagement.toLocaleString()} total interactions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('moderation')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Moderate content
            </button>
          </div>

          <div className="space-y-3.5">
            {formatBreakdown.rows.map((row) => (
              <div key={row.label} className="space-y-1.5">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    {row.label}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                    {row.count} · {formatBreakdown.total > 0 ? `${row.pct}%` : '0%'}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-200"
                    style={{ width: `${row.count === 0 ? 0 : Math.max(3, row.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800/70">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Action queues
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {metrics.adminOperators} active {metrics.adminOperators === 1 ? 'operator' : 'operators'}
            </p>
          </div>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70 flex-1">
            {queueRows.map((row) => (
              <li key={row.label}>
                <button
                  type="button"
                  onClick={() => onNavigateSection(row.section)}
                  className="w-full min-h-[44px] px-5 py-2.5 flex items-center justify-between gap-3 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer text-left"
                >
                  <span className="text-slate-700 dark:text-slate-200 truncate">
                    {row.label}
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        row.count === 0
                          ? 'text-slate-400 dark:text-slate-500'
                          : row.urgent
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {row.count}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Active Announcements (compact bar) */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 rounded-xl px-5 py-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <Megaphone className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Active announcements
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('governance')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage
          </button>
        </div>

        {activeBanners.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            No announcements are currently shown to members.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/70">
            {activeBanners.slice(0, 3).map((banner) => (
              <li
                key={banner.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 sm:gap-4"
              >
                <div className="min-w-0">
                  <span className="text-sm font-medium text-slate-900 dark:text-white">
                    {banner.title}
                  </span>
                  <span className="text-slate-400 mx-2" aria-hidden="true">·</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {banner.body}
                  </span>
                </div>
                <span
                  className={`text-xs font-medium shrink-0 capitalize ${
                    banner.severity === 'maintenance'
                      ? 'text-red-600 dark:text-red-400'
                      : banner.severity === 'warning'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {banner.severity}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recent Feed Submissions (High-Density Table) */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Recent posts
          </h2>
          <button
            type="button"
            onClick={() => onNavigateSection('moderation')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all
          </button>
        </div>

        {recentPosts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No member posts have been published yet.
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/70">
              {recentPosts.map((post) => {
                const isHidden = hiddenSet.has(post.id);
                const formatLabel = getPostFormatLabel(post);
                return (
                  <div key={post.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {post.authorName}
                      </span>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          isHidden
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {isHidden ? 'Hidden' : 'Live'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {post.caption || post.mediaTitle || 'Media post'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatLabel} · {post.likesCount} likes · {post.commentsCount} comments
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200/70 dark:border-slate-800/70 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-5">Author</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Content</th>
                    <th className="py-2.5 px-4 text-right">Engagement</th>
                    <th className="py-2.5 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {recentPosts.map((post) => {
                    const isHidden = hiddenSet.has(post.id);
                    const formatLabel = getPostFormatLabel(post);
                    return (
                      <tr
                        key={post.id}
                        className="h-11 hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="px-5 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {post.authorName}
                        </td>
                        <td className="px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatLabel}
                        </td>
                        <td className="px-4 text-slate-600 dark:text-slate-300 max-w-md truncate">
                          {post.caption || post.mediaTitle || 'Media post'}
                        </td>
                        <td className="px-4 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {post.likesCount} · {post.commentsCount}
                        </td>
                        <td className="px-5 text-right whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              isHidden
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {isHidden ? 'Hidden' : 'Live'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
