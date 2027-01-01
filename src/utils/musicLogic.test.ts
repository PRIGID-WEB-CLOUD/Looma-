import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTER_MUSIC_TRACKS,
  computeTrendingScore,
  filterMusicTracks,
  isTrackAvailableInCountry,
  sanitizePostMusicRef,
  validateCountryAvailability,
  validateMusicTrackPayload,
  validatePostMusicRef,
} from './musicLogic.ts';
import {
  mergeCatalogTracks,
  parseFirestoreMusicTrackDoc,
  queryCatalogTracks,
  resolveBatchTracksForCountry,
  resolveSingleTrackForCountry,
} from './musicCatalogApiLogic.ts';
import {
  classifyAudioPlaybackError,
} from './musicPlayback.ts';
import {
  claimActivePostAudio,
  clearPostVisibility,
  formatArtistSongLine,
  formatMusicAttribution,
  formatMusicAttributionText,
  getActivePostAudioId,
  getActiveVisiblePostInstanceId,
  getPostMusicSoundPreference,
  handleHardwareVolumeEvent,
  hasValidMusicAttribution,
  isAudioGestureUnlocked,
  isPostEligibleForAutoplay,
  isPostMusicAutoplayAllowed,
  isPostMusicExplicitlyMuted,
  isPostOutOfActiveViewport,
  isTextMusicAutoplayAllowed,
  markAudioGestureUnlocked,
  notifyAudioGestureAttempt,
  releaseActivePostAudio,
  reportPostVisibility,
  resetActivePostAudioForTests,
  selectMostVisibleActivePost,
  setActivePostDisplayBlocked,
  setPostMusicAutoplayAllowed,
  setPostMusicSoundPreference,
  setTextMusicAutoplayAllowed,
  stopAllActivePostAudio,
  subscribeActivePostReset,
  subscribeActiveVisiblePost,
  subscribeAudioGestureAttempt,
  subscribeAudioGestureUnlocked,
  subscribePostMusicSoundPreference,
} from './activePostAudio.ts';
import type { MusicTrack } from '../types/music.ts';

function makeTrack(overrides: Partial<MusicTrack> = {}): MusicTrack {
  return {
    id: 'track-test-1',
    title: 'Midnight Drift',
    artist: 'Test Artist',
    genre: 'Afrobeats',
    durationSeconds: 180,
    coverUrl: 'https://example.com/cover.jpg',
    audioUrl: 'https://example.com/song.mp3',
    playCount: 100,
    useCount: 10,
    status: 'approved',
    rightsConfirmed: true,
    countryAvailability: { mode: 'worldwide', countryCodes: [] },
    createdAtMs: 1700000000000,
    updatedAtMs: 1700000000000,
    ...overrides,
  };
}

test('musicLogic: country availability rules for worldwide, allow, and block modes', () => {
  assert.equal(isTrackAvailableInCountry({ mode: 'worldwide', countryCodes: [] }, 'GH'), true);
  assert.equal(isTrackAvailableInCountry({ mode: 'worldwide', countryCodes: [] }, ''), true);

  assert.equal(isTrackAvailableInCountry({ mode: 'allow', countryCodes: ['US', 'GH'] }, 'GH'), true);
  assert.equal(isTrackAvailableInCountry({ mode: 'allow', countryCodes: ['US', 'GH'] }, 'NG'), false);
  assert.equal(isTrackAvailableInCountry({ mode: 'allow', countryCodes: ['US', 'GH'] }, ''), false);

  assert.equal(isTrackAvailableInCountry({ mode: 'block', countryCodes: ['FR', 'DE'] }, 'US'), true);
  assert.equal(isTrackAvailableInCountry({ mode: 'block', countryCodes: ['FR', 'DE'] }, 'de'), false);
});

