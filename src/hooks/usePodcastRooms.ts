import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../services/firebase';
import { requestPermission } from '../utils/permissions';
import type {
  PodcastParticipant,
  PodcastReaction,
  PodcastReactionEmoji,
  PodcastRoom,
  PodcastVisibility,
  UserProfile,
} from '../types/social';
import {
  canEndPodcastRoom,
  canInviteToStage,
  canMoveToListeners,
  canMutePodcastSpeaker,
  filterActivePublicPodcastRooms,
  filterActiveReactions,
  findMyActiveHostedRoom,
  isValidPodcastInviteCode,
  isValidPodcastReactionEmoji,
  normalizePodcastInviteCode,
  partitionPodcastParticipants,
  PODCAST_REACTION_COOLDOWN_MS,
  PODCAST_REACTION_TTL_MS,
  sanitizePodcastHandle,
  validatePodcastRoomInput,
} from '../utils/podcastLogic';

function tsToMs(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function mapPodcastRoomDoc(id: string, data: Record<string, unknown>): PodcastRoom {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Live Audio Room',
    topic: typeof data.topic === 'string' ? data.topic : '',
    visibility: data.visibility === 'private' ? 'private' : 'public',
    status: data.status === 'ended' ? 'ended' : 'live',
    hostUid: typeof data.hostUid === 'string' ? data.hostUid : '',
    hostName: typeof data.hostName === 'string' ? data.hostName : 'Host',
    hostHandle: typeof data.hostHandle === 'string' ? data.hostHandle : 'host',
    hostAvatar: typeof data.hostAvatar === 'string' ? data.hostAvatar : '',
    hostVerified: Boolean(data.hostVerified),
    inviteCode: typeof data.inviteCode === 'string' && data.inviteCode ? data.inviteCode : undefined,
    speakerCount: typeof data.speakerCount === 'number' ? Math.max(0, data.speakerCount) : 0,
    listenerCount: typeof data.listenerCount === 'number' ? Math.max(0, data.listenerCount) : 0,
    createdAtMs: tsToMs(data.createdAt),
    updatedAtMs: tsToMs(data.updatedAt),
    endedAtMs: typeof data.endedAtMs === 'number' ? data.endedAtMs : null,
  };
}

function mapPodcastParticipantDoc(
  uid: string,
  roomId: string,
  data: Record<string, unknown>
): PodcastParticipant {
  const role =
    data.role === 'host' || data.role === 'speaker' || data.role === 'listener'
      ? data.role
      : 'listener';
  return {
    roomId: typeof data.roomId === 'string' ? data.roomId : roomId,
    uid: typeof data.uid === 'string' ? data.uid : uid,
    displayName: typeof data.displayName === 'string' ? data.displayName : 'Member',
    handle: typeof data.handle === 'string' ? data.handle : '',
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
    isVerified: Boolean(data.isVerified),
    role,
    handRaised: Boolean(data.handRaised),
    isMuted: data.isMuted === undefined ? role === 'listener' : Boolean(data.isMuted),
    cfSessionId: typeof data.cfSessionId === 'string' ? data.cfSessionId : '',
    audioTrackName: typeof data.audioTrackName === 'string' ? data.audioTrackName : '',
    state: data.state === 'left' ? 'left' : 'joined',
    inviteCode: typeof data.inviteCode === 'string' && data.inviteCode ? data.inviteCode : undefined,
    joinedAtMs: tsToMs(data.joinedAt),
    updatedAtMs: tsToMs(data.updatedAt),
  };
}

function mapPodcastReactionDoc(
  id: string,
  roomId: string,
  data: Record<string, unknown>
): PodcastReaction | null {
  if (!isValidPodcastReactionEmoji(data.emoji)) return null;
  return {
    id,
    roomId: typeof data.roomId === 'string' ? data.roomId : roomId,
    senderUid: typeof data.senderUid === 'string' ? data.senderUid : '',
    senderName: typeof data.senderName === 'string' ? data.senderName : 'Member',
    emoji: data.emoji,
    createdAtMs: tsToMs(data.createdAt),
  };
}

