import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type {
  CountryAvailability,
  MusicAccount,
  MusicAccountSocialLinks,
  MusicAccountType,
  MusicAlbum,
  MusicArtist,
  MusicCollaboration,
  MusicCollaborationRole,
  MusicCollaborationStatus,
  MusicGenre,
  MusicManager,
  MusicManagerRole,
  MusicManagerStatus,
  MusicMood,
  MusicMonetizationConfig,
  MusicPayoutMethod,
  MusicPayoutMethodType,
  MusicPayoutRecord,
  MusicPayoutSchedule,
  MusicPayoutStatus,
  MusicPayoutVerificationStatus,
  MusicPostMediaType,
  MusicPostUsage,
  MusicReleaseType,
  MusicSplitEntry,
  MusicSplitSheet,
  MusicSplitSheetStatus,
  MusicTaxEntityType,
  MusicTaxFormType,
  MusicTaxProfile,
  MusicTaxStatus,
  MusicTrack,
  MusicTrackCredits,
  MusicTrackMonthStat,
  MusicTrackStatus,
  MusicUploadPayload,
  ResolvedMusicTrack,
  ResolvedMusicTrackAvailable,
  StudioCurrency,
} from '../types/music';
import {
  DEFAULT_MUSIC_MONETIZATION_CONFIG,
  normalizeMusicMonetizationConfig,
} from '../utils/musicStudioAnalytics';
import {
  computeTrendingScore,
  filterMusicTracks,
  normalizeCountryCodes,
  sanitizeMusicCredits,
  validateCountryAvailability,
  validateMusicTrackPayload,
} from '../utils/musicLogic';
import {
  extractCollaboratorEmails,
  isValidEmail,
  normalizeCollaboratorEmail,
  roundPct,
  sanitizeSocialLinks,
  sumMasterPct,
  sumPublishingPct,
  validateSplitEntries,
} from '../utils/musicSplitsLogic';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { uploadMediaToCloudflareR2 } from './storage';

const MUSIC_TRACKS_COLLECTION = 'musicTracks';
const MUSIC_ACCOUNTS_COLLECTION = 'musicAccounts';
const MUSIC_ARTISTS_COLLECTION = 'musicArtists';
const MUSIC_ALBUMS_COLLECTION = 'musicAlbums';
const MUSIC_COLLABORATIONS_COLLECTION = 'musicCollaborations';
const MUSIC_SPLIT_SHEETS_COLLECTION = 'musicSplitSheets';
const MUSIC_MANAGERS_COLLECTION = 'musicManagers';
const MUSIC_PAYOUT_METHODS_COLLECTION = 'musicPayoutMethods';
const MUSIC_PAYOUTS_COLLECTION = 'musicPayouts';
const MUSIC_TAX_PROFILES_COLLECTION = 'musicTaxProfiles';
const POSTS_COLLECTION = 'posts';

const RESOLVE_CACHE_TTL_AVAILABLE_MS = 60_000;
const RESOLVE_CACHE_TTL_UNAVAILABLE_MS = 30_000;

interface ResolveCacheEntry {
  value: ResolvedMusicTrack;
  expiresAt: number;
}

const resolveCache = new Map<string, ResolveCacheEntry>();
const pendingResolveMap = new Map<string, Promise<ResolvedMusicTrack>>();

