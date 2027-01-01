import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import type {
  MusicPayoutRecord,
  MusicPostUsage,
  MusicSplitSheet,
  MusicTrack,
} from '../types/music';
import {
  buildCsvReport,
  computePostAnalyticsSummary,
  computeTrackStreamAndRevenueMetrics,
  computeWalletSummaryUsd,
  getRequiredListenSeconds,
  isMonthMatured,
  validateManagerInviteFields,
  validatePayoutMethodFields,
  validatePayoutRequestFields,
} from './musicStudioAnalytics';

const SAMPLE_TRACK: MusicTrack = {
  id: 'trk-1',
  title: 'Accra Nights',
  artist: 'Kofi',
  genre: 'Afrobeats',
  durationSeconds: 180,
  coverUrl: 'https://example.com/c.jpg',
  audioUrl: 'https://example.com/a.mp3',
  playCount: 1000,
  useCount: 4,
  qualifiedPlayCount: 1000,
  qualifiedUseCount: 4,
  status: 'approved',
  createdAtMs: 1000,
  updatedAtMs: 1000,
};

const SAMPLE_POSTS: MusicPostUsage[] = [
  {
    postId: 'p1',
    trackId: 'trk-1',
    trackTitle: 'Accra Nights',
    trackArtist: 'Kofi',
    trackCoverUrl: '',
    authorId: 'u1',
    authorName: 'Ama',
    authorHandle: '@ama',
    authorAvatar: '',
    caption: 'Sunset drive',
    mediaType: 'photo',
    imageUrl: 'https://example.com/p1.jpg',
    category: 'Music',
    likesCount: 25,
    commentsCount: 5,
    clipStartSeconds: 10,
    clipEndSeconds: 40,
    clipDurationSeconds: 30,
    createdAtMs: 2000,
  },
  {
    postId: 'p2',
    trackId: 'trk-1',
    trackTitle: 'Accra Nights',
    trackArtist: 'Kofi',
    trackCoverUrl: '',
    authorId: 'u2',
    authorName: 'Kwesi',
    authorHandle: '@kwesi',
    authorAvatar: '',
    caption: 'Dance clip',
    mediaType: 'video',
    videoUrl: 'https://example.com/v.mp4',
    category: 'Music',
    likesCount: 50,
    commentsCount: 10,
    clipStartSeconds: 0,
    clipEndSeconds: 20,
    clipDurationSeconds: 20,
    createdAtMs: 3000,
  },
];

