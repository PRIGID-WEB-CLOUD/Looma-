import type {
  MusicMonetizationConfig,
  MusicPayoutMethod,
  MusicPayoutMethodType,
  MusicPayoutRecord,
  MusicPayoutSchedule,
  MusicPostUsage,
  MusicSplitSheet,
  MusicTaxEntityType,
  MusicTaxProfile,
  MusicTrack,
  MusicTrackMonthStat,
  StudioCurrency,
  StudioLedgerEntry,
} from '../types/music';
import {
  MIN_PAYOUT_THRESHOLD_USD,
  buildCsvReport,
  computeTrackStreamAndRevenueMetrics,
  convertCurrencyToUsd,
  convertUsdToCurrency,
  formatPayoutMethodTypeLabel,
  formatStudioMoney,
} from './musicStudioAnalytics';
import { isValidEmail, normalizeCollaboratorEmail } from './musicSplitsLogic';

export interface PayoutFeeSchedule {
  pctRate: number;
  minUsd: number;
  maxUsd: number;
  etaLabel: string;
  rails: string[];
}

export const PAYOUT_FEE_SCHEDULE: Record<MusicPayoutMethodType, PayoutFeeSchedule> = {
  bank: {
    pctRate: 0.015,
    minUsd: 1.0,
    maxUsd: 15.0,
    etaLabel: '2–5 business days',
    rails: ['Local Bank', 'ACH', 'SEPA', 'SWIFT Wire'],
  },
  mobile_money: {
    pctRate: 0.01,
    minUsd: 0.25,
    maxUsd: 5.0,
    etaLabel: 'Same day – 24 hours',
    rails: ['MTN MoMo', 'Telecel Cash', 'AirtelTigo Money', 'M-Pesa'],
  },
  paypal: {
    pctRate: 0.02,
    minUsd: 0.5,
    maxUsd: 10.0,
    etaLabel: '1–2 business days',
    rails: ['PayPal Payouts'],
  },
  wise: {
    pctRate: 0.0065,
    minUsd: 0.5,
    maxUsd: 8.0,
    etaLabel: '1–2 business days',
    rails: ['Wise Balance', 'Wise Local Rail'],
  },
};

export const PAYOUT_THRESHOLD_PRESETS_USD = [10, 25, 50, 100, 250, 500];

export function computePayoutFeeUsd(
  amountUsd: number,
  methodType: MusicPayoutMethodType
): number {
  const safe = Math.max(0, Number.isFinite(amountUsd) ? amountUsd : 0);
  if (safe <= 0) return 0;
  const schedule = PAYOUT_FEE_SCHEDULE[methodType] || PAYOUT_FEE_SCHEDULE.bank;
  const raw = safe * schedule.pctRate;
  const clamped = Math.min(schedule.maxUsd, Math.max(schedule.minUsd, raw));
  return Math.round(Math.min(safe, clamped) * 100) / 100;
}

export function computePayoutBreakdown(params: {
  grossAmount: number;
  currency: StudioCurrency;
  methodType: MusicPayoutMethodType;
  taxProfile?: MusicTaxProfile | null;
}): {
  grossAmount: number;
  feeAmount: number;
  taxWithheldAmount: number;
  netAmount: number;
  exchangeRateToUsd: number;
  feePctDisplay: string;
  etaLabel: string;
} {
  const grossAmount = Math.round(Math.max(0, Number(params.grossAmount) || 0) * 100) / 100;
  const grossUsd = convertCurrencyToUsd(grossAmount, params.currency);
  const exchangeRateToUsd =
    grossAmount > 0 ? Math.round((grossUsd / grossAmount) * 1000000) / 1000000 : 1;

  const feeUsd = computePayoutFeeUsd(grossUsd, params.methodType);
  const feeAmount = Math.min(grossAmount, convertUsdToCurrency(feeUsd, params.currency));

  // Keep tax withholding 0 unless finance applies it during settlement review; surface warning instead in UI
  const taxWithheldAmount = 0;
  const netAmount = Math.max(
    0,
    Math.round((grossAmount - feeAmount - taxWithheldAmount) * 100) / 100
  );
  const schedule = PAYOUT_FEE_SCHEDULE[params.methodType] || PAYOUT_FEE_SCHEDULE.bank;

  return {
    grossAmount,
    feeAmount,
    taxWithheldAmount,
    netAmount,
    exchangeRateToUsd,
    feePctDisplay: `${(schedule.pctRate * 100).toFixed(schedule.pctRate < 0.01 ? 2 : 1)}%`,
    etaLabel: schedule.etaLabel,
  };
}

