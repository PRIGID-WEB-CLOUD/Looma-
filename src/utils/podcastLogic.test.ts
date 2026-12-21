import test from 'node:test';
import assert from 'node:assert/strict';
import type { PodcastParticipant, PodcastReaction, PodcastRoom } from '../types/social';
import {
  buildPodcastInviteUrl,
  buildPodcastTrackKey,
  buildPublicPodcastRoomUrl,
  canEndPodcastRoom,
  canInviteToStage,
  canMoveToListeners,
  canMutePodcastSpeaker,
  collectPendingPodcastSpeakerTracks,
  collectStaleSubscribedTrackKeys,
  computeRmsAudioLevel,
  filterActivePublicPodcastRooms,
  filterActiveReactions,
  findMyActiveHostedRoom,
  formatLiveListeningCount,
  formatPodcastInviteCode,
  generatePodcastInviteCode,
  isSpeakingAudioLevel,
  isValidPodcastInviteCode,
  isValidPodcastReactionEmoji,
  mergeFeedLivePodcastRooms,
  normalizePodcastInviteCode,
  parsePodcastInviteCodeFromSearch,
  parsePodcastRoomIdFromSearch,
  partitionPodcastParticipants,
  PODCAST_INVITE_CODE_LENGTH,
  PODCAST_REACTION_EMOJIS,
  PODCAST_TITLE_MAX_LENGTH,
  resolveLiveRoomCardAction,
  sanitizePodcastHandle,
  validatePodcastRoomInput,
} from './podcastLogic';

const makeRoom = (overrides: Partial<PodcastRoom> = {}): PodcastRoom => ({
  id: 'pod_1',
  title: 'Evening Builder Chat',
  topic: 'Tech & Builders',
  visibility: 'public',
  status: 'live',
  hostUid: 'host-1',
  hostName: 'Alex Host',
  hostHandle: 'alex',
  hostAvatar: '',
  speakerCount: 1,
  listenerCount: 3,
  createdAtMs: 1_000,
  updatedAtMs: 1_000,
  ...overrides,
});

const makeParticipant = (overrides: Partial<PodcastParticipant> = {}): PodcastParticipant => ({
  roomId: 'pod_1',
  uid: 'user-1',
  displayName: 'User One',
  handle: 'user1',
  avatarUrl: '',
  role: 'listener',
  handRaised: false,
  isMuted: true,
  cfSessionId: '',
  audioTrackName: '',
  state: 'joined',
  joinedAtMs: 1_000,
  updatedAtMs: 1_000,
  ...overrides,
});

test('generatePodcastInviteCode produces 8-character unambiguous codes and validates 4-16 char custom private room keys', () => {
  const deterministic = generatePodcastInviteCode((n) => new Uint8Array(Array.from({ length: n }, (_, i) => i)));
  assert.equal(deterministic.length, PODCAST_INVITE_CODE_LENGTH);
  assert.equal(isValidPodcastInviteCode(deterministic), true);
  assert.equal(formatPodcastInviteCode(deterministic), `${deterministic.slice(0, 4)}-${deterministic.slice(4)}`);
  assert.equal(normalizePodcastInviteCode('  ab cd-2345  '), 'ABCD2345');
  assert.equal(isValidPodcastInviteCode('ABCD-2345'), true);
  assert.equal(isValidPodcastInviteCode('LOOMA2026'), true);
  assert.equal(formatPodcastInviteCode('LOOMA2026'), 'LOOMA2026');
  assert.equal(isValidPodcastInviteCode('VIP1'), true);
  assert.equal(isValidPodcastInviteCode('ABC'), false);
  assert.equal(isValidPodcastInviteCode('A'.repeat(17)), false);
  assert.equal(isValidPodcastInviteCode('AB$%1234'), false);
});