function getCatalogApiBase(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname || '';
  if (host.includes('looma-music') || host.includes('looma-admin')) {
    return 'https://looma.prigidcollection.workers.dev';
  }
  return '';
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

function normalizeCountryAvailability(
  input: CountryAvailability | undefined
): CountryAvailability {
  if (!input || input.mode === 'worldwide') {
    return { mode: 'worldwide', countryCodes: [] };
  }
  return {
    mode: input.mode,
    countryCodes: normalizeCountryCodes(input.countryCodes),
  };
}

function mapTimestampMs(rawTs: unknown, fallbackMs: unknown): number {
  const ts = rawTs as Timestamp | undefined;
  if (ts && typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  const num = Number(fallbackMs);
  return Number.isFinite(num) && num > 0 ? num : Date.now();
}

function mapTrackDoc(id: string, data: Record<string, unknown>): MusicTrack {
  const rawAvail = data.countryAvailability as Partial<CountryAvailability> | undefined;
  const countryAvailability: CountryAvailability =
    rawAvail && (rawAvail.mode === 'allow' || rawAvail.mode === 'block')
      ? {
          mode: rawAvail.mode,
          countryCodes: normalizeCountryCodes(
            Array.isArray(rawAvail.countryCodes) ? (rawAvail.countryCodes as string[]) : []
          ),
        }
      : { mode: 'worldwide', countryCodes: [] };

  const rawStatus = data.status as MusicTrackStatus | undefined;
  const isLegacy = Boolean(data.isLegacy);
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
    title: String(data.title || 'Untitled Track'),
    artist: String(data.artist || 'Unknown Artist'),
    artistId: data.artistId ? String(data.artistId) : undefined,
    accountId: data.accountId ? String(data.accountId) : undefined,
    albumId: data.albumId ? String(data.albumId) : undefined,
    album: data.album ? String(data.album) : undefined,
    genre: (data.genre as MusicGenre) || 'Afrobeats',
    mood: data.mood ? (data.mood as MusicMood) : undefined,
    credits: sanitizeMusicCredits(data.credits as MusicTrackCredits | undefined),
    durationSeconds: Math.max(1, Number(data.durationSeconds) || 120),
    bpm: data.bpm ? Number(data.bpm) : undefined,
    coverUrl: String(data.coverUrl || ''),
    audioUrl: String(data.audioUrl || ''),
    clipStartSeconds: Number(data.clipStartSeconds) || 0,
    clipDurationSeconds: Number(data.clipDurationSeconds) || 30,
    countryAvailability,
    rightsConfirmed: Boolean(data.rightsConfirmed),
    rightsConfirmedAtMs: data.rightsConfirmedAtMs ? Number(data.rightsConfirmedAtMs) : undefined,
    rightsConfirmedBy: data.rightsConfirmedBy ? String(data.rightsConfirmedBy) : undefined,
    status,
    reviewNote: data.reviewNote ? String(data.reviewNote) : undefined,
    reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
    reviewedAtMs: data.reviewedAtMs ? Number(data.reviewedAtMs) : undefined,
    isLegacy,
    isTrending: Boolean(data.isTrending),
    isFeatured: Boolean(data.isFeatured),
    playCount: Math.max(0, Number(data.playCount) || 0),
    useCount: Math.max(0, Number(data.useCount) || 0),
    qualifiedPlayCount: Math.max(0, Number(data.qualifiedPlayCount) || 0),
    qualifiedUseCount: Math.max(0, Number(data.qualifiedUseCount) || 0),
    lastQualifiedAtMs: data.lastQualifiedAtMs ? Number(data.lastQualifiedAtMs) : undefined,
    uploadedBy: data.uploadedBy ? String(data.uploadedBy) : undefined,
    uploaderName: data.uploaderName ? String(data.uploaderName) : undefined,
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function mapAccountDoc(id: string, data: Record<string, unknown>): MusicAccount {
  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    type: data.type === 'label' ? 'label' : 'artist',
    displayName: String(data.displayName || 'Studio Account'),
    bio: data.bio ? String(data.bio) : undefined,
    logoUrl: data.logoUrl ? String(data.logoUrl) : undefined,
    bannerUrl: data.bannerUrl ? String(data.bannerUrl) : undefined,
    website: data.website ? String(data.website) : undefined,
    location: data.location ? String(data.location) : undefined,
    primaryGenre: data.primaryGenre ? (data.primaryGenre as MusicGenre) : undefined,
    socialLinks: sanitizeSocialLinks(data.socialLinks as MusicAccountSocialLinks | undefined),
    verified: Boolean(data.verified),
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function mapCollaborationDoc(id: string, data: Record<string, unknown>): MusicCollaboration {
  const rawStatus = data.status as MusicCollaborationStatus | undefined;
  const status: MusicCollaborationStatus =
    rawStatus === 'accepted' || rawStatus === 'declined' ? rawStatus : 'invited';
  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    ownerName: String(data.ownerName || 'Creator'),
    accountId: data.accountId ? String(data.accountId) : undefined,
    trackId: data.trackId ? String(data.trackId) : undefined,
    trackTitle: data.trackTitle ? String(data.trackTitle) : undefined,
    albumId: data.albumId ? String(data.albumId) : undefined,
    albumTitle: data.albumTitle ? String(data.albumTitle) : undefined,
    collaboratorName: String(data.collaboratorName || 'Collaborator'),
    collaboratorEmail: String(data.collaboratorEmail || ''),
    collaboratorUid: data.collaboratorUid ? String(data.collaboratorUid) : undefined,
    role: (data.role as MusicCollaborationRole) || 'other',
    masterSplitPct: roundPct(Number(data.masterSplitPct) || 0),
    publishingSplitPct: roundPct(Number(data.publishingSplitPct) || 0),
    status,
    notes: data.notes ? String(data.notes) : undefined,
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function mapSplitSheetDoc(id: string, data: Record<string, unknown>): MusicSplitSheet {
  const rawEntries = Array.isArray(data.entries) ? data.entries : [];
  const entries: MusicSplitEntry[] = rawEntries
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id || `entry-${idx}`),
      name: String(item.name || 'Rights holder'),
      email: normalizeCollaboratorEmail(String(item.email || '')),
      role: (item.role as MusicCollaborationRole) || 'other',
      masterPct: roundPct(Number(item.masterPct) || 0),
      publishingPct: roundPct(Number(item.publishingPct) || 0),
      status:
        item.status === 'confirmed' || item.status === 'declined' ? item.status : 'invited',
      isOwner: Boolean(item.isOwner),
    }));
  const rawStatus = data.status as MusicSplitSheetStatus | undefined;
  const status: MusicSplitSheetStatus =
    rawStatus === 'pending_confirmations' || rawStatus === 'locked' ? rawStatus : 'draft';
  return {
    id,
    trackId: String(data.trackId || id),
    trackTitle: String(data.trackTitle || 'Untitled Track'),
    artist: String(data.artist || 'Unknown Artist'),
    ownerUid: String(data.ownerUid || ''),
    accountId: data.accountId ? String(data.accountId) : undefined,
    status,
    currency: (data.currency as StudioCurrency) || 'USD',
    entries,
    collaboratorEmails: Array.isArray(data.collaboratorEmails)
      ? (data.collaboratorEmails as string[]).map(normalizeCollaboratorEmail).filter(Boolean)
      : [],
    totalMasterPct: roundPct(Number(data.totalMasterPct) || sumMasterPct(entries)),
    totalPublishingPct: roundPct(Number(data.totalPublishingPct) || sumPublishingPct(entries)),
    notes: data.notes ? String(data.notes) : undefined,
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function mapArtistDoc(id: string, data: Record<string, unknown>): MusicArtist {
  return {
    id,
    accountId: String(data.accountId || ''),
    ownerUid: String(data.ownerUid || ''),
    name: String(data.name || 'Artist'),
    bio: data.bio ? String(data.bio) : undefined,
    avatarUrl: data.avatarUrl ? String(data.avatarUrl) : undefined,
    primaryGenre: data.primaryGenre ? (data.primaryGenre as MusicGenre) : undefined,
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function mapAlbumDoc(id: string, data: Record<string, unknown>): MusicAlbum {
  const releaseType: MusicReleaseType =
    data.releaseType === 'single' || data.releaseType === 'ep' || data.releaseType === 'album'
      ? data.releaseType
      : 'album';
  return {
    id,
    accountId: String(data.accountId || ''),
    artistId: String(data.artistId || ''),
    ownerUid: String(data.ownerUid || ''),
    artistName: String(data.artistName || 'Artist'),
    title: String(data.title || 'Untitled Release'),
    releaseType,
    releaseYear: Number(data.releaseYear) || new Date().getFullYear(),
    coverUrl: String(data.coverUrl || ''),
    genre: data.genre ? (data.genre as MusicGenre) : undefined,
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function trackToResolved(track: MusicTrack): ResolvedMusicTrackAvailable {
  return {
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
    ...(track.credits ? { credits: track.credits } : {}),
    isTrending: Boolean(track.isTrending),
    isLegacy: Boolean(track.isLegacy),
    playCount: track.playCount || 0,
    useCount: track.useCount || 0,
    status: 'approved',
  };
}

function setCacheEntry(entry: ResolvedMusicTrack): void {
  const ttl = entry.available
    ? RESOLVE_CACHE_TTL_AVAILABLE_MS
    : RESOLVE_CACHE_TTL_UNAVAILABLE_MS;
  resolveCache.set(entry.trackId, {
    value: entry,
    expiresAt: Date.now() + ttl,
  });
}

export function invalidateMusicResolveCache(trackId?: string): void {
  if (trackId) {
    resolveCache.delete(trackId);
  } else {
    resolveCache.clear();
  }
}

export function primeMusicResolveCache(track: ResolvedMusicTrackAvailable): void {
  setCacheEntry(track);
}

// ============================================================================
// Music Accounts (Artist / Label)
// ============================================================================

export async function fetchMyMusicAccount(ownerUid?: string): Promise<MusicAccount | null> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return null;
  try {
    const q = query(
      collection(db, MUSIC_ACCOUNTS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return mapAccountDoc(d.id, d.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_ACCOUNTS_COLLECTION);
    return null;
  }
}

export async function saveMusicAccount(input: {
  id?: string;
  type: MusicAccountType;
  displayName: string;
  bio?: string;
  logoUrl?: string;
  bannerUrl?: string;
  website?: string;
  location?: string;
  primaryGenre?: MusicGenre;
  socialLinks?: MusicAccountSocialLinks;
}): Promise<MusicAccount> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with your account to save your music studio profile.');
  }
  const cleanName = input.displayName.trim();
  if (!cleanName || cleanName.length > 80) {
    throw new Error('Studio name must be between 1 and 80 characters.');
  }

  const now = Date.now();
  const isUpdate = Boolean(input.id);
  const accountId = input.id || `acct-${user.uid}`;
  const path = `${MUSIC_ACCOUNTS_COLLECTION}/${accountId}`;
  const cleanSocial = sanitizeSocialLinks(input.socialLinks);

  try {
    const ref = doc(db, MUSIC_ACCOUNTS_COLLECTION, accountId);
    if (isUpdate) {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        const updatePayload: Record<string, unknown> = {
          type: input.type,
          displayName: cleanName,
          bio: input.bio?.trim() ? input.bio.trim().slice(0, 400) : deleteField(),
          logoUrl: input.logoUrl?.trim() ? input.logoUrl.trim().slice(0, 2000) : deleteField(),
          bannerUrl: input.bannerUrl?.trim() ? input.bannerUrl.trim().slice(0, 2000) : deleteField(),
          website: input.website?.trim() ? input.website.trim().slice(0, 300) : deleteField(),
          location: input.location?.trim() ? input.location.trim().slice(0, 80) : deleteField(),
          primaryGenre: input.primaryGenre ? input.primaryGenre : deleteField(),
          socialLinks: cleanSocial ? cleanSocial : deleteField(),
          updatedAtMs: now,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(ref, updatePayload);
        const existingData = existingSnap.data() as Record<string, unknown>;
        return {
          ...mapAccountDoc(accountId, existingData),
          type: input.type,
          displayName: cleanName,
          bio: input.bio?.trim() || undefined,
          logoUrl: input.logoUrl?.trim() || undefined,
          bannerUrl: input.bannerUrl?.trim() || undefined,
          website: input.website?.trim() || undefined,
          location: input.location?.trim() || undefined,
          primaryGenre: input.primaryGenre || undefined,
          socialLinks: cleanSocial,
          updatedAtMs: now,
        };
      }
    }

    const account: MusicAccount = {
      id: accountId,
      ownerUid: user.uid,
      type: input.type,
      displayName: cleanName,
      bio: input.bio?.trim() ? input.bio.trim().slice(0, 400) : undefined,
      logoUrl: input.logoUrl?.trim() ? input.logoUrl.trim().slice(0, 2000) : undefined,
      bannerUrl: input.bannerUrl?.trim() ? input.bannerUrl.trim().slice(0, 2000) : undefined,
      website: input.website?.trim() ? input.website.trim().slice(0, 300) : undefined,
      location: input.location?.trim() ? input.location.trim().slice(0, 80) : undefined,
      primaryGenre: input.primaryGenre || undefined,
      socialLinks: cleanSocial,
      verified: false,
      createdAtMs: now,
      updatedAtMs: now,
    };

    await setDoc(
      ref,
      stripUndefined({
        ...account,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return account;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
    throw err;
  }
}

// ============================================================================
// Managed Artists (Solo Artist or Label Roster)
// ============================================================================

export async function fetchMyMusicArtists(ownerUid?: string): Promise<MusicArtist[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_ARTISTS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapArtistDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_ARTISTS_COLLECTION);
    return [];
  }
}

export async function createMusicArtist(input: {
  accountId: string;
  name: string;
  bio?: string;
  avatarUrl?: string;
  primaryGenre?: MusicGenre;
}): Promise<MusicArtist> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to add an artist.');
  const cleanName = input.name.trim();
  if (!cleanName || cleanName.length > 80) {
    throw new Error('Artist name must be between 1 and 80 characters.');
  }
  const now = Date.now();
  const artistId = makeDocId('artist');
  const artist: MusicArtist = {
    id: artistId,
    accountId: input.accountId,
    ownerUid: user.uid,
    name: cleanName,
    bio: input.bio?.trim() ? input.bio.trim().slice(0, 400) : undefined,
    avatarUrl: input.avatarUrl?.trim() ? input.avatarUrl.trim().slice(0, 2000) : undefined,
    primaryGenre: input.primaryGenre || undefined,
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(
      doc(db, MUSIC_ARTISTS_COLLECTION, artistId),
      stripUndefined({
        ...artist,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return artist;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MUSIC_ARTISTS_COLLECTION}/${artistId}`);
    throw err;
  }
}

export async function updateMusicArtist(
  artistId: string,
  updates: {
    name: string;
    bio?: string;
    avatarUrl?: string;
    primaryGenre?: MusicGenre;
  }
): Promise<void> {
  const cleanName = updates.name.trim();
  if (!cleanName || cleanName.length > 80) {
    throw new Error('Artist name must be between 1 and 80 characters.');
  }
  try {
    await updateDoc(doc(db, MUSIC_ARTISTS_COLLECTION, artistId), {
      name: cleanName,
      bio: updates.bio?.trim() ? updates.bio.trim().slice(0, 400) : deleteField(),
      avatarUrl: updates.avatarUrl?.trim() ? updates.avatarUrl.trim().slice(0, 2000) : deleteField(),
      primaryGenre: updates.primaryGenre || deleteField(),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_ARTISTS_COLLECTION}/${artistId}`);
    throw err;
  }
}

export async function deleteMusicArtist(artistId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MUSIC_ARTISTS_COLLECTION, artistId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MUSIC_ARTISTS_COLLECTION}/${artistId}`);
    throw err;
  }
}

// ============================================================================
// Albums / EPs / Singles
// ============================================================================

export async function fetchMyMusicAlbums(ownerUid?: string): Promise<MusicAlbum[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_ALBUMS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAlbumDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.releaseYear - a.releaseYear || b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_ALBUMS_COLLECTION);
    return [];
  }
}

export async function createMusicAlbum(input: {
  accountId: string;
  artistId: string;
  artistName: string;
  title: string;
  releaseType: MusicReleaseType;
  releaseYear: number;
  coverUrl: string;
  genre?: MusicGenre;
}): Promise<MusicAlbum> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to create a release.');
  const cleanTitle = input.title.trim();
  if (!cleanTitle || cleanTitle.length > 100) {
    throw new Error('Release title must be between 1 and 100 characters.');
  }
  const year = Math.min(2100, Math.max(1900, Math.round(input.releaseYear)));
  const now = Date.now();
  const albumId = makeDocId('album');
  const album: MusicAlbum = {
    id: albumId,
    accountId: input.accountId,
    artistId: input.artistId,
    ownerUid: user.uid,
    artistName: input.artistName.trim().slice(0, 80),
    title: cleanTitle,
    releaseType: input.releaseType,
    releaseYear: year,
    coverUrl: input.coverUrl.trim().slice(0, 2000),
    genre: input.genre || undefined,
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(
      doc(db, MUSIC_ALBUMS_COLLECTION, albumId),
      stripUndefined({
        ...album,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return album;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MUSIC_ALBUMS_COLLECTION}/${albumId}`);
    throw err;
  }
}

export async function updateMusicAlbum(
  albumId: string,
  updates: {
    artistId: string;
    artistName: string;
    title: string;
    releaseType: MusicReleaseType;
    releaseYear: number;
    coverUrl: string;
    genre?: MusicGenre;
  }
): Promise<void> {
  const cleanTitle = updates.title.trim();
  if (!cleanTitle || cleanTitle.length > 100) {
    throw new Error('Release title must be between 1 and 100 characters.');
  }
  try {
    await updateDoc(doc(db, MUSIC_ALBUMS_COLLECTION, albumId), {
      artistId: updates.artistId,
      artistName: updates.artistName.trim().slice(0, 80),
      title: cleanTitle,
      releaseType: updates.releaseType,
      releaseYear: Math.min(2100, Math.max(1900, Math.round(updates.releaseYear))),
      coverUrl: updates.coverUrl.trim().slice(0, 2000),
      genre: updates.genre || deleteField(),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_ALBUMS_COLLECTION}/${albumId}`);
    throw err;
  }
}

export async function deleteMusicAlbum(albumId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MUSIC_ALBUMS_COLLECTION, albumId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MUSIC_ALBUMS_COLLECTION}/${albumId}`);
    throw err;
  }
}

// ============================================================================
// Tracks (Upload, Edit, Delete, Studio List, Admin Review)
// ============================================================================

/**
 * Approved catalog reader used by pickers.
 * Only returns real approved songs from Firestore.
 */
export async function fetchMusicCatalog(): Promise<MusicTrack[]> {
  try {
    const q = query(
      collection(db, MUSIC_TRACKS_COLLECTION),
      where('status', '==', 'approved'),
      limit(100)
    );
    const snapshotPromise = getDocs(q);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Firestore fetch timeout')), 3000)
    );
    const snapshot = await Promise.race([snapshotPromise, timeoutPromise]);
    const firestoreTracks: MusicTrack[] = snapshot.docs.map((d) =>
      mapTrackDoc(d.id, d.data() as Record<string, unknown>)
    );
    return firestoreTracks.sort((a, b) => computeTrendingScore(b) - computeTrendingScore(a));
  } catch {
    return [];
  }
}

export async function fetchMyUploadedTracks(ownerUid?: string): Promise<MusicTrack[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_TRACKS_COLLECTION),
      where('uploadedBy', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapTrackDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_TRACKS_COLLECTION);
    return [];
  }
}

export async function fetchAdminMusicTracks(): Promise<MusicTrack[]> {
  try {
    const q = query(
      collection(db, MUSIC_TRACKS_COLLECTION),
      orderBy('createdAtMs', 'desc'),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapTrackDoc(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    // Fallback without orderBy in case composite index is missing or docs vary
    try {
      const fallbackSnap = await getDocs(query(collection(db, MUSIC_TRACKS_COLLECTION), limit(250)));
      return fallbackSnap.docs
        .map((d) => mapTrackDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, MUSIC_TRACKS_COLLECTION);
      return [];
    }
  }
}

export async function createMusicTrack(payload: MusicUploadPayload): Promise<MusicTrack> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in before uploading a song.');
  }
  const check = validateMusicTrackPayload(payload, { requireRightsConfirmation: true });
  if (!check.valid) {
    throw new Error(check.error || 'Invalid music payload.');
  }

  const trackId = makeDocId('track');
  const now = Date.now();
  const availability = normalizeCountryAvailability(payload.countryAvailability);
  const credits = sanitizeMusicCredits(payload.credits);

  const newTrack: MusicTrack = {
    id: trackId,
    title: payload.title.trim(),
    artist: payload.artist.trim(),
    artistId: payload.artistId || undefined,
    accountId: payload.accountId || undefined,
    albumId: payload.albumId || undefined,
    album: payload.album?.trim() || undefined,
    genre: payload.genre,
    mood: payload.mood || undefined,
    credits,
    durationSeconds: Math.max(1, Math.round(payload.durationSeconds)),
    bpm: payload.bpm ? Math.round(payload.bpm) : undefined,
    coverUrl: payload.coverUrl.trim(),
    audioUrl: payload.audioUrl.trim(),
    clipStartSeconds: Math.max(0, Math.round(payload.clipStartSeconds ?? 0)),
    clipDurationSeconds: 30,
    countryAvailability: availability,
    rightsConfirmed: true,
    rightsConfirmedAtMs: now,
    rightsConfirmedBy: currentUser.uid,
    status: 'pending',
    isLegacy: false,
    isTrending: false,
    isFeatured: false,
    playCount: 0,
    useCount: 0,
    uploadedBy: currentUser.uid,
    uploaderName: currentUser.displayName || 'Studio Uploader',
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(
      doc(db, MUSIC_TRACKS_COLLECTION, trackId),
      stripUndefined({
        ...newTrack,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    invalidateMusicResolveCache(trackId);
    return newTrack;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MUSIC_TRACKS_COLLECTION}/${trackId}`);
    throw err;
  }
}

export async function updateMusicTrack(
  trackId: string,
  updates: Partial<MusicUploadPayload>,
  currentTrack: MusicTrack
): Promise<MusicTrack> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to edit this song.');

  const mergedPayload: MusicUploadPayload = {
    title: updates.title ?? currentTrack.title,
    artist: updates.artist ?? currentTrack.artist,
    artistId: updates.artistId !== undefined ? updates.artistId : currentTrack.artistId,
    accountId: updates.accountId !== undefined ? updates.accountId : currentTrack.accountId,
    albumId: updates.albumId !== undefined ? updates.albumId : currentTrack.albumId,
    album: updates.album !== undefined ? updates.album : currentTrack.album,
    genre: updates.genre ?? currentTrack.genre,
    mood: updates.mood !== undefined ? updates.mood : currentTrack.mood,
    credits: updates.credits !== undefined ? updates.credits : currentTrack.credits,
    durationSeconds: updates.durationSeconds ?? currentTrack.durationSeconds,
    bpm: updates.bpm !== undefined ? updates.bpm : currentTrack.bpm,
    coverUrl: updates.coverUrl ?? currentTrack.coverUrl,
    audioUrl: updates.audioUrl ?? currentTrack.audioUrl,
    clipStartSeconds: updates.clipStartSeconds ?? currentTrack.clipStartSeconds ?? 0,
    countryAvailability:
      updates.countryAvailability ?? currentTrack.countryAvailability ?? { mode: 'worldwide', countryCodes: [] },
    rightsConfirmed: updates.rightsConfirmed ?? Boolean(currentTrack.rightsConfirmed),
  };

  const check = validateMusicTrackPayload(mergedPayload, { requireRightsConfirmation: true });
  if (!check.valid) {
    throw new Error(check.error || 'Invalid song update.');
  }
  const availCheck = validateCountryAvailability(mergedPayload.countryAvailability);
  if (!availCheck.valid) {
    throw new Error(availCheck.error || 'Invalid country availability.');
  }

  const audioChanged = mergedPayload.audioUrl.trim() !== currentTrack.audioUrl.trim();
  const rightsChanged = mergedPayload.rightsConfirmed !== Boolean(currentTrack.rightsConfirmed);
  const nextStatus: MusicTrackStatus =
    audioChanged || rightsChanged
      ? 'pending'
      : currentTrack.status || 'pending';

  const now = Date.now();
  const availability = normalizeCountryAvailability(mergedPayload.countryAvailability);
  const credits = sanitizeMusicCredits(mergedPayload.credits);

  const firestorePatch: Record<string, unknown> = {
    title: mergedPayload.title.trim(),
    artist: mergedPayload.artist.trim(),
    genre: mergedPayload.genre,
    durationSeconds: Math.max(1, Math.round(mergedPayload.durationSeconds)),
    coverUrl: mergedPayload.coverUrl.trim(),
    audioUrl: mergedPayload.audioUrl.trim(),
    clipStartSeconds: Math.max(0, Math.round(mergedPayload.clipStartSeconds ?? 0)),
    countryAvailability: availability,
    rightsConfirmed: true,
    rightsConfirmedAtMs: rightsChanged ? now : (currentTrack.rightsConfirmedAtMs || now),
    rightsConfirmedBy: rightsChanged ? user.uid : (currentTrack.rightsConfirmedBy || user.uid),
    status: nextStatus,
    updatedAtMs: now,
    updatedAt: serverTimestamp(),
  };

  if (mergedPayload.artistId) {
    firestorePatch.artistId = mergedPayload.artistId;
  } else if (currentTrack.artistId !== undefined) {
    firestorePatch.artistId = deleteField();
  }
  if (mergedPayload.albumId) {
    firestorePatch.albumId = mergedPayload.albumId;
  } else if (currentTrack.albumId !== undefined) {
    firestorePatch.albumId = deleteField();
  }
  if (mergedPayload.album?.trim()) {
    firestorePatch.album = mergedPayload.album.trim();
  } else if (currentTrack.album !== undefined) {
    firestorePatch.album = deleteField();
  }
  if (mergedPayload.mood) {
    firestorePatch.mood = mergedPayload.mood;
  } else if (currentTrack.mood !== undefined) {
    firestorePatch.mood = deleteField();
  }
  if (credits) {
    firestorePatch.credits = credits;
  } else if (currentTrack.credits !== undefined) {
    firestorePatch.credits = deleteField();
  }
  if (mergedPayload.bpm) {
    firestorePatch.bpm = Math.round(mergedPayload.bpm);
  } else if (currentTrack.bpm !== undefined) {
    firestorePatch.bpm = deleteField();
  }

  try {
    await updateDoc(doc(db, MUSIC_TRACKS_COLLECTION, trackId), firestorePatch);
    invalidateMusicResolveCache(trackId);
    return {
      ...currentTrack,
      title: mergedPayload.title.trim(),
      artist: mergedPayload.artist.trim(),
      artistId: mergedPayload.artistId || undefined,
      albumId: mergedPayload.albumId || undefined,
      album: mergedPayload.album?.trim() || undefined,
      genre: mergedPayload.genre,
      mood: mergedPayload.mood || undefined,
      credits,
      durationSeconds: Math.max(1, Math.round(mergedPayload.durationSeconds)),
      bpm: mergedPayload.bpm ? Math.round(mergedPayload.bpm) : undefined,
      coverUrl: mergedPayload.coverUrl.trim(),
      audioUrl: mergedPayload.audioUrl.trim(),
      clipStartSeconds: Math.max(0, Math.round(mergedPayload.clipStartSeconds ?? 0)),
      countryAvailability: availability,
      rightsConfirmed: true,
      status: nextStatus,
      updatedAtMs: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_TRACKS_COLLECTION}/${trackId}`);
    throw err;
  }
}

export async function reviewMusicTrack(
  trackId: string,
  decision: {
    status: MusicTrackStatus;
    reviewNote?: string;
    isTrending?: boolean;
    isFeatured?: boolean;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Staff authentication required to review music.');
  }
  const now = Date.now();
  const patch: Record<string, unknown> = {
    status: decision.status,
    reviewNote: decision.reviewNote?.trim()
      ? decision.reviewNote.trim().slice(0, 500)
      : deleteField(),
    reviewedBy: user.uid,
    reviewedAtMs: now,
    updatedAtMs: now,
    updatedAt: serverTimestamp(),
  };
  if (decision.isTrending !== undefined) patch.isTrending = Boolean(decision.isTrending);
  if (decision.isFeatured !== undefined) patch.isFeatured = Boolean(decision.isFeatured);

  try {
    await updateDoc(doc(db, MUSIC_TRACKS_COLLECTION, trackId), patch);
    invalidateMusicResolveCache(trackId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_TRACKS_COLLECTION}/${trackId}`);
    throw err;
  }
}

export async function deleteMusicTrack(trackId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MUSIC_TRACKS_COLLECTION, trackId));
    invalidateMusicResolveCache(trackId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MUSIC_TRACKS_COLLECTION}/${trackId}`);
    throw err;
  }
}

// ============================================================================
// Worker Catalog API Client (Search, Trending, Geo-filtered Resolve, Events)
// ============================================================================

export async function searchCatalogApi(options: {
  query?: string;
  genre?: MusicGenre | 'All';
  mood?: MusicMood | 'All';
  albumId?: string;
  artistId?: string;
  trending?: boolean;
  limit?: number;
} = {}): Promise<MusicTrack[]> {
  const base = getCatalogApiBase();
  const params = new URLSearchParams();
  if (options.query?.trim()) params.set('q', options.query.trim());
  if (options.genre && options.genre !== 'All') params.set('genre', options.genre);
  if (options.mood && options.mood !== 'All') params.set('mood', options.mood);
  if (options.albumId) params.set('albumId', options.albumId);
  if (options.artistId) params.set('artistId', options.artistId);
  if (options.limit) params.set('limit', String(options.limit));

  const endpoint = options.trending
    ? `${base}/api/music/trending${params.toString() ? `?${params.toString()}` : ''}`
    : `${base}/api/music/tracks${params.toString() ? `?${params.toString()}` : ''}`;

  try {
    const res = await fetch(endpoint, { method: 'GET' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.tracks)) {
        return data.tracks.map((item: Record<string, unknown>) =>
          mapTrackDoc(String(item.id || item.trackId || ''), item)
        );
      }
    }
  } catch {
    // Fallback below to approved Firestore/starter query for local dev convenience
  }

  const catalog = await fetchMusicCatalog();
  return filterMusicTracks(catalog, {
    query: options.query,
    genre: options.genre,
    mood: options.mood,
    albumId: options.albumId,
    artistId: options.artistId,
    onlyApproved: true,
    onlyTrending: options.trending,
    sortBy: options.trending ? 'trending' : 'trending',
  }).slice(0, options.limit || 50);
}

