import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  increment,
  type Timestamp,
} from 'firebase/firestore';
import type { MusicTrack, MusicUploadPayload } from '../types/music';
import { STARTER_MUSIC_TRACKS, validateMusicTrackPayload } from '../utils/musicLogic';
import { db, auth } from './firebase';
import { uploadMediaToCloudflareR2 } from './storage';

const MUSIC_COLLECTION = 'musicTracks';
const LOCAL_STORAGE_CUSTOM_TRACKS = 'looma_custom_music_tracks';

function getLocalCustomTracks(): MusicTrack[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_CUSTOM_TRACKS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalCustomTracks(tracks: MusicTrack[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_CUSTOM_TRACKS, JSON.stringify(tracks));
  } catch {
    // Ignore storage quota limits
  }
}

export async function fetchMusicCatalog(): Promise<MusicTrack[]> {
  const localCustom = getLocalCustomTracks();
  const baseCatalog = [...STARTER_MUSIC_TRACKS];

  // Merge local custom tracks with base catalog immediately so UI is never blocked by network/Firestore delays
  const initialMerged = [...localCustom];
  const seenInit = new Set(initialMerged.map((t) => t.id));
  for (const track of baseCatalog) {
    if (!seenInit.has(track.id)) {
      initialMerged.push(track);
      seenInit.add(track.id);
    }
  }

  try {
    const tracksRef = collection(db, MUSIC_COLLECTION);
    const q = query(tracksRef, orderBy('createdAt', 'desc'), limit(100));
    
    // Race Firestore getDocs with a 2.5-second timeout for instant snappy loading
    const snapshotPromise = getDocs(q);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Firestore fetch timeout')), 2500)
    );

    const snapshot = await Promise.race([snapshotPromise, timeoutPromise]);

    if (snapshot.empty) {
      return initialMerged;
    }

    const firestoreTracks: MusicTrack[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const createdAt = data.createdAt as Timestamp | undefined;
      const updatedAt = data.updatedAt as Timestamp | undefined;

      firestoreTracks.push({
        id: docSnap.id,
        title: data.title || 'Untitled Track',
        artist: data.artist || 'Unknown Artist',
        album: data.album || undefined,
        genre: data.genre || 'Afrobeats',
        mood: data.mood || undefined,
        durationSeconds: Number(data.durationSeconds) || 120,
        bpm: data.bpm ? Number(data.bpm) : undefined,
        coverUrl: data.coverUrl || '',
        audioUrl: data.audioUrl || '',
        clipStartSeconds: Number(data.clipStartSeconds) || 0,
        clipDurationSeconds: Number(data.clipDurationSeconds) || 15,
        isTrending: Boolean(data.isTrending),
        isFeatured: Boolean(data.isFeatured),
        playCount: Number(data.playCount) || 0,
        uploadedBy: data.uploadedBy || undefined,
        uploaderName: data.uploaderName || undefined,
        createdAtMs: createdAt?.toMillis ? createdAt.toMillis() : (data.createdAtMs || Date.now()),
        updatedAtMs: updatedAt?.toMillis ? updatedAt.toMillis() : (data.updatedAtMs || Date.now()),
      });
    });

    // Merge Firestore tracks with local & starter catalog
    const seenIds = new Set(firestoreTracks.map((t) => t.id));
    for (const track of initialMerged) {
      if (!seenIds.has(track.id)) {
        firestoreTracks.push(track);
        seenIds.add(track.id);
      }
    }

    return firestoreTracks;
  } catch (err) {
    console.warn('[MusicService] Falling back to local/starter catalog:', err);
    return initialMerged;
  }
}

export async function createMusicTrack(
  payload: MusicUploadPayload
): Promise<MusicTrack> {
  const check = validateMusicTrackPayload(payload);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid music payload.');
  }

  const currentUser = auth.currentUser;
  const trackId = `track-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const now = Date.now();

  const newTrack: MusicTrack = {
    id: trackId,
    title: payload.title.trim(),
    artist: payload.artist.trim(),
    album: payload.album?.trim() || undefined,
    genre: payload.genre,
    mood: payload.mood || undefined,
    durationSeconds: Math.round(payload.durationSeconds),
    bpm: payload.bpm ? Math.round(payload.bpm) : undefined,
    coverUrl: payload.coverUrl.trim(),
    audioUrl: payload.audioUrl.trim(),
    clipStartSeconds: payload.clipStartSeconds ?? 0,
    clipDurationSeconds: 15,
    isTrending: false,
    isFeatured: Boolean(payload.isFeatured),
    playCount: 1,
    uploadedBy: currentUser?.uid || 'guest-creator',
    uploaderName: currentUser?.displayName || 'Looma Creator',
    createdAtMs: now,
    updatedAtMs: now,
  };

  // Always save to local cache for instant resilience
  const localList = getLocalCustomTracks();
  localList.unshift(newTrack);
  saveLocalCustomTracks(localList);

  // Attempt to save to Firestore
  try {
    const docRef = doc(db, MUSIC_COLLECTION, trackId);
    await setDoc(docRef, {
      ...newTrack,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('[MusicService] Saved track locally, Firestore sync pending:', err);
  }

  return newTrack;
}

export async function deleteMusicTrack(trackId: string): Promise<void> {
  // Update local cache
  const localList = getLocalCustomTracks().filter((t) => t.id !== trackId);
  saveLocalCustomTracks(localList);

  try {
    const docRef = doc(db, MUSIC_COLLECTION, trackId);
    await deleteDoc(docRef);
  } catch (err) {
    console.warn('[MusicService] Failed deleting track from Firestore:', err);
  }
}

export async function incrementTrackPlayCount(trackId: string): Promise<void> {
  // Update local custom list if present
  const localList = getLocalCustomTracks();
  const target = localList.find((t) => t.id === trackId);
  if (target) {
    target.playCount = (target.playCount || 0) + 1;
    saveLocalCustomTracks(localList);
  }

  try {
    const docRef = doc(db, MUSIC_COLLECTION, trackId);
    await updateDoc(docRef, {
      playCount: increment(1),
    });
  } catch {
    // Non-critical, ignore
  }
}

export async function uploadTrackAudio(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ url: string; durationSeconds: number }> {
  // Upload audio to Cloudflare R2 via storage service
  const uploaded = await uploadMediaToCloudflareR2(file, 'audio', {
    onProgress,
  });

  // Calculate audio duration in browser
  const duration = await new Promise<number>((resolve) => {
    try {
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.src = uploaded.url;
      audio.onloadedmetadata = () => {
        resolve(Math.round(audio.duration) || 120);
      };
      audio.onerror = () => {
        resolve(120);
      };
      // Timeout fallback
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
  const uploaded = await uploadMediaToCloudflareR2(file, 'posts', {
    onProgress,
  });
  return uploaded.url;
}
