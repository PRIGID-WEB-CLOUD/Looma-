import type {
  PodcastParticipant,
  PodcastReaction,
  PodcastReactionEmoji,
  PodcastRole,
  PodcastRoom,
  PodcastVisibility,
} from '../types/social';

export const PODCAST_TITLE_MIN_LENGTH = 2;
export const PODCAST_TITLE_MAX_LENGTH = 90;
export const PODCAST_TOPIC_MAX_LENGTH = 48;
export const PODCAST_INVITE_CODE_MIN_LENGTH = 4;
export const PODCAST_INVITE_CODE_MAX_LENGTH = 16;
export const PODCAST_INVITE_CODE_LENGTH = 8;
export const PODCAST_INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PODCAST_REACTION_TTL_MS = 4_500;
export const PODCAST_REACTION_COOLDOWN_MS = 350;

export const PODCAST_REACTION_EMOJIS: readonly PodcastReactionEmoji[] = [
  '❤️',
  '🔥',
  '👏',
  '😂',
  '🙌',
] as const;

export const PODCAST_TOPIC_SUGGESTIONS: readonly string[] = [
  'Community',
  'Music & Culture',
  'Tech & Builders',
  'Creators',
  'Business',
  'Q&A',
] as const;

export function isValidPodcastReactionEmoji(value: unknown): value is PodcastReactionEmoji {
  return (
    typeof value === 'string' &&
    (PODCAST_REACTION_EMOJIS as readonly string[]).includes(value)
  );
}

export function normalizePodcastInviteCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, PODCAST_INVITE_CODE_MAX_LENGTH);
}

export function isValidPodcastInviteCode(code: string): boolean {
  const stripped = code.trim().toUpperCase().replace(/[\s-]+/g, '');
  return (
    stripped.length >= PODCAST_INVITE_CODE_MIN_LENGTH &&
    stripped.length <= PODCAST_INVITE_CODE_MAX_LENGTH &&
    /^[A-Z0-9]{4,16}$/.test(stripped)
  );
}