export async function resolvePostMusicTracks(
  trackIds: string[]
): Promise<Record<string, ResolvedMusicTrack>> {
  const uniqueIds = Array.from(
    new Set(trackIds.map((id) => String(id || '').trim()).filter(Boolean))
  );
  const results: Record<string, ResolvedMusicTrack> = {};
  const missing: string[] = [];
  const now = Date.now();

  for (const id of uniqueIds) {
    const cached = resolveCache.get(id);
    if (cached && cached.expiresAt > now) {
      results[id] = cached.value;
    } else {
      missing.push(id);
    }
  }

  if (missing.length === 0) return results;

  const base = getCatalogApiBase();
  try {
    const res = await fetch(`${base}/api/music/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackIds: missing.slice(0, 50) }),
    });
    if (res.ok) {
      const payload = await res.json();
      const map = payload?.tracks as Record<string, ResolvedMusicTrack> | undefined;
      if (map && typeof map === 'object') {
        for (const id of missing) {
          const entry = map[id] || {
            trackId: id,
            available: false as const,
            reason: 'not_found' as const,
          };
          setCacheEntry(entry);
          results[id] = entry;
        }
        return results;
      }
    }
  } catch {
    // Fallback below: only allow legacy starter tracks or approved Firestore docs if Worker API is unreachable
  }

  // Fallback for local dev/offline: check approved Firestore docs directly
  await Promise.all(
    missing.map(async (id) => {
      try {
        const snap = await getDoc(doc(db, MUSIC_TRACKS_COLLECTION, id));
        if (snap.exists()) {
          const track = mapTrackDoc(snap.id, snap.data() as Record<string, unknown>);
          if (track.status === 'approved') {
            const resolved = trackToResolved(track);
            setCacheEntry(resolved);
            results[id] = resolved;
            return;
          }
          const unavailable: ResolvedMusicTrack = {
            trackId: id,
            available: false,
            reason: track.status === 'pending' ? 'pending' : 'removed',
          };
          setCacheEntry(unavailable);
          results[id] = unavailable;
          return;
        }
      } catch {
        // Ignore read error in fallback path
      }
      const unavailable: ResolvedMusicTrack = {
        trackId: id,
        available: false,
        reason: 'not_found',
      };
      setCacheEntry(unavailable);
      results[id] = unavailable;
    })
  );

  return results;
}

export async function resolvePostMusicTrack(trackId: string): Promise<ResolvedMusicTrack> {
  const cleanId = String(trackId || '').trim();
  if (!cleanId) {
    return { trackId: '', available: false, reason: 'not_found' };
  }
  const cached = resolveCache.get(cleanId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  const existingPromise = pendingResolveMap.get(cleanId);
  if (existingPromise) return existingPromise;

  const p = resolvePostMusicTracks([cleanId])
    .then((map) => map[cleanId] || { trackId: cleanId, available: false, reason: 'not_found' as const })
    .finally(() => {
      pendingResolveMap.delete(cleanId);
    });
  pendingResolveMap.set(cleanId, p);
  return p;
}

export async function reportMusicEvent(
  trackId: string,
  type: 'play' | 'use',
  options?: {
    listenedSeconds?: number;
    clipDurationSeconds?: number;
  }
): Promise<{
  ok: boolean;
  qualified?: boolean;
  skipped?: string;
}> {
  const cleanId = String(trackId || '').trim();
  if (!cleanId) return { ok: false, skipped: 'invalid_track' };

  const base = getCatalogApiBase();
  const user = auth.currentUser;
  if (!user) return { ok: true, qualified: false, skipped: 'unauthenticated' };

  try {
    const token = await user.getIdToken();
    const res = await fetch(`${base}/api/music/tracks/${encodeURIComponent(cleanId)}/event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type,
        listenedSeconds:
          typeof options?.listenedSeconds === 'number'
            ? Math.max(0, Math.round(options.listenedSeconds))
            : undefined,
        clipDurationSeconds:
          typeof options?.clipDurationSeconds === 'number'
            ? Math.max(1, Math.round(options.clipDurationSeconds))
            : undefined,
      }),
    });
    if (!res.ok) return { ok: false, qualified: false, skipped: 'http_error' };
    return (await res.json()) as { ok: boolean; qualified?: boolean; skipped?: string };
  } catch {
    // Fail closed for monetized events: never bypass server-side daily caps via direct client writes
    return { ok: false, qualified: false, skipped: 'network_error' };
  }
}

