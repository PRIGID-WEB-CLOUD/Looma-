import type {
  MusicManagerRole,
  MusicMonetizationConfig,
  MusicPayoutMethodType,
  MusicPayoutRecord,
  MusicPostMediaType,
  MusicPostUsage,
  MusicSplitSheet,
  MusicTrack,
  MusicTrackMonthStat,
  StudioCurrency,
} from '../types/music';
import { isValidEmail, normalizeCollaboratorEmail } from './musicSplitsLogic';

export const DEFAULT_VERIFIED_STREAM_RATE_USD = 0.001;
export const DEFAULT_POST_USE_BONUS_USD = 0.005;
export const DEFAULT_CREATOR_SHARE_PCT = 70;
export const DEFAULT_PLATFORM_SHARE_PCT = 30;
export const MIN_PAYOUT_THRESHOLD_USD = 10;

export const DEFAULT_MUSIC_MONETIZATION_CONFIG: MusicMonetizationConfig = {
  id: 'default',
  model: 'fixed_capped',
  creatorSharePct: DEFAULT_CREATOR_SHARE_PCT,
  streamRateUsd: DEFAULT_VERIFIED_STREAM_RATE_USD,
  postUseBonusUsd: DEFAULT_POST_USE_BONUS_USD,
  monthlyRevenuePoolUsd: 0,
  monthlyBudgetCapUsd: 500,
  maxCreatorMonthlyUsd: 100,
  minListenSeconds: 30,
  maxPaidPlaysPerUserPerTrackPerDay: 1,
  maxPaidPlaysPerUserPerDay: 50,
  maxPaidUsesPerUserPerDay: 5,
  maxPaidUsesPerTrackPerMonth: 100,
  holdDays: 14,
  minPayoutThresholdUsd: MIN_PAYOUT_THRESHOLD_USD,
  payoutsPaused: false,
  requireVerifiedAccount: true,
  blockSelfPlays: true,
  updatedAtMs: 0,
};

