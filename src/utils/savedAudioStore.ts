import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  getDefaultReportSeverity,
  type ReportCategory,
} from '../../admin/adminLogic';
import { auth, db, handleFirestoreError, OperationType } from '../services/firebase';

export interface SavedAudioEntry {
  trackId: string;
  title: string;
  artist: string;
  coverUrl?: string;
  explicit?: boolean;
  savedAtMs: number;
}

export const SAVED_AUDIO_STORAGE_KEY = 'looma_saved_audio_v1';
const LEGACY_SAVED_AUDIO_IDS_KEY = 'looma_saved_audio_ids_v1';
const SAVED_AUDIO_CHANGED_EVENT = 'looma:saved-audio-changed';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function sanitizeTrackId(raw: string): string {
  return (raw || '').trim().slice(0, 128);
}

function isValidTrackDocId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

export function readSavedAudioEntries(): SavedAudioEntry[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_AUDIO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is SavedAudioEntry =>
            Boolean(item && typeof item.trackId === 'string' && item.trackId.trim())
        );
      }
    }
    const legacyRaw = window.localStorage.getItem(LEGACY_SAVED_AUDIO_IDS_KEY);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw);
      if (Array.isArray(legacyParsed)) {
        const migrated: SavedAudioEntry[] = legacyParsed
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((trackId) => ({
            trackId,
            title: trackId,
            artist: '',
            savedAtMs: Date.now(),
          }));
        window.localStorage.setItem(SAVED_AUDIO_STORAGE_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
    return [];
  } catch {
    return [];
  }
}

function writeSavedAudioEntries(entries: SavedAudioEntry[]): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(SAVED_AUDIO_STORAGE_KEY, JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(SAVED_AUDIO_CHANGED_EVENT));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function isAudioSaved(trackId: string): boolean {
  const cleanId = sanitizeTrackId(trackId);
  if (!cleanId) return false;
  return readSavedAudioEntries().some((item) => item.trackId === cleanId);
}

export function toggleSavedAudio(entry: Omit<SavedAudioEntry, 'savedAtMs'>): boolean {
  const cleanId = sanitizeTrackId(entry.trackId);
  if (!cleanId) return false;
  const current = readSavedAudioEntries();
  const exists = current.some((item) => item.trackId === cleanId);
  const safeTitle = (entry.title || 'Untitled audio').trim().slice(0, 160) || 'Untitled audio';
  const safeArtist = (entry.artist || '').trim().slice(0, 160);
  const safeCoverUrl = (entry.coverUrl || '').trim().slice(0, 1000);
  const safeExplicit = Boolean(entry.explicit);

  if (exists) {
    writeSavedAudioEntries(current.filter((item) => item.trackId !== cleanId));
    const user = auth.currentUser;
    if (user && isValidTrackDocId(cleanId)) {
      void deleteDoc(doc(db, 'users', user.uid, 'savedAudio', cleanId)).catch((err) => {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/savedAudio/${cleanId}`);
      });
    }
    return false;
  }

  const nextEntry: SavedAudioEntry = {
    trackId: cleanId,
    title: safeTitle,
    artist: safeArtist,
    coverUrl: safeCoverUrl,
    explicit: safeExplicit,
    savedAtMs: Date.now(),
  };
  writeSavedAudioEntries([nextEntry, ...current]);

  const user = auth.currentUser;
  if (user && isValidTrackDocId(cleanId)) {
    void setDoc(doc(db, 'users', user.uid, 'savedAudio', cleanId), {
      uid: user.uid,
      trackId: cleanId,
      title: safeTitle,
      artist: safeArtist,
      coverUrl: safeCoverUrl,
      explicit: safeExplicit,
      createdAt: serverTimestamp(),
    }).catch((err) => {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/savedAudio/${cleanId}`);
    });
  }
  return true;
}