export async function incrementTrackPlayCount(
  trackId: string,
  listenedSeconds = 30
): Promise<void> {
  await reportMusicEvent(trackId, 'play', { listenedSeconds });
}

// ============================================================================
// Dedicated Music Cloud Storage (Cloudflare R2: looma-music-media)
// ============================================================================

export interface MusicStorageStatus {
  provider: string;
  bucket: string;
  bound: boolean;
  maxAudioBytes: number;
  maxCoverBytes: number;
}

function getMusicStorageApiBase(): string {
  if (typeof window === 'undefined') return '';
  const host = (window.location.hostname || '').toLowerCase();
  if (host.includes('looma-music') || host === 'localhost' || host === '127.0.0.1') {
    return '';
  }
  return 'https://looma-music.prigidcollection.workers.dev';
}

export async function fetchMusicStorageStatus(): Promise<MusicStorageStatus> {
  const base = getMusicStorageApiBase();
  const res = await fetch(`${base}/api/music/storage/status`);
  if (!res.ok) {
    throw new Error('Unable to reach music cloud storage status endpoint.');
  }
  return (await res.json()) as MusicStorageStatus;
}

async function uploadMusicAssetToR2(
  file: File,
  kind: 'audio' | 'cover',
  onProgress?: (percent: number) => void
): Promise<{ key: string; url: string; bucket: string; size: number; contentType: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sign in with Google to upload music files.');
  }
  const idToken = await currentUser.getIdToken();
  const base = getMusicStorageApiBase();
  const endpoint = `${base}/api/music/storage/upload`;
  const contentType = file.type || (kind === 'cover' ? 'image/jpeg' : 'audio/mpeg');

  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('X-Content-Type', contentType);
    xhr.setRequestHeader('X-Filename', encodeURIComponent(file.name));
    xhr.setRequestHeader('X-Kind', kind);
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.min(98, Math.round((evt.loaded / evt.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as {
            key: string;
            url: string;
            bucket: string;
            size: number;
            contentType: string;
          };
          onProgress?.(100);
          resolve(parsed);
        } catch {
          reject(new Error('Invalid response from music cloud storage.'));
        }
        return;
      }
      let message = `Music cloud storage upload failed (HTTP ${xhr.status}).`;
      try {
        const errBody = JSON.parse(xhr.responseText || '{}') as { error?: string };
        if (errBody.error) message = errBody.error;
      } catch {
        // Keep HTTP error message
      }
      reject(new Error(message));
    };
    xhr.onerror = () => {
      reject(new Error('Network error while uploading to looma-music-media R2 storage.'));
    };
    xhr.send(file);
  });
}

export async function uploadTrackAudio(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ url: string; durationSeconds: number }> {
  const uploaded = await uploadMusicAssetToR2(file, 'audio', onProgress).catch(async (err) => {
    // Fallback to shared R2 only if dedicated bucket binding isn't active in local dev
    if (err instanceof Error && /not bound|503/i.test(err.message)) {
      const legacy = await uploadMediaToCloudflareR2(file, 'posts', { onProgress });
      return { url: legacy.url };
    }
    throw err;
  });

  const duration = await new Promise<number>((resolve) => {
    try {
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.src = uploaded.url;
      audio.onloadedmetadata = () => {
        resolve(Math.max(1, Math.round(audio.duration) || 120));
      };
      audio.onerror = () => {
        resolve(120);
      };
      setTimeout(() => resolve(120), 4000);
    } catch {
      resolve(120);
    }
  });

  return {
    url: uploaded.url,
    durationSeconds: duration,
  };
}

export async function uploadTrackCoverArt(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const uploaded = await uploadMusicAssetToR2(file, 'cover', onProgress).catch(async (err) => {
    if (err instanceof Error && /not bound|503/i.test(err.message)) {
      const legacy = await uploadMediaToCloudflareR2(file, 'posts', { onProgress });
      return { url: legacy.url };
    }
    throw err;
  });
  return uploaded.url;
}

// ============================================================================
// Collaborations (Co-artists, Producers, Songwriters, Invitations)
// ============================================================================

export async function fetchMyMusicCollaborations(
  ownerUid?: string
): Promise<MusicCollaboration[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_COLLABORATIONS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCollaborationDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_COLLABORATIONS_COLLECTION);
    return [];
  }
}

export async function fetchIncomingMusicCollaborations(
  email?: string
): Promise<MusicCollaboration[]> {
  const cleanEmail = normalizeCollaboratorEmail(email || auth.currentUser?.email || '');
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, MUSIC_COLLABORATIONS_COLLECTION),
      where('collaboratorEmail', '==', cleanEmail),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCollaborationDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_COLLABORATIONS_COLLECTION);
    return [];
  }
}