export function getUtcDayKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function getUtcMonthKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}${m}`;
}

export function getMonthEndMs(monthKey: string): number {
  const clean = String(monthKey || '').replace(/[^0-9]/g, '');
  if (clean.length !== 6) return 0;
  const year = Number(clean.slice(0, 4));
  const monthIdx = Number(clean.slice(4, 6)) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11) {
    return 0;
  }
  return Date.UTC(year, monthIdx + 1, 1, 0, 0, 0, 0) - 1;
}

export function isMonthMatured(monthKey: string, holdDays: number, nowMs = Date.now()): boolean {
  const endMs = getMonthEndMs(monthKey);
  if (!endMs) return false;
  const safeHold = Math.max(0, Math.min(90, Number(holdDays) || 0));
  return nowMs >= endMs + safeHold * 86400000;
}

/**
 * Returns required active listening seconds before a play qualifies for payment.
 * Tracks/clips >= 30s require `minListenSeconds` (default 30s).
 * Shorter clips (e.g. 15s-29s) require 80% of duration (minimum 15s for >=15s clips).
 */
export function getRequiredListenSeconds(
  trackDurationSeconds: number,
  clipDurationSeconds?: number,
  configMinSeconds = DEFAULT_MUSIC_MONETIZATION_CONFIG.minListenSeconds
): number {
  const safeMin = Math.max(10, Math.min(180, Number(configMinSeconds) || 30));
  const effectiveDuration =
    clipDurationSeconds && clipDurationSeconds > 0
      ? Math.min(Math.max(1, trackDurationSeconds || clipDurationSeconds), clipDurationSeconds)
      : Math.max(1, trackDurationSeconds || safeMin);
  if (effectiveDuration >= safeMin) return safeMin;
  return Math.max(1, Math.min(effectiveDuration, Math.ceil(effectiveDuration * 0.8)));
}

export function normalizeMusicMonetizationConfig(
  raw?: Partial<MusicMonetizationConfig> | null
): MusicMonetizationConfig {
  const d = DEFAULT_MUSIC_MONETIZATION_CONFIG;
  const clampNum = (v: unknown, fallback: number, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    id: 'default',
    model: raw?.model === 'revenue_pool' ? 'revenue_pool' : 'fixed_capped',
    creatorSharePct: Math.round(clampNum(raw?.creatorSharePct, d.creatorSharePct, 0, 95) * 10) / 10,
    streamRateUsd: Math.round(clampNum(raw?.streamRateUsd, d.streamRateUsd, 0, 0.05) * 100000) / 100000,
    postUseBonusUsd: Math.round(clampNum(raw?.postUseBonusUsd, d.postUseBonusUsd, 0, 0.5) * 100000) / 100000,
    monthlyRevenuePoolUsd: Math.round(clampNum(raw?.monthlyRevenuePoolUsd, d.monthlyRevenuePoolUsd, 0, 1000000) * 100) / 100,
    monthlyBudgetCapUsd: Math.round(clampNum(raw?.monthlyBudgetCapUsd, d.monthlyBudgetCapUsd, 0, 1000000) * 100) / 100,
    maxCreatorMonthlyUsd: Math.round(clampNum(raw?.maxCreatorMonthlyUsd, d.maxCreatorMonthlyUsd, 0, 100000) * 100) / 100,
    minListenSeconds: Math.round(clampNum(raw?.minListenSeconds, d.minListenSeconds, 10, 180)),
    maxPaidPlaysPerUserPerTrackPerDay: Math.round(clampNum(raw?.maxPaidPlaysPerUserPerTrackPerDay, d.maxPaidPlaysPerUserPerTrackPerDay, 1, 5)),
    maxPaidPlaysPerUserPerDay: Math.round(clampNum(raw?.maxPaidPlaysPerUserPerDay, d.maxPaidPlaysPerUserPerDay, 1, 200)),
    maxPaidUsesPerUserPerDay: Math.round(clampNum(raw?.maxPaidUsesPerUserPerDay, d.maxPaidUsesPerUserPerDay, 1, 20)),
    maxPaidUsesPerTrackPerMonth: Math.round(clampNum(raw?.maxPaidUsesPerTrackPerMonth, d.maxPaidUsesPerTrackPerMonth, 0, 5000)),
    holdDays: Math.round(clampNum(raw?.holdDays, d.holdDays, 0, 90)),
    minPayoutThresholdUsd: Math.round(clampNum(raw?.minPayoutThresholdUsd, d.minPayoutThresholdUsd, 5, 500) * 100) / 100,
    payoutsPaused: Boolean(raw?.payoutsPaused),
    requireVerifiedAccount: raw?.requireVerifiedAccount !== false,
    blockSelfPlays: raw?.blockSelfPlays !== false,
    updatedBy: raw?.updatedBy ? String(raw.updatedBy) : undefined,
    updatedAtMs: Math.max(0, Number(raw?.updatedAtMs) || 0),
  };
}

export function computeEffectiveMonetizationRates(params: {
  config?: Partial<MusicMonetizationConfig> | null;
  totalQualifiedPlays: number;
  totalQualifiedUses: number;
}): {
  streamRateUsd: number;
  postUseBonusUsd: number;
  creatorSharePct: number;
  platformSharePct: number;
  capApplied: boolean;
} {
  const cfg = normalizeMusicMonetizationConfig(params.config);
  const creatorSharePct = cfg.creatorSharePct;
  const platformSharePct = Math.round((100 - creatorSharePct) * 10) / 10;
  const plays = Math.max(0, Number(params.totalQualifiedPlays) || 0);
  const uses = Math.max(0, Number(params.totalQualifiedUses) || 0);

  if (cfg.model === 'revenue_pool') {
    // Post bonuses weigh 5x a single qualified stream inside the pool when both exist
    const units = plays + uses * 5;
    if (units <= 0 || cfg.monthlyRevenuePoolUsd <= 0) {
      return {
        streamRateUsd: 0,
        postUseBonusUsd: 0,
        creatorSharePct,
        platformSharePct,
        capApplied: false,
      };
    }
    const unitRate = cfg.monthlyRevenuePoolUsd / units;
    return {
      streamRateUsd: Math.round(unitRate * 1000000) / 1000000,
      postUseBonusUsd: Math.round(unitRate * 5 * 1000000) / 1000000,
      creatorSharePct,
      platformSharePct,
      capApplied: false,
    };
  }

  // Fixed rate with hard monthly budget ceiling so gross payouts can never exceed budget
  const uncappedGross = plays * cfg.streamRateUsd + uses * cfg.postUseBonusUsd;
  if (cfg.monthlyBudgetCapUsd > 0 && uncappedGross > cfg.monthlyBudgetCapUsd) {
    const scale = cfg.monthlyBudgetCapUsd / uncappedGross;
    return {
      streamRateUsd: Math.round(cfg.streamRateUsd * scale * 1000000) / 1000000,
      postUseBonusUsd: Math.round(cfg.postUseBonusUsd * scale * 1000000) / 1000000,
      creatorSharePct,
      platformSharePct,
      capApplied: true,
    };
  }

  return {
    streamRateUsd: cfg.streamRateUsd,
    postUseBonusUsd: cfg.postUseBonusUsd,
    creatorSharePct,
    platformSharePct,
    capApplied: false,
  };
}

const CURRENCY_PER_USD: Record<StudioCurrency, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.36,
  GHS: 15.2,
  NGN: 1550,
  KES: 129,
  ZAR: 18.1,
};

export function convertUsdToCurrency(amountUsd: number, currency: StudioCurrency): number {
  const rate = CURRENCY_PER_USD[currency] ?? 1;
  return Math.round(Math.max(0, amountUsd) * rate * 100) / 100;
}

export function convertCurrencyToUsd(amount: number, currency: StudioCurrency): number {
  const rate = CURRENCY_PER_USD[currency] ?? 1;
  return Math.round((Math.max(0, amount) / rate) * 100) / 100;
}

export function formatStudioMoney(amount: number, currency: StudioCurrency): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0);
  } catch {
    return `${currency} ${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
  }
}