export function formatPodcastInviteCode(code: string): string {
  const clean = normalizePodcastInviteCode(code);
  if (clean.length === PODCAST_INVITE_CODE_LENGTH) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

export function generatePodcastInviteCode(randomBytesFn?: (size: number) => Uint8Array): string {
  const bytes = new Uint8Array(PODCAST_INVITE_CODE_LENGTH);
  if (randomBytesFn) {
    bytes.set(randomBytesFn(PODCAST_INVITE_CODE_LENGTH).slice(0, PODCAST_INVITE_CODE_LENGTH));
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const alphabetLen = PODCAST_INVITE_ALPHABET.length;
  let out = '';
  for (let i = 0; i < PODCAST_INVITE_CODE_LENGTH; i += 1) {
    out += PODCAST_INVITE_ALPHABET[bytes[i] % alphabetLen];
  }
  return out;
}

export function validatePodcastRoomInput(input: {
  title: string;
  topic?: string;
  visibility: PodcastVisibility;
  inviteCode?: string;
}): {
  valid: boolean;
  title: string;
  topic: string;
  visibility: PodcastVisibility;
  inviteCode?: string;
  error?: string;
} {
  const title = input.title.trim().replace(/\s+/g, ' ');
  const topic = (input.topic || '').trim().replace(/\s+/g, ' ').slice(0, PODCAST_TOPIC_MAX_LENGTH);
  const visibility: PodcastVisibility = input.visibility === 'private' ? 'private' : 'public';

  if (title.length < PODCAST_TITLE_MIN_LENGTH) {
    return {
      valid: false,
      title,
      topic,
      visibility,
      error: `Enter a room title (at least ${PODCAST_TITLE_MIN_LENGTH} characters).`,
    };
  }
  if (title.length > PODCAST_TITLE_MAX_LENGTH) {
    return {
      valid: false,
      title: title.slice(0, PODCAST_TITLE_MAX_LENGTH),
      topic,
      visibility,
      error: `Room title must be ${PODCAST_TITLE_MAX_LENGTH} characters or fewer.`,
    };
  }

  if (visibility === 'private' && input.inviteCode !== undefined) {
    if (!isValidPodcastInviteCode(input.inviteCode)) {
      return {
        valid: false,
        title,
        topic,
        visibility,
        error: `Private room key must be ${PODCAST_INVITE_CODE_MIN_LENGTH} to ${PODCAST_INVITE_CODE_MAX_LENGTH} letters or numbers.`,
      };
    }
    return {
      valid: true,
      title,
      topic,
      visibility,
      inviteCode: normalizePodcastInviteCode(input.inviteCode),
    };
  }

  return { valid: true, title, topic, visibility };
}

export interface PartitionedPodcastParticipants {
  stage: PodcastParticipant[];
  raisedHands: PodcastParticipant[];
  listeners: PodcastParticipant[];
  activeCount: number;
  speakerCount: number;
  listenerCount: number;
}

export function partitionPodcastParticipants(
  participants: PodcastParticipant[],
  hostUid: string
): PartitionedPodcastParticipants {
  const joined = participants.filter((p) => p.state === 'joined');

  const stage = joined
    .filter((p) => p.role === 'host' || p.role === 'speaker')
    .sort((a, b) => {
      if (a.uid === hostUid && b.uid !== hostUid) return -1;
      if (b.uid === hostUid && a.uid !== hostUid) return 1;
      if (a.role === 'host' && b.role !== 'host') return -1;
      if (b.role === 'host' && a.role !== 'host') return 1;
      return a.joinedAtMs - b.joinedAtMs;
    });

  const allListeners = joined.filter((p) => p.role === 'listener');
  const raisedHands = allListeners
    .filter((p) => p.handRaised)
    .sort((a, b) => a.updatedAtMs - b.updatedAtMs);
  const listeners = allListeners
    .filter((p) => !p.handRaised)
    .sort((a, b) => a.joinedAtMs - b.joinedAtMs);

  return {
    stage,
    raisedHands,
    listeners,
    activeCount: joined.length,
    speakerCount: stage.length,
    listenerCount: allListeners.length,
  };
}

export interface PendingPodcastAudioTrack {
  uid: string;
  sessionId: string;
  trackName: string;
  key: string;
}

export function buildPodcastTrackKey(
  uid: string,
  cfSessionId: string,
  audioTrackName: string
): string {
  return `${uid}::${cfSessionId}::${audioTrackName}`;
}

export function collectPendingPodcastSpeakerTracks(
  participants: PodcastParticipant[],
  selfUid: string,
  alreadySubscribedKeys: Set<string>
): PendingPodcastAudioTrack[] {
  const pending: PendingPodcastAudioTrack[] = [];

  for (const participant of participants) {
    if (!participant.uid || participant.uid === selfUid) continue;
    if (participant.state !== 'joined') continue;
    if (participant.role !== 'host' && participant.role !== 'speaker') continue;
    if (!participant.cfSessionId?.trim() || !participant.audioTrackName?.trim()) continue;

    const key = buildPodcastTrackKey(
      participant.uid,
      participant.cfSessionId.trim(),
      participant.audioTrackName.trim()
    );
    if (!alreadySubscribedKeys.has(key)) {
      pending.push({
        uid: participant.uid,
        sessionId: participant.cfSessionId.trim(),
        trackName: participant.audioTrackName.trim(),
        key,
      });
    }
  }

  return pending;
}

export function filterActivePublicPodcastRooms(
  rooms: PodcastRoom[],
  blockedUserIds: string[] = []
): PodcastRoom[] {
  const blockedSet = new Set(blockedUserIds);
  return rooms
    .filter(
      (room) =>
        room.status === 'live' &&
        room.visibility === 'public' &&
        !blockedSet.has(room.hostUid)
    )
    .sort((a, b) => {
      const aTotal = a.speakerCount + a.listenerCount;
      const bTotal = b.speakerCount + b.listenerCount;
      if (bTotal !== aTotal) return bTotal - aTotal;
      return b.createdAtMs - a.createdAtMs;
    });
}

export function filterActiveReactions(
  reactions: PodcastReaction[],
  nowMs: number,
  ttlMs: number = PODCAST_REACTION_TTL_MS
): PodcastReaction[] {
  return reactions
    .filter(
      (r) =>
        isValidPodcastReactionEmoji(r.emoji) &&
        nowMs - r.createdAtMs <= ttlMs &&
        r.createdAtMs <= nowMs + 60_000
    )
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
    .slice(-18);
}

export function canInviteToStage(actorUid: string, room: PodcastRoom, target: PodcastParticipant): boolean {
  return (
    room.status === 'live' &&
    room.hostUid === actorUid &&
    target.uid !== room.hostUid &&
    target.state === 'joined' &&
    target.role === 'listener'
  );
}

export function canMoveToListeners(actorUid: string, room: PodcastRoom, target: PodcastParticipant): boolean {
  if (room.status !== 'live' || target.state !== 'joined' || target.role !== 'speaker') {
    return false;
  }
  return room.hostUid === actorUid || target.uid === actorUid;
}

export function canEndPodcastRoom(actorUid: string, room: PodcastRoom): boolean {
  return room.status === 'live' && room.hostUid === actorUid;
}

export function isStageRole(role: PodcastRole | undefined | null): boolean {
  return role === 'host' || role === 'speaker';
}

export function canMutePodcastSpeaker(
  actorUid: string,
  room: PodcastRoom,
  target: PodcastParticipant
): boolean {
  return (
    room.status === 'live' &&
    room.hostUid === actorUid &&
    target.uid !== room.hostUid &&
    target.state === 'joined' &&
    target.role === 'speaker' &&
    !target.isMuted
  );
}

export function sanitizePodcastHandle(raw?: string | null): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_.-]/g, '')
    .slice(0, 32);
  if (cleaned.length >= 2) return cleaned;
  return 'member';
}