export async function createMusicCollaboration(input: {
  ownerName: string;
  accountId?: string;
  trackId?: string;
  trackTitle?: string;
  albumId?: string;
  albumTitle?: string;
  collaboratorName: string;
  collaboratorEmail: string;
  role: MusicCollaborationRole;
  masterSplitPct: number;
  publishingSplitPct: number;
  notes?: string;
}): Promise<MusicCollaboration> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to invite collaborators.');
  const cleanName = input.collaboratorName.trim();
  const cleanEmail = normalizeCollaboratorEmail(input.collaboratorEmail);
  if (!cleanName || cleanName.length > 80) {
    throw new Error('Collaborator name must be between 1 and 80 characters.');
  }
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Enter a valid collaborator email address.');
  }

  const now = Date.now();
  const id = makeDocId('collab');
  const collab: MusicCollaboration = {
    id,
    ownerUid: user.uid,
    ownerName: (input.ownerName.trim() || user.displayName || 'Creator').slice(0, 80),
    accountId: input.accountId || undefined,
    trackId: input.trackId || undefined,
    trackTitle: input.trackTitle?.trim() ? input.trackTitle.trim().slice(0, 100) : undefined,
    albumId: input.albumId || undefined,
    albumTitle: input.albumTitle?.trim() ? input.albumTitle.trim().slice(0, 100) : undefined,
    collaboratorName: cleanName,
    collaboratorEmail: cleanEmail,
    role: input.role,
    masterSplitPct: roundPct(input.masterSplitPct),
    publishingSplitPct: roundPct(input.publishingSplitPct),
    status: 'invited',
    notes: input.notes?.trim() ? input.notes.trim().slice(0, 500) : undefined,
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(
      doc(db, MUSIC_COLLABORATIONS_COLLECTION, id),
      stripUndefined({
        ...collab,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return collab;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MUSIC_COLLABORATIONS_COLLECTION}/${id}`);
    throw err;
  }
}

export async function updateMusicCollaboration(
  collabId: string,
  updates: {
    trackId?: string;
    trackTitle?: string;
    albumId?: string;
    albumTitle?: string;
    collaboratorName: string;
    collaboratorEmail: string;
    role: MusicCollaborationRole;
    masterSplitPct: number;
    publishingSplitPct: number;
    notes?: string;
  }
): Promise<void> {
  const cleanName = updates.collaboratorName.trim();
  const cleanEmail = normalizeCollaboratorEmail(updates.collaboratorEmail);
  if (!cleanName || cleanName.length > 80) {
    throw new Error('Collaborator name must be between 1 and 80 characters.');
  }
  if (!isValidEmail(cleanEmail)) {
    throw new Error('Enter a valid collaborator email address.');
  }
  try {
    await updateDoc(doc(db, MUSIC_COLLABORATIONS_COLLECTION, collabId), {
      trackId: updates.trackId || deleteField(),
      trackTitle: updates.trackTitle?.trim() ? updates.trackTitle.trim().slice(0, 100) : deleteField(),
      albumId: updates.albumId || deleteField(),
      albumTitle: updates.albumTitle?.trim() ? updates.albumTitle.trim().slice(0, 100) : deleteField(),
      collaboratorName: cleanName,
      collaboratorEmail: cleanEmail,
      role: updates.role,
      masterSplitPct: roundPct(updates.masterSplitPct),
      publishingSplitPct: roundPct(updates.publishingSplitPct),
      notes: updates.notes?.trim() ? updates.notes.trim().slice(0, 500) : deleteField(),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_COLLABORATIONS_COLLECTION}/${collabId}`);
    throw err;
  }
}

export async function respondToMusicCollaboration(
  collabId: string,
  decision: 'accepted' | 'declined'
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to respond to this collaboration invite.');
  try {
    await updateDoc(doc(db, MUSIC_COLLABORATIONS_COLLECTION, collabId), {
      status: decision,
      collaboratorUid: user.uid,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_COLLABORATIONS_COLLECTION}/${collabId}`);
    throw err;
  }
}

export async function deleteMusicCollaboration(collabId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MUSIC_COLLABORATIONS_COLLECTION, collabId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MUSIC_COLLABORATIONS_COLLECTION}/${collabId}`);
    throw err;
  }
}

// ============================================================================
// Revenue Split Sheets (Master & Publishing Shares)
// ============================================================================

export async function fetchMyMusicSplitSheets(ownerUid?: string): Promise<MusicSplitSheet[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_SPLIT_SHEETS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSplitSheetDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_SPLIT_SHEETS_COLLECTION);
    return [];
  }
}

export async function fetchSharedMusicSplitSheets(email?: string): Promise<MusicSplitSheet[]> {
  const cleanEmail = normalizeCollaboratorEmail(email || auth.currentUser?.email || '');
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, MUSIC_SPLIT_SHEETS_COLLECTION),
      where('collaboratorEmails', 'array-contains', cleanEmail),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSplitSheetDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_SPLIT_SHEETS_COLLECTION);
    return [];
  }
}