describe('musicStudioAnalytics', () => {
  test('computes qualified plays, verified feed plays, and split-weighted revenue accurately', () => {
    const splits: MusicSplitSheet[] = [
      {
        id: 'trk-1',
        trackId: 'trk-1',
        trackTitle: 'Accra Nights',
        artist: 'Kofi',
        ownerUid: 'u-owner',
        status: 'locked',
        currency: 'USD',
        entries: [
          {
            id: 'owner',
            name: 'Kofi',
            email: 'kofi@example.com',
            role: 'primary_artist',
            masterPct: 75,
            publishingPct: 75,
            status: 'confirmed',
            isOwner: true,
          },
          {
            id: 'c2',
            name: 'Prod',
            email: 'prod@example.com',
            role: 'producer',
            masterPct: 25,
            publishingPct: 25,
            status: 'confirmed',
          },
        ],
        collaboratorEmails: ['prod@example.com'],
        totalMasterPct: 100,
        totalPublishingPct: 100,
        createdAtMs: 1000,
        updatedAtMs: 1000,
      },
    ];

    const metrics = computeTrackStreamAndRevenueMetrics({
      tracks: [SAMPLE_TRACK],
      posts: SAMPLE_POSTS,
      splitSheets: splits,
      ownerEmail: 'kofi@example.com',
    });

    assert.equal(metrics.totalRawPlays, 1000);
    assert.equal(metrics.totalQualifiedPlays, 1000);
    assert.equal(metrics.totalLegacyUnverifiedPlays, 0);
    // Engagement (25+5+50+10 = 90) + 4 post attachments = 94
    assert.equal(metrics.totalVerifiedFeedPlays, 94);
    assert.equal(metrics.verificationRatePct, 100);
    // Gross: 1000 * 0.001 + 4 * 0.005 = 1.00 + 0.02 = 1.02
    assert.equal(metrics.grossUsd, 1.02);
    // 70/30 split -> Platform fee: 0.31, Creator pool: 0.71
    assert.equal(metrics.creatorSharePct, 70);
    assert.equal(metrics.platformSharePct, 30);
    assert.equal(metrics.platformFeeUsd, 0.31);
    assert.equal(metrics.creatorPoolUsd, 0.71);
    // 75% of 0.71 = 0.5325 -> 0.53, collaborator gets 0.18
    assert.equal(metrics.ownerNetUsd, 0.53);
    assert.equal(metrics.collaboratorAllocatedUsd, 0.18);
  });

  test('excludes legacy unverified plays from monetized earnings', () => {
    const legacyTrack: MusicTrack = {
      ...SAMPLE_TRACK,
      id: 'trk-legacy',
      playCount: 5000,
      useCount: 20,
      qualifiedPlayCount: undefined,
      qualifiedUseCount: undefined,
    };
    const metrics = computeTrackStreamAndRevenueMetrics({
      tracks: [legacyTrack],
      posts: [],
      splitSheets: [],
    });
    assert.equal(metrics.totalRawPlays, 5000);
    assert.equal(metrics.totalQualifiedPlays, 0);
    assert.equal(metrics.totalLegacyUnverifiedPlays, 5000);
    assert.equal(metrics.grossUsd, 0);
    assert.equal(metrics.ownerNetUsd, 0);
  });

  test('scales rates proportionally when monthlyBudgetCapUsd is exceeded', () => {
    const bigTrack: MusicTrack = {
      ...SAMPLE_TRACK,
      id: 'trk-big',
      playCount: 100000,
      qualifiedPlayCount: 100000,
      qualifiedUseCount: 0,
    };
    const metrics = computeTrackStreamAndRevenueMetrics({
      tracks: [bigTrack],
      posts: [],
      splitSheets: [],
      monetizationConfig: {
        model: 'fixed_capped',
        streamRateUsd: 0.001, // uncapped = $100
        monthlyBudgetCapUsd: 50,
        maxCreatorMonthlyUsd: 0,
        creatorSharePct: 70,
      },
    });
    assert.equal(metrics.capApplied, true);
    assert.equal(metrics.grossUsd, 50);
    assert.equal(metrics.creatorPoolUsd, 35);
    assert.equal(metrics.platformFeeUsd, 15);
  });

  test('supports revenue_pool pro-rata mode and per-creator monthly cap', () => {
    const trackA: MusicTrack = {
      ...SAMPLE_TRACK,
      id: 'trk-a',
      qualifiedPlayCount: 750,
      qualifiedUseCount: 0,
    };
    const trackB: MusicTrack = {
      ...SAMPLE_TRACK,
      id: 'trk-b',
      qualifiedPlayCount: 250,
      qualifiedUseCount: 0,
    };
    const poolMetrics = computeTrackStreamAndRevenueMetrics({
      tracks: [trackA, trackB],
      posts: [],
      splitSheets: [],
      monetizationConfig: {
        model: 'revenue_pool',
        monthlyRevenuePoolUsd: 100,
        creatorSharePct: 70,
        maxCreatorMonthlyUsd: 0,
      },
    });
    assert.equal(poolMetrics.grossUsd, 100);
    assert.equal(poolMetrics.rows[0].estimatedGrossUsd, 75);
    assert.equal(poolMetrics.rows[1].estimatedGrossUsd, 25);

    const cappedCreator = computeTrackStreamAndRevenueMetrics({
      tracks: [{ ...SAMPLE_TRACK, qualifiedPlayCount: 200000, qualifiedUseCount: 0 }],
      posts: [],
      splitSheets: [],
      monetizationConfig: {
        model: 'fixed_capped',
        streamRateUsd: 0.001,
        monthlyBudgetCapUsd: 500,
        maxCreatorMonthlyUsd: 100,
        creatorSharePct: 70,
      },
    });
    assert.equal(cappedCreator.creatorMonthlyCapApplied, true);
    assert.equal(cappedCreator.grossUsd, 100);
    assert.equal(cappedCreator.creatorPoolUsd, 70);
  });

  test('splits mature vs pending hold balances using monthKey and holdDays', () => {
    const nowMs = Date.UTC(2027, 0, 20); // Jan 20, 2027
    assert.equal(isMonthMatured('202611', 14, nowMs), true);
    assert.equal(isMonthMatured('202701', 14, nowMs), false);

    const metrics = computeTrackStreamAndRevenueMetrics({
      tracks: [{ ...SAMPLE_TRACK, qualifiedPlayCount: 2000, qualifiedUseCount: 0 }],
      posts: [],
      splitSheets: [],
      nowMs,
      monetizationConfig: { holdDays: 14, creatorSharePct: 70, streamRateUsd: 0.001 },
      trackMonths: [
        {
          id: 'trk-1_202611',
          trackId: 'trk-1',
          ownerUid: 'u-owner',
          monthKey: '202611',
          qualifiedPlays: 1000,
          qualifiedUses: 0,
          updatedAtMs: Date.UTC(2026, 10, 30),
        },
        {
          id: 'trk-1_202701',
          trackId: 'trk-1',
          ownerUid: 'u-owner',
          monthKey: '202701',
          qualifiedPlays: 1000,
          qualifiedUses: 0,
          updatedAtMs: Date.UTC(2027, 0, 18),
        },
      ],
    });
    assert.equal(metrics.ownerNetUsd, 1.4);
    assert.equal(metrics.matureOwnerNetUsd, 0.7);
    assert.equal(metrics.pendingHoldOwnerNetUsd, 0.7);
  });

  test('applies 80% rule for short clips in getRequiredListenSeconds', () => {
    assert.equal(getRequiredListenSeconds(180, undefined, 30), 30);
    assert.equal(getRequiredListenSeconds(180, 15, 30), 12);
    assert.equal(getRequiredListenSeconds(20, undefined, 30), 16);
    assert.equal(getRequiredListenSeconds(10, 10, 30), 8);
  });

  test('excludes rejected or pending tracks from qualified streams', () => {
    const pendingTrack: MusicTrack = {
      ...SAMPLE_TRACK,
      id: 'trk-pending',
      status: 'pending',
      playCount: 50,
      qualifiedPlayCount: 50,
    };
    const metrics = computeTrackStreamAndRevenueMetrics({
      tracks: [pendingTrack],
      posts: [],
      splitSheets: [],
    });
    assert.equal(metrics.totalRawPlays, 50);
    assert.equal(metrics.totalQualifiedPlays, 0);
    assert.equal(metrics.grossUsd, 0);
  });

  test('computes wallet available, pending, and paid out totals', () => {
    const payouts: MusicPayoutRecord[] = [
      {
        id: 'pay-1',
        ownerUid: 'u-owner',
        methodId: 'pm-1',
        methodLabel: 'GTBank',
        amount: 20,
        currency: 'USD',
        status: 'paid',
        periodLabel: 'May',
        reference: 'LM-1',
        createdAtMs: 1000,
        updatedAtMs: 1000,
      },
      {
        id: 'pay-2',
        ownerUid: 'u-owner',
        methodId: 'pm-1',
        methodLabel: 'GTBank',
        amount: 10,
        currency: 'USD',
        status: 'requested',
        periodLabel: 'Jun',
        reference: 'LM-2',
        createdAtMs: 2000,
        updatedAtMs: 2000,
      },
    ];
    const wallet = computeWalletSummaryUsd({ ownerNetUsd: 55, payouts });
    assert.equal(wallet.paidOutUsd, 20);
    assert.equal(wallet.pendingWithdrawalsUsd, 10);
    assert.equal(wallet.availableBalanceUsd, 25);
  });

  test('summarizes music post analytics across photo and video posts', () => {
    const summary = computePostAnalyticsSummary(SAMPLE_POSTS);
    assert.equal(summary.totalPosts, 2);
    assert.equal(summary.byMediaType.photo, 1);
    assert.equal(summary.byMediaType.video, 1);
    assert.equal(summary.totalLikes, 75);
    assert.equal(summary.totalComments, 15);
    assert.equal(summary.avgClipDurationSec, 25);
    assert.equal(summary.topPosts[0].postId, 'p2');
  });

  test('validates manager invites, payout methods, and payout requests', () => {
    assert.equal(
      validateManagerInviteFields({
        name: 'Ama',
        email: 'ama@label.com',
        ownerEmail: 'owner@label.com',
      }).valid,
      true
    );

    assert.equal(
      validateManagerInviteFields({
        name: 'Self',
        email: 'owner@label.com',
        ownerEmail: 'owner@label.com',
      }).valid,
      false
    );

    assert.equal(
      validatePayoutMethodFields({
        label: 'Main Bank',
        accountHolder: 'Kofi Mensah',
        accountLast4: '4821',
      }).valid,
      true
    );

    assert.equal(
      validatePayoutRequestFields({
        amountRaw: '5',
        availableBalanceCurrency: 50,
        methodId: 'pm-1',
        currency: 'USD',
      }).valid,
      false
    );

    assert.equal(
      validatePayoutRequestFields({
        amountRaw: '25',
        availableBalanceCurrency: 50,
        methodId: 'pm-1',
        currency: 'USD',
      }).valid,
      true
    );
  });

  test('formats CSV output safely with escaping', () => {
    const csv = buildCsvReport(['Song', 'Artist'], [['Hello, "World"', 'Kofi']]);
    assert.equal(csv, 'Song,Artist\n"Hello, ""World""",Kofi');
  });
});