test('musicLogic: validates country availability requires codes for allow/block modes', () => {
  assert.equal(validateCountryAvailability({ mode: 'worldwide', countryCodes: [] }).valid, true);
  assert.equal(validateCountryAvailability({ mode: 'allow', countryCodes: [] }).valid, false);
  assert.equal(validateCountryAvailability({ mode: 'block', countryCodes: [] }).valid, false);
  assert.equal(validateCountryAvailability({ mode: 'allow', countryCodes: ['GH'] }).valid, true);
});

test('musicLogic: enforces mandatory rights confirmation on music upload payloads', () => {
  const missingRights = validateMusicTrackPayload({
    title: 'Test Song',
    artist: 'Artist A',
    genre: 'Pop',
    durationSeconds: 180,
    coverUrl: 'https://example.com/c.jpg',
    audioUrl: 'https://example.com/a.mp3',
    rightsConfirmed: false,
  });
  assert.equal(missingRights.valid, false);

  const confirmed = validateMusicTrackPayload({
    title: 'Test Song',
    artist: 'Artist A',
    genre: 'Pop',
    durationSeconds: 180,
    coverUrl: 'https://example.com/c.jpg',
    audioUrl: 'https://example.com/a.mp3',
    rightsConfirmed: true,
  });
  assert.equal(confirmed.valid, true);
});

test('musicLogic: clamps and validates post music clips strictly to 15-60 seconds', () => {
  const tooShort = sanitizePostMusicRef('track-1', 10, 15, 180);
  assert.equal(tooShort.clipEndSeconds - tooShort.clipStartSeconds, 15);

  const tooLong = sanitizePostMusicRef('track-1', 20, 120, 180);
  assert.equal(tooLong.clipEndSeconds - tooLong.clipStartSeconds, 60);

  const nearEnd = sanitizePostMusicRef('track-1', 170, 210, 180);
  assert.equal(nearEnd.clipStartSeconds, 140);
  assert.equal(nearEnd.clipEndSeconds, 180);

  assert.equal(validatePostMusicRef({ trackId: 't1', clipStartSeconds: 10, clipEndSeconds: 18 }, 120).valid, false);
  assert.equal(validatePostMusicRef({ trackId: 't1', clipStartSeconds: 10, clipEndSeconds: 80 }, 120).valid, false);
  assert.equal(validatePostMusicRef({ trackId: 't1', clipStartSeconds: 10, clipEndSeconds: 40 }, 120).valid, true);
});

test('musicLogic: trending score weights post uses higher than plays', () => {
  const highUse = makeTrack({ useCount: 100, playCount: 100 });
  const highPlay = makeTrack({ useCount: 10, playCount: 500 });
  assert.ok(computeTrendingScore(highUse) > computeTrendingScore(highPlay));
});

test('musicLogic: filters by approved status and country code', () => {
  const tracks = [
    makeTrack({ id: 'a', status: 'approved', countryAvailability: { mode: 'worldwide', countryCodes: [] } }),
    makeTrack({ id: 'b', status: 'pending' }),
    makeTrack({ id: 'c', status: 'approved', countryAvailability: { mode: 'block', countryCodes: ['US'] } }),
  ];
  const usApproved = filterMusicTracks(tracks, { onlyApproved: true, countryCode: 'US' });
  assert.deepEqual(usApproved.map((t) => t.id), ['a']);
});