export interface TrackStreamMetrics {
  track: MusicTrack;
  rawPlays: number;
  qualifiedPlays: number;
  qualifiedUses: number;
  legacyUnverifiedPlays: number;
  verifiedFeedPlays: number;
  postAttachments: number;
  postEngagement: number;
  verificationRatePct: number;
  estimatedGrossUsd: number;
  platformFeeUsd: number;
  creatorPoolUsd: number;
  ownerSharePct: number;
  ownerNetUsd: number;
  matureOwnerNetUsd: number;
  pendingHoldOwnerNetUsd: number;
}

export function resolveOwnerMasterSharePct(
  track: MusicTrack,
  splitSheetByTrackId: Map<string, MusicSplitSheet>,
  ownerEmail?: string
): number {
  const sheet = splitSheetByTrackId.get(track.id);
  if (!sheet || sheet.entries.length === 0) return 100;
  const cleanEmail = normalizeCollaboratorEmail(ownerEmail || '');
  const ownerEntry =
    sheet.entries.find((e) => e.isOwner) ||
    (cleanEmail
      ? sheet.entries.find((e) => normalizeCollaboratorEmail(e.email) === cleanEmail)
      : undefined);
  if (!ownerEntry) return 100;
  return Math.max(0, Math.min(100, Number(ownerEntry.masterPct) || 0));
}