export async function saveMusicSplitSheet(input: {
  trackId: string;
  trackTitle: string;
  artist: string;
  accountId?: string;
  currency: StudioCurrency;
  status: MusicSplitSheetStatus;
  entries: MusicSplitEntry[];
  notes?: string;
  isExisting?: boolean;
}): Promise<MusicSplitSheet> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to save revenue splits.');

  const requireExact = input.status === 'locked' || input.status === 'pending_confirmations';
  const validation = validateSplitEntries(input.entries, { requireExactHundred: requireExact });
  if (!validation.valid) {
    throw new Error(validation.error || 'Please fix split percentages before saving.');
  }

  const normalizedEntries: MusicSplitEntry[] = input.entries.map((e, idx) => ({
    id: e.id || `entry-${idx}-${Date.now()}`,
    name: e.name.trim().slice(0, 80),
    email: normalizeCollaboratorEmail(e.email),
    role: e.role,
    masterPct: roundPct(e.masterPct),
    publishingPct: roundPct(e.publishingPct),
    status: e.isOwner ? 'confirmed' : e.status || 'invited',
    ...(e.isOwner ? { isOwner: true } : {}),
  }));

  const collaboratorEmails = extractCollaboratorEmails(
    normalizedEntries,
    user.email || undefined
  );

  const now = Date.now();
  const sheetId = input.trackId;
  const path = `${MUSIC_SPLIT_SHEETS_COLLECTION}/${sheetId}`;

  try {
    const ref = doc(db, MUSIC_SPLIT_SHEETS_COLLECTION, sheetId);
    const snap = input.isExisting ? await getDoc(ref) : null;
    if (snap && snap.exists()) {
      const existingData = snap.data() as Record<string, unknown>;
      await updateDoc(ref, {
        trackTitle: input.trackTitle.trim().slice(0, 100),
        artist: input.artist.trim().slice(0, 80),
        status: input.status,
        currency: input.currency,
        entries: normalizedEntries,
        collaboratorEmails,
        totalMasterPct: validation.masterTotal,
        totalPublishingPct: validation.publishingTotal,
        notes: input.notes?.trim() ? input.notes.trim().slice(0, 500) : deleteField(),
        updatedAtMs: now,
        updatedAt: serverTimestamp(),
      });
      return {
        ...mapSplitSheetDoc(sheetId, existingData),
        trackTitle: input.trackTitle.trim().slice(0, 100),
        artist: input.artist.trim().slice(0, 80),
        status: input.status,
        currency: input.currency,
        entries: normalizedEntries,
        collaboratorEmails,
        totalMasterPct: validation.masterTotal,
        totalPublishingPct: validation.publishingTotal,
        notes: input.notes?.trim() || undefined,
        updatedAtMs: now,
      };
    }

    const sheet: MusicSplitSheet = {
      id: sheetId,
      trackId: input.trackId,
      trackTitle: input.trackTitle.trim().slice(0, 100),
      artist: input.artist.trim().slice(0, 80),
      ownerUid: user.uid,
      accountId: input.accountId || undefined,
      status: input.status,
      currency: input.currency,
      entries: normalizedEntries,
      collaboratorEmails,
      totalMasterPct: validation.masterTotal,
      totalPublishingPct: validation.publishingTotal,
      notes: input.notes?.trim() ? input.notes.trim().slice(0, 500) : undefined,
      createdAtMs: now,
      updatedAtMs: now,
    };

    await setDoc(
      ref,
      stripUndefined({
        ...sheet,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return sheet;
  } catch (err) {
    handleFirestoreError(err, input.isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
    throw err;
  }
}

export async function deleteMusicSplitSheet(trackId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MUSIC_SPLIT_SHEETS_COLLECTION, trackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MUSIC_SPLIT_SHEETS_COLLECTION}/${trackId}`);
    throw err;
  }
}

// ============================================================================
// Published Looma Posts Using Creator Music
// ============================================================================

export async function fetchMusicPostsForTracks(
  tracks: ReadonlyArray<MusicTrack>
): Promise<MusicPostUsage[]> {
  if (!auth.currentUser || tracks.length === 0) return [];
  const trackMap = new Map<string, MusicTrack>();
  for (const t of tracks) {
    trackMap.set(t.id, t);
  }

  try {
    const q = query(
      collection(db, POSTS_COLLECTION),
      limit(300)
    );
    const snap = await getDocs(q);
    const usages: MusicPostUsage[] = [];

    for (const docSnap of snap.docs) {
      const d = docSnap.data() as Record<string, unknown>;
      const refObj =
        d.musicRef && typeof d.musicRef === 'object'
          ? (d.musicRef as Record<string, unknown>)
          : null;
      const legacyObj =
        d.musicTrack && typeof d.musicTrack === 'object'
          ? (d.musicTrack as Record<string, unknown>)
          : null;

      const trackId = refObj?.trackId
        ? String(refObj.trackId)
        : legacyObj?.trackId
          ? String(legacyObj.trackId)
          : '';
      if (!trackId) continue;

      const matchedTrack = trackMap.get(trackId);
      if (!matchedTrack) continue;

      const imageUrl = typeof d.imageUrl === 'string' && d.imageUrl ? d.imageUrl : undefined;
      const videoUrl = typeof d.videoUrl === 'string' && d.videoUrl ? d.videoUrl : undefined;
      const audioUrl = typeof d.audioUrl === 'string' && d.audioUrl ? d.audioUrl : undefined;
      const mediaType: MusicPostMediaType = videoUrl
        ? 'video'
        : imageUrl
          ? 'photo'
          : audioUrl
            ? 'audio'
            : 'text';

      const clipStartSeconds = Math.max(
        0,
        Number(refObj?.clipStartSeconds ?? legacyObj?.clipStartSeconds ?? 0) || 0
      );
      const fallbackDur = Number(legacyObj?.clipDurationSeconds ?? 30) || 30;
      const clipEndSeconds = refObj?.clipEndSeconds
        ? Math.max(clipStartSeconds + 1, Number(refObj.clipEndSeconds) || clipStartSeconds + fallbackDur)
        : clipStartSeconds + fallbackDur;

      usages.push({
        postId: String(d.id || docSnap.id),
        trackId,
        trackTitle: matchedTrack.title,
        trackArtist: matchedTrack.artist,
        trackCoverUrl: matchedTrack.coverUrl,
        authorId: String(d.authorId || ''),
        authorName: String(d.authorName || 'Looma member'),
        authorHandle: String(d.authorHandle || '@looma'),
        authorAvatar: String(d.authorAvatar || ''),
        caption: String(d.caption || ''),
        mediaType,
        imageUrl,
        videoUrl,
        category: typeof d.category === 'string' ? d.category : '',
        likesCount: Math.max(0, Number(d.likesCount) || 0),
        commentsCount: Math.max(0, Number(d.commentsCount) || 0),
        clipStartSeconds,
        clipEndSeconds,
        clipDurationSeconds: Math.max(1, Math.round(clipEndSeconds - clipStartSeconds)),
        createdAtMs: mapTimestampMs(d.createdAt, d.createdAtMs),
      });
    }

    return usages.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

/**
 * Fetches real posts referencing a single trackId directly from Firestore using the
 * existing posts list rule (`category != ''`). Note: no dedicated server endpoint or
 * composite index on `musicRef.trackId` exists yet, so filtering happens client-side
 * within the bounded query window.
 */
export async function fetchPostsByTrackId(
  trackId: string,
  options?: { maxDocs?: number }
): Promise<Array<{
  id: string;
  authorId: string;
  authorType?: 'personal' | 'business';
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  authorVerified?: boolean;
  caption: string;
  imageUrl: string;
  videoUrl?: string;
  audioUrl?: string;
  linkUrl?: string;
  mediaTitle?: string;
  musicRef?: { trackId: string; clipStartSeconds: number; clipEndSeconds: number };
  musicTrack?: MusicPostUsage;
  category: string;
  likesCount: number;
  commentsCount: number;
  viewsCount?: number;
  createdAtMs: number;
  updatedAtMs: number;
}>> {
  const cleanId = (trackId || '').trim();
  const user = auth.currentUser;
  if (!user || !cleanId) return [];

  const maxDocs = Math.min(400, Math.max(20, options?.maxDocs || 250));

  // Prefer the dedicated Worker endpoint when available
  try {
    const base = getCatalogApiBase();
    const token = await user.getIdToken();
    const res = await fetch(
      `${base}/api/music/tracks/${encodeURIComponent(cleanId)}/posts?limit=${maxDocs}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        posts?: Array<{
          id: string;
          authorId: string;
          authorType?: 'personal' | 'business';
          authorName: string;
          authorHandle: string;
          authorAvatar: string;
          authorVerified?: boolean;
          caption: string;
          imageUrl: string;
          videoUrl?: string;
          audioUrl?: string;
          linkUrl?: string;
          mediaTitle?: string;
          musicRef?: { trackId: string; clipStartSeconds: number; clipEndSeconds: number };
          category: string;
          likesCount: number;
          commentsCount: number;
          viewsCount?: number;
          createdAtMs: number;
          updatedAtMs: number;
        }>;
      };
      if (Array.isArray(json.posts)) {
        return json.posts;
      }
    }
  } catch {
    // Fall back to direct Firestore query below
  }

  try {
    let snap;
    try {
      const indexedQuery = query(
        collection(db, POSTS_COLLECTION),
        where('musicRef.trackId', '==', cleanId),
        limit(maxDocs)
      );
      snap = await getDocs(indexedQuery);
    } catch {
      const fallbackQuery = query(
        collection(db, POSTS_COLLECTION),
        limit(maxDocs)
      );
      snap = await getDocs(fallbackQuery);
    }
    const results: Array<{
      id: string;
      authorId: string;
      authorType?: 'personal' | 'business';
      authorName: string;
      authorHandle: string;
      authorAvatar: string;
      authorVerified?: boolean;
      caption: string;
      imageUrl: string;
      videoUrl?: string;
      audioUrl?: string;
      linkUrl?: string;
      mediaTitle?: string;
      musicRef?: { trackId: string; clipStartSeconds: number; clipEndSeconds: number };
      category: string;
      likesCount: number;
      commentsCount: number;
      viewsCount?: number;
      createdAtMs: number;
      updatedAtMs: number;
    }> = [];

    for (const docSnap of snap.docs) {
      const d = docSnap.data() as Record<string, unknown>;
      const refObj =
        d.musicRef && typeof d.musicRef === 'object'
          ? (d.musicRef as Record<string, unknown>)
          : null;
      const legacyObj =
        d.musicTrack && typeof d.musicTrack === 'object'
          ? (d.musicTrack as Record<string, unknown>)
          : null;
      const matchedTrackId = refObj?.trackId
        ? String(refObj.trackId)
        : legacyObj?.trackId
          ? String(legacyObj.trackId)
          : '';
      if (matchedTrackId !== cleanId) continue;

      const clipStartSeconds = Math.max(
        0,
        Number(refObj?.clipStartSeconds ?? legacyObj?.clipStartSeconds ?? 0) || 0
      );
      const fallbackDur = Number(legacyObj?.clipDurationSeconds ?? 30) || 30;
      const clipEndSeconds = refObj?.clipEndSeconds
        ? Math.max(clipStartSeconds + 1, Number(refObj.clipEndSeconds) || clipStartSeconds + fallbackDur)
        : clipStartSeconds + fallbackDur;

      const viewsRaw =
        typeof d.viewsCount === 'number' && Number.isFinite(d.viewsCount)
          ? Math.max(0, Math.round(d.viewsCount))
          : undefined;

      results.push({
        id: String(d.id || docSnap.id),
        authorId: String(d.authorId || ''),
        authorType: d.authorType === 'business' ? 'business' : 'personal',
        authorName: String(d.authorName || 'Looma member'),
        authorHandle: String(d.authorHandle || ''),
        authorAvatar: String(d.authorAvatar || ''),
        authorVerified: Boolean(d.authorVerified),
        caption: String(d.caption || ''),
        imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : '',
        ...(typeof d.videoUrl === 'string' && d.videoUrl ? { videoUrl: d.videoUrl } : {}),
        ...(typeof d.audioUrl === 'string' && d.audioUrl ? { audioUrl: d.audioUrl } : {}),
        ...(typeof d.linkUrl === 'string' && d.linkUrl ? { linkUrl: d.linkUrl } : {}),
        ...(typeof d.mediaTitle === 'string' && d.mediaTitle ? { mediaTitle: d.mediaTitle } : {}),
        musicRef: {
          trackId: cleanId,
          clipStartSeconds,
          clipEndSeconds,
        },
        category: typeof d.category === 'string' ? d.category : '',
        likesCount: Math.max(0, Number(d.likesCount) || 0),
        commentsCount: Math.max(0, Number(d.commentsCount) || 0),
        ...(viewsRaw !== undefined ? { viewsCount: viewsRaw } : {}),
        createdAtMs: mapTimestampMs(d.createdAt, d.createdAtMs),
        updatedAtMs: mapTimestampMs(d.updatedAt, d.updatedAtMs),
      });
    }

    return results.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

// ============================================================================
// Authorized Studio Managers (Team RBAC)
// ============================================================================

function mapManagerDoc(id: string, data: Record<string, unknown>): MusicManager {
  const rawRole = data.role as MusicManagerRole | undefined;
  const role: MusicManagerRole =
    rawRole === 'admin' ||
    rawRole === 'catalog_manager' ||
    rawRole === 'finance_manager' ||
    rawRole === 'analytics_viewer'
      ? rawRole
      : 'analytics_viewer';
  const rawStatus = data.status as MusicManagerStatus | undefined;
  const status: MusicManagerStatus =
    rawStatus === 'active' || rawStatus === 'revoked' ? rawStatus : 'invited';

  return {
    id,
    accountId: data.accountId ? String(data.accountId) : undefined,
    ownerUid: String(data.ownerUid || ''),
    ownerName: String(data.ownerName || 'Studio Owner'),
    managerName: String(data.managerName || 'Team Member'),
    managerEmail: normalizeCollaboratorEmail(String(data.managerEmail || '')),
    managerUid: data.managerUid ? String(data.managerUid) : undefined,
    role,
    status,
    notes: data.notes ? String(data.notes) : undefined,
    invitedAtMs: Number(data.invitedAtMs) || mapTimestampMs(data.createdAt, data.createdAtMs),
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

export async function fetchMyMusicManagers(ownerUid?: string): Promise<MusicManager[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_MANAGERS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapManagerDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_MANAGERS_COLLECTION);
    return [];
  }
}

export async function fetchIncomingMusicManagerInvites(
  email?: string
): Promise<MusicManager[]> {
  const cleanEmail = normalizeCollaboratorEmail(email || auth.currentUser?.email || '');
  if (!cleanEmail) return [];
  try {
    const q = query(
      collection(db, MUSIC_MANAGERS_COLLECTION),
      where('managerEmail', '==', cleanEmail),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapManagerDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_MANAGERS_COLLECTION);
    return [];
  }
}

export async function createMusicManager(input: {
  ownerName: string;
  accountId?: string;
  managerName: string;
  managerEmail: string;
  role: MusicManagerRole;
  notes?: string;
}): Promise<MusicManager> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to invite team managers.');
  const cleanName = input.managerName.trim().slice(0, 80);
  const cleanEmail = normalizeCollaboratorEmail(input.managerEmail);
  if (!cleanName) throw new Error('Enter the team member name.');
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');

  const now = Date.now();
  const id = makeDocId('mgr');
  const manager: MusicManager = {
    id,
    accountId: input.accountId || undefined,
    ownerUid: user.uid,
    ownerName: (input.ownerName.trim() || user.displayName || 'Studio Owner').slice(0, 80),
    managerName: cleanName,
    managerEmail: cleanEmail,
    role: input.role,
    status: 'invited',
    notes: input.notes?.trim() ? input.notes.trim().slice(0, 400) : undefined,
    invitedAtMs: now,
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(
      doc(db, MUSIC_MANAGERS_COLLECTION, id),
      stripUndefined({
        ...manager,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return manager;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MUSIC_MANAGERS_COLLECTION}/${id}`);
    throw err;
  }
}

export async function updateMusicManager(
  managerId: string,
  updates: {
    managerName: string;
    managerEmail: string;
    role: MusicManagerRole;
    status: MusicManagerStatus;
    notes?: string;
  }
): Promise<void> {
  const cleanName = updates.managerName.trim().slice(0, 80);
  const cleanEmail = normalizeCollaboratorEmail(updates.managerEmail);
  if (!cleanName) throw new Error('Enter the team member name.');
  if (!isValidEmail(cleanEmail)) throw new Error('Enter a valid email address.');
  try {
    await updateDoc(doc(db, MUSIC_MANAGERS_COLLECTION, managerId), {
      managerName: cleanName,
      managerEmail: cleanEmail,
      role: updates.role,
      status: updates.status,
      notes: updates.notes?.trim() ? updates.notes.trim().slice(0, 400) : deleteField(),
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_MANAGERS_COLLECTION}/${managerId}`);
    throw err;
  }
}

export async function respondToMusicManagerInvite(
  managerId: string,
  decision: 'active' | 'revoked'
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to respond to team invitations.');
  try {
    await updateDoc(doc(db, MUSIC_MANAGERS_COLLECTION, managerId), {
      status: decision,
      managerUid: user.uid,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_MANAGERS_COLLECTION}/${managerId}`);
    throw err;
  }
}

export async function deleteMusicManager(managerId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MUSIC_MANAGERS_COLLECTION, managerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${MUSIC_MANAGERS_COLLECTION}/${managerId}`);
    throw err;
  }
}

// ============================================================================
// Creator Wallet & Payout Methods (Owner-Private)
// ============================================================================

function mapPayoutMethodDoc(id: string, data: Record<string, unknown>): MusicPayoutMethod {
  const rawType = data.type as MusicPayoutMethodType | undefined;
  const type: MusicPayoutMethodType =
    rawType === 'bank' || rawType === 'mobile_money' || rawType === 'paypal' || rawType === 'wise'
      ? rawType
      : 'bank';
  const rawVerify = data.verificationStatus as MusicPayoutVerificationStatus | undefined;
  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    accountId: data.accountId ? String(data.accountId) : undefined,
    type,
    label: String(data.label || 'Payout destination'),
    accountHolder: String(data.accountHolder || ''),
    institutionName: data.institutionName ? String(data.institutionName) : undefined,
    networkOrRail: data.networkOrRail ? String(data.networkOrRail) : undefined,
    countryCode: data.countryCode ? String(data.countryCode) : undefined,
    accountLast4: data.accountLast4 ? String(data.accountLast4) : undefined,
    accountIdentifierMasked: data.accountIdentifierMasked
      ? String(data.accountIdentifierMasked)
      : undefined,
    routingOrSwiftLast4: data.routingOrSwiftLast4 ? String(data.routingOrSwiftLast4) : undefined,
    currency: (data.currency as StudioCurrency) || 'USD',
    isDefault: Boolean(data.isDefault),
    verificationStatus: rawVerify === 'verified' ? 'verified' : 'pending',
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function mapPayoutRecordDoc(id: string, data: Record<string, unknown>): MusicPayoutRecord {
  const rawStatus = data.status as MusicPayoutStatus | undefined;
  const status: MusicPayoutStatus =
    rawStatus === 'processing' ||
    rawStatus === 'paid' ||
    rawStatus === 'failed' ||
    rawStatus === 'cancelled'
      ? rawStatus
      : 'requested';
  const rawMethodType = data.methodType as MusicPayoutMethodType | undefined;
  const methodType: MusicPayoutMethodType | undefined =
    rawMethodType === 'bank' ||
    rawMethodType === 'mobile_money' ||
    rawMethodType === 'paypal' ||
    rawMethodType === 'wise'
      ? rawMethodType
      : undefined;
  const amount = Math.max(0, Number(data.amount) || 0);
  const grossAmount = data.grossAmount !== undefined ? Math.max(0, Number(data.grossAmount) || 0) : amount;
  const feeAmount = data.feeAmount !== undefined ? Math.max(0, Number(data.feeAmount) || 0) : 0;
  const taxWithheldAmount =
    data.taxWithheldAmount !== undefined ? Math.max(0, Number(data.taxWithheldAmount) || 0) : 0;
  const netAmount =
    data.netAmount !== undefined
      ? Math.max(0, Number(data.netAmount) || 0)
      : Math.max(0, Math.round((grossAmount - feeAmount - taxWithheldAmount) * 100) / 100);

  return {
    id,
    ownerUid: String(data.ownerUid || ''),
    accountId: data.accountId ? String(data.accountId) : undefined,
    methodId: String(data.methodId || ''),
    methodLabel: String(data.methodLabel || 'Payout account'),
    methodType,
    methodMasked: data.methodMasked ? String(data.methodMasked) : undefined,
    amount,
    grossAmount,
    feeAmount,
    taxWithheldAmount,
    netAmount,
    exchangeRateToUsd:
      data.exchangeRateToUsd !== undefined ? Number(data.exchangeRateToUsd) || 1 : undefined,
    currency: (data.currency as StudioCurrency) || 'USD',
    status,
    periodLabel: String(data.periodLabel || 'Creator earnings'),
    reference: String(data.reference || id),
    receiptNumber: data.receiptNumber ? String(data.receiptNumber) : undefined,
    note: data.note ? String(data.note) : undefined,
    failureReason: data.failureReason ? String(data.failureReason) : undefined,
    processedBy: data.processedBy ? String(data.processedBy) : undefined,
    paidAtMs: data.paidAtMs ? Number(data.paidAtMs) : undefined,
    autoGenerated: Boolean(data.autoGenerated),
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

function mapTaxProfileDoc(id: string, data: Record<string, unknown>): MusicTaxProfile {
  const rawEntity = data.entityType as MusicTaxEntityType | undefined;
  const entityType: MusicTaxEntityType =
    rawEntity === 'business' || rawEntity === 'label' ? rawEntity : 'individual';
  const rawForm = data.taxFormType as MusicTaxFormType | undefined;
  const taxFormType: MusicTaxFormType =
    rawForm === 'W-9' ||
    rawForm === 'W-8BEN' ||
    rawForm === 'W-8BEN-E' ||
    rawForm === 'Local'
      ? rawForm
      : 'Not submitted';
  const rawStatus = data.taxStatus as MusicTaxStatus | undefined;
  const taxStatus: MusicTaxStatus =
    rawStatus === 'submitted' || rawStatus === 'verified' ? rawStatus : 'incomplete';
  const rawSchedule = data.payoutSchedule as MusicPayoutSchedule | undefined;
  const payoutSchedule: MusicPayoutSchedule =
    rawSchedule === 'biweekly' || rawSchedule === 'monthly' ? rawSchedule : 'manual';

  return {
    id,
    ownerUid: String(data.ownerUid || id),
    accountId: data.accountId ? String(data.accountId) : undefined,
    legalName: String(data.legalName || ''),
    entityType,
    countryCode: String(data.countryCode || 'US').slice(0, 2).toUpperCase(),
    billingEmail: String(data.billingEmail || ''),
    addressLine1: data.addressLine1 ? String(data.addressLine1) : undefined,
    city: data.city ? String(data.city) : undefined,
    postalCode: data.postalCode ? String(data.postalCode) : undefined,
    taxFormType,
    taxIdMasked: data.taxIdMasked ? String(data.taxIdMasked) : undefined,
    taxStatus,
    vatRegistered: Boolean(data.vatRegistered),
    preferredCurrency: (data.preferredCurrency as StudioCurrency) || 'USD',
    payoutSchedule,
    autoPayoutEnabled: Boolean(data.autoPayoutEnabled),
    autoPayoutThresholdUsd: Math.max(10, Number(data.autoPayoutThresholdUsd) || 25),
    createdAtMs: mapTimestampMs(data.createdAt, data.createdAtMs),
    updatedAtMs: mapTimestampMs(data.updatedAt, data.updatedAtMs),
  };
}

export async function fetchMyMusicPayoutMethods(
  ownerUid?: string
): Promise<MusicPayoutMethod[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_PAYOUT_METHODS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPayoutMethodDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_PAYOUT_METHODS_COLLECTION);
    return [];
  }
}

export async function createMusicPayoutMethod(input: {
  accountId?: string;
  type: MusicPayoutMethodType;
  label: string;
  accountHolder: string;
  institutionName?: string;
  networkOrRail?: string;
  countryCode?: string;
  accountLast4?: string;
  accountIdentifierMasked?: string;
  routingOrSwiftLast4?: string;
  currency: StudioCurrency;
  isDefault: boolean;
}): Promise<MusicPayoutMethod> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to add a payout method.');
  const now = Date.now();
  const id = makeDocId('pm');
  const method: MusicPayoutMethod = {
    id,
    ownerUid: user.uid,
    accountId: input.accountId || undefined,
    type: input.type,
    label: input.label.trim().slice(0, 80),
    accountHolder: input.accountHolder.trim().slice(0, 80),
    institutionName: input.institutionName?.trim()
      ? input.institutionName.trim().slice(0, 80)
      : undefined,
    networkOrRail: input.networkOrRail?.trim()
      ? input.networkOrRail.trim().slice(0, 60)
      : undefined,
    countryCode: input.countryCode?.trim()
      ? input.countryCode.trim().slice(0, 2).toUpperCase()
      : undefined,
    accountLast4: input.accountLast4?.trim()
      ? input.accountLast4.trim().slice(0, 16)
      : undefined,
    accountIdentifierMasked: input.accountIdentifierMasked?.trim()
      ? input.accountIdentifierMasked.trim().slice(0, 64)
      : undefined,
    routingOrSwiftLast4: input.routingOrSwiftLast4?.trim()
      ? input.routingOrSwiftLast4.trim().slice(0, 16)
      : undefined,
    currency: input.currency,
    isDefault: Boolean(input.isDefault),
    verificationStatus: 'pending',
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(
      doc(db, MUSIC_PAYOUT_METHODS_COLLECTION, id),
      stripUndefined({
        ...method,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return method;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `${MUSIC_PAYOUT_METHODS_COLLECTION}/${id}`
    );
    throw err;
  }
}

export async function updateMusicPayoutMethod(
  methodId: string,
  updates: {
    type: MusicPayoutMethodType;
    label: string;
    accountHolder: string;
    institutionName?: string;
    networkOrRail?: string;
    countryCode?: string;
    accountLast4?: string;
    accountIdentifierMasked?: string;
    routingOrSwiftLast4?: string;
    currency: StudioCurrency;
    isDefault: boolean;
  }
): Promise<void> {
  const now = Date.now();
  try {
    await updateDoc(doc(db, MUSIC_PAYOUT_METHODS_COLLECTION, methodId), {
      type: updates.type,
      label: updates.label.trim().slice(0, 80),
      accountHolder: updates.accountHolder.trim().slice(0, 80),
      institutionName: updates.institutionName?.trim()
        ? updates.institutionName.trim().slice(0, 80)
        : deleteField(),
      networkOrRail: updates.networkOrRail?.trim()
        ? updates.networkOrRail.trim().slice(0, 60)
        : deleteField(),
      countryCode: updates.countryCode?.trim()
        ? updates.countryCode.trim().slice(0, 2).toUpperCase()
        : deleteField(),
      accountLast4: updates.accountLast4?.trim()
        ? updates.accountLast4.trim().slice(0, 16)
        : deleteField(),
      accountIdentifierMasked: updates.accountIdentifierMasked?.trim()
        ? updates.accountIdentifierMasked.trim().slice(0, 64)
        : deleteField(),
      routingOrSwiftLast4: updates.routingOrSwiftLast4?.trim()
        ? updates.routingOrSwiftLast4.trim().slice(0, 16)
        : deleteField(),
      currency: updates.currency,
      isDefault: Boolean(updates.isDefault),
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${MUSIC_PAYOUT_METHODS_COLLECTION}/${methodId}`
    );
    throw err;
  }
}

export async function setDefaultMusicPayoutMethod(
  targetMethodId: string,
  allMethods: ReadonlyArray<MusicPayoutMethod>
): Promise<void> {
  const now = Date.now();
  try {
    await Promise.all(
      allMethods.map((m) =>
        updateDoc(doc(db, MUSIC_PAYOUT_METHODS_COLLECTION, m.id), {
          isDefault: m.id === targetMethodId,
          updatedAtMs: now,
          updatedAt: serverTimestamp(),
        })
      )
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${MUSIC_PAYOUT_METHODS_COLLECTION}/${targetMethodId}`
    );
    throw err;
  }
}

export async function deleteMusicPayoutMethod(methodId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MUSIC_PAYOUT_METHODS_COLLECTION, methodId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `${MUSIC_PAYOUT_METHODS_COLLECTION}/${methodId}`
    );
    throw err;
  }
}

export async function fetchMyMusicPayouts(ownerUid?: string): Promise<MusicPayoutRecord[]> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return [];
  try {
    const q = query(
      collection(db, MUSIC_PAYOUTS_COLLECTION),
      where('ownerUid', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPayoutRecordDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_PAYOUTS_COLLECTION);
    return [];
  }
}

export async function requestMusicPayout(input: {
  accountId?: string;
  method: MusicPayoutMethod;
  amount: number;
  grossAmount?: number;
  feeAmount?: number;
  taxWithheldAmount?: number;
  netAmount?: number;
  exchangeRateToUsd?: number;
  currency: StudioCurrency;
  periodLabel: string;
  note?: string;
}): Promise<MusicPayoutRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to request a payout.');
  const now = Date.now();
  const id = makeDocId('pay');
  const reference = `LM-${new Date(now).getFullYear()}-${String(now).slice(-5)}`;
  const gross = Math.round(Math.max(0.01, input.grossAmount ?? input.amount) * 100) / 100;
  const fee = Math.round(Math.max(0, input.feeAmount ?? 0) * 100) / 100;
  const tax = Math.round(Math.max(0, input.taxWithheldAmount ?? 0) * 100) / 100;
  const net = Math.round(Math.max(0, input.netAmount ?? gross - fee - tax) * 100) / 100;
  const methodMasked =
    input.method.accountIdentifierMasked ||
    (input.method.accountLast4 ? `•••• ${input.method.accountLast4}` : undefined);

  const record: MusicPayoutRecord = {
    id,
    ownerUid: user.uid,
    accountId: input.accountId || undefined,
    methodId: input.method.id,
    methodLabel: input.method.label.slice(0, 80),
    methodType: input.method.type,
    methodMasked,
    amount: gross,
    grossAmount: gross,
    feeAmount: fee,
    taxWithheldAmount: tax,
    netAmount: net,
    exchangeRateToUsd: input.exchangeRateToUsd,
    currency: input.currency,
    status: 'requested',
    periodLabel: input.periodLabel.trim().slice(0, 80) || 'Creator Royalty Withdrawal',
    reference,
    note: input.note?.trim() ? input.note.trim().slice(0, 300) : undefined,
    autoGenerated: false,
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(
      doc(db, MUSIC_PAYOUTS_COLLECTION, id),
      stripUndefined({
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${MUSIC_PAYOUTS_COLLECTION}/${id}`);
    throw err;
  }
}

export async function cancelMusicPayout(payoutId: string): Promise<void> {
  const now = Date.now();
  try {
    await updateDoc(doc(db, MUSIC_PAYOUTS_COLLECTION, payoutId), {
      status: 'cancelled',
      updatedAtMs: now,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_PAYOUTS_COLLECTION}/${payoutId}`);
    throw err;
  }
}

// ============================================================================
// Creator Tax & Billing Profile (Owner-Private)
// ============================================================================

export async function fetchMyMusicTaxProfile(ownerUid?: string): Promise<MusicTaxProfile | null> {
  const uid = ownerUid || auth.currentUser?.uid;
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, MUSIC_TAX_PROFILES_COLLECTION, uid));
    if (!snap.exists()) return null;
    return mapTaxProfileDoc(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${MUSIC_TAX_PROFILES_COLLECTION}/${uid}`);
    return null;
  }
}

export async function saveMusicTaxProfile(input: {
  accountId?: string;
  legalName: string;
  entityType: MusicTaxEntityType;
  countryCode: string;
  billingEmail: string;
  addressLine1?: string;
  city?: string;
  postalCode?: string;
  taxFormType: MusicTaxFormType;
  taxIdMasked?: string;
  vatRegistered?: boolean;
  preferredCurrency: StudioCurrency;
  payoutSchedule: MusicPayoutSchedule;
  autoPayoutEnabled: boolean;
  autoPayoutThresholdUsd: number;
  existing?: MusicTaxProfile | null;
}): Promise<MusicTaxProfile> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to save your tax and billing profile.');
  const now = Date.now();
  const uid = user.uid;
  const cleanStatus: MusicTaxStatus =
    input.legalName.trim() && input.billingEmail.trim() && input.taxFormType !== 'Not submitted'
      ? 'submitted'
      : 'incomplete';

  const profile: MusicTaxProfile = {
    id: uid,
    ownerUid: uid,
    accountId: input.accountId || input.existing?.accountId || undefined,
    legalName: input.legalName.trim().slice(0, 100),
    entityType: input.entityType,
    countryCode: input.countryCode.trim().slice(0, 2).toUpperCase(),
    billingEmail: normalizeCollaboratorEmail(input.billingEmail).slice(0, 200),
    addressLine1: input.addressLine1?.trim() ? input.addressLine1.trim().slice(0, 160) : undefined,
    city: input.city?.trim() ? input.city.trim().slice(0, 80) : undefined,
    postalCode: input.postalCode?.trim() ? input.postalCode.trim().slice(0, 24) : undefined,
    taxFormType: input.taxFormType,
    taxIdMasked: input.taxIdMasked?.trim() ? input.taxIdMasked.trim().slice(0, 32) : undefined,
    taxStatus: cleanStatus,
    vatRegistered: Boolean(input.vatRegistered),
    preferredCurrency: input.preferredCurrency,
    payoutSchedule: input.payoutSchedule,
    autoPayoutEnabled: Boolean(input.autoPayoutEnabled),
    autoPayoutThresholdUsd: Math.min(100000, Math.max(10, Number(input.autoPayoutThresholdUsd) || 25)),
    createdAtMs: input.existing?.createdAtMs || now,
    updatedAtMs: now,
  };

  const ref = doc(db, MUSIC_TAX_PROFILES_COLLECTION, uid);
  try {
    if (input.existing) {
      await updateDoc(ref, {
        accountId: profile.accountId || deleteField(),
        legalName: profile.legalName,
        entityType: profile.entityType,
        countryCode: profile.countryCode,
        billingEmail: profile.billingEmail,
        addressLine1: profile.addressLine1 || deleteField(),
        city: profile.city || deleteField(),
        postalCode: profile.postalCode || deleteField(),
        taxFormType: profile.taxFormType,
        taxIdMasked: profile.taxIdMasked || deleteField(),
        taxStatus: profile.taxStatus,
        vatRegistered: profile.vatRegistered,
        preferredCurrency: profile.preferredCurrency,
        payoutSchedule: profile.payoutSchedule,
        autoPayoutEnabled: profile.autoPayoutEnabled,
        autoPayoutThresholdUsd: profile.autoPayoutThresholdUsd,
        updatedAtMs: now,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        stripUndefined({
          ...profile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    return profile;
  } catch (err) {
    handleFirestoreError(
      err,
      input.existing ? OperationType.UPDATE : OperationType.CREATE,
      `${MUSIC_TAX_PROFILES_COLLECTION}/${uid}`
    );
    throw err;
  }
}

// ============================================================================
// Admin Music Payouts Review Queue (Staff only via Firestore Rules)
// ============================================================================

export async function fetchAdminMusicPayouts(): Promise<MusicPayoutRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, MUSIC_PAYOUTS_COLLECTION), limit(250)));
    return snap.docs
      .map((d) => mapPayoutRecordDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_PAYOUTS_COLLECTION);
    throw err;
  }
}

export async function updateMusicPayoutStatus(
  payoutId: string,
  decision: {
    status: MusicPayoutStatus;
    receiptNumber?: string;
    note?: string;
    failureReason?: string;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Staff authentication required.');
  const now = Date.now();
  const patch: Record<string, unknown> = {
    status: decision.status,
    processedBy: user.uid,
    updatedAtMs: now,
    updatedAt: serverTimestamp(),
  };
  if (decision.status === 'paid') {
    patch.paidAtMs = now;
    if (decision.receiptNumber?.trim()) {
      patch.receiptNumber = decision.receiptNumber.trim().slice(0, 64);
    }
  }
  if (decision.note !== undefined) {
    patch.note = decision.note.trim() ? decision.note.trim().slice(0, 300) : deleteField();
  }
  if (decision.status === 'failed') {
    patch.failureReason = decision.failureReason?.trim()
      ? decision.failureReason.trim().slice(0, 300)
      : 'Disbursement failed during review.';
  } else if (decision.failureReason === '') {
    patch.failureReason = deleteField();
  }

  try {
    await updateDoc(doc(db, MUSIC_PAYOUTS_COLLECTION, payoutId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${MUSIC_PAYOUTS_COLLECTION}/${payoutId}`);
    throw err;
  }
}

