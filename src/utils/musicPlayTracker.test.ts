import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { createQualifiedPlayTracker } from './musicPlayTracker';

describe('musicPlayTracker', () => {
  test('counts active unmuted visible playback and fires once at 30 seconds', () => {
    const tracker = createQualifiedPlayTracker({
      durationSeconds: 180,
      minListenSeconds: 30,
    });

    let t = 1000;
    let reachedCount = 0;
    for (let i = 0; i < 35; i++) {
      const res = tracker.tick({
        nowMs: t,
        isPlaying: true,
        isMuted: false,
        isVisible: true,
      });
      if (res.reached) reachedCount++;
      t += 1000;
    }

    assert.equal(reachedCount, 1);
    assert.equal(tracker.getState().reported, true);
    assert.equal(tracker.getState().listenedSeconds, 30);
  });

  test('ignores paused, muted, and hidden tab ticks', () => {
    const tracker = createQualifiedPlayTracker({
      durationSeconds: 180,
      minListenSeconds: 30,
    });

    tracker.tick({ nowMs: 0, isPlaying: true, isMuted: false, isVisible: true });
    tracker.tick({ nowMs: 1000, isPlaying: true, isMuted: false, isVisible: true });
    assert.equal(tracker.getState().listenedSeconds, 1);

    // Muted, paused, or backgrounded tab must not advance listenedSeconds
    tracker.tick({ nowMs: 2000, isPlaying: true, isMuted: true, isVisible: true });
    tracker.tick({ nowMs: 3000, isPlaying: false, isMuted: false, isVisible: true });
    tracker.tick({ nowMs: 4000, isPlaying: true, isMuted: false, isVisible: false });
    assert.equal(tracker.getState().listenedSeconds, 1);

    // Resuming resets baseline without counting the paused gap
    tracker.tick({ nowMs: 20000, isPlaying: true, isMuted: false, isVisible: true });
    tracker.tick({ nowMs: 21000, isPlaying: true, isMuted: false, isVisible: true });
    assert.equal(tracker.getState().listenedSeconds, 2);
  });

  test('caps each tick delta at 2s so seeking cannot fake 30s', () => {
    const tracker = createQualifiedPlayTracker({
      durationSeconds: 180,
      minListenSeconds: 30,
    });

    tracker.tick({ nowMs: 0, isPlaying: true, isMuted: false, isVisible: true });
    const jump = tracker.tick({
      nowMs: 60_000,
      isPlaying: true,
      isMuted: false,
      isVisible: true,
    });

    assert.equal(jump.reached, false);
    assert.equal(jump.listenedSeconds, 2);
  });

  test('applies 80% threshold for short clips', () => {
    const tracker = createQualifiedPlayTracker({
      durationSeconds: 180,
      clipDurationSeconds: 15,
      minListenSeconds: 30,
    });

    assert.equal(tracker.getState().requiredSeconds, 12);

    let t = 0;
    let reachedAt = -1;
    for (let i = 0; i <= 14; i++) {
      const res = tracker.tick({
        nowMs: t,
        isPlaying: true,
        isMuted: false,
        isVisible: true,
      });
      if (res.reached) reachedAt = i;
      t += 1000;
    }
    assert.equal(reachedAt, 12);
  });
});