/**
 * Masks any sensitive payout destination string before storage or display.
 * Never returns full account numbers, card numbers, or phone numbers.
 */
export function maskAccountIdentifier(
  raw: string,
  type: MusicPayoutMethodType
): { masked: string; last4: string } {
  const clean = String(raw || '').trim();
  if (!clean) return { masked: '', last4: '' };

  if (type === 'paypal' || type === 'wise' || clean.includes('@')) {
    const email = normalizeCollaboratorEmail(clean);
    const [local, domain] = email.split('@');
    if (local && domain) {
      const visible = local.slice(0, Math.min(2, local.length));
      const suffix = domain.slice(0, 24);
      return {
        masked: `${visible}${'•'.repeat(3)}@${suffix}`,
        last4: local.slice(-2).padStart(2, '•'),
      };
    }
  }

  const compact = clean.replace(/[\s\-()]/g, '');
  const tail = compact.slice(-4);
  if (type === 'mobile_money') {
    const prefix = compact.startsWith('+') ? compact.slice(0, 4) : '';
    return {
      masked: `${prefix ? `${prefix} ` : ''}•••• ${tail}`,
      last4: tail,
    };
  }

  return {
    masked: `•••• ${tail}`,
    last4: tail,
  };
}

export function maskTaxId(raw: string): string {
  const compact = String(raw || '')
    .trim()
    .replace(/\s+/g, '');
  if (!compact) return '';
  if (compact.includes('••••')) return compact.slice(0, 24);
  const tail = compact.slice(-4);
  return `••••-${tail}`;
}