export function computeTrackStreamAndRevenueMetrics(params: {
  tracks: ReadonlyArray<MusicTrack>;
  posts: ReadonlyArray<MusicPostUsage>;
  splitSheets: ReadonlyArray<MusicSplitSheet>;
  ownerEmail?: string;
  monetizationConfig?: Partial<MusicMonetizationConfig> | null;
  trackMonths?: ReadonlyArray<MusicTrackMonthStat>;
  nowMs?: number;
}): {
  rows: TrackStreamMetrics[];
  totalRawPlays: number;
  totalQualifiedPlays: number;
  totalQualifiedUses: number;
  totalLegacyUnverifiedPlays: number;
  totalVerifiedFeedPlays: number;
  totalPostEngagement: number;
  verificationRatePct: number;
  grossUsd: number;
  platformFeeUsd: number;
  creatorPoolUsd: number;
  ownerNetUsd: number;
  matureOwnerNetUsd: number;
  pendingHoldOwnerNetUsd: number;
  collaboratorAllocatedUsd: number;
  effectiveStreamRateUsd: number;
  effectivePostUseBonusUsd: number;
  creatorSharePct: number;
  platformSharePct: number;
  capApplied: boolean;
  creatorMonthlyCapApplied: boolean;
  holdDays: number;
  payoutsPaused: boolean;
  minPayoutThresholdUsd: number;
  model: MusicMonetizationConfig['model'];
} {
  const cfg = normalizeMusicMonetizationConfig(params.monetizationConfig);
  const nowMs = params.nowMs ?? Date.now();
  const splitMap = new Map<string, MusicSplitSheet>();
  for (const sheet of params.splitSheets) {
    splitMap.set(sheet.trackId, sheet);
  }

  const postsByTrack = new Map<string, MusicPostUsage[]>();
  for (const post of params.posts) {
    const list = postsByTrack.get(post.trackId) || [];
    list.push(post);
    postsByTrack.set(post.trackId, list);
  }

  const monthsByTrack = new Map<string, MusicTrackMonthStat[]>();
  for (const stat of params.trackMonths || []) {
    const list = monthsByTrack.get(stat.trackId) || [];
    list.push(stat);
    monthsByTrack.set(stat.trackId, list);
  }

  // First pass: gather verified qualified plays & uses strictly from server-enforced counters
  const preliminary = params.tracks.map((track) => {
    const rawPlays = Math.max(0, Number(track.playCount) || 0);
    const attachedPosts = postsByTrack.get(track.id) || [];
    const postEngagement = attachedPosts.reduce(
      (sum, p) => sum + (p.likesCount || 0) + (p.commentsCount || 0),
      0
    );
    const postAttachments = Math.max(Number(track.useCount) || 0, attachedPosts.length);

    const status = track.status || (track.isLegacy ? 'approved' : 'pending');
    const isMonetizableStatus = status === 'approved' || Boolean(track.isLegacy);

    const trackMonthList = monthsByTrack.get(track.id) || [];
    const monthQualifiedPlays = trackMonthList.reduce(
      (sum, s) => sum + Math.max(0, Number(s.qualifiedPlays) || 0),
      0
    );
    const monthQualifiedUses = trackMonthList.reduce(
      (sum, s) => sum + Math.max(0, Number(s.qualifiedUses) || 0),
      0
    );

    const qualifiedPlays = isMonetizableStatus
      ? Math.max(0, Number(track.qualifiedPlayCount) || 0, monthQualifiedPlays)
      : 0;
    const rawQualifiedUses = isMonetizableStatus
      ? Math.max(0, Number(track.qualifiedUseCount) || 0, monthQualifiedUses)
      : 0;
    // Cap paid post bonuses per track per month across active month docs (or hard ceiling when no month docs)
    const qualifiedUses =
      cfg.maxPaidUsesPerTrackPerMonth > 0 && trackMonthList.length === 0
        ? Math.min(rawQualifiedUses, cfg.maxPaidUsesPerTrackPerMonth)
        : rawQualifiedUses;

    const legacyUnverifiedPlays = Math.max(0, rawPlays - qualifiedPlays);

    return {
      track,
      rawPlays,
      qualifiedPlays,
      qualifiedUses,
      legacyUnverifiedPlays,
      attachedPosts,
      postEngagement,
      postAttachments,
      isMonetizableStatus,
      trackMonthList,
    };
  });

  const totalQualifiedPlays = preliminary.reduce((s, r) => s + r.qualifiedPlays, 0);
  const totalQualifiedUses = preliminary.reduce((s, r) => s + r.qualifiedUses, 0);
  const effectiveRates = computeEffectiveMonetizationRates({
    config: cfg,
    totalQualifiedPlays,
    totalQualifiedUses,
  });

  // Track creator earnings per month to apply `maxCreatorMonthlyUsd` ceiling cleanly
  let creatorMonthlyCapApplied = false;
  const rows: TrackStreamMetrics[] = preliminary.map((item) => {
    const {
      track,
      rawPlays,
      qualifiedPlays,
      qualifiedUses,
      legacyUnverifiedPlays,
      postEngagement,
      postAttachments,
      isMonetizableStatus,
      trackMonthList,
    } = item;

    const verifiedFeedPlays = isMonetizableStatus
      ? Math.min(qualifiedPlays, postEngagement + postAttachments)
      : 0;
    const verificationRatePct =
      rawPlays > 0 ? Math.min(100, Math.round((qualifiedPlays / rawPlays) * 1000) / 10) : 0;

    let estimatedGrossUsd = 0;
    let matureGrossUsd = 0;
    let pendingGrossUsd = 0;

    if (isMonetizableStatus) {
      if (trackMonthList.length > 0) {
        let accountedPlays = 0;
        let accountedUses = 0;
        for (const stat of trackMonthList) {
          const mp = Math.max(0, Number(stat.qualifiedPlays) || 0);
          const mu = Math.min(
            Math.max(0, Number(stat.qualifiedUses) || 0),
            cfg.maxPaidUsesPerTrackPerMonth > 0
              ? cfg.maxPaidUsesPerTrackPerMonth
              : Number.MAX_SAFE_INTEGER
          );
          accountedPlays += mp;
          accountedUses += mu;
          let monthGross =
            mp * effectiveRates.streamRateUsd + mu * effectiveRates.postUseBonusUsd;
          if (cfg.maxCreatorMonthlyUsd > 0 && monthGross > cfg.maxCreatorMonthlyUsd) {
            monthGross = cfg.maxCreatorMonthlyUsd;
            creatorMonthlyCapApplied = true;
          }
          if (isMonthMatured(stat.monthKey, cfg.holdDays, nowMs)) {
            matureGrossUsd += monthGross;
          } else {
            pendingGrossUsd += monthGross;
          }
        }
        const extraPlays = Math.max(0, qualifiedPlays - accountedPlays);
        const extraUses = Math.max(0, qualifiedUses - accountedUses);
        if (extraPlays > 0 || extraUses > 0) {
          const extraGross =
            extraPlays * effectiveRates.streamRateUsd +
            extraUses * effectiveRates.postUseBonusUsd;
          const isOld =
            Boolean(track.lastQualifiedAtMs) &&
            nowMs - Number(track.lastQualifiedAtMs) >= cfg.holdDays * 86400000;
          if (isOld) matureGrossUsd += extraGross;
          else pendingGrossUsd += extraGross;
        }
        estimatedGrossUsd = Math.round((matureGrossUsd + pendingGrossUsd) * 100) / 100;
      } else {
        let gross =
          qualifiedPlays * effectiveRates.streamRateUsd +
          qualifiedUses * effectiveRates.postUseBonusUsd;
        if (cfg.maxCreatorMonthlyUsd > 0 && gross > cfg.maxCreatorMonthlyUsd) {
          gross = cfg.maxCreatorMonthlyUsd;
          creatorMonthlyCapApplied = true;
        }
        estimatedGrossUsd = Math.round(gross * 100) / 100;
        const refMs = track.lastQualifiedAtMs || track.updatedAtMs || track.createdAtMs;
        if (cfg.holdDays <= 0 || (refMs > 0 && nowMs - refMs >= cfg.holdDays * 86400000)) {
          matureGrossUsd = estimatedGrossUsd;
        } else {
          pendingGrossUsd = estimatedGrossUsd;
        }
      }
    }

    const platformFeeUsd =
      Math.round(((estimatedGrossUsd * effectiveRates.platformSharePct) / 100) * 100) / 100;
    const creatorPoolUsd = Math.max(
      0,
      Math.round((estimatedGrossUsd - platformFeeUsd) * 100) / 100
    );
    const ownerSharePct = resolveOwnerMasterSharePct(track, splitMap, params.ownerEmail);
    const ownerNetUsd = Math.round(((creatorPoolUsd * ownerSharePct) / 100) * 100) / 100;

    const netRatio = estimatedGrossUsd > 0 ? ownerNetUsd / estimatedGrossUsd : 0;
    const matureOwnerNetUsd = Math.round(matureGrossUsd * netRatio * 100) / 100;
    const pendingHoldOwnerNetUsd = Math.max(
      0,
      Math.round((ownerNetUsd - matureOwnerNetUsd) * 100) / 100
    );

    return {
      track,
      rawPlays,
      qualifiedPlays,
      qualifiedUses,
      legacyUnverifiedPlays,
      verifiedFeedPlays,
      postAttachments,
      postEngagement,
      verificationRatePct,
      estimatedGrossUsd,
      platformFeeUsd,
      creatorPoolUsd,
      ownerSharePct,
      ownerNetUsd,
      matureOwnerNetUsd,
      pendingHoldOwnerNetUsd,
    };
  });

  rows.sort(
    (a, b) =>
      b.qualifiedPlays - a.qualifiedPlays ||
      b.rawPlays - a.rawPlays ||
      b.postAttachments - a.postAttachments ||
      b.track.createdAtMs - a.track.createdAtMs
  );

  const totalRawPlays = rows.reduce((s, r) => s + r.rawPlays, 0);
  const totalLegacyUnverifiedPlays = rows.reduce((s, r) => s + r.legacyUnverifiedPlays, 0);
  const totalVerifiedFeedPlays = rows.reduce((s, r) => s + r.verifiedFeedPlays, 0);
  const totalPostEngagement = rows.reduce((s, r) => s + r.postEngagement, 0);
  const verificationRatePct =
    totalRawPlays > 0
      ? Math.round((totalQualifiedPlays / totalRawPlays) * 1000) / 10
      : 0;
  const grossUsd = Math.round(rows.reduce((s, r) => s + r.estimatedGrossUsd, 0) * 100) / 100;
  const platformFeeUsd = Math.round(rows.reduce((s, r) => s + r.platformFeeUsd, 0) * 100) / 100;
  const creatorPoolUsd = Math.max(0, Math.round((grossUsd - platformFeeUsd) * 100) / 100);
  const ownerNetUsd = Math.round(rows.reduce((s, r) => s + r.ownerNetUsd, 0) * 100) / 100;
  const matureOwnerNetUsd =
    Math.round(rows.reduce((s, r) => s + r.matureOwnerNetUsd, 0) * 100) / 100;
  const pendingHoldOwnerNetUsd = Math.max(
    0,
    Math.round((ownerNetUsd - matureOwnerNetUsd) * 100) / 100
  );
  const collaboratorAllocatedUsd = Math.max(
    0,
    Math.round((creatorPoolUsd - ownerNetUsd) * 100) / 100
  );

  return {
    rows,
    totalRawPlays,
    totalQualifiedPlays,
    totalQualifiedUses,
    totalLegacyUnverifiedPlays,
    totalVerifiedFeedPlays,
    totalPostEngagement,
    verificationRatePct,
    grossUsd,
    platformFeeUsd,
    creatorPoolUsd,
    ownerNetUsd,
    matureOwnerNetUsd,
    pendingHoldOwnerNetUsd,
    collaboratorAllocatedUsd,
    effectiveStreamRateUsd: effectiveRates.streamRateUsd,
    effectivePostUseBonusUsd: effectiveRates.postUseBonusUsd,
    creatorSharePct: effectiveRates.creatorSharePct,
    platformSharePct: effectiveRates.platformSharePct,
    capApplied: effectiveRates.capApplied,
    creatorMonthlyCapApplied,
    holdDays: cfg.holdDays,
    payoutsPaused: cfg.payoutsPaused,
    minPayoutThresholdUsd: cfg.minPayoutThresholdUsd,
    model: cfg.model,
  };
}