export function removeSavedAudio(trackId: string): void {
  const cleanId = sanitizeTrackId(trackId);
  if (!cleanId) return;
  const current = readSavedAudioEntries();
  const next = current.filter((item) => item.trackId !== cleanId);
  if (next.length !== current.length) {
    writeSavedAudioEntries(next);
  }
  const user = auth.currentUser;
  if (user && isValidTrackDocId(cleanId)) {
    void deleteDoc(doc(db, 'users', user.uid, 'savedAudio', cleanId)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/savedAudio/${cleanId}`);
    });
  }
}

export function useSavedAudio() {
  const [entries, setEntries] = useState<SavedAudioEntry[]>(() => readSavedAudioEntries());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncLocal = () => setEntries(readSavedAudioEntries());
    window.addEventListener(SAVED_AUDIO_CHANGED_EVENT, syncLocal);
    window.addEventListener('storage', syncLocal);

    let unsubscribeSnap: (() => void) | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (unsubscribeSnap) {
        unsubscribeSnap();
        unsubscribeSnap = null;
      }
      if (!user) return;
      const savedRef = collection(db, 'users', user.uid, 'savedAudio');
      const q = query(savedRef, where('uid', '==', user.uid), limit(200));
      unsubscribeSnap = onSnapshot(
        q,
        (snap) => {
          const remote: SavedAudioEntry[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            const ts = data.createdAt as { toMillis?: () => number } | undefined;
            return {
              trackId: typeof data.trackId === 'string' && data.trackId ? data.trackId : d.id,
              title: typeof data.title === 'string' ? data.title : 'Untitled audio',
              artist: typeof data.artist === 'string' ? data.artist : '',
              coverUrl: typeof data.coverUrl === 'string' ? data.coverUrl : '',
              explicit: Boolean(data.explicit),
              savedAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now(),
            };
          });
          remote.sort((a, b) => b.savedAtMs - a.savedAtMs);
          writeSavedAudioEntries(remote);
          setEntries(remote);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/savedAudio`);
        }
      );
    });

    return () => {
      window.removeEventListener(SAVED_AUDIO_CHANGED_EVENT, syncLocal);
      window.removeEventListener('storage', syncLocal);
      unsubscribeSnap?.();
      unsubscribeAuth();
    };
  }, []);

  return {
    entries,
    isSaved: (trackId: string) => entries.some((item) => item.trackId === sanitizeTrackId(trackId)),
    toggleSave: toggleSavedAudio,
    removeSave: removeSavedAudio,
  };
}

export async function submitAudioReport(input: {
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  targetAuthorUid?: string;
  category: ReportCategory;
  reason: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in to report this audio.');
  }
  const cleanTrackId = sanitizeTrackId(input.trackId);
  if (!isValidTrackDocId(cleanTrackId)) {
    throw new Error('Invalid audio ID.');
  }
  const cleanReason = (input.reason || '').trim().slice(0, 500);
  if (!cleanReason) {
    throw new Error('Please choose a reason for reporting this audio.');
  }

  const reportId = `rep_audio_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const reporterName =
    (user.displayName || user.email?.split('@')[0] || 'Looma Member').trim().slice(0, 60) ||
    'Looma Member';
  const summary = (
    input.trackArtist ? `${input.trackArtist} - ${input.trackTitle}` : input.trackTitle
  )
    .trim()
    .slice(0, 240);
  const safeAuthorUid =
    input.targetAuthorUid && isValidTrackDocId(input.targetAuthorUid)
      ? input.targetAuthorUid
      : '';

  try {
    await setDoc(doc(db, 'reports', reportId), {
      id: reportId,
      targetType: 'audio',
      targetId: cleanTrackId,
      targetAuthorUid: safeAuthorUid,
      targetSummary: summary,
      reporterUid: user.uid,
      reporterName,
      category: input.category,
      severity: getDefaultReportSeverity(input.category),
      reason: cleanReason,
      status: 'open',
      resolutionAction: '',
      reviewedBy: '',
      reviewedAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
    throw err;
  }
}