export function getNextPayoutCycleDate(
  schedule: MusicPayoutSchedule,
  fromMs = Date.now()
): string | null {
  if (schedule === 'manual') return null;
  const d = new Date(fromMs);
  if (schedule === 'monthly') {
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return next.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }
  // Biweekly: 1st or 15th of month
  const next =
    d.getDate() < 15
      ? new Date(d.getFullYear(), d.getMonth(), 15)
      : new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return next.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function generateReceiptNumber(reference: string, nowMs = Date.now()): string {
  const cleanRef = reference.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase();
  const ym = new Date(nowMs).toISOString().slice(0, 7).replace('-', '');
  return `RCT-${ym}-${cleanRef || String(nowMs).slice(-5)}`;
}

export function validateEnhancedPayoutMethod(params: {
  type: MusicPayoutMethodType;
  label: string;
  accountHolder: string;
  institutionName?: string;
  networkOrRail?: string;
  countryCode?: string;
  accountIdentifierRaw?: string;
  accountLast4?: string;
  routingOrSwiftLast4?: string;
  isEditing?: boolean;
}): {
  valid: boolean;
  errors: Record<string, string>;
  masked: string;
  last4: string;
} {
  const errors: Record<string, string> = {};
  const label = params.label.trim();
  const holder = params.accountHolder.trim();
  const rawIdent = (params.accountIdentifierRaw || '').trim();
  const rawLast4 = (params.accountLast4 || '').trim();
  const country = (params.countryCode || '').trim().toUpperCase();
  const routingLast4 = (params.routingOrSwiftLast4 || '').trim();

  if (!label) {
    errors.label = 'Enter a nickname for this payout destination.';
  } else if (label.length > 80) {
    errors.label = 'Nickname must be 80 characters or fewer.';
  }

  if (!holder) {
    errors.accountHolder = 'Enter the legal account holder name.';
  } else if (holder.length > 80) {
    errors.accountHolder = 'Account holder name must be 80 characters or fewer.';
  }

  if (country && !/^[A-Z]{2}$/.test(country)) {
    errors.countryCode = 'Use a 2-letter country code (e.g. GH, US, NG, GB).';
  }

  if (routingLast4 && !/^[A-Za-z0-9]{2,8}$/.test(routingLast4)) {
    errors.routingOrSwiftLast4 = 'Use 2–8 trailing characters only.';
  }

  let masked = '';
  let last4 = '';

  if (rawIdent) {
    if (params.type === 'paypal' || params.type === 'wise') {
      if (!isValidEmail(rawIdent)) {
        errors.accountIdentifier = `Enter a valid ${formatPayoutMethodTypeLabel(params.type)} email address.`;
      }
    } else if (params.type === 'mobile_money') {
      const digits = rawIdent.replace(/\D/g, '');
      if (digits.length < 4 || digits.length > 15) {
        errors.accountIdentifier = 'Enter a valid wallet phone number or trailing digits.';
      }
    } else {
      const alnum = rawIdent.replace(/[\s\-]/g, '');
      if (alnum.length < 4 || alnum.length > 34) {
        errors.accountIdentifier = 'Enter a valid account number / IBAN or last 4 digits.';
      }
    }
    const result = maskAccountIdentifier(rawIdent, params.type);
    masked = result.masked;
    last4 = result.last4;
  } else if (rawLast4) {
    if (!/^[a-zA-Z0-9]{2,8}$/.test(rawLast4)) {
      errors.accountIdentifier = 'Use only 2–8 trailing characters.';
    } else {
      last4 = rawLast4;
      masked = `•••• ${rawLast4}`;
    }
  } else if (!params.isEditing) {
    errors.accountIdentifier =
      params.type === 'paypal' || params.type === 'wise'
        ? `Enter your ${formatPayoutMethodTypeLabel(params.type)} email (stored masked).`
        : params.type === 'mobile_money'
          ? 'Enter your mobile money number or last 4 digits (stored masked).'
          : 'Enter your account number or last 4 digits (stored masked).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    masked,
    last4,
  };
}

export function validateTaxProfileFields(params: {
  legalName: string;
  entityType: MusicTaxEntityType;
  countryCode: string;
  billingEmail: string;
  taxIdRaw?: string;
  autoPayoutThresholdUsd: number;
}): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const legalName = params.legalName.trim();
  const country = params.countryCode.trim().toUpperCase();
  const email = normalizeCollaboratorEmail(params.billingEmail);

  if (!legalName) {
    errors.legalName = 'Enter your legal full name or registered company name.';
  } else if (legalName.length > 100) {
    errors.legalName = 'Legal name must be 100 characters or fewer.';
  }

  if (!country || !/^[A-Z]{2}$/.test(country)) {
    errors.countryCode = 'Select a valid country for tax reporting.';
  }

  if (!email || !isValidEmail(email)) {
    errors.billingEmail = 'Enter a valid billing email for payout receipts.';
  }

  if (params.taxIdRaw && params.taxIdRaw.trim().length > 0 && params.taxIdRaw.trim().length < 4) {
    errors.taxId = 'Enter at least 4 characters for your tax ID.';
  }

  if (
    !Number.isFinite(params.autoPayoutThresholdUsd) ||
    params.autoPayoutThresholdUsd < MIN_PAYOUT_THRESHOLD_USD ||
    params.autoPayoutThresholdUsd > 100000
  ) {
    errors.autoPayoutThresholdUsd = `Minimum auto-payout threshold is $${MIN_PAYOUT_THRESHOLD_USD.toFixed(2)} USD.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface CollaboratorRoyaltySummary {
  key: string;
  name: string;
  email: string;
  tracksCount: number;
  avgMasterPct: number;
  attributedPlays: number;
  allocatedUsd: number;
  isOwner: boolean;
}

export function computeCollaboratorRoyaltyAllocations(params: {
  tracks: ReadonlyArray<MusicTrack>;
  posts: ReadonlyArray<MusicPostUsage>;
  splitSheets: ReadonlyArray<MusicSplitSheet>;
  ownerEmail?: string;
  monetizationConfig?: Partial<MusicMonetizationConfig> | null;
  trackMonths?: ReadonlyArray<MusicTrackMonthStat>;
}): CollaboratorRoyaltySummary[] {
  const metrics = computeTrackStreamAndRevenueMetrics(params);
  const splitMap = new Map<string, MusicSplitSheet>();
  for (const s of params.splitSheets) splitMap.set(s.trackId, s);
  const ownerClean = normalizeCollaboratorEmail(params.ownerEmail || '');

  const buckets = new Map<
    string,
    {
      name: string;
      email: string;
      tracksCount: number;
      pctSum: number;
      attributedPlays: number;
      allocatedUsd: number;
      isOwner: boolean;
    }
  >();

  for (const row of metrics.rows) {
    if (row.creatorPoolUsd <= 0 && row.qualifiedPlays <= 0) continue;
    const sheet = splitMap.get(row.track.id);
    if (!sheet || sheet.entries.length === 0) continue;

    for (const entry of sheet.entries) {
      const emailClean = normalizeCollaboratorEmail(entry.email);
      const key = emailClean || entry.name.trim().toLowerCase();
      const prev = buckets.get(key) || {
        name: entry.name,
        email: entry.email,
        tracksCount: 0,
        pctSum: 0,
        attributedPlays: 0,
        allocatedUsd: 0,
        isOwner: Boolean(entry.isOwner) || Boolean(ownerClean && emailClean === ownerClean),
      };
      const share = Math.max(0, Math.min(100, Number(entry.masterPct) || 0));
      prev.tracksCount += 1;
      prev.pctSum += share;
      prev.attributedPlays += Math.round((row.qualifiedPlays * share) / 100);
      prev.allocatedUsd += (row.creatorPoolUsd * share) / 100;
      buckets.set(key, prev);
    }
  }

  return Array.from(buckets.entries())
    .map(([key, item]) => ({
      key,
      name: item.name,
      email: item.email,
      tracksCount: item.tracksCount,
      avgMasterPct: Math.round((item.pctSum / Math.max(1, item.tracksCount)) * 10) / 10,
      attributedPlays: item.attributedPlays,
      allocatedUsd: Math.round(item.allocatedUsd * 100) / 100,
      isOwner: item.isOwner,
    }))
    .sort((a, b) => b.allocatedUsd - a.allocatedUsd || b.attributedPlays - a.attributedPlays);
}

/**
 * Builds a unified chronological financial ledger from real approved track earnings,
 * split allocations, and persisted payout/withdrawal records.
 */
export function buildStudioLedgerEntries(params: {
  tracks: ReadonlyArray<MusicTrack>;
  posts: ReadonlyArray<MusicPostUsage>;
  splitSheets: ReadonlyArray<MusicSplitSheet>;
  payouts: ReadonlyArray<MusicPayoutRecord>;
  ownerEmail?: string;
  currency: StudioCurrency;
  monetizationConfig?: Partial<MusicMonetizationConfig> | null;
  trackMonths?: ReadonlyArray<MusicTrackMonthStat>;
}): StudioLedgerEntry[] {
  const entries: StudioLedgerEntry[] = [];
  const metrics = computeTrackStreamAndRevenueMetrics({
    tracks: params.tracks,
    posts: params.posts,
    splitSheets: params.splitSheets,
    ownerEmail: params.ownerEmail,
    monetizationConfig: params.monetizationConfig,
    trackMonths: params.trackMonths,
  });

  const creatorMultiplier = metrics.creatorSharePct / 100;

  for (const row of metrics.rows) {
    const streamGrossUsd = row.qualifiedPlays * metrics.effectiveStreamRateUsd;
    const bonusGrossUsd = row.qualifiedUses * metrics.effectivePostUseBonusUsd;
    const ts = row.track.lastQualifiedAtMs || row.track.updatedAtMs || row.track.createdAtMs;
    const isMature = row.matureOwnerNetUsd >= row.ownerNetUsd;

    if (streamGrossUsd > 0) {
      const ownerStreamUsd =
        Math.round(streamGrossUsd * creatorMultiplier * (row.ownerSharePct / 100) * 100) / 100;
      if (ownerStreamUsd > 0) {
        entries.push({
          id: `roy-${row.track.id}`,
          type: 'royalty_credit',
          direction: 'credit',
          title: `Stream royalties · ${row.track.title}`,
          subtitle: `${row.qualifiedPlays.toLocaleString()} verified daily plays · ${metrics.creatorSharePct}% creator · ${row.ownerSharePct}% master split`,
          reference: `STR-${row.track.id.slice(-6).toUpperCase()}`,
          amountUsd: ownerStreamUsd,
          displayAmount: convertUsdToCurrency(ownerStreamUsd, params.currency),
          displayCurrency: params.currency,
          status: isMature ? 'settled' : 'pending',
          timestampMs: ts,
        });
      }
    }

    if (bonusGrossUsd > 0) {
      const ownerBonusUsd =
        Math.round(bonusGrossUsd * creatorMultiplier * (row.ownerSharePct / 100) * 100) / 100;
      if (ownerBonusUsd > 0) {
        entries.push({
          id: `bon-${row.track.id}`,
          type: 'post_bonus_credit',
          direction: 'credit',
          title: `Post clip bonus · ${row.track.title}`,
          subtitle: `${row.qualifiedUses.toLocaleString()} qualified post bonus${row.qualifiedUses === 1 ? '' : 'es'} · ${metrics.creatorSharePct}% creator share`,
          reference: `PST-${row.track.id.slice(-6).toUpperCase()}`,
          amountUsd: ownerBonusUsd,
          displayAmount: convertUsdToCurrency(ownerBonusUsd, params.currency),
          displayCurrency: params.currency,
          status: isMature ? 'settled' : 'pending',
          timestampMs: ts + 1,
        });
      }
    }

    const collabShareUsd = Math.max(0, Math.round((row.creatorPoolUsd - row.ownerNetUsd) * 100) / 100);
    if (collabShareUsd > 0) {
      entries.push({
        id: `spl-${row.track.id}`,
        type: 'split_allocation',
        direction: 'info',
        title: `Collaborator split · ${row.track.title}`,
        subtitle: `${Math.round((100 - row.ownerSharePct) * 100) / 100}% of creator pool reserved for co-creators`,
        reference: `SPL-${row.track.id.slice(-6).toUpperCase()}`,
        amountUsd: collabShareUsd,
        displayAmount: convertUsdToCurrency(collabShareUsd, params.currency),
        displayCurrency: params.currency,
        status: 'allocated',
        timestampMs: ts + 2,
      });
    }
  }

  for (const payout of params.payouts) {
    const gross = payout.grossAmount ?? payout.amount;
    const fee = payout.feeAmount ?? 0;
    const grossUsd = convertCurrencyToUsd(gross, payout.currency);
    const feeUsd = convertCurrencyToUsd(fee, payout.currency);
    const payoutStatus =
      payout.status === 'paid'
        ? 'settled'
        : payout.status === 'failed'
          ? 'failed'
          : payout.status === 'cancelled'
            ? 'cancelled'
            : 'pending';

    entries.push({
      id: `pay-${payout.id}`,
      type:
        payout.status === 'paid'
          ? 'payout_settled'
          : payout.status === 'failed'
            ? 'payout_failed'
            : payout.status === 'cancelled'
              ? 'payout_cancelled'
              : 'payout_request',
      direction: payout.status === 'cancelled' || payout.status === 'failed' ? 'info' : 'debit',
      title:
        payout.status === 'paid'
          ? `Payout settled · ${payout.methodLabel}`
          : payout.status === 'failed'
            ? `Payout failed · ${payout.methodLabel}`
            : payout.status === 'cancelled'
              ? `Payout cancelled · ${payout.methodLabel}`
              : `Withdrawal ${payout.status} · ${payout.methodLabel}`,
      subtitle: [
        payout.periodLabel,
        payout.methodMasked || '',
        payout.failureReason || '',
      ]
        .filter(Boolean)
        .join(' · '),
      reference: payout.receiptNumber || payout.reference,
      amountUsd: grossUsd,
      displayAmount: convertUsdToCurrency(grossUsd, params.currency),
      displayCurrency: params.currency,
      status: payoutStatus,
      timestampMs: payout.paidAtMs || payout.updatedAtMs || payout.createdAtMs,
    });

    if (fee > 0 && payout.status !== 'cancelled' && payout.status !== 'failed') {
      entries.push({
        id: `fee-${payout.id}`,
        type: 'payout_fee',
        direction: 'debit',
        title: `Transfer fee · ${payout.reference}`,
        subtitle: payout.methodType ? formatPayoutMethodTypeLabel(payout.methodType) : payout.methodLabel,
        reference: `FEE-${payout.reference}`,
        amountUsd: feeUsd,
        displayAmount: convertUsdToCurrency(feeUsd, params.currency),
        displayCurrency: params.currency,
        status: payoutStatus,
        timestampMs: (payout.paidAtMs || payout.createdAtMs) - 1,
      });
    }
  }

  return entries.sort((a, b) => b.timestampMs - a.timestampMs);
}

export function buildPayoutsCsv(payouts: ReadonlyArray<MusicPayoutRecord>): string {
  return buildCsvReport(
    [
      'Reference',
      'Receipt Number',
      'Date',
      'Period',
      'Destination',
      'Masked Account',
      'Status',
      'Currency',
      'Gross Amount',
      'Fee Amount',
      'Net Amount',
      'Failure Reason',
      'Note',
    ],
    payouts.map((p) => [
      p.reference,
      p.receiptNumber || '',
      new Date(p.createdAtMs).toISOString().slice(0, 10),
      p.periodLabel,
      p.methodLabel,
      p.methodMasked || '',
      p.status,
      p.currency,
      (p.grossAmount ?? p.amount).toFixed(2),
      (p.feeAmount ?? 0).toFixed(2),
      (p.netAmount ?? p.amount).toFixed(2),
      p.failureReason || '',
      p.note || '',
    ])
  );
}

export function buildLedgerCsv(entries: ReadonlyArray<StudioLedgerEntry>): string {
  return buildCsvReport(
    ['Date', 'Type', 'Title', 'Details', 'Reference', 'Direction', 'Status', 'Currency', 'Amount'],
    entries.map((e) => [
      new Date(e.timestampMs).toISOString().slice(0, 10),
      e.type,
      e.title,
      e.subtitle,
      e.reference,
      e.direction,
      e.status,
      e.displayCurrency,
      e.displayAmount.toFixed(2),
    ])
  );
}

export function buildPayoutReadiness(params: {
  hasStudioProfile: boolean;
  payoutMethods: ReadonlyArray<MusicPayoutMethod>;
  taxProfile: MusicTaxProfile | null;
  availableBalanceUsd: number;
}): {
  completedCount: number;
  totalCount: number;
  readyToWithdraw: boolean;
  items: Array<{ id: string; label: string; done: boolean; detail: string }>;
} {
  const hasMethod = params.payoutMethods.length > 0;
  const hasTax = Boolean(params.taxProfile && params.taxProfile.taxStatus !== 'incomplete');
  const meetsThreshold = params.availableBalanceUsd >= MIN_PAYOUT_THRESHOLD_USD;

  const items = [
    {
      id: 'profile',
      label: 'Studio profile',
      done: params.hasStudioProfile,
      detail: params.hasStudioProfile ? 'Creator identity configured' : 'Complete your artist or label profile',
    },
    {
      id: 'method',
      label: 'Payout destination',
      done: hasMethod,
      detail: hasMethod
        ? `${params.payoutMethods.length} method${params.payoutMethods.length === 1 ? '' : 's'} linked`
        : 'Add Bank, Mobile Money, PayPal, or Wise',
    },
    {
      id: 'tax',
      label: 'Tax & billing info',
      done: hasTax,
      detail: hasTax
        ? `${params.taxProfile?.taxFormType} · ${params.taxProfile?.taxStatus}`
        : 'Add legal name, country, and billing email',
    },
    {
      id: 'balance',
      label: 'Minimum balance',
      done: meetsThreshold,
      detail: meetsThreshold
        ? `${formatStudioMoney(params.availableBalanceUsd, 'USD')} available`
        : `${formatStudioMoney(Math.max(0, MIN_PAYOUT_THRESHOLD_USD - params.availableBalanceUsd), 'USD')} more to unlock`,
    },
  ];

  const completedCount = items.filter((i) => i.done).length;
  return {
    completedCount,
    totalCount: items.length,
    readyToWithdraw: hasMethod && meetsThreshold,
    items,
  };
}
