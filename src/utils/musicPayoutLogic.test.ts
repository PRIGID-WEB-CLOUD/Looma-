import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import type {
  MusicPayoutMethod,
  MusicPayoutRecord,
  MusicPostUsage,
  MusicSplitSheet,
  MusicTaxProfile,
  MusicTrack,
} from '../types/music';
import {
  buildLedgerCsv,
  buildPayoutReadiness,
  buildPayoutsCsv,
  buildStudioLedgerEntries,
  computeCollaboratorRoyaltyAllocations,
  computePayoutBreakdown,
  computePayoutFeeUsd,
  generateReceiptNumber,
  getNextPayoutCycleDate,
  maskAccountIdentifier,
  maskTaxId,
  validateEnhancedPayoutMethod,
  validateTaxProfileFields,
} from './musicPayoutLogic';

const TRACK: MusicTrack = {
  id: 'trk-pay-1',
  title: 'Gold Coast Groove',
  artist: 'Ama',
  genre: 'Afrobeats',
  durationSeconds: 195,
  coverUrl: 'https://example.com/cover.jpg',
  audioUrl: 'https://example.com/audio.mp3',
  status: 'approved',
  playCount: 10000,
  useCount: 5,
  qualifiedPlayCount: 10000,
  qualifiedUseCount: 5,
  createdAtMs: 1700000000000,
  updatedAtMs: 1700005000000,
};

const POST_USAGE: MusicPostUsage = {
  postId: 'post-1',
  trackId: 'trk-pay-1',
  trackTitle: 'Gold Coast Groove',
  trackArtist: 'Ama',
  trackCoverUrl: 'https://example.com/cover.jpg',
  authorId: 'u-1',
  authorName: 'Listener',
  authorHandle: '@listener',
  authorAvatar: '',
  caption: 'New groove',
  mediaType: 'video',
  category: 'Music',
  likesCount: 40,
  commentsCount: 6,
  clipStartSeconds: 0,
  clipEndSeconds: 30,
  clipDurationSeconds: 30,
  createdAtMs: 1700002000000,
};

const SPLIT_SHEET: MusicSplitSheet = {
  id: 'trk-pay-1',
  trackId: 'trk-pay-1',
  trackTitle: 'Gold Coast Groove',
  artist: 'Ama',
  ownerUid: 'owner-1',
  status: 'locked',
  currency: 'USD',
  collaboratorEmails: ['owner@looma.app', 'prod@looma.app'],
  totalMasterPct: 100,
  totalPublishingPct: 100,
  entries: [
    {
      id: 'e1',
      name: 'Ama',
      email: 'owner@looma.app',
      role: 'primary_artist',
      masterPct: 70,
      publishingPct: 60,
      status: 'confirmed',
      isOwner: true,
    },
    {
      id: 'e2',
      name: 'Kojo Beats',
      email: 'prod@looma.app',
      role: 'producer',
      masterPct: 30,
      publishingPct: 40,
      status: 'confirmed',
    },
  ],
  createdAtMs: 1700001000000,
  updatedAtMs: 1700001000000,
};

const METHOD: MusicPayoutMethod = {
  id: 'pm-1',
  ownerUid: 'owner-1',
  type: 'mobile_money',
  label: 'MTN Main',
  accountHolder: 'Ama Mensah',
  institutionName: 'MTN Ghana',
  networkOrRail: 'MTN MoMo',
  countryCode: 'GH',
  accountLast4: '4821',
  accountIdentifierMasked: '+233 •••• 4821',
  currency: 'USD',
  isDefault: true,
  verificationStatus: 'pending',
  createdAtMs: 1700000000000,
  updatedAtMs: 1700000000000,
};

const PAYOUT: MusicPayoutRecord = {
  id: 'pay-1',
  ownerUid: 'owner-1',
  methodId: 'pm-1',
  methodLabel: 'MTN Main',
  methodType: 'mobile_money',
  methodMasked: '+233 •••• 4821',
  amount: 20,
  grossAmount: 20,
  feeAmount: 0.25,
  taxWithheldAmount: 0,
  netAmount: 19.75,
  currency: 'USD',
  status: 'paid',
  periodLabel: 'Royalty Cycle · Dec 2026',
  reference: 'LM-2026-12345',
  receiptNumber: 'RCT-202612-12345',
  createdAtMs: 1700006000000,
  updatedAtMs: 1700007000000,
  paidAtMs: 1700007000000,
};

