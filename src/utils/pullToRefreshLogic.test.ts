import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PULL_TO_REFRESH_DEFAULTS,
  canStartPullFromScrollChain,
  computePullProgress,
  computeRubberBandPull,
  resolvePullGestureAxis,
  resolvePullStatus,
  shouldTriggerPullRefresh,
} from './pullToRefreshLogic.ts';

describe('pullToRefreshLogic', () => {
  it('keeps gesture pending inside activation slop', () => {
    assert.equal(resolvePullGestureAxis(2, 4), 'pending');
    assert.equal(resolvePullGestureAxis(-3, -3), 'pending');
  });

  it('locks vertical-pull when dragging clearly downward', () => {
    assert.equal(resolvePullGestureAxis(2, 18), 'vertical-pull');
    assert.equal(resolvePullGestureAxis(-5, 24), 'vertical-pull');
  });

  it('ignores upward scrolling and horizontal swipes so SwipeableRow stays smooth', () => {
    assert.equal(resolvePullGestureAxis(0, -16), 'ignore');
    assert.equal(resolvePullGestureAxis(-22, 6), 'ignore');
    assert.equal(resolvePullGestureAxis(18, 18), 'ignore');
  });

  it('applies smooth monotonic rubber-band resistance capped at maxPullPx', () => {
    assert.equal(computeRubberBandPull(0), 0);
    assert.equal(computeRubberBandPull(-40), 0);

    const p1 = computeRubberBandPull(40);
    const p2 = computeRubberBandPull(120);
    const p3 = computeRubberBandPull(1000);

    assert.ok(p1 > 0 && p1 < 40);
    assert.ok(p2 > p1);
    assert.ok(p3 <= PULL_TO_REFRESH_DEFAULTS.maxPullPx);
    assert.ok(p3 > PULL_TO_REFRESH_DEFAULTS.triggerThresholdPx);
  });

  it('computes normalized progress and trigger threshold accurately', () => {
    assert.equal(computePullProgress(0), 0);
    assert.equal(computePullProgress(32, 64), 0.5);
    assert.equal(computePullProgress(96, 64), 1);

    assert.equal(shouldTriggerPullRefresh(63, 64), false);
    assert.equal(shouldTriggerPullRefresh(64, 64), true);
    assert.equal(shouldTriggerPullRefresh(85, 64), true);
  });

  it('resolves indicator status transitions cleanly', () => {
    assert.equal(resolvePullStatus({ isRefreshing: false, pullDistancePx: 0 }), 'idle');
    assert.equal(resolvePullStatus({ isRefreshing: false, pullDistancePx: 30 }), 'pulling');
    assert.equal(resolvePullStatus({ isRefreshing: false, pullDistancePx: 68 }), 'ready');
    assert.equal(resolvePullStatus({ isRefreshing: true, pullDistancePx: 0 }), 'refreshing');
  });

  it('blocks pull start when scrolled down or inside blocked overlays/inputs', () => {
    assert.equal(canStartPullFromScrollChain([0, 0]), true);
    assert.equal(canStartPullFromScrollChain([0, 0.5]), true);
    assert.equal(canStartPullFromScrollChain([0, 12]), false);
    assert.equal(canStartPullFromScrollChain([0], { disabled: true }), false);
    assert.equal(canStartPullFromScrollChain([0], { isRefreshing: true }), false);
    assert.equal(
      canStartPullFromScrollChain([0], { insideBlockedTarget: true }),
      false
    );
  });
});
