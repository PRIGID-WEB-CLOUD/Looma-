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
    // Engagement (25+5+50+10 = 90) + 4 post attachments = 94
    assert.equal(metrics.totalVerifiedFeedPlays, 94);
    assert.equal(metrics.verificationRatePct, 100);
    // 1000 * 0.004 + 4 * 0.025 = 4.00 + 0.10 = 4.10
    assert.equal(metrics.grossUsd, 4.1);
    // 75% of 4.10 = 3.075 -> 3.08
    assert.equal(metrics.ownerNetUsd, 3.08);
    assert.equal(metrics.collaboratorAllocatedUsd, 1.02);
  });

  test('excludes rejected or pending tracks from qualified streams', () => {
    const pendingTrack: MusicTrack = {
      ...SAMPLE_TRACK,
      id: 'trk-pending',
      status: 'pending',
      playCount: 50,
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