test('validatePodcastRoomInput rejects empty/short titles, validates private room keys, and sanitizes valid rooms', () => {
  const empty = validatePodcastRoomInput({ title: '   ', visibility: 'public' });
  assert.equal(empty.valid, false);

  const tooLong = validatePodcastRoomInput({
    title: 'A'.repeat(PODCAST_TITLE_MAX_LENGTH + 5),
    visibility: 'private',
  });
  assert.equal(tooLong.valid, false);

  const badKey = validatePodcastRoomInput({
    title: 'VIP Room',
    visibility: 'private',
    inviteCode: 'AB',
  });
  assert.equal(badKey.valid, false);

  const okCustomKey = validatePodcastRoomInput({
    title: '  Late   Night   Audio  ',
    topic: '  Music & Culture  ',
    visibility: 'private',
    inviteCode: '  looma-2026  ',
  });
  assert.equal(okCustomKey.valid, true);
  assert.equal(okCustomKey.title, 'Late Night Audio');
  assert.equal(okCustomKey.topic, 'Music & Culture');
  assert.equal(okCustomKey.visibility, 'private');
  assert.equal(okCustomKey.inviteCode, 'LOOMA2026');
});

test('partitionPodcastParticipants orders host first, speakers next, raised hands before quiet listeners', () => {
  const participants: PodcastParticipant[] = [
    makeParticipant({ uid: 'l-quiet', role: 'listener', handRaised: false, joinedAtMs: 10 }),
    makeParticipant({ uid: 'l-hand-2', role: 'listener', handRaised: true, updatedAtMs: 50 }),
    makeParticipant({ uid: 'guest-1', role: 'speaker', joinedAtMs: 20 }),
    makeParticipant({ uid: 'host-1', role: 'host', joinedAtMs: 5 }),
    makeParticipant({ uid: 'l-hand-1', role: 'listener', handRaised: true, updatedAtMs: 30 }),
    makeParticipant({ uid: 'left-user', role: 'speaker', state: 'left', joinedAtMs: 1 }),
  ];

  const result = partitionPodcastParticipants(participants, 'host-1');
  assert.deepEqual(
    result.stage.map((p) => p.uid),
    ['host-1', 'guest-1']
  );
  assert.deepEqual(
    result.raisedHands.map((p) => p.uid),
    ['l-hand-1', 'l-hand-2']
  );
  assert.deepEqual(
    result.listeners.map((p) => p.uid),
    ['l-quiet']
  );
  assert.equal(result.activeCount, 5);
  assert.equal(result.speakerCount, 2);
  assert.equal(result.listenerCount, 3);
});

test('collectPendingPodcastSpeakerTracks subscribes only to active remote speakers with published audio tracks', () => {
  const participants: PodcastParticipant[] = [
    makeParticipant({
      uid: 'self-uid',
      role: 'host',
      cfSessionId: 'sess-self-1234',
      audioTrackName: 'podcast-audio-self',
    }),
    makeParticipant({
      uid: 'guest-live',
      role: 'speaker',
      cfSessionId: 'sess-guest-1234',
      audioTrackName: 'podcast-audio-guest',
    }),
    makeParticipant({
      uid: 'listener-1',
      role: 'listener',
      cfSessionId: 'sess-listener-1234',
      audioTrackName: 'podcast-audio-ignored',
    }),
    makeParticipant({
      uid: 'guest-left',
      role: 'speaker',
      state: 'left',
      cfSessionId: 'sess-left-1234',
      audioTrackName: 'podcast-audio-left',
    }),
  ];

  const subscribed = new Set<string>();
  const firstPass = collectPendingPodcastSpeakerTracks(participants, 'self-uid', subscribed);
  assert.equal(firstPass.length, 1);
  assert.equal(firstPass[0].uid, 'guest-live');
  assert.equal(firstPass[0].trackName, 'podcast-audio-guest');

  subscribed.add(firstPass[0].key);
  const secondPass = collectPendingPodcastSpeakerTracks(participants, 'self-uid', subscribed);
  assert.equal(secondPass.length, 0);
});

test('filterActivePublicPodcastRooms excludes private, ended, and blocked-host rooms', () => {
  const rooms: PodcastRoom[] = [
    makeRoom({ id: 'pub-small', speakerCount: 1, listenerCount: 1, createdAtMs: 500 }),
    makeRoom({ id: 'priv-1', visibility: 'private', speakerCount: 2, listenerCount: 10 }),
    makeRoom({ id: 'ended-1', status: 'ended', speakerCount: 5, listenerCount: 20 }),
    makeRoom({ id: 'blocked-1', hostUid: 'blocked-host', speakerCount: 3, listenerCount: 5 }),
    makeRoom({ id: 'pub-big', speakerCount: 2, listenerCount: 8, createdAtMs: 200 }),
  ];

  const visible = filterActivePublicPodcastRooms(rooms, ['blocked-host']);
  assert.deepEqual(
    visible.map((r) => r.id),
    ['pub-big', 'pub-small']
  );
});

