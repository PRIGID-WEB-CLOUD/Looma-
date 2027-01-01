import type {
  CountryAvailability,
  MusicGenre,
  MusicMood,
  MusicTrack,
  MusicTrackCredits,
  MusicTrackStatus,
  ResolvedMusicTrack,
  ResolvedMusicTrackAvailable,
} from '../types/music.ts';
import {
  computeTrendingScore,
  filterMusicTracks,
  isTrackAvailableInCountry,
  normalizeCountryCodes,
  sanitizeMusicCredits,
} from './musicLogic.ts';

export interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
  nullValue?: null;
}

function readStr(val: FirestoreRestValue | undefined): string {
  return typeof val?.stringValue === 'string' ? val.stringValue : '';
}

function readNum(val: FirestoreRestValue | undefined, fallback = 0): number {
  if (typeof val?.doubleValue === 'number' && Number.isFinite(val.doubleValue)) {
    return val.doubleValue;
  }
  if (typeof val?.integerValue === 'string') {
    const parsed = Number(val.integerValue);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function readBool(val: FirestoreRestValue | undefined, fallback = false): boolean {
  return typeof val?.booleanValue === 'boolean' ? val.booleanValue : fallback;
}

function readStrArray(val: FirestoreRestValue | undefined): string[] {
  const arr = val?.arrayValue?.values;
  if (!Array.isArray(arr)) return [];
  return arr.map((item) => readStr(item)).filter(Boolean);
}

function readTimestampMs(tsVal: FirestoreRestValue | undefined, msVal: FirestoreRestValue | undefined): number {
  const num = readNum(msVal, 0);
  if (num > 0) return num;
  const iso = tsVal?.timestampValue;
  if (iso) {
    const parsed = Date.parse(iso);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export function extractDocIdFromFirestoreName(name: string): string {
  const parts = String(name || '').split('/');
  return parts[parts.length - 1] || '';
}

export function parseFirestoreMusicTrackDoc(
  docNameOrId: string,
  fields: Record<string, FirestoreRestValue> | undefined
): MusicTrack | null {
  if (!fields) return null;
  const id = readStr(fields.id) || extractDocIdFromFirestoreName(docNameOrId);
  if (!id) return null;

  const availFields = fields.countryAvailability?.mapValue?.fields;
  const rawMode = readStr(availFields?.mode);
  const countryAvailability: CountryAvailability =
    rawMode === 'allow' || rawMode === 'block'
      ? {
          mode: rawMode,
          countryCodes: normalizeCountryCodes(readStrArray(availFields?.countryCodes)),
        }
      : { mode: 'worldwide', countryCodes: [] };

  const creditFields = fields.credits?.mapValue?.fields;
  const rawCredits: MusicTrackCredits | undefined = creditFields
    ? sanitizeMusicCredits({
        composers: readStr(creditFields.composers) || undefined,
        producers: readStr(creditFields.producers) || undefined,
        performers: readStr(creditFields.performers) || undefined,
        isrc: readStr(creditFields.isrc) || undefined,
        labelName: readStr(creditFields.labelName) || undefined,
      })
    : undefined;

  const rawStatus = readStr(fields.status);
  const isLegacy = readBool(fields.isLegacy, false);
  const status: MusicTrackStatus =
    rawStatus === 'pending' ||
    rawStatus === 'approved' ||
    rawStatus === 'rejected' ||
    rawStatus === 'removed'
      ? rawStatus
      : isLegacy
        ? 'approved'
        : 'pending';

  return {
    id,
    title: readStr(fields.title) || 'Untitled Track',
    artist: readStr(fields.artist) || 'Unknown Artist',
    artistId: readStr(fields.artistId) || undefined,
    accountId: readStr(fields.accountId) || undefined,
    albumId: readStr(fields.albumId) || undefined,
    album: readStr(fields.album) || undefined,
    genre: (readStr(fields.genre) as MusicGenre) || 'Afrobeats',
    mood: (readStr(fields.mood) as MusicMood) || undefined,
    credits: rawCredits,
    durationSeconds: Math.max(1, readNum(fields.durationSeconds, 120)),
    bpm: fields.bpm ? readNum(fields.bpm, 0) || undefined : undefined,
    coverUrl: readStr(fields.coverUrl),
    audioUrl: readStr(fields.audioUrl),
    clipStartSeconds: Math.max(0, readNum(fields.clipStartSeconds, 0)),
    clipDurationSeconds: Math.max(1, readNum(fields.clipDurationSeconds, 30)),
    countryAvailability,
    explicit: readBool(fields.explicit, false),
    allowPosts: typeof fields.allowPosts?.booleanValue === 'boolean' ? fields.allowPosts.booleanValue : undefined,
    rightsConfirmed: readBool(fields.rightsConfirmed, false),
    rightsConfirmedAtMs: readNum(fields.rightsConfirmedAtMs, 0) || undefined,
    rightsConfirmedBy: readStr(fields.rightsConfirmedBy) || undefined,
    status,
    reviewNote: readStr(fields.reviewNote) || undefined,
    reviewedBy: readStr(fields.reviewedBy) || undefined,
    reviewedAtMs: readNum(fields.reviewedAtMs, 0) || undefined,
    isLegacy,
    isTrending: readBool(fields.isTrending, false),
    isFeatured: readBool(fields.isFeatured, false),
    playCount: Math.max(0, readNum(fields.playCount, 0)),
    useCount: Math.max(0, readNum(fields.useCount, 0)),
    qualifiedPlayCount: Math.max(0, readNum(fields.qualifiedPlayCount, 0)),
    qualifiedUseCount: Math.max(0, readNum(fields.qualifiedUseCount, 0)),
    lastQualifiedAtMs: readNum(fields.lastQualifiedAtMs, 0) || undefined,
    uploadedBy: readStr(fields.uploadedBy) || undefined,
    uploaderName: readStr(fields.uploaderName) || undefined,
    createdAtMs: readTimestampMs(fields.createdAt, fields.createdAtMs),
    updatedAtMs: readTimestampMs(fields.updatedAt, fields.updatedAtMs),
  };
}

/**
 * Merge Firestore tracks with starter legacy tracks.
 * Firestore documents always take precedence (so an admin-removed starter ID stays removed).
 */
export function mergeCatalogTracks(
  firestoreTracks: MusicTrack[],
  starterTracks: MusicTrack[]
): Map<string, MusicTrack> {
  const byId = new Map<string, MusicTrack>();
  for (const starter of starterTracks) {
    byId.set(starter.id, starter);
  }
  for (const docTrack of firestoreTracks) {
    byId.set(docTrack.id, docTrack);
  }
  return byId;
}

export function resolveSingleTrackForCountry(
  track: MusicTrack | undefined | null,
  trackId: string,
  countryCode: string | undefined | null
): ResolvedMusicTrack {
  if (!track) {
    return { trackId, available: false, reason: 'not_found' };
  }

  const effectiveStatus: MusicTrackStatus =
    track.status || (track.isLegacy ? 'approved' : 'pending');

  if (effectiveStatus === 'removed' || effectiveStatus === 'rejected') {
    return { trackId: track.id, available: false, reason: 'removed' };
  }
  if (effectiveStatus === 'pending') {
    return { trackId: track.id, available: false, reason: 'pending' };
  }
  if (!isTrackAvailableInCountry(track.countryAvailability, countryCode)) {
    return { trackId: track.id, available: false, reason: 'restricted' };
  }

  const available: ResolvedMusicTrackAvailable = {
    trackId: track.id,
    available: true,
    title: track.title,
    artist: track.artist,
    ...(track.album ? { album: track.album } : {}),
    genre: track.genre,
    ...(track.mood ? { mood: track.mood } : {}),
    coverUrl: track.coverUrl,
    audioUrl: track.audioUrl,
    durationSeconds: track.durationSeconds,
    ...(typeof track.clipStartSeconds === 'number' ? { clipStartSeconds: track.clipStartSeconds } : {}),
    ...(typeof track.clipDurationSeconds === 'number' ? { clipDurationSeconds: track.clipDurationSeconds } : {}),
    ...(track.artistId ? { artistId: track.artistId } : {}),
    ...(track.uploadedBy ? { uploadedBy: track.uploadedBy } : {}),
    ...(typeof track.explicit === 'boolean' ? { explicit: track.explicit } : {}),
    ...(typeof track.rightsConfirmed === 'boolean' ? { rightsConfirmed: track.rightsConfirmed } : {}),
    ...(typeof track.allowPosts === 'boolean' ? { allowPosts: track.allowPosts } : {}),
    ...(track.credits ? { credits: track.credits } : {}),
    isTrending: Boolean(track.isTrending),
    isLegacy: Boolean(track.isLegacy),
    playCount: track.playCount || 0,
    useCount: track.useCount || 0,
    qualifiedPlayCount: track.qualifiedPlayCount || 0,
    qualifiedUseCount: track.qualifiedUseCount || 0,
    status: 'approved',
  };
  return available;
}

export function resolveBatchTracksForCountry(
  trackIds: string[],
  tracksById: Map<string, MusicTrack>,
  countryCode: string | undefined | null
): Record<string, ResolvedMusicTrack> {
  const out: Record<string, ResolvedMusicTrack> = {};
  const uniqueIds = Array.from(
    new Set(trackIds.map((id) => String(id || '').trim()).filter(Boolean))
  ).slice(0, 50);

  for (const id of uniqueIds) {
    out[id] = resolveSingleTrackForCountry(tracksById.get(id), id, countryCode);
  }
  return out;
}

export function queryCatalogTracks(
  allTracks: MusicTrack[],
  options: {
    query?: string;
    genre?: string;
    mood?: string;
    albumId?: string;
    artistId?: string;
    trending?: boolean;
    countryCode?: string | null;
    limit?: number;
  }
): MusicTrack[] {
  const maxLimit = Math.min(100, Math.max(1, Number(options.limit) || 40));
  const filtered = filterMusicTracks(allTracks, {
    query: options.query,
    genre: options.genre && options.genre !== 'All' ? (options.genre as MusicGenre) : 'All',
    mood: options.mood && options.mood !== 'All' ? (options.mood as MusicMood) : 'All',
    albumId: options.albumId || undefined,
    artistId: options.artistId || undefined,
    onlyApproved: true,
    countryCode: options.countryCode || undefined,
    sortBy: 'trending',
  });

  if (options.trending) {
    return filtered
      .sort((a, b) => computeTrendingScore(b) - computeTrendingScore(a))
      .slice(0, maxLimit);
  }

  return filtered.slice(0, maxLimit);
}