const TAX_PROFILE: MusicTaxProfile = {
  id: 'owner-1',
  ownerUid: 'owner-1',
  legalName: 'Ama Mensah',
  entityType: 'individual',
  countryCode: 'GH',
  billingEmail: 'owner@looma.app',
  taxFormType: 'Local',
  taxIdMasked: '••••-4567',
  taxStatus: 'submitted',
  preferredCurrency: 'USD',
  payoutSchedule: 'monthly',
  autoPayoutEnabled: true,
  autoPayoutThresholdUsd: 25,
  createdAtMs: 1700000000000,
  updatedAtMs: 1700000000000,
};

describe('musicPayoutLogic', () => {
  test('computePayoutFeeUsd respects minimums, caps, and zero amounts', () => {
    assert.equal(computePayoutFeeUsd(0, 'bank'), 0);
    assert.equal(computePayoutFeeUsd(10, 'bank'), 1.0); // min floor
    assert.equal(computePayoutFeeUsd(5000, 'bank'), 15.0); // max cap
    assert.equal(computePayoutFeeUsd(100, 'wise'), 0.65);
    assert.equal(computePayoutFeeUsd(100, 'mobile_money'), 1.0);
    assert.equal(computePayoutFeeUsd(100, 'paypal'), 2.0);
  });

  test('computePayoutBreakdown returns consistent gross, fee, and net amounts', () => {
    const res = computePayoutBreakdown({
      grossAmount: 100,
      currency: 'USD',
      methodType: 'mobile_money',
      taxProfile: TAX_PROFILE,
    });
    assert.equal(res.grossAmount, 100);
    assert.equal(res.feeAmount, 1);
    assert.equal(res.taxWithheldAmount, 0);
    assert.equal(res.netAmount, 99);
    assert.equal(res.exchangeRateToUsd, 1);
  });

  test('maskAccountIdentifier masks emails, phone numbers, and bank accounts', () => {
    const email = maskAccountIdentifier('finance@goldcoast.com', 'paypal');
    assert.equal(email.masked, 'fi•••@goldcoast.com');

    const momo = maskAccountIdentifier('+233 24 555 4821', 'mobile_money');
    assert.equal(momo.last4, '4821');
    assert.equal(momo.masked, '+233 •••• 4821');

    const bank = maskAccountIdentifier('123456789012', 'bank');
    assert.equal(bank.last4, '9012');
    assert.equal(bank.masked, '•••• 9012');
  });

  test('maskTaxId hides leading characters and stays idempotent', () => {
    assert.equal(maskTaxId('P001234567'), '••••-4567');
    assert.equal(maskTaxId('••••-4567'), '••••-4567');
    assert.equal(maskTaxId(''), '');
  });

  test('getNextPayoutCycleDate handles manual, biweekly, and monthly', () => {
    assert.equal(getNextPayoutCycleDate('manual'), null);
    const earlyMonth = new Date(2026, 5, 5).getTime();
    assert.ok(getNextPayoutCycleDate('biweekly', earlyMonth)?.includes('15'));
    assert.ok(getNextPayoutCycleDate('monthly', earlyMonth)?.includes('Jul'));
  });

  test('generateReceiptNumber formats clean receipt reference', () => {
    const rct = generateReceiptNumber('LM-2026-12345', Date.UTC(2026, 11, 1));
    assert.match(rct, /^RCT-202612-/);
  });

  test('validateEnhancedPayoutMethod validates channel-specific identifiers', () => {
    const badEmail = validateEnhancedPayoutMethod({
      type: 'paypal',
      label: 'PayPal Main',
      accountHolder: 'Ama',
      accountIdentifierRaw: 'not-an-email',
    });
    assert.equal(badEmail.valid, false);
    assert.ok(badEmail.errors.accountIdentifier);

    const okMomo = validateEnhancedPayoutMethod({
      type: 'mobile_money',
      label: 'MTN MoMo',
      accountHolder: 'Ama',
      countryCode: 'GH',
      accountIdentifierRaw: '+233245554821',
    });
    assert.equal(okMomo.valid, true);
    assert.equal(okMomo.last4, '4821');
    assert.equal(okMomo.masked, '+233 •••• 4821');

    const editWithoutReentering = validateEnhancedPayoutMethod({
      type: 'bank',
      label: 'Updated Nickname',
      accountHolder: 'Ama',
      isEditing: true,
    });
    assert.equal(editWithoutReentering.valid, true);
  });

  test('validateTaxProfileFields checks required fields and threshold', () => {
    const invalid = validateTaxProfileFields({
      legalName: '',
      entityType: 'individual',
      countryCode: 'X',
      billingEmail: 'bad',
      autoPayoutThresholdUsd: 2,
    });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.legalName);
    assert.ok(invalid.errors.countryCode);
    assert.ok(invalid.errors.billingEmail);
    assert.ok(invalid.errors.autoPayoutThresholdUsd);

    const valid = validateTaxProfileFields({
      legalName: 'Ama Mensah',
      entityType: 'individual',
      countryCode: 'GH',
      billingEmail: 'owner@looma.app',
      autoPayoutThresholdUsd: 25,
    });
    assert.equal(valid.valid, true);
  });

  test('computeCollaboratorRoyaltyAllocations splits gross earnings across payees', () => {
    const rows = computeCollaboratorRoyaltyAllocations({
      tracks: [TRACK],
      posts: [POST_USAGE],
      splitSheets: [SPLIT_SHEET],
      ownerEmail: 'owner@looma.app',
    });
    assert.equal(rows.length, 2);
    assert.equal(rows[0].name, 'Ama');
    assert.equal(rows[0].isOwner, true);
    assert.equal(rows[1].name, 'Kojo Beats');
    assert.equal(rows[1].isOwner, false);
    assert.ok(rows[0].allocatedUsd > rows[1].allocatedUsd);
  });

  test('buildStudioLedgerEntries excludes fees on cancelled payouts and orders newest first', () => {
    const cancelledPayout: MusicPayoutRecord = {
      ...PAYOUT,
      id: 'pay-cancelled',
      reference: 'LM-2026-99999',
      status: 'cancelled',
      feeAmount: 1.5,
      paidAtMs: undefined,
      updatedAtMs: 1700009000000,
    };
    const entries = buildStudioLedgerEntries({
      tracks: [TRACK],
      posts: [POST_USAGE],
      splitSheets: [SPLIT_SHEET],
      payouts: [PAYOUT, cancelledPayout],
      ownerEmail: 'owner@looma.app',
      currency: 'USD',
    });

    assert.ok(entries.some((e) => e.type === 'royalty_credit'));
    assert.ok(entries.some((e) => e.type === 'payout_settled'));
    assert.ok(entries.some((e) => e.id === 'fee-pay-1'));
    assert.ok(!entries.some((e) => e.id === 'fee-pay-cancelled'));
    assert.ok(entries[0].timestampMs >= entries[entries.length - 1].timestampMs);
  });

  test('buildPayoutsCsv and buildLedgerCsv include headers and formatted rows', () => {
    const pCsv = buildPayoutsCsv([PAYOUT]);
    assert.ok(pCsv.includes('Receipt Number'));
    assert.ok(pCsv.includes('RCT-202612-12345'));

    const entries = buildStudioLedgerEntries({
      tracks: [TRACK],
      posts: [POST_USAGE],
      splitSheets: [SPLIT_SHEET],
      payouts: [PAYOUT],
      ownerEmail: 'owner@looma.app',
      currency: 'USD',
    });
    const lCsv = buildLedgerCsv(entries);
    assert.ok(lCsv.includes('Direction'));
    assert.ok(lCsv.includes('Gold Coast Groove'));
  });

  test('buildPayoutReadiness tracks completion accurately', () => {
    const ready = buildPayoutReadiness({
      hasStudioProfile: true,
      payoutMethods: [METHOD],
      taxProfile: TAX_PROFILE,
      availableBalanceUsd: 50,
    });
    assert.equal(ready.completedCount, 4);
    assert.equal(ready.readyToWithdraw, true);

    const incomplete = buildPayoutReadiness({
      hasStudioProfile: false,
      payoutMethods: [],
      taxProfile: null,
      availableBalanceUsd: 3,
    });
    assert.equal(incomplete.completedCount, 0);
    assert.equal(incomplete.readyToWithdraw, false);
  });
});
