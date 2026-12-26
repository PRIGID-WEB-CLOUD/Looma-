import type {
  AttachedMusicTrack,
  CountryAvailability,
  MusicFilterOptions,
  MusicTrack,
  MusicTrackCredits,
  MusicUploadPayload,
  PostMusicRef,
} from '../types/music';
import {
  MAX_COUNTRY_CODES,
  MAX_POST_CLIP_SECONDS,
  MIN_POST_CLIP_SECONDS,
} from '../types/music';

/**
 * Legacy starter tracks kept strictly for backward compatibility and preview.
 * All NEW uploads enter `status: 'pending'` and require admin approval in Looma Admin.
 */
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    clipStartSeconds: 15,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: true,
    isFeatured: true,
    playCount: 14200,
    useCount: 380,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    clipStartSeconds: 30,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: true,
    isFeatured: true,
    playCount: 28900,
    useCount: 740,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    clipStartSeconds: 0,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: true,
    isFeatured: false,
    playCount: 19500,
    useCount: 510,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    clipStartSeconds: 45,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: false,
    isFeatured: true,
    playCount: 9400,
    useCount: 190,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
    clipStartSeconds: 20,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: true,
    isFeatured: false,
    playCount: 31200,
    useCount: 620,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3',
    clipStartSeconds: 10,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: false,
    isFeatured: false,
    playCount: 6800,
    useCount: 145,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3',
    clipStartSeconds: 60,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: false,
    isFeatured: true,
    playCount: 11400,
    useCount: 280,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
    clipStartSeconds: 15,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: true,
    isFeatured: false,
    playCount: 22100,
    useCount: 410,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3',
    clipStartSeconds: 28,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: false,
    isFeatured: false,
    playCount: 8900,
    useCount: 160,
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
    audioUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-10.mp3',
    clipStartSeconds: 5,
    clipDurationSeconds: 30,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: true,
    status: 'approved',
    isLegacy: true,
    isTrending: false,
    isFeatured: true,
    playCount: 13500,
    useCount: 230,
    uploadedBy: 'system',
    uploaderName: 'Looma Editorial',
    createdAtMs: 1714900000000,
    updatedAtMs: 1714900000000,
  },
];

export function normalizeIsoCountryCode(code: string | undefined | null): string {
  const cleaned = String(code || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(cleaned) && cleaned !== 'XX' && cleaned !== 'T1') {
    return cleaned;
  }
  return '';
}

export function normalizeCountryCodes(codes: string[] | undefined): string[] {
  if (!Array.isArray(codes)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of codes) {
    const code = normalizeIsoCountryCode(raw);
    if (code && !seen.has(code)) {
      seen.add(code);
      out.push(code);
      if (out.length >= MAX_COUNTRY_CODES) break;
    }
  }
  return out;
}

export function isTrackAvailableInCountry(
  availability: CountryAvailability | undefined | null,
  visitorCountryCode: string | undefined | null
): boolean {
  if (!availability || availability.mode === 'worldwide') return true;
  const visitor = normalizeIsoCountryCode(visitorCountryCode);
  const codes = normalizeCountryCodes(availability.countryCodes);

  if (availability.mode === 'allow') {
    if (!visitor) return false;
    return codes.includes(visitor);
  }
  if (availability.mode === 'block') {
    if (!visitor) return true;
    return !codes.includes(visitor);
  }
  return true;
}

export function validateCountryAvailability(
  availability: CountryAvailability | undefined
): { valid: boolean; error?: string } {
  if (!availability || availability.mode === 'worldwide') {
    return { valid: true };
  }
  if (availability.mode !== 'allow' && availability.mode !== 'block') {
    return { valid: false, error: 'Invalid country availability mode.' };
  }
  const codes = normalizeCountryCodes(availability.countryCodes);
  if (codes.length === 0) {
    return {
      valid: false,
      error:
        availability.mode === 'allow'
          ? 'Select at least one allowed country.'
          : 'Select at least one country to block.',
    };
  }
  return { valid: true };
}

export function formatCountryAvailabilitySummary(
  availability: CountryAvailability | undefined
): string {
  if (!availability || availability.mode === 'worldwide') return 'Worldwide';
  const count = normalizeCountryCodes(availability.countryCodes).length;
  if (availability.mode === 'allow') {
    return `Allowed in ${count} ${count === 1 ? 'country' : 'countries'}`;
  }
  return `Blocked in ${count} ${count === 1 ? 'country' : 'countries'}`;
}

