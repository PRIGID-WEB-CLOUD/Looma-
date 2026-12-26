import type {
  MusicManagerRole,
  MusicPayoutMethodType,
  MusicPayoutRecord,
  MusicPostMediaType,
  MusicPostUsage,
  MusicSplitSheet,
  MusicTrack,
  StudioCurrency,
} from '../types/music';
import { isValidEmail, normalizeCollaboratorEmail } from './musicSplitsLogic';

export const DEFAULT_VERIFIED_STREAM_RATE_USD = 0.004;
export const DEFAULT_POST_USE_BONUS_USD = 0.025;
export const MIN_PAYOUT_THRESHOLD_USD = 10;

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
  verifiedFeedPlays: number;
  postAttachments: number;
  postEngagement: number;
  verificationRatePct: number;
  estimatedGrossUsd: number;
  ownerSharePct: number;
  ownerNetUsd: number;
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
}): {
  rows: TrackStreamMetrics[];
  totalRawPlays: number;
  totalQualifiedPlays: number;
  totalVerifiedFeedPlays: number;
  totalPostEngagement: number;
  verificationRatePct: number;
  grossUsd: number;
  ownerNetUsd: number;
  collaboratorAllocatedUsd: number;
} {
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

  const rows: TrackStreamMetrics[] = params.tracks.map((track) => {
    const rawPlays = Math.max(0, Number(track.playCount) || 0);
    const attachedPosts = postsByTrack.get(track.id) || [];
    const postEngagement = attachedPosts.reduce(
      (sum, p) => sum + (p.likesCount || 0) + (p.commentsCount || 0),
      0
    );
    const postAttachments = Math.max(Number(track.useCount) || 0, attachedPosts.length);

    // Qualified plays represent verified >= 15s listening sessions; rejected/removed tracks earn 0 verified streams
    const status = track.status || (track.isLegacy ? 'approved' : 'pending');
    const isMonetizableStatus = status === 'approved' || Boolean(track.isLegacy);
    const qualifiedPlays = isMonetizableStatus ? rawPlays : 0;

    // Feed-verified plays come directly from published Looma posts (clip engagements + attached placements)
    const verifiedFeedPlays = isMonetizableStatus
      ? Math.min(qualifiedPlays, postEngagement + postAttachments)
      : 0;

    const verificationRatePct =
      rawPlays > 0 ? Math.min(100, Math.round((qualifiedPlays / rawPlays) * 1000) / 10) : 0;

    const estimatedGrossUsd = isMonetizableStatus
      ? Math.round(
          (qualifiedPlays * DEFAULT_VERIFIED_STREAM_RATE_USD +
            postAttachments * DEFAULT_POST_USE_BONUS_USD) *
            100
        ) / 100
      : 0;

    const ownerSharePct = resolveOwnerMasterSharePct(track, splitMap, params.ownerEmail);
    const ownerNetUsd = Math.round(((estimatedGrossUsd * ownerSharePct) / 100) * 100) / 100;

    return {
      track,
      rawPlays,
      qualifiedPlays,
      verifiedFeedPlays,
      postAttachments,
      postEngagement,
      verificationRatePct,
      estimatedGrossUsd,
      ownerSharePct,
      ownerNetUsd,
    };
  });

  rows.sort(
    (a, b) =>
      b.qualifiedPlays - a.qualifiedPlays ||
      b.postAttachments - a.postAttachments ||
      b.track.createdAtMs - a.track.createdAtMs
  );

  const totalRawPlays = rows.reduce((s, r) => s + r.rawPlays, 0);
  const totalQualifiedPlays = rows.reduce((s, r) => s + r.qualifiedPlays, 0);
  const totalVerifiedFeedPlays = rows.reduce((s, r) => s + r.verifiedFeedPlays, 0);
  const totalPostEngagement = rows.reduce((s, r) => s + r.postEngagement, 0);
  const verificationRatePct =
    totalRawPlays > 0
      ? Math.round((totalQualifiedPlays / totalRawPlays) * 1000) / 10
      : 0;
  const grossUsd = Math.round(rows.reduce((s, r) => s + r.estimatedGrossUsd, 0) * 100) / 100;
  const ownerNetUsd = Math.round(rows.reduce((s, r) => s + r.ownerNetUsd, 0) * 100) / 100;
  const collaboratorAllocatedUsd = Math.max(
    0,
    Math.round((grossUsd - ownerNetUsd) * 100) / 100
  );

  return {
    rows,
    totalRawPlays,
    totalQualifiedPlays,
    totalVerifiedFeedPlays,
    totalPostEngagement,
    verificationRatePct,
    grossUsd,
    ownerNetUsd,
    collaboratorAllocatedUsd,
  };
}

export function computeWalletSummaryUsd(params: {
  ownerNetUsd: number;
  payouts: ReadonlyArray<MusicPayoutRecord>;
}): {
  lifetimeNetUsd: number;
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
  const availableBalanceUsd = Math.max(
    0,
    Math.round((params.ownerNetUsd - paidOutUsd - pendingWithdrawalsUsd) * 100) / 100
  );

  return {
    lifetimeNetUsd: params.ownerNetUsd,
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