function randomShortId(prefix: string): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${Date.now()}_${hex}`;
}

interface UsePodcastRoomsParams {
  profile: UserProfile;
  authUid: string | null;
  blockedUserIds: string[];
  isAccountRestricted: boolean;
}

export function usePodcastRooms({
  profile,
  authUid,
  blockedUserIds,
  isAccountRestricted,
}: UsePodcastRoomsParams) {
  const [rawPublicRooms, setRawPublicRooms] = useState<PodcastRoom[]>([]);
  const [rawHostedRooms, setRawHostedRooms] = useState<PodcastRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<PodcastRoom | null>(null);
  const [participants, setParticipants] = useState<PodcastParticipant[]>([]);
  const [rawReactions, setRawReactions] = useState<PodcastReaction[]>([]);
  const [reactionClockMs, setReactionClockMs] = useState<number>(() => Date.now());
  const [isMinimized, setIsMinimized] = useState(false);
  const [roomNotice, setRoomNotice] = useState<string | null>(null);

  const lastReactionSentAtRef = useRef(0);
  const activeRoomRef = useRef<PodcastRoom | null>(null);
  const participantsRef = useRef<PodcastParticipant[]>([]);

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  // 1a. Live subscription to public podcast rooms (single-field query: zero composite index required)
  useEffect(() => {
    if (!authUid) {
      setRawPublicRooms([]);
      return;
    }

    const q = query(
      collection(db, 'podcastRooms'),
      where('visibility', '==', 'public'),
      limit(30)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const next = snap.docs.map((d) =>
          mapPodcastRoomDoc(d.id, d.data() as Record<string, unknown>)
        );
        setRawPublicRooms(next);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'podcastRooms');
      }
    );

    return () => unsubscribe();
  }, [authUid]);

  // 1b. Live subscription to rooms hosted by the current user (recovers live public OR private rooms across reloads)
  useEffect(() => {
    if (!authUid) {
      setRawHostedRooms([]);
      return;
    }

    const q = query(
      collection(db, 'podcastRooms'),
      where('hostUid', '==', authUid),
      limit(10)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const next = snap.docs.map((d) =>
          mapPodcastRoomDoc(d.id, d.data() as Record<string, unknown>)
        );
        setRawHostedRooms(next);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'podcastRooms');
      }
    );

    return () => unsubscribe();
  }, [authUid]);

  // 2. Live subscriptions to the currently joined room, participants, and emoji reactions
  useEffect(() => {
    if (!authUid || !activeRoomId) {
      setActiveRoom(null);
      setParticipants([]);
      setRawReactions([]);
      return;
    }

    const roomPath = `podcastRooms/${activeRoomId}`;
    const unsubRoom = onSnapshot(
      doc(db, 'podcastRooms', activeRoomId),
      (snap) => {
        if (!snap.exists()) {
          setActiveRoomId(null);
          setActiveRoom(null);
          setIsMinimized(false);
          setRoomNotice('This live audio room has ended.');
          return;
        }
        const mapped = mapPodcastRoomDoc(
          snap.id,
          snap.data() as Record<string, unknown>
        );
        if (mapped.status === 'ended') {
          setActiveRoomId(null);
          setActiveRoom(null);
          setIsMinimized(false);
          setRoomNotice('The host ended the live audio room.');
          return;
        }
        setActiveRoom(mapped);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, roomPath);
      }
    );

    const participantsPath = `podcastRooms/${activeRoomId}/participants`;
    const unsubParticipants = onSnapshot(
      query(collection(db, 'podcastRooms', activeRoomId, 'participants'), limit(100)),
      (snap) => {
        const next = snap.docs.map((d) =>
          mapPodcastParticipantDoc(d.id, activeRoomId, d.data() as Record<string, unknown>)
        );
        setParticipants(next);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, participantsPath);
      }
    );

    const reactionsPath = `podcastRooms/${activeRoomId}/reactions`;
    const unsubReactions = onSnapshot(
      query(
        collection(db, 'podcastRooms', activeRoomId, 'reactions'),
        orderBy('createdAt', 'desc'),
        limit(24)
      ),
      (snap) => {
        const mapped: PodcastReaction[] = [];
        for (const d of snap.docs) {
          const item = mapPodcastReactionDoc(
            d.id,
            activeRoomId,
            d.data() as Record<string, unknown>
          );
          if (item) mapped.push(item);
        }
        setRawReactions(mapped);
        setReactionClockMs(Date.now());
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, reactionsPath);
      }
    );

    return () => {
      unsubRoom();
      unsubParticipants();
      unsubReactions();
    };
  }, [authUid, activeRoomId]);

  // Periodically expire floating reactions while any are visible
  useEffect(() => {
    if (rawReactions.length === 0) return;
    const timer = window.setInterval(() => {
      setReactionClockMs(Date.now());
    }, 800);
    return () => window.clearInterval(timer);
  }, [rawReactions.length]);

  const publicRooms = useMemo(
    () => filterActivePublicPodcastRooms(rawPublicRooms, blockedUserIds),
    [rawPublicRooms, blockedUserIds]
  );

  const myHostedLiveRoom = useMemo(
    () => findMyActiveHostedRoom(rawHostedRooms, authUid || ''),
    [rawHostedRooms, authUid]
  );

  const activeReactions = useMemo(
    () => filterActiveReactions(rawReactions, reactionClockMs, PODCAST_REACTION_TTL_MS),
    [rawReactions, reactionClockMs]
  );

  const partitioned = useMemo(
    () => partitionPodcastParticipants(participants, activeRoom?.hostUid || ''),
    [participants, activeRoom?.hostUid]
  );

  const myParticipant = useMemo(
    () => participants.find((p) => p.uid === profile.uid && p.state === 'joined') || null,
    [participants, profile.uid]
  );

  const ensureVerifiedAuth = useCallback(() => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Sign in to start or join a live audio room.');
    }
    if (!user.emailVerified) {
      throw new Error('Verify your email address to host or join live audio rooms.');
    }
    if (isAccountRestricted) {
      throw new Error('Live audio rooms are paused while your account is restricted.');
    }
    return user;
  }, [isAccountRestricted]);

  const leaveCurrentRoomSilently = useCallback(async () => {
    const currentRoom = activeRoomRef.current;
    const user = auth.currentUser;
    if (!currentRoom || !user) return;
    const selfDoc = participantsRef.current.find(
      (p) => p.uid === user.uid && p.state === 'joined'
    );
    if (!selfDoc) return;

    const partRef = doc(db, 'podcastRooms', currentRoom.id, 'participants', user.uid);
    const roomRef = doc(db, 'podcastRooms', currentRoom.id);

    try {
      await updateDoc(partRef, {
        state: 'left',
        handRaised: false,
        isMuted: true,
        audioTrackName: '',
        updatedAt: serverTimestamp(),
      });
      if (selfDoc.role === 'speaker') {
        await updateDoc(roomRef, {
          speakerCount: Math.max(0, currentRoom.speakerCount - 1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      } else if (selfDoc.role === 'listener') {
        await updateDoc(roomRef, {
          listenerCount: Math.max(0, currentRoom.listenerCount - 1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } catch {
      // Ignore leave errors if room already ended
    }
  }, []);

  const createRoom = useCallback(
    async (input: {
      title: string;
      topic?: string;
      visibility: PodcastVisibility;
      inviteCode?: string;
    }): Promise<PodcastRoom> => {
      const user = ensureVerifiedAuth();
      const validated = validatePodcastRoomInput({
        title: input.title,
        topic: input.topic,
        visibility: input.visibility,
        inviteCode: input.visibility === 'private' ? input.inviteCode ?? '' : undefined,
      });
      if (!validated.valid) {
        throw new Error(validated.error || 'Invalid room details.');
      }

      const inviteCode =
        validated.visibility === 'private' ? validated.inviteCode || '' : '';
      if (validated.visibility === 'private' && !inviteCode) {
        throw new Error('Enter or generate a private room key (4 to 16 letters or numbers).');
      }

      if (activeRoomRef.current) {
        if (activeRoomRef.current.hostUid === user.uid) {
          throw new Error('End your current live room before starting a new one.');
        }
        await leaveCurrentRoomSilently();
      }

      if (inviteCode) {
        let existingCodeSnap = null;
        try {
          existingCodeSnap = await getDoc(doc(db, 'podcastInviteCodes', inviteCode));
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `podcastInviteCodes/${inviteCode}`);
        }
        if (existingCodeSnap?.exists()) {
          const existingCodeData = existingCodeSnap.data() as Record<string, unknown>;
          if (existingCodeData.status === 'live') {
            throw new Error(
              'That private room key is already in use by an active room. Choose another key or generate a new one.'
            );
          }
        }
      }

      // Request RECORD_AUDIO before joining the stage as host (never silently pretend mic is live if denied)
      const micPermission = await requestPermission('microphone');
      const startMuted = micPermission !== 'granted';

      const roomId = randomShortId('pod');
      const nowMs = Date.now();
      const safeHandle = sanitizePodcastHandle(profile.handle);
      const safeName = (profile.displayName || 'Host').trim().slice(0, 60) || 'Host';

      const roomPayload: Record<string, unknown> = {
        id: roomId,
        title: validated.title,
        topic: validated.topic,
        visibility: validated.visibility,
        status: 'live',
        hostUid: user.uid,
        hostName: safeName,
        hostHandle: safeHandle,
        hostAvatar: profile.avatarUrl || '',
        hostVerified: Boolean(profile.isVerified),
        speakerCount: 1,
        listenerCount: 0,
        endedAtMs: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (inviteCode) {
        roomPayload.inviteCode = inviteCode;
      }

      const participantPayload: Record<string, unknown> = {
        roomId,
        uid: user.uid,
        displayName: safeName,
        handle: safeHandle,
        avatarUrl: profile.avatarUrl || '',
        isVerified: Boolean(profile.isVerified),
        role: 'host',
        handRaised: false,
        isMuted: startMuted,
        cfSessionId: '',
        audioTrackName: '',
        state: 'joined',
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (inviteCode) {
        participantPayload.inviteCode = inviteCode;
      }

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'podcastRooms', roomId), roomPayload);
        batch.set(doc(db, 'podcastRooms', roomId, 'participants', user.uid), participantPayload);
        if (inviteCode) {
          batch.set(doc(db, 'podcastInviteCodes', inviteCode), {
            code: inviteCode,
            roomId,
            hostUid: user.uid,
            status: 'live',
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `podcastRooms/${roomId}`);
      }

      const created: PodcastRoom = {
        id: roomId,
        title: validated.title,
        topic: validated.topic,
        visibility: validated.visibility,
        status: 'live',
        hostUid: user.uid,
        hostName: safeName,
        hostHandle: safeHandle,
        hostAvatar: profile.avatarUrl || '',
        hostVerified: Boolean(profile.isVerified),
        inviteCode: inviteCode || undefined,
        speakerCount: 1,
        listenerCount: 0,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        endedAtMs: null,
      };

      setRoomNotice(null);
      setActiveRoom(created);
      setActiveRoomId(roomId);
      setIsMinimized(false);
      return created;
    },
    [ensureVerifiedAuth, leaveCurrentRoomSilently, profile]
  );

  const joinRoomInternal = useCallback(
    async (roomId: string, inviteCode?: string) => {
      const user = ensureVerifiedAuth();

      if (activeRoomRef.current?.id === roomId) {
        setIsMinimized(false);
        return;
      }

      if (activeRoomRef.current) {
        if (activeRoomRef.current.hostUid === user.uid) {
          throw new Error('End your current live room before joining another room.');
        }
        await leaveCurrentRoomSilently();
      }

      const partRef = doc(db, 'podcastRooms', roomId, 'participants', user.uid);
      const roomRef = doc(db, 'podcastRooms', roomId);
      const safeHandle = sanitizePodcastHandle(profile.handle);
      const safeName = (profile.displayName || 'Member').trim().slice(0, 60) || 'Member';

      let existingSnap = null;
      try {
        existingSnap = await getDoc(partRef);
      } catch {
        // For private rooms before joining, reading the participant doc may be denied until created
        existingSnap = null;
      }

      if (existingSnap?.exists()) {
        const existingData = existingSnap.data() as Record<string, unknown>;
        const wasLeft = existingData.state === 'left';
        const existingRole =
          existingData.role === 'host' || existingData.role === 'speaker'
            ? existingData.role
            : 'listener';
        try {
          await updateDoc(partRef, {
            displayName: safeName,
            handle: safeHandle,
            avatarUrl: profile.avatarUrl || '',
            isVerified: Boolean(profile.isVerified),
            handRaised: false,
            isMuted: existingRole === 'listener',
            cfSessionId: '',
            audioTrackName: '',
            state: 'joined',
            ...(inviteCode ? { inviteCode } : {}),
            updatedAt: serverTimestamp(),
          });
          if (wasLeft) {
            await updateDoc(roomRef, {
              ...(existingRole === 'listener'
                ? { listenerCount: increment(1) }
                : { speakerCount: increment(1) }),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `podcastRooms/${roomId}/participants/${user.uid}`
          );
        }
      } else {
        const payload: Record<string, unknown> = {
          roomId,
          uid: user.uid,
          displayName: safeName,
          handle: safeHandle,
          avatarUrl: profile.avatarUrl || '',
          isVerified: Boolean(profile.isVerified),
          role: 'listener',
          handRaised: false,
          isMuted: true,
          cfSessionId: '',
          audioTrackName: '',
          state: 'joined',
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (inviteCode) {
          payload.inviteCode = inviteCode;
        }
        try {
          await setDoc(partRef, payload);
          await updateDoc(roomRef, {
            listenerCount: increment(1),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.CREATE,
            `podcastRooms/${roomId}/participants/${user.uid}`
          );
        }
      }

      setRoomNotice(null);
      setActiveRoomId(roomId);
      setIsMinimized(false);
    },
    [ensureVerifiedAuth, leaveCurrentRoomSilently, profile]
  );

  const joinPublicRoom = useCallback(
    async (room: PodcastRoom) => {
      await joinRoomInternal(room.id);
    },
    [joinRoomInternal]
  );

  const joinPublicRoomById = useCallback(
    async (roomId: string) => {
      ensureVerifiedAuth();
      const cleanId = roomId.trim();
      if (!cleanId) {
        throw new Error('Invalid live audio room link.');
      }
      let snap;
      try {
        snap = await getDoc(doc(db, 'podcastRooms', cleanId));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `podcastRooms/${cleanId}`);
      }
      if (!snap || !snap.exists()) {
        throw new Error('This live audio room is no longer active.');
      }
      const mapped = mapPodcastRoomDoc(snap.id, snap.data() as Record<string, unknown>);
      if (mapped.status !== 'live') {
        throw new Error('This live audio room has already ended.');
      }
      if (mapped.visibility !== 'public') {
        throw new Error('Enter the invite code to join this private room.');
      }
      await joinRoomInternal(mapped.id);
    },
    [ensureVerifiedAuth, joinRoomInternal]
  );

  const joinPrivateRoomByCode = useCallback(
    async (rawCode: string) => {
      ensureVerifiedAuth();
      if (!isValidPodcastInviteCode(rawCode)) {
        throw new Error('Enter a valid private room key (4 to 16 letters or numbers).');
      }
      const normalized = normalizePodcastInviteCode(rawCode);

      let codeSnap;
      try {
        codeSnap = await getDoc(doc(db, 'podcastInviteCodes', normalized));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `podcastInviteCodes/${normalized}`);
      }

      if (!codeSnap || !codeSnap.exists()) {
        throw new Error('No active private room matches that private room key.');
      }
      const data = codeSnap.data() as Record<string, unknown>;
      const roomId = typeof data.roomId === 'string' ? data.roomId : '';
      const status = typeof data.status === 'string' ? data.status : '';
      if (!roomId || status !== 'live') {
        throw new Error('That private audio room has already ended.');
      }

      await joinRoomInternal(roomId, normalized);
    },
    [ensureVerifiedAuth, joinRoomInternal]
  );

  const endRoomById = useCallback(async (room: PodcastRoom) => {
    const user = auth.currentUser;
    if (!user || !canEndPodcastRoom(user.uid, room)) return;

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'podcastRooms', room.id), {
        status: 'ended',
        endedAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
      if (room.visibility === 'private' && room.inviteCode) {
        batch.update(doc(db, 'podcastInviteCodes', room.inviteCode), {
          status: 'ended',
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `podcastRooms/${room.id}`);
    } finally {
      if (activeRoomRef.current?.id === room.id) {
        setActiveRoomId(null);
        setActiveRoom(null);
        setIsMinimized(false);
      }
    }
  }, []);

  const endRoom = useCallback(async () => {
    const room = activeRoomRef.current;
    if (!room) return;
    await endRoomById(room);
  }, [endRoomById]);

  const rejoinHostedRoom = useCallback(
    async (room: PodcastRoom) => {
      await joinRoomInternal(room.id, room.inviteCode);
    },
    [joinRoomInternal]
  );

  // Best-effort cleanup when a listener closes the app or navigates away
  useEffect(() => {
    if (!activeRoomId) return;
    const onPageHide = () => {
      const room = activeRoomRef.current;
      const user = auth.currentUser;
      if (!room || !user || room.hostUid === user.uid) return;
      void leaveCurrentRoomSilently();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [activeRoomId, leaveCurrentRoomSilently]);

  const leaveRoom = useCallback(async () => {
    const room = activeRoomRef.current;
    const user = auth.currentUser;
    if (!room || !user) {
      setActiveRoomId(null);
      setActiveRoom(null);
      setIsMinimized(false);
      return;
    }

    if (room.hostUid === user.uid) {
      await endRoom();
      return;
    }

    await leaveCurrentRoomSilently();
    setActiveRoomId(null);
    setActiveRoom(null);
    setIsMinimized(false);
  }, [endRoom, leaveCurrentRoomSilently]);

  const toggleHandRaised = useCallback(async () => {
    const room = activeRoomRef.current;
    const user = auth.currentUser;
    if (!room || !user) return;
    const self = participantsRef.current.find(
      (p) => p.uid === user.uid && p.state === 'joined'
    );
    if (!self || self.role !== 'listener') return;

    const partPath = `podcastRooms/${room.id}/participants/${user.uid}`;
    try {
      await updateDoc(doc(db, 'podcastRooms', room.id, 'participants', user.uid), {
        handRaised: !self.handRaised,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, partPath);
    }
  }, []);

  const inviteToStage = useCallback(async (target: PodcastParticipant) => {
    const room = activeRoomRef.current;
    const user = auth.currentUser;
    if (!room || !user || !canInviteToStage(user.uid, room, target)) return;

    const partPath = `podcastRooms/${room.id}/participants/${target.uid}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'podcastRooms', room.id, 'participants', target.uid), {
        role: 'speaker',
        handRaised: false,
        isMuted: false,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'podcastRooms', room.id), {
        speakerCount: room.speakerCount + 1,
        listenerCount: Math.max(0, room.listenerCount - 1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, partPath);
    }
  }, []);

  const declineHandRaise = useCallback(async (target: PodcastParticipant) => {
    const room = activeRoomRef.current;
    const user = auth.currentUser;
    if (!room || !user || room.hostUid !== user.uid || target.uid === user.uid) return;

    const partPath = `podcastRooms/${room.id}/participants/${target.uid}`;
    try {
      await updateDoc(doc(db, 'podcastRooms', room.id, 'participants', target.uid), {
        handRaised: false,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, partPath);
    }
  }, []);

  const moveToListeners = useCallback(async (target: PodcastParticipant) => {
    const room = activeRoomRef.current;
    const user = auth.currentUser;
    if (!room || !user || !canMoveToListeners(user.uid, room, target)) return;

    const partPath = `podcastRooms/${room.id}/participants/${target.uid}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'podcastRooms', room.id, 'participants', target.uid), {
        role: 'listener',
        handRaised: false,
        isMuted: true,
        audioTrackName: '',
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'podcastRooms', room.id), {
        speakerCount: Math.max(1, room.speakerCount - 1),
        listenerCount: room.listenerCount + 1,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, partPath);
    }
  }, []);

  const muteSpeaker = useCallback(async (target: PodcastParticipant) => {
    const room = activeRoomRef.current;
    const user = auth.currentUser;
    if (!room || !user || !canMutePodcastSpeaker(user.uid, room, target)) return;

    const partPath = `podcastRooms/${room.id}/participants/${target.uid}`;
    try {
      await updateDoc(doc(db, 'podcastRooms', room.id, 'participants', target.uid), {
        isMuted: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, partPath);
    }
  }, []);

  const updateRoomDetails = useCallback(
    async (input: { title: string; topic?: string }) => {
      const room = activeRoomRef.current;
      const user = auth.currentUser;
      if (!room || !user || !canEndPodcastRoom(user.uid, room)) return;

      const check = validatePodcastRoomInput({
        title: input.title,
        topic: input.topic ?? room.topic,
        visibility: room.visibility,
      });
      if (!check.valid) {
        throw new Error(check.error || 'Enter a valid room title.');
      }

      const roomPath = `podcastRooms/${room.id}`;
      try {
        await updateDoc(doc(db, 'podcastRooms', room.id), {
          title: check.title,
          topic: check.topic,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, roomPath);
      }
    },
    []
  );

  const toggleSelfMute = useCallback(async () => {
    const room = activeRoomRef.current;
    const user = auth.currentUser;
    if (!room || !user) return;
    const self = participantsRef.current.find(
      (p) => p.uid === user.uid && p.state === 'joined'
    );
    if (!self || (self.role !== 'host' && self.role !== 'speaker')) return;

    const partPath = `podcastRooms/${room.id}/participants/${user.uid}`;
    try {
      await updateDoc(doc(db, 'podcastRooms', room.id, 'participants', user.uid), {
        isMuted: !self.isMuted,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, partPath);
    }
  }, []);

  const publishSelfAudioMeta = useCallback(
    async (
      roomId: string,
      payload: { cfSessionId: string; audioTrackName: string; isMuted: boolean }
    ) => {
      const user = auth.currentUser;
      if (!user) return;
      const partPath = `podcastRooms/${roomId}/participants/${user.uid}`;
      try {
        await updateDoc(doc(db, 'podcastRooms', roomId, 'participants', user.uid), {
          cfSessionId: payload.cfSessionId.slice(0, 128),
          audioTrackName: payload.audioTrackName.slice(0, 64),
          isMuted: payload.isMuted,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if participant already left or room ended
      }
    },
    []
  );

  const sendReaction = useCallback(
    async (emoji: PodcastReactionEmoji) => {
      const room = activeRoomRef.current;
      const user = auth.currentUser;
      if (!room || !user || !isValidPodcastReactionEmoji(emoji)) return;

      const now = Date.now();
      if (now - lastReactionSentAtRef.current < PODCAST_REACTION_COOLDOWN_MS) {
        return;
      }
      lastReactionSentAtRef.current = now;

      const reactionId = randomShortId('rxn');
      const safeName = (profile.displayName || 'Member').trim().slice(0, 60) || 'Member';
      const reactionPath = `podcastRooms/${room.id}/reactions/${reactionId}`;
      try {
        await setDoc(doc(db, 'podcastRooms', room.id, 'reactions', reactionId), {
          id: reactionId,
          roomId: room.id,
          senderUid: user.uid,
          senderName: safeName,
          emoji,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, reactionPath);
      }
    },
    [profile.displayName]
  );

  return {
    publicRooms,
    myHostedLiveRoom,
    activeRoom,
    participants,
    partitioned,
    myParticipant,
    activeReactions,
    isMinimized,
    setIsMinimized,
    roomNotice,
    dismissRoomNotice: () => setRoomNotice(null),
    createRoom,
    joinPublicRoom,
    joinPublicRoomById,
    joinPrivateRoomByCode,
    rejoinHostedRoom,
    leaveRoom,
    endRoom,
    endRoomById,
    toggleHandRaised,
    inviteToStage,
    declineHandRaise,
    moveToListeners,
    muteSpeaker,
    updateRoomDetails,
    toggleSelfMute,
    publishSelfAudioMeta,
    sendReaction,
  };
}
