import type {
  AttachedMusicTrack,
  MusicFilterOptions,
  MusicGenre,
  MusicMood,
  MusicTrack,
  MusicUploadPayload,
} from '../types/music';

export const STARTER_MUSIC_TRACKS: MusicTrack[] = [
  {
    id: 'track-afro-lagos-groove',
    title: 'Lagos Sunset Vibes',
    artist: 'Kemi Beats',
    album: 'Afro Horizon',
    genre: 'Afrobeats',
    mood: 'Upbeat',
    durationSeconds: 168,
    bpm: 108,
    coverUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/682/682129_11861866-lq.mp3',
    clipStartSeconds: 15,
    clipDurationSeconds: 15,
    isTrending: true,
    isFeatured: true,
    playCount: 14200,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714000000000,
    updatedAtMs: 1714000000000,
  },
  {
    id: 'track-amapiano-jozi-nights',
    title: 'Jozi Midnight Log Drum',
    artist: 'DJ Thabo & The Soul Tribe',
    album: 'Soweto Echoes',
    genre: 'Amapiano',
    mood: 'Party',
    durationSeconds: 210,
    bpm: 112,
    coverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/648/648358_11861866-lq.mp3',
    clipStartSeconds: 30,
    clipDurationSeconds: 15,
    isTrending: true,
    isFeatured: true,
    playCount: 28900,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714100000000,
    updatedAtMs: 1714100000000,
  },
  {
    id: 'track-lofi-coffee-study',
    title: 'Rainy Rooftop Coffee',
    artist: 'Breeze Chill',
    album: 'Midnight Study Session',
    genre: 'Lo-Fi',
    mood: 'Chill',
    durationSeconds: 145,
    bpm: 82,
    coverUrl: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/612/612095_11861866-lq.mp3',
    clipStartSeconds: 0,
    clipDurationSeconds: 15,
    isTrending: true,
    isFeatured: false,
    playCount: 19500,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714200000000,
    updatedAtMs: 1714200000000,
  },
  {
    id: 'track-rnb-golden-hour',
    title: 'Golden Hour Feelings',
    artist: 'Aria Nicole',
    album: 'Velvet Sky',
    genre: 'R&B',
    mood: 'Romantic',
    durationSeconds: 192,
    bpm: 96,
    coverUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/615/615694_11861866-lq.mp3',
    clipStartSeconds: 45,
    clipDurationSeconds: 15,
    isTrending: false,
    isFeatured: true,
    playCount: 9400,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714300000000,
    updatedAtMs: 1714300000000,
  },
  {
    id: 'track-pop-electric-pulse',
    title: 'Electric Glow',
    artist: 'Nova & The City',
    album: 'Neon Lights',
    genre: 'Pop',
    mood: 'Energetic',
    durationSeconds: 176,
    bpm: 124,
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/659/659614_11861866-lq.mp3',
    clipStartSeconds: 20,
    clipDurationSeconds: 15,
    isTrending: true,
    isFeatured: false,
    playCount: 31200,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714400000000,
    updatedAtMs: 1714400000000,
  },
  {
    id: 'track-acoustic-warm-memories',
    title: 'Warm Sunday Memories',
    artist: 'David Chen',
    album: 'Strings & Stories',
    genre: 'Acoustic',
    mood: 'Reflective',
    durationSeconds: 158,
    bpm: 78,
    coverUrl: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/580/580193_11861866-lq.mp3',
    clipStartSeconds: 10,
    clipDurationSeconds: 15,
    isTrending: false,
    isFeatured: false,
    playCount: 6800,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714500000000,
    updatedAtMs: 1714500000000,
  },
  {
    id: 'track-gospel-dawn-praise',
    title: 'Morning Light Alleluia',
    artist: 'Grace Community Choir',
    album: 'Sanctuary Melodies',
    genre: 'Gospel',
    mood: 'Inspirational',
    durationSeconds: 240,
    bpm: 88,
    coverUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/568/568340_11861866-lq.mp3',
    clipStartSeconds: 60,
    clipDurationSeconds: 15,
    isTrending: false,
    isFeatured: true,
    playCount: 11400,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714600000000,
    updatedAtMs: 1714600000000,
  },
  {
    id: 'track-hiphop-urban-tempo',
    title: 'Metro 808s & Bounce',
    artist: 'T-Raw Beats',
    album: 'Concrete Waves',
    genre: 'Hip Hop',
    mood: 'Energetic',
    durationSeconds: 185,
    bpm: 140,
    coverUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/682/682129_11861866-lq.mp3',
    clipStartSeconds: 15,
    clipDurationSeconds: 15,
    isTrending: true,
    isFeatured: false,
    playCount: 22100,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714700000000,
    updatedAtMs: 1714700000000,
  },
  {
    id: 'track-electronic-cyber-pulse',
    title: 'Hyperdrive Synthesis',
    artist: 'Pulsewave',
    album: 'Digital Odyssey',
    genre: 'Electronic',
    mood: 'Upbeat',
    durationSeconds: 205,
    bpm: 128,
    coverUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/659/659614_11861866-lq.mp3',
    clipStartSeconds: 28,
    clipDurationSeconds: 15,
    isTrending: false,
    isFeatured: false,
    playCount: 8900,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714800000000,
    updatedAtMs: 1714800000000,
  },
  {
    id: 'track-chill-sea-breeze',
    title: 'Coastal Horizon Drift',
    artist: 'Mira Sol',
    album: 'Shoreline Whispers',
    genre: 'Chill',
    mood: 'Focus',
    durationSeconds: 160,
    bpm: 75,
    coverUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
    audioUrl: 'https://cdn.freesound.org/previews/612/612095_11861866-lq.mp3',
    clipStartSeconds: 5,
    clipDurationSeconds: 15,
    isTrending: false,
    isFeatured: true,
    playCount: 13500,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714900000000,
    updatedAtMs: 1714900000000,
  },
];