export function computeTrendingScore(track: Pick<MusicTrack, 'useCount' | 'playCount' | 'isFeatured' | 'isTrending'>): number {
  const uses = Number(track.useCount || 0);
  const plays = Number(track.playCount || 0);
  const boost = (track.isTrending ? 500 : 0) + (track.isFeatured ? 150 : 0);
  return uses * 10 + plays + boost;
}

export function formatTrackDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatClipRange(startSeconds: number, endSeconds: number): string {
  const start = Math.max(0, Math.round(startSeconds || 0));
  const end = Math.max(start, Math.round(endSeconds || 0));
  const len = end - start;
  return `${formatTrackDuration(start)}–${formatTrackDuration(end)} (${len}s)`;
}

export function formatPlayCount(count: number): string {
  if (!count || count < 0) return '0 plays';
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M plays`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K plays`;
  }
  return `${count} ${count === 1 ? 'play' : 'plays'}`;
}

export function formatUseCount(count: number | undefined): string {
  const val = Number(count || 0);
  if (val <= 0) return '0 uses';
  if (val >= 1_000_000) {
    return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M uses`;
  }
  if (val >= 1_000) {
    return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}K uses`;
  }
  return `${val} ${val === 1 ? 'use' : 'uses'}`;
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

/**
 * Clamp and normalize a post music reference to strictly 15–60 seconds
 * (or the full track duration if the song itself is shorter than 15s).
 */
export function sanitizePostMusicRef(
  trackId: string,
  startSeconds: number,
  endSeconds: number,
  trackTotalSeconds: number
): PostMusicRef {
  const total = Math.max(1, Math.round(trackTotalSeconds || MAX_POST_CLIP_SECONDS));
  const minLen = Math.min(MIN_POST_CLIP_SECONDS, total);
  const maxLen = Math.min(MAX_POST_CLIP_SECONDS, total);

  let start = Math.max(0, Math.round(Number.isFinite(startSeconds) ? startSeconds : 0));
  let end = Math.round(Number.isFinite(endSeconds) ? endSeconds : start + Math.min(30, maxLen));

  let length = end - start;
  if (length < minLen) length = minLen;
  if (length > maxLen) length = maxLen;

  if (start + length > total) {
    start = Math.max(0, total - length);
  }
  end = Math.min(total, start + length);

  return {
    trackId: String(trackId || '').trim(),
    clipStartSeconds: start,
    clipEndSeconds: end,
  };
}

export function validatePostMusicRef(
  ref: unknown,
  trackDurationSeconds?: number
): { valid: boolean; error?: string } {
  if (!ref || typeof ref !== 'object') {
    return { valid: false, error: 'Invalid music reference.' };
  }
  const r = ref as Partial<PostMusicRef>;
  if (typeof r.trackId !== 'string' || !r.trackId.trim()) {
    return { valid: false, error: 'Music track ID is required.' };
  }
  if (typeof r.clipStartSeconds !== 'number' || !Number.isFinite(r.clipStartSeconds) || r.clipStartSeconds < 0) {
    return { valid: false, error: 'Clip start time must be 0 or greater.' };
  }
  if (typeof r.clipEndSeconds !== 'number' || !Number.isFinite(r.clipEndSeconds) || r.clipEndSeconds <= r.clipStartSeconds) {
    return { valid: false, error: 'Clip end time must be after clip start time.' };
  }
  const len = r.clipEndSeconds - r.clipStartSeconds;
  const maxAllowed = MAX_POST_CLIP_SECONDS;
  const minAllowed =
    trackDurationSeconds && trackDurationSeconds < MIN_POST_CLIP_SECONDS
      ? Math.max(1, Math.floor(trackDurationSeconds))
      : MIN_POST_CLIP_SECONDS;

  if (len < minAllowed) {
    return { valid: false, error: `Clip must be at least ${minAllowed} seconds.` };
  }
  if (len > maxAllowed) {
    return { valid: false, error: `Clip cannot exceed ${maxAllowed} seconds.` };
  }
  if (trackDurationSeconds && r.clipEndSeconds > trackDurationSeconds + 1) {
    return { valid: false, error: 'Clip exceeds the track length.' };
  }
  return { valid: true };
}

export function sanitizeMusicCredits(
  credits: MusicTrackCredits | undefined
): MusicTrackCredits | undefined {
  if (!credits) return undefined;
  const cleaned: MusicTrackCredits = {};
  if (credits.composers?.trim()) cleaned.composers = credits.composers.trim().slice(0, 200);
  if (credits.producers?.trim()) cleaned.producers = credits.producers.trim().slice(0, 200);
  if (credits.performers?.trim()) cleaned.performers = credits.performers.trim().slice(0, 200);
  if (credits.isrc?.trim()) cleaned.isrc = credits.isrc.trim().toUpperCase().slice(0, 32);
  if (credits.labelName?.trim()) cleaned.labelName = credits.labelName.trim().slice(0, 120);
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export function filterMusicTracks(
  tracks: MusicTrack[],
  options: MusicFilterOptions = {}
): MusicTrack[] {
  const query = (options.query || '').trim().toLowerCase();
  const genre = options.genre && options.genre !== 'All' ? options.genre : null;
  const mood = options.mood && options.mood !== 'All' ? options.mood : null;
  const status = options.status && options.status !== 'All' ? options.status : null;
  const onlyApproved = Boolean(options.onlyApproved);
  const onlyTrending = Boolean(options.onlyTrending);
  const sortBy = options.sortBy || 'trending';

  const filtered = tracks.filter((t) => {
    const effectiveStatus = t.status || (t.isLegacy ? 'approved' : 'pending');
    if (onlyApproved && effectiveStatus !== 'approved') return false;
    if (status && effectiveStatus !== status) return false;
    if (options.accountId && t.accountId !== options.accountId) return false;
    if (options.artistId && t.artistId !== options.artistId) return false;
    if (options.albumId && t.albumId !== options.albumId) return false;
    if (genre && t.genre !== genre) return false;
    if (mood && t.mood !== mood) return false;
    if (onlyTrending && !t.isTrending && computeTrendingScore(t) < 200) return false;
    if (
      options.countryCode &&
      !isTrackAvailableInCountry(t.countryAvailability, options.countryCode)
    ) {
      return false;
    }

    if (query) {
      const matchTitle = t.title.toLowerCase().includes(query);
      const matchArtist = t.artist.toLowerCase().includes(query);
      const matchAlbum = (t.album || '').toLowerCase().includes(query);
      const matchGenre = t.genre.toLowerCase().includes(query);
      const matchMood = (t.mood || '').toLowerCase().includes(query);
      const matchCredits = [
        t.credits?.composers,
        t.credits?.producers,
        t.credits?.performers,
        t.credits?.isrc,
      ]
        .filter(Boolean)
        .some((field) => field!.toLowerCase().includes(query));
      return matchTitle || matchArtist || matchAlbum || matchGenre || matchMood || matchCredits;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortBy === 'plays') {
      return (b.playCount || 0) - (a.playCount || 0);
    }
    if (sortBy === 'uses') {
      return (b.useCount || 0) - (a.useCount || 0);
    }
    if (sortBy === 'latest') {
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    }
    if (sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }
    return computeTrendingScore(b) - computeTrendingScore(a);
  });
}

export function validateMusicTrackPayload(
  payload: Partial<MusicUploadPayload>,
  options: { requireRightsConfirmation?: boolean } = { requireRightsConfirmation: true }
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
  const countryCheck = validateCountryAvailability(payload.countryAvailability);
  if (!countryCheck.valid) {
    return countryCheck;
  }
  if (options.requireRightsConfirmation && payload.rightsConfirmed !== true) {
    return {
      valid: false,
      error: 'You must confirm that you own or control the rights to upload this song.',
    };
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
    ...(track.album ? { album: track.album } : {}),
    coverUrl: track.coverUrl,
    audioUrl: track.audioUrl,
    ...(track.genre ? { genre: track.genre } : {}),
    clipStartSeconds: sanitized.clipStartSeconds,
    clipDurationSeconds: sanitized.clipDurationSeconds,
    stickerStyle: options?.stickerStyle || 'vinyl',
  };
}

/**
 * Generate a deterministic array of simulated equalizer/waveform amplitudes (0.2 - 1.0)
 * based on the track seed for visual waveform rendering.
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
    const val = 0.2 + pseudo * 0.8;
    result.push(Number(val.toFixed(2)));
  }
  return result;
}
