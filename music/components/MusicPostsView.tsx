import { useMemo, useState } from 'react';
import {
  FileText,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Music,
  Pause,
  Play,
  Search,
  Sparkles,
  Upload,
  Video,
} from 'lucide-react';
import type { MusicPostMediaType, MusicPostUsage, MusicTrack } from '@/src/types/music';
import { formatTrackDuration } from '@/src/utils/musicLogic';
import defaultCoverImg from '../../src/assets/images/music_default_cover_1798161965224.jpg';

interface MusicPostsViewProps {
  posts: MusicPostUsage[];
  tracks: MusicTrack[];
  currentTrackId?: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: MusicTrack) => void;
  onUploadClick: () => void;
  onNavigatePostAnalytics: () => void;
}

const MEDIA_BADGE: Record<
  MusicPostMediaType,
  { label: string; icon: typeof ImageIcon; className: string }
> = {
  photo: {
    label: 'Photo',
    icon: ImageIcon,
    className: 'bg-sky-500/15 text-sky-300 border-sky-400/20',
  },
  video: {
    label: 'Video',
    icon: Video,
    className: 'bg-purple-500/15 text-purple-300 border-purple-400/20',
  },
  text: {
    label: 'Text post',
    icon: FileText,
    className: 'bg-slate-500/15 text-slate-300 border-white/10',
  },
  audio: {
    label: 'Audio',
    icon: Music,
    className: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/20',
  },
};

export function MusicPostsView({
  posts,
  tracks,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onUploadClick,
  onNavigatePostAnalytics,
}: MusicPostsViewProps) {
  const [queryText, setQueryText] = useState('');
  const [trackFilter, setTrackFilter] = useState<string>('All');
  const [mediaFilter, setMediaFilter] = useState<MusicPostMediaType | 'All'>('All');

  const trackById = useMemo(() => {
    const map = new Map<string, MusicTrack>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const filteredPosts = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return posts.filter((post) => {
      if (trackFilter !== 'All' && post.trackId !== trackFilter) return false;
      if (mediaFilter !== 'All' && post.mediaType !== mediaFilter) return false;
      if (q) {
        const hay = `${post.trackTitle} ${post.authorName} ${post.authorHandle} ${post.caption} ${post.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, queryText, trackFilter, mediaFilter]);

  const totalLikes = useMemo(
    () => filteredPosts.reduce((s, p) => s + (p.likesCount || 0), 0),
    [filteredPosts]
  );
  const totalComments = useMemo(
    () => filteredPosts.reduce((s, p) => s + (p.commentsCount || 0), 0),
    [filteredPosts]
  );

  if (tracks.length === 0) {
    return (
      <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">No published music posts yet</h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Upload your songs to the Looma Music Library so members can attach your sound clips to their photo, video, and text posts.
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
    <div className="space-y-5">
      {/* Header Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 min-w-0">
          <p className="text-xs text-slate-400 truncate">Published posts</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-white tabular-nums">
            {filteredPosts.length}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 min-w-0">
          <p className="text-xs text-slate-400 truncate">Total likes</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-rose-300 tabular-nums">
            {totalLikes.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 min-w-0">
          <p className="text-xs text-slate-400 truncate">Total comments</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-cyan-300 tabular-nums">
            {totalComments.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <p className="text-xs text-slate-400 truncate">Usage breakdown</p>
            <p className="mt-1 text-xs font-semibold text-white truncate">View post trends</p>
          </div>
          <button
            type="button"
            onClick={onNavigatePostAnalytics}
            className="shrink-0 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-300 hover:border-cyan-400/40 cursor-pointer transition-colors"
          >
            Analytics
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search posts, creators, captions..."
            className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
          />
        </label>

        <select
          value={trackFilter}
          onChange={(e) => setTrackFilter(e.target.value)}
          aria-label="Filter by song"
          className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-sm text-white focus:border-cyan-400/50 focus:outline-none"
        >
          <option value="All">All songs ({tracks.length})</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} — {t.artist}
            </option>
          ))}
        </select>

        <select
          value={mediaFilter}
          onChange={(e) => setMediaFilter(e.target.value as MusicPostMediaType | 'All')}
          aria-label="Filter by post format"
          className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-sm text-white focus:border-cyan-400/50 focus:outline-none"
        >
          <option value="All">All post formats</option>
          <option value="photo">Photo posts</option>
          <option value="video">Video posts</option>
          <option value="text">Text posts</option>
          <option value="audio">Audio posts</option>
        </select>
      </div>

      {/* Posts Grid / List */}
      {filteredPosts.length === 0 ? (
        <div className="rounded-xl border border-white/8 bg-[#10151F] px-6 py-12 text-center space-y-2">
          <p className="text-sm font-semibold text-white">No matching Looma posts found</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {posts.length === 0
              ? 'Once approved songs are attached to Looma photo, video, or text posts in the feed, every placement appears here live.'
              : 'Try clearing your search or switching song and format filters.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredPosts.map((post) => {
            const badge = MEDIA_BADGE[post.mediaType];
            const BadgeIcon = badge.icon;
            const track = trackById.get(post.trackId);
            const isTrackActive = currentTrackId === post.trackId && isPlaying;
            const dateStr = new Date(post.createdAtMs).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });

            return (
              <article
                key={post.postId}
                className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Author + Media Type */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {post.authorAvatar ? (
                        <img
                          src={post.authorAvatar}
                          alt={post.authorName}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-full object-cover border border-white/10"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold text-white">
                          {post.authorName.trim().charAt(0).toUpperCase() || 'L'}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{post.authorName}</p>
                        <p className="truncate text-xs text-slate-400">
                          {post.authorHandle} · {dateStr}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                    >
                      <BadgeIcon className="h-3 w-3" aria-hidden="true" />
                      {badge.label}
                    </span>
                  </div>

                  {/* Caption & Post Thumbnail */}
                  <div className="flex gap-3">
                    {post.imageUrl && (
                      <img
                        src={post.imageUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 shrink-0 rounded-lg object-cover border border-white/10 bg-slate-900"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm text-slate-200 line-clamp-3">
                        {post.caption || '(No text caption)'}
                      </p>
                      <p className="text-[11px] text-slate-500">Category: {post.category}</p>
                    </div>
                  </div>
                </div>

                {/* Attached Sound Bar + Engagement */}
                <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {track ? (
                      <button
                        type="button"
                        onClick={() => onPlayTrack(track)}
                        aria-label={
                          isTrackActive ? `Pause ${post.trackTitle}` : `Play ${post.trackTitle}`
                        }
                        className="relative h-8 w-8 shrink-0 overflow-hidden rounded-md bg-slate-900 cursor-pointer"
                      >
                        <img
                          src={post.trackCoverUrl || defaultCoverImg}
                          alt={post.trackTitle}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = defaultCoverImg;
                          }}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white">
                          {isTrackActive ? (
                            <Pause className="h-3.5 w-3.5 fill-white" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-white ml-0.5" />
                          )}
                        </span>
                      </button>
                    ) : null}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-white">
                        ♪ {post.trackTitle}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-400 tabular-nums">
                        Clip {formatTrackDuration(post.clipStartSeconds)}–
                        {formatTrackDuration(post.clipEndSeconds)} ({post.clipDurationSeconds}s)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono text-xs text-slate-300 tabular-nums">
                    <span className="inline-flex items-center gap-1" title="Likes">
                      <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                      {post.likesCount.toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1" title="Comments">
                      <MessageCircle className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                      {post.commentsCount.toLocaleString()}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