test('reaction validation and TTL filtering enforce allowlist and active window', () => {
  assert.deepEqual([...PODCAST_REACTION_EMOJIS], ['❤️', '🔥', '👏', '😂', '🙌']);
  assert.equal(isValidPodcastReactionEmoji('🔥'), true);
  assert.equal(isValidPodcastReactionEmoji('🎙️'), false);
  assert.equal(isValidPodcastReactionEmoji('💩'), false);

  const now = 10_000;
  const list: PodcastReaction[] = [
    { id: 'r1', roomId: 'pod_1', senderUid: 'u1', senderName: 'A', emoji: '❤️', createdAtMs: 4_000 },
    { id: 'r2', roomId: 'pod_1', senderUid: 'u2', senderName: 'B', emoji: '🔥', createdAtMs: 8_500 },
    { id: 'r3', roomId: 'pod_1', senderUid: 'u3', senderName: 'C', emoji: '👏', createdAtMs: 9_800 },
  ];
  const active = filterActiveReactions(list, now, 4_500);
  assert.deepEqual(
    active.map((r) => r.id),
    ['r2', 'r3']
  );
});

test('stage and room permission helpers enforce host and self rules', () => {
  const room = makeRoom({ hostUid: 'host-1' });
  const listener = makeParticipant({ uid: 'u-listener', role: 'listener', handRaised: true });
  const speaker = makeParticipant({ uid: 'u-speaker', role: 'speaker', isMuted: false });

  assert.equal(canInviteToStage('host-1', room, listener), true);
  assert.equal(canInviteToStage('u-speaker', room, listener), false);
  assert.equal(canMoveToListeners('host-1', room, speaker), true);
  assert.equal(canMoveToListeners('u-speaker', room, speaker), true);
  assert.equal(canMoveToListeners('u-listener', room, speaker), false);
  assert.equal(canEndPodcastRoom('host-1', room), true);
  assert.equal(canEndPodcastRoom('u-speaker', room), false);
  assert.equal(canMutePodcastSpeaker('host-1', room, speaker), true);
  assert.equal(
    canMutePodcastSpeaker('host-1', room, makeParticipant({ uid: 'u-speaker', role: 'speaker', isMuted: true })),
    false
  );
  assert.equal(canMutePodcastSpeaker('u-listener', room, speaker), false);
});

test('invite URL builder, URL parser, and handle sanitizer handle edge cases cleanly', () => {
  const url = buildPodcastInviteUrl('https://looma.prigidcollection.workers.dev/', 'ab34cd56');
  assert.equal(url, 'https://looma.prigidcollection.workers.dev/?podcastCode=AB34-CD56');

  const publicUrl = buildPublicPodcastRoomUrl('https://looma.prigidcollection.workers.dev/', 'pod_12345_ab');
  assert.equal(publicUrl, 'https://looma.prigidcollection.workers.dev/?podcastRoom=pod_12345_ab');

  assert.equal(parsePodcastRoomIdFromSearch('?podcastRoom=pod_12345_ab'), 'pod_12345_ab');
  assert.equal(parsePodcastRoomIdFromSearch('?podcastRoom=bad/path'), null);
  assert.equal(parsePodcastRoomIdFromSearch(''), null);

  assert.equal(parsePodcastInviteCodeFromSearch('?podcastCode=ab34-cd56'), 'AB34CD56');
  assert.equal(parsePodcastInviteCodeFromSearch('?podcastKey=studio-26'), 'STUDIO26');
  assert.equal(parsePodcastInviteCodeFromSearch('?podcast=ab'), null);
  assert.equal(parsePodcastInviteCodeFromSearch('?podcast=bad$key'), null);
  assert.equal(parsePodcastInviteCodeFromSearch(''), null);

  assert.equal(sanitizePodcastHandle('@alex_rivera'), 'alex_rivera');
  assert.equal(sanitizePodcastHandle('a'), 'member');
  assert.equal(sanitizePodcastHandle(''), 'member');
});