export function computeWalletSummaryUsd(params: {
  ownerNetUsd: number;
  matureOwnerNetUsd?: number;
  pendingHoldOwnerNetUsd?: number;
  payouts: ReadonlyArray<MusicPayoutRecord>;
}): {
  lifetimeNetUsd: number;
  matureNetUsd: number;
  pendingHoldUsd: number;
  paidOutUsd: number;
  pendingWithdrawalsUsd: number;
  availableBalanceUsd: number;
} {
  let paidOutUsd = 0;
  let pendingWithdrawalsUsd = 0;
  for (const payout of params.payouts) {
    const usd = convertCurrencyToUsd(payout.amount, payout.currency);
    if (payout.status === 'paid') paidOutUsd += usd;
    else if (payout.status === 'requested' || payout.status === 'processing') {
      pendingWithdrawalsUsd += usd;
    }
  }
  paidOutUsd = Math.round(paidOutUsd * 100) / 100;
  pendingWithdrawalsUsd = Math.round(pendingWithdrawalsUsd * 100) / 100;
  const matureNetUsd =
    typeof params.matureOwnerNetUsd === 'number'
      ? params.matureOwnerNetUsd
      : params.ownerNetUsd;
  const pendingHoldUsd =
    typeof params.pendingHoldOwnerNetUsd === 'number'
      ? params.pendingHoldOwnerNetUsd
      : Math.max(0, Math.round((params.ownerNetUsd - matureNetUsd) * 100) / 100);
  const availableBalanceUsd = Math.max(
    0,
    Math.round((matureNetUsd - paidOutUsd - pendingWithdrawalsUsd) * 100) / 100
  );

  return {
    lifetimeNetUsd: params.ownerNetUsd,
    matureNetUsd,
    pendingHoldUsd,
    paidOutUsd,
    pendingWithdrawalsUsd,
    availableBalanceUsd,
  };
}