export async function verifyMusicPayoutMethod(
  methodId: string,
  verificationStatus: MusicPayoutVerificationStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, MUSIC_PAYOUT_METHODS_COLLECTION, methodId), {
      verificationStatus,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `${MUSIC_PAYOUT_METHODS_COLLECTION}/${methodId}`
    );
    throw err;
  }
}
export const MUSIC_MONETIZATION_CONFIG_COLLECTION = 'musicMonetizationConfig';
export const MUSIC_TRACK_MONTHS_COLLECTION = 'musicTrackMonths';

export async function fetchMusicMonetizationConfig(): Promise<MusicMonetizationConfig> {
  try {
    const snap = await getDoc(doc(db, MUSIC_MONETIZATION_CONFIG_COLLECTION, 'default'));
    if (!snap.exists()) return { ...DEFAULT_MUSIC_MONETIZATION_CONFIG };
    return normalizeMusicMonetizationConfig(
      snap.data() as Partial<MusicMonetizationConfig>
    );
  } catch {
    return { ...DEFAULT_MUSIC_MONETIZATION_CONFIG };
  }
}

export async function saveMusicMonetizationConfig(
  input: Omit<MusicMonetizationConfig, 'id' | 'updatedBy' | 'updatedAtMs'>
): Promise<MusicMonetizationConfig> {
  const user = auth.currentUser;
  if (!user) throw new Error('Staff authentication required.');
  const now = Date.now();
  const normalized = normalizeMusicMonetizationConfig({
    ...input,
    id: 'default',
    updatedBy: user.uid,
    updatedAtMs: now,
  });
  const payload = {
    id: 'default',
    model: normalized.model,
    creatorSharePct: normalized.creatorSharePct,
    streamRateUsd: normalized.streamRateUsd,
    postUseBonusUsd: normalized.postUseBonusUsd,
    monthlyRevenuePoolUsd: normalized.monthlyRevenuePoolUsd,
    monthlyBudgetCapUsd: normalized.monthlyBudgetCapUsd,
    maxCreatorMonthlyUsd: normalized.maxCreatorMonthlyUsd,
    minListenSeconds: normalized.minListenSeconds,
    maxPaidPlaysPerUserPerTrackPerDay: normalized.maxPaidPlaysPerUserPerTrackPerDay,
    maxPaidPlaysPerUserPerDay: normalized.maxPaidPlaysPerUserPerDay,
    maxPaidUsesPerUserPerDay: normalized.maxPaidUsesPerUserPerDay,
    maxPaidUsesPerTrackPerMonth: normalized.maxPaidUsesPerTrackPerMonth,
    holdDays: normalized.holdDays,
    minPayoutThresholdUsd: normalized.minPayoutThresholdUsd,
    payoutsPaused: normalized.payoutsPaused,
    requireVerifiedAccount: normalized.requireVerifiedAccount,
    blockSelfPlays: normalized.blockSelfPlays,
    updatedBy: user.uid,
    updatedAtMs: now,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, MUSIC_MONETIZATION_CONFIG_COLLECTION, 'default'), payload);
    return normalized;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `${MUSIC_MONETIZATION_CONFIG_COLLECTION}/default`
    );
    throw err;
  }
}

export async function fetchMyMusicTrackMonths(
  ownerUid: string
): Promise<MusicTrackMonthStat[]> {
  if (!ownerUid) return [];
  try {
    const snap = await getDocs(
      query(
        collection(db, MUSIC_TRACK_MONTHS_COLLECTION),
        where('ownerUid', '==', ownerUid),
        limit(200)
      )
    );
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        trackId: String(data.trackId || ''),
        ownerUid: String(data.ownerUid || ownerUid),
        monthKey: String(data.monthKey || ''),
        qualifiedPlays: Math.max(0, Number(data.qualifiedPlays) || 0),
        qualifiedUses: Math.max(0, Number(data.qualifiedUses) || 0),
        updatedAtMs: Number(data.updatedAtMs) || 0,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MUSIC_TRACK_MONTHS_COLLECTION);
    return [];
  }
}