export function parsePodcastInviteCodeFromSearch(search: string): string | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    const raw = params.get('podcastKey') || params.get('podcastCode') || params.get('podcast') || '';
    const normalized = normalizePodcastInviteCode(raw);
    return isValidPodcastInviteCode(raw) ? normalized : null;
  } catch {
    return null;
  }
}

export function buildPodcastInviteUrl(origin: string, inviteCode: string): string {
  const normalized = normalizePodcastInviteCode(inviteCode);
  const formatted = formatPodcastInviteCode(normalized);
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?podcastCode=${encodeURIComponent(formatted)}`;
}

export function buildPublicPodcastRoomUrl(origin: string, roomId: string): string {
  const cleanRoomId = roomId.trim();
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?podcastRoom=${encodeURIComponent(cleanRoomId)}`;
}

export function parsePodcastRoomIdFromSearch(search: string): string | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
    const raw = (params.get('podcastRoom') || '').trim();
    if (!raw || raw.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(raw)) {
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export const PODCAST_SPEAKING_RMS_THRESHOLD = 0.035;

export function computeRmsAudioLevel(timeDomainBytes: ArrayLike<number>): number {
  const len = timeDomainBytes.length;
  if (!len) return 0;
  let sumSquares = 0;
  for (let i = 0; i < len; i += 1) {
    const centered = (timeDomainBytes[i] - 128) / 128;
    sumSquares += centered * centered;
  }
  return Math.min(1, Math.sqrt(sumSquares / len));
}

export function isSpeakingAudioLevel(
  rmsLevel: number,
  threshold: number = PODCAST_SPEAKING_RMS_THRESHOLD
): boolean {
  return Number.isFinite(rmsLevel) && rmsLevel >= threshold;
}

export function findMyActiveHostedRoom(
  rooms: PodcastRoom[],
  hostUid: string
): PodcastRoom | null {
  if (!hostUid) return null;
  const active = rooms
    .filter((room) => room.status === 'live' && room.hostUid === hostUid)
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
  return active[0] || null;
}

export function collectStaleSubscribedTrackKeys(
  participants: PodcastParticipant[],
  selfUid: string,
  subscribedKeys: Set<string>
): string[] {
  const currentActiveKeys = new Set<string>();
  for (const participant of participants) {
    if (!participant.uid || participant.uid === selfUid) continue;
    if (participant.state !== 'joined') continue;
    if (!isStageRole(participant.role)) continue;
    if (!participant.cfSessionId?.trim() || !participant.audioTrackName?.trim()) continue;
    currentActiveKeys.add(
      buildPodcastTrackKey(
        participant.uid,
        participant.cfSessionId.trim(),
        participant.audioTrackName.trim()
      )
    );
  }

  const stale: string[] = [];
  for (const key of subscribedKeys) {
    if (!currentActiveKeys.has(key)) {
      stale.push(key);
    }
  }
  return stale;
}

export type LiveRoomCardAction = 'Hosting' | 'Open' | 'Join';

export function resolveLiveRoomCardAction(
  room: Pick<PodcastRoom, 'id' | 'hostUid'>,
  viewerUid: string,
  activeRoomId?: string | null
): LiveRoomCardAction {
  if (viewerUid && room.hostUid === viewerUid) {
    return 'Hosting';
  }
  if (activeRoomId && activeRoomId === room.id) {
    return 'Open';
  }
  return 'Join';
}

export function formatLiveListeningCount(
  room: Pick<PodcastRoom, 'speakerCount' | 'listenerCount'>
): string {
  const count = Math.max(1, (room.speakerCount || 0) + (room.listenerCount || 0));
  return `${count} listening`;
}

export function mergeFeedLivePodcastRooms(
  publicRooms: PodcastRoom[],
  myHostedLiveRoom?: PodcastRoom | null
): PodcastRoom[] {
  const seen = new Set<string>();
  const merged: PodcastRoom[] = [];
  if (myHostedLiveRoom && myHostedLiveRoom.status === 'live') {
    seen.add(myHostedLiveRoom.id);
    merged.push(myHostedLiveRoom);
  }
  for (const room of publicRooms) {
    if (room.status !== 'live' || seen.has(room.id)) continue;
    seen.add(room.id);
    merged.push(room);
  }
  return merged;
}