test('musicCatalogApiLogic: parses Firestore REST musicTrack document fields safely', () => {
  const parsed = parseFirestoreMusicTrackDoc('projects/p/databases/d/documents/musicTracks/t-9', {
    title: { stringValue: 'Sunburst' },
    artist: { stringValue: 'Kofi' },
    genre: { stringValue: 'Afrobeats' },
    durationSeconds: { integerValue: '200' },
    playCount: { integerValue: '42' },
    useCount: { integerValue: '7' },
    status: { stringValue: 'approved' },
    rightsConfirmed: { booleanValue: true },
    coverUrl: { stringValue: 'https://cdn.example/c.jpg' },
    audioUrl: { stringValue: 'https://cdn.example/a.mp3' },
    countryAvailability: {
      mapValue: {
        fields: {
          mode: { stringValue: 'allow' },
          countryCodes: { arrayValue: { values: [{ stringValue: 'GH' }, { stringValue: 'NG' }] } },
        },
      },
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.id, 't-9');
  assert.equal(parsed.useCount, 7);
  assert.deepEqual(parsed.countryAvailability, { mode: 'allow', countryCodes: ['GH', 'NG'] });
});

test('musicCatalogApiLogic: omits audioUrl when removed, pending, or country-restricted', () => {
  const removed = resolveSingleTrackForCountry(makeTrack({ status: 'removed' }), 't1', 'US');
  assert.deepEqual(removed, { trackId: 'track-test-1', available: false, reason: 'removed' });
  assert.equal('audioUrl' in removed, false);

  const pending = resolveSingleTrackForCountry(makeTrack({ status: 'pending' }), 't1', 'US');
  assert.equal(pending.available, false);
  assert.equal('audioUrl' in pending, false);

  const restricted = resolveSingleTrackForCountry(
    makeTrack({ countryAvailability: { mode: 'block', countryCodes: ['GB'] } }),
    't1',
    'GB'
  );
  assert.deepEqual(restricted, { trackId: 'track-test-1', available: false, reason: 'restricted' });
  assert.equal('audioUrl' in restricted, false);

  const allowed = resolveSingleTrackForCountry(
    makeTrack({ countryAvailability: { mode: 'block', countryCodes: ['GB'] } }),
    't1',
    'US'
  );
  assert.equal(allowed.available, true);
  if (allowed.available) {
    assert.equal(allowed.audioUrl, 'https://example.com/song.mp3');
  }
});

test('musicCatalogApiLogic: starter demo songs are removed and Firestore removal overrides legacy tracks', () => {
  assert.equal(STARTER_MUSIC_TRACKS.length, 0);
  const legacyFixture = makeTrack({ id: 'legacy-track-1', status: 'approved', isLegacy: true });
  const merged = mergeCatalogTracks(
    [makeTrack({ id: 'legacy-track-1', status: 'removed' })],
    [legacyFixture]
  );
  const batch = resolveBatchTracksForCountry(['legacy-track-1', 'missing-id'], merged, 'US');
  assert.deepEqual(batch['legacy-track-1'], { trackId: 'legacy-track-1', available: false, reason: 'removed' });
  assert.deepEqual(batch['missing-id'], { trackId: 'missing-id', available: false, reason: 'not_found' });
});

test('musicCatalogApiLogic: queries and ranks trending approved tracks with geo-filtering', () => {
  const list = [
    makeTrack({ id: 'low', playCount: 10, useCount: 1 }),
    makeTrack({ id: 'high', playCount: 500, useCount: 80 }),
    makeTrack({ id: 'blocked', playCount: 9999, useCount: 999, countryAvailability: { mode: 'block', countryCodes: ['GH'] } }),
    makeTrack({ id: 'pending', playCount: 9999, useCount: 999, status: 'pending' }),
  ];
  const results = queryCatalogTracks(list, { trending: true, countryCode: 'GH' });
  assert.deepEqual(results.map((t) => t.id), ['high', 'low']);
});

test('musicPlayback: classifies AbortError, NotAllowedError, and NotSupportedError accurately', () => {
  assert.deepEqual(classifyAudioPlaybackError({ name: 'AbortError' }), {
    ignored: true,
    message: '',
  });
  const notAllowed = classifyAudioPlaybackError({ name: 'NotAllowedError' });
  assert.equal(notAllowed.ignored, false);
  assert.match(notAllowed.message, /tap play again/i);

  const notSupported = classifyAudioPlaybackError({ name: 'NotSupportedError' });
  assert.equal(notSupported.ignored, false);
  assert.match(notSupported.message, /could not be loaded/i);
});

test('activePostAudio: enforces strictly one active post at a time', () => {
  resetActivePostAudioForTests();
  let post1Paused = 0;
  let post2Paused = 0;

  claimActivePostAudio('post-1', () => {
    post1Paused += 1;
  });
  assert.equal(getActivePostAudioId(), 'post-1');
  assert.equal(post1Paused, 0);

  claimActivePostAudio('post-2', () => {
    post2Paused += 1;
  });
  assert.equal(getActivePostAudioId(), 'post-2');
  assert.equal(post1Paused, 1);
  assert.equal(post2Paused, 0);

  // Releasing a non-active post must not clear the current active post
  releaseActivePostAudio('post-1');
  assert.equal(getActivePostAudioId(), 'post-2');

  // Releasing the active post clears the slot
  releaseActivePostAudio('post-2');
  assert.equal(getActivePostAudioId(), null);

  assert.equal(isAudioGestureUnlocked(), false);
  markAudioGestureUnlocked();
  assert.equal(isAudioGestureUnlocked(), true);
});

test('activePostAudio: formats music attribution labels cleanly', () => {
  assert.equal(formatMusicAttribution('Golden Hour', 'Ama'), '♪ Golden Hour · Ama');
  assert.equal(formatMusicAttribution('Golden Hour', '  '), '♪ Golden Hour');
  assert.equal(formatMusicAttribution('', 'Ama'), '♪ Ama');
  assert.equal(formatMusicAttribution('', ''), '');
  assert.equal(formatMusicAttributionText('Golden Hour', 'Ama'), 'Golden Hour · Ama');
  assert.equal(formatMusicAttributionText('Golden Hour', ''), 'Golden Hour');
  assert.equal(formatMusicAttributionText('', ''), '');
  assert.equal(formatArtistSongLine('Ama', 'Golden Hour'), 'Ama • Golden Hour');
  assert.equal(formatArtistSongLine('', 'Golden Hour'), 'Golden Hour');
  assert.equal(formatArtistSongLine('Ama', ''), 'Ama');
  assert.equal(formatArtistSongLine('', ''), '');
});

test('activePostAudio: stopAllActivePostAudio stops and clears active post and respects sound/autoplay defaults', () => {
  resetActivePostAudioForTests();
  let stopped = 0;

  assert.equal(getPostMusicSoundPreference(), false);
  assert.equal(isPostMusicAutoplayAllowed(), true);

  setPostMusicSoundPreference(true);
  assert.equal(getPostMusicSoundPreference(), true);

  setPostMusicAutoplayAllowed(false);
  assert.equal(isPostMusicAutoplayAllowed(), false);

  claimActivePostAudio('post-a', () => {
    stopped += 1;
  });
  assert.equal(getActivePostAudioId(), 'post-a');

  stopAllActivePostAudio();
  assert.equal(stopped, 1);
  assert.equal(getActivePostAudioId(), null);

  // Calling again does not re-invoke stopped listeners
  stopAllActivePostAudio();
  assert.equal(stopped, 1);
});

test('activePostAudio: hasValidMusicAttribution requires trackId and at least title or artist', () => {
  assert.equal(hasValidMusicAttribution('', 'Golden Hour', 'Ama'), false);
  assert.equal(hasValidMusicAttribution('   ', 'Golden Hour', 'Ama'), false);
  assert.equal(hasValidMusicAttribution('track-1', '', ''), false);
  assert.equal(hasValidMusicAttribution('track-1', '  ', '   '), false);
  assert.equal(hasValidMusicAttribution('track-1', 'Golden Hour', ''), true);
  assert.equal(hasValidMusicAttribution('track-1', '', 'Ama'), true);
  assert.equal(hasValidMusicAttribution('track-1', 'Golden Hour', 'Ama'), true);
});

test('activePostAudio: strictly stops previous post before switching ownership to next post', () => {
  resetActivePostAudioForTests();
  const events: string[] = [];

  claimActivePostAudio('post-1', () => {
    events.push(`stopped-post-1-while-active=${String(getActivePostAudioId())}`);
  });
  assert.equal(getActivePostAudioId(), 'post-1');

  claimActivePostAudio('post-2', () => {
    events.push('stopped-post-2');
  });
  assert.deepEqual(events, ['stopped-post-1-while-active=null']);
  assert.equal(getActivePostAudioId(), 'post-2');
});

test('activePostAudio: visibility rules stop out-of-view posts and handle tall posts cleanly', () => {
  // Not intersecting always stops & is ineligible for autoplay
  assert.equal(isPostOutOfActiveViewport({ isIntersecting: false, intersectionRatio: 0 }), true);
  assert.equal(isPostEligibleForAutoplay({ isIntersecting: false, intersectionRatio: 0.9 }), false);

  // Normal post below 30% stops; >= 60% autoplays
  assert.equal(
    isPostOutOfActiveViewport({ isIntersecting: true, intersectionRatio: 0.25, visibleHeightPx: 120, viewportHeightPx: 800 }),
    true
  );
  assert.equal(
    isPostOutOfActiveViewport({ isIntersecting: true, intersectionRatio: 0.35, visibleHeightPx: 180, viewportHeightPx: 800 }),
    false
  );
  assert.equal(
    isPostEligibleForAutoplay({ isIntersecting: true, intersectionRatio: 0.59, visibleHeightPx: 250, viewportHeightPx: 800 }),
    false
  );
  assert.equal(
    isPostEligibleForAutoplay({ isIntersecting: true, intersectionRatio: 0.6, visibleHeightPx: 300, viewportHeightPx: 800 }),
    true
  );

  // Very tall post covering >= 50% of viewport stays active; >= 60% of viewport is autoplay-eligible
  assert.equal(
    isPostOutOfActiveViewport({ isIntersecting: true, intersectionRatio: 0.28, visibleHeightPx: 420, viewportHeightPx: 800 }),
    false
  );
  assert.equal(
    isPostEligibleForAutoplay({ isIntersecting: true, intersectionRatio: 0.42, visibleHeightPx: 500, viewportHeightPx: 800 }),
    true
  );
});

test('musicCatalogApiLogic: preserves clip window, explicit flag, and licensing flags on resolved tracks', () => {
  const parsed = parseFirestoreMusicTrackDoc('projects/p/databases/d/documents/musicTracks/t-10', {
    title: { stringValue: 'Night Run' },
    artist: { stringValue: 'Kojo' },
    genre: { stringValue: 'Hip-Hop' },
    durationSeconds: { integerValue: '210' },
    playCount: { integerValue: '0' },
    useCount: { integerValue: '0' },
    status: { stringValue: 'approved' },
    rightsConfirmed: { booleanValue: true },
    explicit: { booleanValue: true },
    allowPosts: { booleanValue: false },
    coverUrl: { stringValue: 'https://cdn.example/c.jpg' },
    audioUrl: { stringValue: 'https://cdn.example/a.mp3' },
  });
  assert.ok(parsed);
  assert.equal(parsed.explicit, true);
  assert.equal(parsed.allowPosts, false);

  const resolved = resolveSingleTrackForCountry(
    makeTrack({
      clipStartSeconds: 18,
      clipDurationSeconds: 30,
      artistId: 'artist-42',
      uploadedBy: 'user-42',
      explicit: true,
      rightsConfirmed: true,
      allowPosts: false,
    }),
    't-10',
    'US'
  );
  assert.equal(resolved.available, true);
  if (resolved.available) {
    assert.equal(resolved.clipStartSeconds, 18);
    assert.equal(resolved.clipDurationSeconds, 30);
    assert.equal(resolved.artistId, 'artist-42');
    assert.equal(resolved.uploadedBy, 'user-42');
    assert.equal(resolved.explicit, true);
    assert.equal(resolved.rightsConfirmed, true);
    assert.equal(resolved.allowPosts, false);
  }
});

test('activePostAudio: selectMostVisibleActivePost picks strictly one >=60% post with highest visibility', () => {
  assert.equal(
    selectMostVisibleActivePost([
      {
        instanceId: 'inst-1',
        postId: 'post-1',
        isIntersecting: true,
        intersectionRatio: 0.59,
        visibleHeightPx: 260,
        viewportHeightPx: 800,
        distanceToCenterPx: 20,
      },
      {
        instanceId: 'inst-2',
        postId: 'post-2',
        isIntersecting: false,
        intersectionRatio: 0.9,
        visibleHeightPx: 400,
        viewportHeightPx: 800,
        distanceToCenterPx: 10,
      },
    ]),
    null
  );

  assert.equal(
    selectMostVisibleActivePost([
      {
        instanceId: 'inst-1',
        postId: 'post-1',
        isIntersecting: true,
        intersectionRatio: 0.65,
        visibleHeightPx: 300,
        viewportHeightPx: 800,
        distanceToCenterPx: 100,
      },
      {
        instanceId: 'inst-2',
        postId: 'post-2',
        isIntersecting: true,
        intersectionRatio: 0.92,
        visibleHeightPx: 420,
        viewportHeightPx: 800,
        distanceToCenterPx: 25,
      },
    ]),
    'inst-2'
  );

  // Tie-break within 1% picks closest to viewport center
  assert.equal(
    selectMostVisibleActivePost([
      {
        instanceId: 'inst-far',
        postId: 'post-far',
        isIntersecting: true,
        intersectionRatio: 0.85,
        visibleHeightPx: 350,
        viewportHeightPx: 800,
        distanceToCenterPx: 140,
      },
      {
        instanceId: 'inst-center',
        postId: 'post-center',
        isIntersecting: true,
        intersectionRatio: 0.85,
        visibleHeightPx: 350,
        viewportHeightPx: 800,
        distanceToCenterPx: 15,
      },
    ]),
    'inst-center'
  );
});

test('activePostAudio: coordinates single active visible post, overlay blocking, and immediate reset events', () => {
  resetActivePostAudioForTests();
  const observedActive: Array<string | null> = [];
  let resetBroadcasts = 0;

  const unsubActive = subscribeActiveVisiblePost((id) => {
    observedActive.push(id);
  });
  const unsubReset = subscribeActivePostReset(() => {
    resetBroadcasts += 1;
  });

  reportPostVisibility({
    instanceId: 'music-card',
    postId: 'post-music',
    isIntersecting: true,
    intersectionRatio: 0.65,
    visibleHeightPx: 300,
    viewportHeightPx: 800,
  });
  assert.equal(getActiveVisiblePostInstanceId(), 'music-card');

  // Higher-visibility plain text post takes single active ownership right away
  reportPostVisibility({
    instanceId: 'plain-card',
    postId: 'post-plain',
    isIntersecting: true,
    intersectionRatio: 0.95,
    visibleHeightPx: 340,
    viewportHeightPx: 800,
  });
  assert.equal(getActiveVisiblePostInstanceId(), 'plain-card');

  // Blocking overlay clears active visible post immediately; unblocking restores it
  setActivePostDisplayBlocked('modal-viewer', true);
  assert.equal(getActiveVisiblePostInstanceId(), null);

  setActivePostDisplayBlocked('modal-viewer', false);
  assert.equal(getActiveVisiblePostInstanceId(), 'plain-card');

  clearPostVisibility('plain-card');
  assert.equal(getActiveVisiblePostInstanceId(), 'music-card');

  // Screen/focus transition immediately broadcasts display reset
  stopAllActivePostAudio();
  assert.equal(resetBroadcasts, 1);

  assert.deepEqual(observedActive, [
    null,
    'music-card',
    'plain-card',
    null,
    'plain-card',
    'music-card',
  ]);

  unsubActive();
  unsubReset();
});

test('activePostAudio: hardware volume buttons sync sound preference and unlock audio gesture', () => {
  resetActivePostAudioForTests();
  const observed: boolean[] = [];
  const unsubscribe = subscribePostMusicSoundPreference((unmuted) => {
    observed.push(unmuted);
  });

  // First volume down to zero explicitly mutes (stops default-unmuted text-only posts too)
  assert.equal(isPostMusicExplicitlyMuted(), false);
  handleHardwareVolumeEvent({ action: 'down', volume: 0, maxVolume: 15, muted: true });
  assert.equal(getPostMusicSoundPreference(), false);
  assert.equal(isPostMusicExplicitlyMuted(), true);
  assert.equal(isAudioGestureUnlocked(), false);
  assert.deepEqual(observed, [false]);

  // Duplicate volume down at zero does not double-notify
  handleHardwareVolumeEvent({ action: 'down', volume: 0, maxVolume: 15, muted: true });
  assert.deepEqual(observed, [false]);

  // Volume up unmutes, clears explicit mute, and marks gesture unlocked
  handleHardwareVolumeEvent({ action: 'up', volume: 4, maxVolume: 15, muted: false });
  assert.equal(getPostMusicSoundPreference(), true);
  assert.equal(isPostMusicExplicitlyMuted(), false);
  assert.equal(isAudioGestureUnlocked(), true);
  assert.deepEqual(observed, [false, true]);

  // Duplicate volume up does not double-notify
  handleHardwareVolumeEvent({ action: 'up', volume: 5, maxVolume: 15, muted: false });
  assert.deepEqual(observed, [false, true]);

  // Volume down above zero keeps sound unmuted
  handleHardwareVolumeEvent({ action: 'down', volume: 2, maxVolume: 15, muted: false });
  assert.equal(getPostMusicSoundPreference(), true);
  assert.deepEqual(observed, [false, true]);

  // Volume down to zero mutes audio across subscribers
  handleHardwareVolumeEvent({ action: 'down', volume: 0, maxVolume: 15, muted: true });
  assert.equal(getPostMusicSoundPreference(), false);
  assert.equal(isPostMusicExplicitlyMuted(), true);
  assert.deepEqual(observed, [false, true, false]);

  unsubscribe();
});

test('activePostAudio: subscribeAudioGestureUnlocked notifies subscribers on gesture unlock', () => {
  resetActivePostAudioForTests();
  let calls = 0;
  const unsubscribe = subscribeAudioGestureUnlocked(() => {
    calls += 1;
  });

  assert.equal(isAudioGestureUnlocked(), false);
  assert.equal(calls, 0);

  markAudioGestureUnlocked();
  assert.equal(isAudioGestureUnlocked(), true);
  assert.equal(calls, 1);

  // Duplicate unlock calls do not re-notify
  markAudioGestureUnlocked();
  assert.equal(calls, 1);

  unsubscribe();
});

test('activePostAudio: gesture attempts repeat cleanly without poisoning unlock and text autoplay is independent of video autoplay', () => {
  resetActivePostAudioForTests();
  let attempts = 0;
  let unlocks = 0;
  const unsubAttempt = subscribeAudioGestureAttempt(() => {
    attempts += 1;
  });
  const unsubUnlock = subscribeAudioGestureUnlocked(() => {
    unlocks += 1;
  });

  // Multiple gesture attempts fire every time until audio actually unlocks
  notifyAudioGestureAttempt();
  notifyAudioGestureAttempt();
  assert.equal(attempts, 2);
  assert.equal(isAudioGestureUnlocked(), false);
  assert.equal(unlocks, 0);

  // Confirming unlock fires unlock subscriber once
  markAudioGestureUnlocked();
  assert.equal(isAudioGestureUnlocked(), true);
  assert.equal(unlocks, 1);

  // Text-only music autoplay defaults to true and stays independent of video autoplay (e.g. cellular wifi-only)
  assert.equal(isTextMusicAutoplayAllowed(), true);
  setPostMusicAutoplayAllowed(false);
  assert.equal(isPostMusicAutoplayAllowed(), false);
  assert.equal(isTextMusicAutoplayAllowed(), true);

  setTextMusicAutoplayAllowed(false);
  assert.equal(isTextMusicAutoplayAllowed(), false);

  unsubAttempt();
  unsubUnlock();
});