export function formatTrackDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatPlayCount(count: number): string {
  if (!count || count < 0) return '0 plays';
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M plays`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K plays`;
  }
  return `${count} plays`;
}

export function sanitizeClipWindow(
  startSeconds: number,
  clipDurationSeconds: number,
  trackTotalSeconds: number
): { clipStartSeconds: number; clipDurationSeconds: number } {
  const total = Math.max(1, Math.round(trackTotalSeconds || 30));
  const dur = Math.min(Math.max(5, Math.round(clipDurationSeconds || 15)), total);
  let start = Math.max(0, Math.round(startSeconds || 0));
  if (start + dur > total) {
    start = Math.max(0, total - dur);
  }
  return { clipStartSeconds: start, clipDurationSeconds: dur };
}

export function filterMusicTracks(
  tracks: MusicTrack[],
  options: MusicFilterOptions = {}
): MusicTrack[] {
  const query = (options.query || '').trim().toLowerCase();
  const genre = options.genre && options.genre !== 'All' ? options.genre : null;
  const mood = options.mood && options.mood !== 'All' ? options.mood : null;
  const onlyTrending = Boolean(options.onlyTrending);
  const sortBy = options.sortBy || 'trending';

  let filtered = tracks.filter((t) => {
    if (genre && t.genre !== genre) return false;
    if (mood && t.mood !== mood) return false;
    if (onlyTrending && !t.isTrending) return false;

    if (query) {
      const matchTitle = t.title.toLowerCase().includes(query);
      const matchArtist = t.artist.toLowerCase().includes(query);
      const matchAlbum = (t.album || '').toLowerCase().includes(query);
      const matchGenre = t.genre.toLowerCase().includes(query);
      const matchMood = (t.mood || '').toLowerCase().includes(query);
      return matchTitle || matchArtist || matchAlbum || matchGenre || matchMood;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortBy === 'plays') {
      return (b.playCount || 0) - (a.playCount || 0);
    }
    if (sortBy === 'latest') {
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    }
    if (sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }
    // Default 'trending': featured/trending first, then play count
    if (a.isTrending && !b.isTrending) return -1;
    if (!a.isTrending && b.isTrending) return 1;
    if (a.isFeatured && !b.isFeatured) return -1;
    if (!a.isFeatured && b.isFeatured) return 1;
    return (b.playCount || 0) - (a.playCount || 0);
  });
}

export function validateMusicTrackPayload(
  payload: Partial<MusicUploadPayload>
): { valid: boolean; error?: string } {
  if (!payload.title || !payload.title.trim()) {
    return { valid: false, error: 'Song title is required.' };
  }
  if (payload.title.trim().length > 100) {
    return { valid: false, error: 'Song title cannot exceed 100 characters.' };
  }
  if (!payload.artist || !payload.artist.trim()) {
    return { valid: false, error: 'Artist name is required.' };
  }
  if (payload.artist.trim().length > 80) {
    return { valid: false, error: 'Artist name cannot exceed 80 characters.' };
  }
  if (!payload.genre) {
    return { valid: false, error: 'Please select a music genre.' };
  }
  if (!payload.audioUrl || !payload.audioUrl.trim()) {
    return { valid: false, error: 'Audio file or stream URL is required.' };
  }
  if (!payload.coverUrl || !payload.coverUrl.trim()) {
    return { valid: false, error: 'Cover art image is required.' };
  }
  const duration = Number(payload.durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) {
    return { valid: false, error: 'Valid duration is required.' };
  }
  return { valid: true };
}

export function createAttachedMusicTrack(
  track: MusicTrack,
  options?: {
    clipStartSeconds?: number;
    clipDurationSeconds?: number;
    stickerStyle?: 'vinyl' | 'tag' | 'waveform';
  }
): AttachedMusicTrack {
  const sanitized = sanitizeClipWindow(
    options?.clipStartSeconds ?? track.clipStartSeconds ?? 0,
    options?.clipDurationSeconds ?? track.clipDurationSeconds ?? 15,
    track.durationSeconds
  );

  return {
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    coverUrl: track.coverUrl,
    audioUrl: track.audioUrl,
    genre: track.genre,
    clipStartSeconds: sanitized.clipStartSeconds,
    clipDurationSeconds: sanitized.clipDurationSeconds,
    stickerStyle: options?.stickerStyle || 'vinyl',
  };
}

/**
 * Generate a deterministic array of simulated equalizer/waveform amplitudes (0.15 - 1.0)
 * based on the track title and ID for visual waveform rendering.
 */
export function generateWaveformPattern(seed: string, barCount = 24): number[] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const result: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const pseudo = Math.abs(Math.sin((hash + i * 37) * 0.123));
    // Scale between 0.2 and 1.0 with natural rhythm
    const val = 0.2 + pseudo * 0.8;
    result.push(Number(val.toFixed(2)));
  }
  return result;
}