export interface PostAnalyticsSummary {
  totalPosts: number;
  uniqueTracksUsed: number;
  totalLikes: number;
  totalComments: number;
  totalEngagement: number;
  avgClipDurationSec: number;
  byMediaType: Record<MusicPostMediaType, number>;
  topTracksByUsage: Array<{
    trackId: string;
    trackTitle: string;
    trackArtist: string;
    trackCoverUrl: string;
    postsCount: number;
    likesCount: number;
    commentsCount: number;
    engagement: number;
    avgClipDurationSec: number;
  }>;
  topPosts: MusicPostUsage[];
}

export function computePostAnalyticsSummary(
  posts: ReadonlyArray<MusicPostUsage>
): PostAnalyticsSummary {
  const byMediaType: Record<MusicPostMediaType, number> = {
    photo: 0,
    video: 0,
    text: 0,
    audio: 0,
  };

  let totalLikes = 0;
  let totalComments = 0;
  let totalClipDur = 0;

  const trackMap = new Map<
    string,
    {
      trackId: string;
      trackTitle: string;
      trackArtist: string;
      trackCoverUrl: string;
      postsCount: number;
      likesCount: number;
      commentsCount: number;
      clipDurSum: number;
    }
  >();

  for (const post of posts) {
    byMediaType[post.mediaType] = (byMediaType[post.mediaType] || 0) + 1;
    totalLikes += post.likesCount || 0;
    totalComments += post.commentsCount || 0;
    totalClipDur += Math.max(1, post.clipDurationSeconds || 30);

    const prev = trackMap.get(post.trackId) || {
      trackId: post.trackId,
      trackTitle: post.trackTitle,
      trackArtist: post.trackArtist,
      trackCoverUrl: post.trackCoverUrl,
      postsCount: 0,
      likesCount: 0,
      commentsCount: 0,
      clipDurSum: 0,
    };
    prev.postsCount += 1;
    prev.likesCount += post.likesCount || 0;
    prev.commentsCount += post.commentsCount || 0;
    prev.clipDurSum += Math.max(1, post.clipDurationSeconds || 30);
    trackMap.set(post.trackId, prev);
  }

  const topTracksByUsage = Array.from(trackMap.values())
    .map((item) => ({
      trackId: item.trackId,
      trackTitle: item.trackTitle,
      trackArtist: item.trackArtist,
      trackCoverUrl: item.trackCoverUrl,
      postsCount: item.postsCount,
      likesCount: item.likesCount,
      commentsCount: item.commentsCount,
      engagement: item.likesCount + item.commentsCount,
      avgClipDurationSec: Math.round(item.clipDurSum / Math.max(1, item.postsCount)),
    }))
    .sort((a, b) => b.postsCount - a.postsCount || b.engagement - a.engagement);

  const topPosts = [...posts]
    .sort(
      (a, b) =>
        b.likesCount + b.commentsCount * 2 - (a.likesCount + a.commentsCount * 2) ||
        b.createdAtMs - a.createdAtMs
    )
    .slice(0, 10);

  return {
    totalPosts: posts.length,
    uniqueTracksUsed: trackMap.size,
    totalLikes,
    totalComments,
    totalEngagement: totalLikes + totalComments,
    avgClipDurationSec:
      posts.length > 0 ? Math.round(totalClipDur / posts.length) : 0,
    byMediaType,
    topTracksByUsage,
    topPosts,
  };
}

