import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Disc3,
  Download,
  Flame,
  Globe,
  Headphones,
  Heart,
  Loader2,
  Music,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MusicGenre, MusicMood, MusicTrack } from '@/src/types/music';
import { MUSIC_GENRES, MUSIC_MOODS } from '@/src/types/music';
import {
  createMusicTrack,
  deleteMusicTrack,
  fetchMusicCatalog,
  incrementTrackPlayCount,
  uploadTrackAudio,
  uploadTrackCoverArt,
} from '@/src/services/music';
import {
  filterMusicTracks,
  formatPlayCount,
  formatTrackDuration,
  generateWaveformPattern,
} from '@/src/utils/musicLogic';

export function MusicManagerApp() {
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<MusicGenre | 'All'>('All');
  const [selectedMood, setSelectedMood] = useState<MusicMood | 'All'>('All');
  const [activeTab, setActiveTab] = useState<'trending' | 'all' | 'upload'>('trending');

  // Currently playing persistent bottom player state
  const [currentTrack, setCurrentTrack] = useState<MusicTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Upload Modal State
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadArtist, setUploadArtist] = useState('');
  const [uploadAlbum, setUploadAlbum] = useState('');
  const [uploadGenre, setUploadGenre] = useState<MusicGenre>('Afrobeats');
  const [uploadMood, setUploadMood] = useState<MusicMood>('Upbeat');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Load catalog on mount
  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchMusicCatalog()
      .then((catalog) => {
        if (!active) return;
        setTracks(catalog);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Filter tracks
  const filteredTracks = useMemo(() => {
    return filterMusicTracks(tracks, {
      query: searchQuery,
      genre: selectedGenre,
      mood: selectedMood,
      onlyTrending: activeTab === 'trending',
      sortBy: activeTab === 'trending' ? 'trending' : 'plays',
    });
  }, [tracks, searchQuery, selectedGenre, selectedMood, activeTab]);

  // Audio Player Management
  const handlePlayTrack = (track: MusicTrack) => {
    const audio = audioRef.current || new Audio();
    audioRef.current = audio;

    if (currentTrack?.id === track.id && isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (currentTrack?.id !== track.id) {
      audio.src = track.audioUrl;
      audio.preload = 'auto';
      setCurrentTrack(track);
    }

    audio.muted = isMuted;
    audio
      .play()
      .then(() => {
        setIsPlaying(true);
        void incrementTrackPlayCount(track.id);
      })
      .catch((err) => {
        console.warn('[MusicManager] Playback failed:', err);
        setIsPlaying(false);
      });

    audio.ontimeupdate = () => {
      setCurrentTime(audio.currentTime);
      setDuration(audio.duration || track.durationSeconds);
    };
    audio.onended = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
  };

  const handleTogglePlayPause = () => {
    if (!currentTrack || !audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleSeek = (newTime: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!audioFile || !uploadTitle.trim() || !uploadArtist.trim()) {
      setUploadError('Song file, title, and artist are required.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setUploadProgress(15);
    try {
      const audioRes = await uploadTrackAudio(audioFile, (pct) => setUploadProgress(20 + Math.round(pct * 0.5)));
      setUploadProgress(75);

      let coverUrl = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80';
      if (coverFile) {
        coverUrl = await uploadTrackCoverArt(coverFile, (pct) => setUploadProgress(80 + Math.round(pct * 0.2)));
      }
      setUploadProgress(92);

      const newTrack = await createMusicTrack({
        title: uploadTitle.trim(),
        artist: uploadArtist.trim(),
        album: uploadAlbum.trim() || undefined,
        genre: uploadGenre,
        mood: uploadMood,
        durationSeconds: audioRes.durationSeconds,
        coverUrl,
        audioUrl: audioRes.url,
      });

      setTracks((prev) => [newTrack, ...prev]);
      setUploadModalOpen(false);
      setUploadTitle('');
      setUploadArtist('');
      setUploadAlbum('');
      setAudioFile(null);
      setCoverFile(null);
      setCoverPreviewUrl('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not upload track.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-white pb-32">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Radio className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-display text-lg font-bold text-white tracking-tight">
              Looma Music Manager &amp; Discovery
            </h1>
            <p className="text-xs text-slate-400">
              Discover, manage, and use songs for posts and stories like Facebook
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/"
            className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Looma Feed</span>
          </a>

          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="min-h-[40px] px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold inline-flex items-center gap-2 shadow-lg shadow-cyan-500/25 transition-all active:scale-95 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Song</span>
          </button>
        </div>
      </header>

      {/* Hero Discovery Banner */}
      <section className="relative overflow-hidden bg-gradient-to-b from-blue-950/60 via-slate-900/40 to-slate-950 border-b border-white/10 px-4 sm:px-8 py-10 sm:py-16">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(6,182,212,0.15),transparent_50%)] pointer-events-none" />
        <div className="max-w-6xl mx-auto space-y-6 relative z-10">
          <div className="max-w-2xl space-y-3">
            <span className="px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-bold uppercase tracking-wider inline-block">
              Song Discovery for Posts &amp; Stories
            </span>
            <h2 className="font-display text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-none">
              Feel the Rhythm of Global Social
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Explore trending Afrobeats, Amapiano, Lo-Fi, and Pop hits. Attach your favorite audio clips to stories and posts with one tap.
            </p>
          </div>

          {/* Search bar */}
          <div className="relative max-w-2xl">
            <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by song title, artist, album, or genre..."
              className="w-full pl-12 pr-4 py-3.5 text-sm sm:text-base rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 transition-all shadow-2xl"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Genre & Mood Filter Pills */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedGenre('All')}
                className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                  selectedGenre === 'All'
                    ? 'bg-cyan-500 text-slate-950 font-bold'
                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                }`}
              >
                All Genres
              </button>
              {MUSIC_GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setSelectedGenre(g)}
                  className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
                    selectedGenre === g
                      ? 'bg-cyan-500 text-slate-950 font-bold'
                      : 'bg-white/10 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <span className="text-xs text-slate-400 font-medium shrink-0 mr-1">Mood:</span>
              <button
                type="button"
                onClick={() => setSelectedMood('All')}
                className={`min-h-[30px] px-3 rounded-xl text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                  selectedMood === 'All'
                    ? 'bg-white/25 text-white font-semibold'
                    : 'bg-white/5 text-slate-400 hover:bg-white/10'
                }`}
              >
                All Moods
              </button>
              {MUSIC_MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMood(m)}
                  className={`min-h-[30px] px-3 rounded-xl text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                    selectedMood === m
                      ? 'bg-white/25 text-white font-semibold'
                      : 'bg-white/5 text-slate-400 hover:bg-white/10'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('trending')}
              className={`min-h-[38px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                activeTab === 'trending'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>Trending Charts</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`min-h-[38px] px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                activeTab === 'all'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              <Headphones className="w-4 h-4" />
              <span>Full Track Catalog</span>
            </button>
          </div>

          <p className="text-xs text-slate-400 tabular-nums">
            Showing {filteredTracks.length} tracks
          </p>
        </div>

        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-slate-400">
            <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm">Loading music catalog...</p>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className="py-24 text-center space-y-3 text-slate-400">
            <p className="text-base font-semibold text-white">No tracks match your filters</p>
            <p className="text-xs">Try selecting a different genre or searching for another song.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTracks.map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              const isCurrentPlaying = isCurrent && isPlaying;
              const waveform = generateWaveformPattern(track.id, 16);

              return (
                <div
                  key={track.id}
                  className={`group rounded-3xl p-4 border transition-all flex flex-col justify-between gap-4 ${
                    isCurrent
                      ? 'bg-gradient-to-b from-cyan-950/50 to-slate-900 border-cyan-500/50 shadow-xl shadow-cyan-500/10'
                      : 'bg-slate-900/60 hover:bg-slate-900 border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 bg-slate-800 shadow-md">
                      <img
                        src={track.coverUrl}
                        alt={track.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <button
                        type="button"
                        onClick={() => handlePlayTrack(track)}
                        aria-label={isCurrentPlaying ? 'Pause song' : 'Play song'}
                        className="absolute inset-0 bg-black/40 hover:bg-black/60 flex items-center justify-center text-white transition-colors cursor-pointer"
                      >
                        {isCurrentPlaying ? (
                          <Pause className="w-6 h-6 fill-white" />
                        ) : (
                          <Play className="w-6 h-6 fill-white ml-0.5" />
                        )}
                      </button>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-white truncate">{track.title}</p>
                        {track.isTrending && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300">
                            HOT
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5">{track.artist}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] font-semibold text-slate-300">
                          {track.genre}
                        </span>
                        {track.mood && (
                          <span className="px-2 py-0.5 rounded-md bg-cyan-500/10 text-[10px] font-semibold text-cyan-300">
                            {track.mood}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Waveform preview & metrics */}
                  <div className="space-y-3 pt-2 border-t border-white/10">
                    <div className="flex items-end gap-0.5 h-6 px-1">
                      {waveform.map((h, i) => (
                        <span
                          key={i}
                          className={`w-1 rounded-full transition-all ${
                            isCurrentPlaying ? 'bg-cyan-400 animate-pulse' : 'bg-white/20'
                          }`}
                          style={{
                            height: `${Math.max(25, h * 100)}%`,
                            animationDelay: `${i * 90}ms`,
                          }}
                        />
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span className="tabular-nums">{formatTrackDuration(track.durationSeconds)}</span>
                      <span className="tabular-nums">{formatPlayCount(track.playCount)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Persistent Bottom Music Player */}
      {currentTrack && (
        <footer className="fixed bottom-0 inset-x-0 z-50 bg-slate-900/95 backdrop-blur-xl border-t border-white/15 px-4 sm:px-8 py-3.5 shadow-2xl">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
              <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-slate-800 shadow-md">
                <img
                  src={currentTrack.coverUrl}
                  alt={currentTrack.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{currentTrack.title}</p>
                <p className="text-xs text-slate-400 truncate">{currentTrack.artist}</p>
              </div>
            </div>

            {/* Play controls & Seek bar */}
            <div className="flex-1 max-w-xl w-full space-y-1.5">
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={handleTogglePlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-10 h-10 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 flex items-center justify-center shadow-lg cursor-pointer transition-transform active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-slate-950" />
                  ) : (
                    <Play className="w-5 h-5 fill-slate-950 ml-0.5" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
                <span>{formatTrackDuration(currentTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={duration || currentTrack.durationSeconds}
                  step={1}
                  value={currentTime}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  className="flex-1 h-1.5 bg-white/20 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                />
                <span>{formatTrackDuration(duration || currentTrack.durationSeconds)}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !isMuted;
                  setIsMuted(nextMuted);
                  if (audioRef.current) audioRef.current.muted = nextMuted;
                }}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Upload Song Modal */}
      {uploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-song-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden p-6 space-y-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <h3 id="upload-song-title" className="font-display text-lg font-bold">
                  Upload Song to Catalog
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-800 text-xs text-red-200">
                {uploadError}
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Song Title *</label>
                  <input
                    type="text"
                    required
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="e.g. Lagos Sunset Vibes"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 text-sm border border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Artist Name *</label>
                  <input
                    type="text"
                    required
                    value={uploadArtist}
                    onChange={(e) => setUploadArtist(e.target.value)}
                    placeholder="e.g. Kemi Beats"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 text-sm border border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Album (optional)</label>
                  <input
                    type="text"
                    value={uploadAlbum}
                    onChange={(e) => setUploadAlbum(e.target.value)}
                    placeholder="Album title"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 text-sm border border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Genre</label>
                  <select
                    value={uploadGenre}
                    onChange={(e) => setUploadGenre(e.target.value as MusicGenre)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 text-sm border border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-white"
                  >
                    {MUSIC_GENRES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-300">Mood</label>
                  <select
                    value={uploadMood}
                    onChange={(e) => setUploadMood(e.target.value as MusicMood)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 text-sm border border-slate-700 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-white"
                  >
                    {MUSIC_MOODS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Audio File Picker */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">Audio File (MP3 / WAV) *</label>
                <input
                  type="file"
                  accept="audio/*"
                  required
                  onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-400 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-cyan-500 file:text-slate-950 hover:file:bg-cyan-400 cursor-pointer"
                />
              </div>

              {/* Cover Art Picker */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">Cover Art Image (optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setCoverFile(file);
                      setCoverPreviewUrl(URL.createObjectURL(file));
                    }
                  }}
                  className="w-full text-xs text-slate-400 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/20 cursor-pointer"
                />
              </div>

              {uploading && (
                <div className="space-y-1.5 pt-2">
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-500 transition-all"
                      style={{ width: `${Math.max(10, uploadProgress)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    Uploading track &amp; processing ({uploadProgress}%)...
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setUploadModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading || !audioFile}
                  className="px-6 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold shadow-lg shadow-cyan-500/25 cursor-pointer disabled:opacity-50"
                >
                  {uploading ? 'Publishing...' : 'Publish to Catalog'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