test('computeRmsAudioLevel and isSpeakingAudioLevel distinguish silence from active speech', () => {
  const silence = new Uint8Array(256).fill(128);
  assert.equal(computeRmsAudioLevel(silence), 0);
  assert.equal(isSpeakingAudioLevel(computeRmsAudioLevel(silence)), false);

  const voice = new Uint8Array(256);
  for (let i = 0; i < voice.length; i += 1) {
    voice[i] = i % 2 === 0 ? 160 : 96;
  }
  const rms = computeRmsAudioLevel(voice);
  assert.ok(rms > 0.2);
  assert.equal(isSpeakingAudioLevel(rms), true);
});

test('findMyActiveHostedRoom and collectStaleSubscribedTrackKeys manage room recovery and departed tracks', () => {
  const rooms: PodcastRoom[] = [
    makeRoom({ id: 'old-ended', hostUid: 'me', status: 'ended', createdAtMs: 5000 }),
    makeRoom({ id: 'priv-live', hostUid: 'me', visibility: 'private', status: 'live', createdAtMs: 4000 }),
    makeRoom({ id: 'other-live', hostUid: 'someone-else', status: 'live', createdAtMs: 9000 }),
  ];
  const mine = findMyActiveHostedRoom(rooms, 'me');
  assert.equal(mine?.id, 'priv-live');

  const activeSpeaker = makeParticipant({
    uid: 'guest-1',
    role: 'speaker',
    state: 'joined',
    cfSessionId: 'sess-1',
    audioTrackName: 'track-new',
  });
  const departedSpeaker = makeParticipant({
    uid: 'guest-2',
    role: 'listener',
    state: 'joined',
    cfSessionId: 'sess-2',
    audioTrackName: '',
  });
  const activeKey = buildPodcastTrackKey('guest-1', 'sess-1', 'track-new');
  const staleOldTrackKey = buildPodcastTrackKey('guest-1', 'sess-1', 'track-old');
  const staleDemotedKey = buildPodcastTrackKey('guest-2', 'sess-2', 'track-gone');
  const subscribed = new Set([activeKey, staleOldTrackKey, staleDemotedKey]);

  const stale = collectStaleSubscribedTrackKeys(
    [activeSpeaker, departedSpeaker],
    'me',
    subscribed
  );
  assert.deepEqual(stale.sort(), [staleOldTrackKey, staleDemotedKey].sort());
});

test('Live now card action, listening count, and room list merging follow exact feed rules', () => {
  const hosted = makeRoom({ id: 'r-host', hostUid: 'me', speakerCount: 1, listenerCount: 0 });
  const other = makeRoom({ id: 'r-other', hostUid: 'alex', speakerCount: 2, listenerCount: 5 });

  assert.equal(resolveLiveRoomCardAction(hosted, 'me', null), 'Hosting');
  assert.equal(resolveLiveRoomCardAction(hosted, 'me', 'r-host'), 'Hosting');
  assert.equal(resolveLiveRoomCardAction(other, 'me', 'r-other'), 'Open');
  assert.equal(resolveLiveRoomCardAction(other, 'me', null), 'Join');

  assert.equal(formatLiveListeningCount(hosted), '1 listening');
  assert.equal(formatLiveListeningCount(other), '7 listening');

  const privateHosted = makeRoom({ id: 'r-priv', hostUid: 'me', visibility: 'private' });
  const merged = mergeFeedLivePodcastRooms([other, hosted], privateHosted);
  assert.deepEqual(
    merged.map((r) => r.id),
    ['r-priv', 'r-other', 'r-host']
  );

  // Deduplicates when hosted room is already in publicRooms
  const deduped = mergeFeedLivePodcastRooms([hosted, other], hosted);
  assert.deepEqual(
    deduped.map((r) => r.id),
    ['r-host', 'r-other']
  );

  // Empty when no rooms are live
  assert.deepEqual(mergeFeedLivePodcastRooms([], null), []);
});