export const MANAGER_ROLE_OPTIONS: ReadonlyArray<{
  value: MusicManagerRole;
  label: string;
  description: string;
}> = [
  {
    value: 'admin',
    label: 'Studio Admin',
    description: 'Full access to catalog, releases, analytics, and team settings.',
  },
  {
    value: 'catalog_manager',
    label: 'Catalog Manager',
    description: 'Upload songs, manage releases, artists, and collaborations.',
  },
  {
    value: 'finance_manager',
    label: 'Finance Manager',
    description: 'Manage revenue split sheets, earnings reports, and wallet.',
  },
  {
    value: 'analytics_viewer',
    label: 'Analytics Viewer',
    description: 'Read-only access to streams, post analytics, and performance.',
  },
];

export function formatManagerRoleLabel(role: MusicManagerRole): string {
  return MANAGER_ROLE_OPTIONS.find((r) => r.value === role)?.label || 'Team member';
}

export function validateManagerInviteFields(params: {
  name: string;
  email: string;
  ownerEmail?: string;
  existingEmails?: ReadonlyArray<string>;
  editingManagerId?: string;
}): {
  valid: boolean;
  errors: { name?: string; email?: string };
} {
  const errors: { name?: string; email?: string } = {};
  const cleanName = params.name.trim();
  const cleanEmail = normalizeCollaboratorEmail(params.email);

  if (!cleanName) {
    errors.name = 'Enter the team member’s name.';
  } else if (cleanName.length > 80) {
    errors.name = 'Name must be 80 characters or fewer.';
  }

  if (!cleanEmail) {
    errors.email = 'Enter their email address.';
  } else if (!isValidEmail(cleanEmail)) {
    errors.email = 'Enter a valid email address (e.g. manager@label.com).';
  } else if (params.ownerEmail && normalizeCollaboratorEmail(params.ownerEmail) === cleanEmail) {
    errors.email = 'You are already the owner of this Music Studio.';
  } else if (
    !params.editingManagerId &&
    params.existingEmails?.some((e) => normalizeCollaboratorEmail(e) === cleanEmail)
  ) {
    errors.email = 'This team member already has an invite or active role.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function formatPayoutMethodTypeLabel(type: MusicPayoutMethodType): string {
  if (type === 'bank') return 'Bank transfer';
  if (type === 'mobile_money') return 'Mobile Money';
  if (type === 'paypal') return 'PayPal';
  return 'Wise';
}

export function validatePayoutMethodFields(params: {
  label: string;
  accountHolder: string;
  institutionName?: string;
  accountLast4?: string;
}): {
  valid: boolean;
  errors: {
    label?: string;
    accountHolder?: string;
    accountLast4?: string;
  };
} {
  const errors: {
    label?: string;
    accountHolder?: string;
    accountLast4?: string;
  } = {};

  const cleanLabel = params.label.trim();
  const cleanHolder = params.accountHolder.trim();
  const cleanLast4 = (params.accountLast4 || '').trim();

  if (!cleanLabel) {
    errors.label = 'Enter a nickname for this payout method (e.g. Primary Checking).';
  } else if (cleanLabel.length > 80) {
    errors.label = 'Nickname must be 80 characters or fewer.';
  }

  if (!cleanHolder) {
    errors.accountHolder = 'Enter the legal account holder name.';
  } else if (cleanHolder.length > 80) {
    errors.accountHolder = 'Account holder name must be 80 characters or fewer.';
  }

  if (cleanLast4 && !/^[a-zA-Z0-9]{2,8}$/.test(cleanLast4)) {
    errors.accountLast4 = 'Use only 2–8 trailing digits or characters (never enter full card/PIN).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validatePayoutRequestFields(params: {
  amountRaw: string;
  availableBalanceCurrency: number;
  methodId: string;
  currency: StudioCurrency;
}): {
  valid: boolean;
  amount: number;
  errors: { amount?: string; methodId?: string };
} {
  const errors: { amount?: string; methodId?: string } = {};
  const minCurrency = convertUsdToCurrency(MIN_PAYOUT_THRESHOLD_USD, params.currency);

  if (!params.methodId.trim()) {
    errors.methodId = 'Select or add a payout destination first.';
  }

  const parsed = Number(params.amountRaw);
  if (!params.amountRaw.trim() || !Number.isFinite(parsed) || parsed <= 0) {
    errors.amount = 'Enter a withdrawal amount greater than 0.';
  } else if (parsed > params.availableBalanceCurrency + 0.001) {
    errors.amount = `Amount exceeds your available balance (${formatStudioMoney(
      params.availableBalanceCurrency,
      params.currency
    )}).`;
  } else if (parsed < minCurrency) {
    errors.amount = `Minimum payout is ${formatStudioMoney(minCurrency, params.currency)}.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    amount: Number.isFinite(parsed) ? Math.round(Math.max(0, parsed) * 100) / 100 : 0,
    errors,
  };
}

export function buildCsvReport(headers: string[], rows: Array<Array<string | number>>): string {
  const escape = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escape).join(',')];
  for (const row of rows) {
    lines.push(row.map(escape).join(','));
  }
  return lines.join('\n');
}
