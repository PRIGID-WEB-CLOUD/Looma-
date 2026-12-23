export type PlanTierId = 'starter' | 'growth' | 'enterprise';

export type BillingInterval = 'monthly' | 'annual';

export type VerificationBillingMode = 'one_time' | 'monthly' | 'annual';

export type MonetizationProviderKey = 'stripe' | 'paystack' | 'flutterwave' | 'loomapay';

export type VerificationPaymentStatus =
  | 'not_required'
  | 'unpaid'
  | 'pending'
  | 'paid'
  | 'waived'
  | 'refunded';

export type PlatformFeeCollectionMode =
  | 'automatic_split'
  | 'ledger_settlement'
  | 'disabled';

export const PLAN_TIER_IDS: readonly PlanTierId[] = [
  'starter',
  'growth',
  'enterprise',
] as const;

export const MONETIZATION_PROVIDER_KEYS: readonly MonetizationProviderKey[] = [
  'stripe',
  'paystack',
  'flutterwave',
  'loomapay',
] as const;

export const MAX_COMMISSION_BPS = 10000; // 100%

export interface BillingCurrencyOption {
  code: string;
  label: string;
}

/**
 * Union of currencies supported by the configured payment providers
 * (Stripe, Paystack, Flutterwave, and LoomaPay).
 */
export const SUPPORTED_BILLING_CURRENCIES: readonly BillingCurrencyOption[] = [
  { code: 'USD', label: 'USD — US Dollar' },
  { code: 'EUR', label: 'EUR — Euro' },
  { code: 'GBP', label: 'GBP — British Pound' },
  { code: 'GHS', label: 'GHS — Ghanaian Cedi' },
  { code: 'NGN', label: 'NGN — Nigerian Naira' },
  { code: 'KES', label: 'KES — Kenyan Shilling' },
  { code: 'ZAR', label: 'ZAR — South African Rand' },
  { code: 'CAD', label: 'CAD — Canadian Dollar' },
  { code: 'AUD', label: 'AUD — Australian Dollar' },
  { code: 'UGX', label: 'UGX — Ugandan Shilling' },
  { code: 'TZS', label: 'TZS — Tanzanian Shilling' },
  { code: 'RWF', label: 'RWF — Rwandan Franc' },
  { code: 'XAF', label: 'XAF — Central African CFA Franc' },
  { code: 'XOF', label: 'XOF — West African CFA Franc' },
  { code: 'SGD', label: 'SGD — Singapore Dollar' },
  { code: 'HKD', label: 'HKD — Hong Kong Dollar' },
  { code: 'JPY', label: 'JPY — Japanese Yen' },
] as const;

export interface MonetizationPlanConfig {
  enabled: boolean;
  label: string;
  description: string;
  /** Minor currency units (e.g. cents / kobo / pesewas). null = not configured. */
  monthlyPriceMinor: number | null;
  /** Minor currency units. null = not configured. */
  annualPriceMinor: number | null;
  /** null = unlimited products. */
  maxProducts: number | null;
  /** null = unlimited team members. */
  maxTeamMembers: number | null;
  /** Basis points (100 bps = 1%). null = inherit defaultCommissionBps / env. */
  commissionBps: number | null;
  /** Whether active stores on this plan receive waived badge verification fees. */
  includesVerification: boolean;
}

export interface MonetizationConfig {
  currency: string;
  defaultCommissionBps: number | null;
  providerFeeCollection: Record<MonetizationProviderKey, boolean>;
  verificationFeeEnabled: boolean;
  personalVerificationFeeMinor: number | null;
  businessVerificationFeeMinor: number | null;
  verificationBillingMode: VerificationBillingMode;
  plans: Record<PlanTierId, MonetizationPlanConfig>;
  updatedAtMs?: number;
  updatedBy?: string;
}

export interface CommissionBreakdown {
  grossAmountMinor: number;
  commissionBps: number;
  loomaCommissionMinor: number;
  providerFeeMinor: number;
  vendorPayableMinor: number;
}

export interface VerificationFeeQuote {
  required: boolean;
  configured: boolean;
  waivedByPlan: boolean;
  amountMinor: number | null;
  currency: string;
  billingMode: VerificationBillingMode;
  reason: string;
}

export interface MonetizationLedgerSummary {
  configured: boolean;
  currency: string;
  grossVolumeMinor: number;
  platformCommissionMinor: number;
  providerFeeMinor: number;
  refundMinor: number;
  vendorPayableMinor: number;
  pendingSettlementMinor: number;
  transactionCount: number;
  platformDefaultCommissionBps?: number | null;
  byProvider: Record<
    string,
    {
      grossVolumeMinor: number;
      platformCommissionMinor: number;
      transactionCount: number;
    }
  >;
  byPlanTier: Record<PlanTierId, number>;
  currencyBreakdown: Record<
    string,
    {
      grossVolumeMinor: number;
      platformCommissionMinor: number;
      vendorPayableMinor: number;
      refundMinor: number;
      pendingSettlementMinor: number;
      transactionCount: number;
    }
  >;
}

/**
 * Returns an intentionally unconfigured monetization config with zero hardcoded
 * prices or invented commission rates. Admins populate real pricing in Admin.
 */
export function createEmptyMonetizationConfig(): MonetizationConfig {
  return {
    currency: '',
    defaultCommissionBps: null,
    providerFeeCollection: {
      stripe: false,
      paystack: false,
      flutterwave: false,
      loomapay: false,
    },
    verificationFeeEnabled: false,
    personalVerificationFeeMinor: null,
    businessVerificationFeeMinor: null,
    verificationBillingMode: 'one_time',
    plans: {
      starter: {
        enabled: true,
        label: 'Starter',
        description: '',
        monthlyPriceMinor: null,
        annualPriceMinor: null,
        maxProducts: null,
        maxTeamMembers: null,
        commissionBps: null,
        includesVerification: false,
      },
      growth: {
        enabled: false,
        label: 'Growth',
        description: '',
        monthlyPriceMinor: null,
        annualPriceMinor: null,
        maxProducts: null,
        maxTeamMembers: null,
        commissionBps: null,
        includesVerification: false,
      },
      enterprise: {
        enabled: false,
        label: 'Enterprise',
        description: '',
        monthlyPriceMinor: null,
        annualPriceMinor: null,
        maxProducts: null,
        maxTeamMembers: null,
        commissionBps: null,
        includesVerification: false,
      },
    },
  };
}

function normalizeOptionalNonNegativeInt(
  value: unknown,
  max: number
): { valid: true; value: number | null } | { valid: false; error: string } {
  if (value === null || value === undefined || value === '') {
    return { valid: true, value: null };
  }
  const num = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > max) {
    return { valid: false, error: `Expected an integer between 0 and ${max}.` };
  }
  return { valid: true, value: num };
}

function normalizeOptionalPositiveInt(
  value: unknown,
  max: number
): { valid: true; value: number | null } | { valid: false; error: string } {
  if (value === null || value === undefined || value === '') {
    return { valid: true, value: null };
  }
  const num = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1 || num > max) {
    return { valid: false, error: `Expected an integer between 1 and ${max}.` };
  }
  return { valid: true, value: num };
}

export function normalizeCurrencyCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const upper = raw.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : '';
}

export function isValidVerificationBillingMode(
  value: unknown
): value is VerificationBillingMode {
  return value === 'one_time' || value === 'monthly' || value === 'annual';
}

export function isValidPlanTierId(value: unknown): value is PlanTierId {
  return value === 'starter' || value === 'growth' || value === 'enterprise';
}

export function validateMonetizationConfigInput(
  input: unknown
):
  | { valid: true; config: MonetizationConfig }
  | { valid: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Monetization configuration must be an object.' };
  }
  const raw = input as Partial<MonetizationConfig>;
  const empty = createEmptyMonetizationConfig();

  const rawCurrency = typeof raw.currency === 'string' ? raw.currency.trim() : '';
  const currency = rawCurrency ? normalizeCurrencyCode(rawCurrency) : '';
  if (rawCurrency && !currency) {
    return {
      valid: false,
      error: 'Currency must be a valid 3-letter ISO code (for example USD, GHS, NGN, EUR, GBP).',
    };
  }

  const defaultBpsRes = normalizeOptionalNonNegativeInt(
    raw.defaultCommissionBps,
    MAX_COMMISSION_BPS
  );
  if (!defaultBpsRes.valid) {
    return {
      valid: false,
      error: 'Default commission must be between 0% and 100%.',
    };
  }

  const personalFeeRes = normalizeOptionalNonNegativeInt(
    raw.personalVerificationFeeMinor,
    100_000_000
  );
  if (!personalFeeRes.valid) {
    return { valid: false, error: 'Personal verification fee must be a valid non-negative amount.' };
  }

  const businessFeeRes = normalizeOptionalNonNegativeInt(
    raw.businessVerificationFeeMinor,
    100_000_000
  );
  if (!businessFeeRes.valid) {
    return { valid: false, error: 'Business verification fee must be a valid non-negative amount.' };
  }

  const billingMode: VerificationBillingMode = isValidVerificationBillingMode(
    raw.verificationBillingMode
  )
    ? raw.verificationBillingMode
    : 'one_time';

  const verificationFeeEnabled = Boolean(raw.verificationFeeEnabled);
  if (verificationFeeEnabled) {
    if (!currency) {
      return {
        valid: false,
        error: 'Select a billing currency before enabling paid badge verification.',
      };
    }
    if (
      (personalFeeRes.value === null || personalFeeRes.value <= 0) &&
      (businessFeeRes.value === null || businessFeeRes.value <= 0)
    ) {
      return {
        valid: false,
        error: 'Set at least one personal or business verification fee greater than 0.',
      };
    }
  }

  const providerFeeCollection: Record<MonetizationProviderKey, boolean> = {
    stripe: Boolean(raw.providerFeeCollection?.stripe),
    paystack: Boolean(raw.providerFeeCollection?.paystack),
    flutterwave: Boolean(raw.providerFeeCollection?.flutterwave),
    loomapay: Boolean(raw.providerFeeCollection?.loomapay),
  };

  const plans = { ...empty.plans };
  for (const tierId of PLAN_TIER_IDS) {
    const incomingPlan = raw.plans?.[tierId];
    const basePlan = empty.plans[tierId];
    const monthlyRes = normalizeOptionalNonNegativeInt(
      incomingPlan?.monthlyPriceMinor,
      100_000_000
    );
    if (!monthlyRes.valid) {
      return {
        valid: false,
        error: `${basePlan.label} monthly price must be a valid non-negative integer in minor units.`,
      };
    }
    const annualRes = normalizeOptionalNonNegativeInt(
      incomingPlan?.annualPriceMinor,
      1_000_000_000
    );
    if (!annualRes.valid) {
      return {
        valid: false,
        error: `${basePlan.label} annual price must be a valid non-negative integer in minor units.`,
      };
    }
    const maxProductsRes = normalizeOptionalPositiveInt(
      incomingPlan?.maxProducts,
      1_000_000
    );
    if (!maxProductsRes.valid) {
      return {
        valid: false,
        error: `${basePlan.label} product limit must be a positive integer or empty for unlimited.`,
      };
    }
    const maxTeamRes = normalizeOptionalPositiveInt(
      incomingPlan?.maxTeamMembers,
      100_000
    );
    if (!maxTeamRes.valid) {
      return {
        valid: false,
        error: `${basePlan.label} team member limit must be a positive integer or empty for unlimited.`,
      };
    }
    const tierBpsRes = normalizeOptionalNonNegativeInt(
      incomingPlan?.commissionBps,
      MAX_COMMISSION_BPS
    );
    if (!tierBpsRes.valid) {
      return {
        valid: false,
        error: `${basePlan.label} commission must be between 0% and 100%.`,
      };
    }

    const label =
      typeof incomingPlan?.label === 'string' && incomingPlan.label.trim()
        ? incomingPlan.label.trim().slice(0, 40)
        : basePlan.label;
    const description =
      typeof incomingPlan?.description === 'string'
        ? incomingPlan.description.trim().slice(0, 240)
        : '';

    const enabled = Boolean(incomingPlan?.enabled ?? basePlan.enabled);
    if (
      enabled &&
      tierId !== 'starter' &&
      !currency &&
      ((monthlyRes.value !== null && monthlyRes.value > 0) ||
        (annualRes.value !== null && annualRes.value > 0))
    ) {
      return {
        valid: false,
        error: `Select a billing currency before enabling paid pricing on ${label}.`,
      };
    }

    plans[tierId] = {
      enabled,
      label,
      description,
      monthlyPriceMinor: monthlyRes.value,
      annualPriceMinor: annualRes.value,
      maxProducts: maxProductsRes.value,
      maxTeamMembers: maxTeamRes.value,
      commissionBps: tierBpsRes.value,
      includesVerification: Boolean(incomingPlan?.includesVerification),
    };
  }

  return {
    valid: true,
    config: {
      currency,
      defaultCommissionBps: defaultBpsRes.value,
      providerFeeCollection,
      verificationFeeEnabled,
      personalVerificationFeeMinor: personalFeeRes.value,
      businessVerificationFeeMinor: businessFeeRes.value,
      verificationBillingMode: billingMode,
      plans,
    },
  };
}

export function serializeMonetizationConfigJson(config: MonetizationConfig): string {
  const sanitized = {
    currency: normalizeCurrencyCode(config.currency),
    defaultCommissionBps: config.defaultCommissionBps,
    providerFeeCollection: config.providerFeeCollection,
    verificationFeeEnabled: config.verificationFeeEnabled,
    personalVerificationFeeMinor: config.personalVerificationFeeMinor,
    businessVerificationFeeMinor: config.businessVerificationFeeMinor,
    verificationBillingMode: config.verificationBillingMode,
    plans: config.plans,
  };
  return JSON.stringify(sanitized);
}

export function parseMonetizationConfigJson(
  rawJson: string | null | undefined
): MonetizationConfig {
  if (!rawJson || typeof rawJson !== 'string') {
    return createEmptyMonetizationConfig();
  }
  try {
    const parsed = JSON.parse(rawJson);
    const check = validateMonetizationConfigInput(parsed);
    return check.valid ? check.config : createEmptyMonetizationConfig();
  } catch {
    return createEmptyMonetizationConfig();
  }
}

export function resolveEffectiveCommissionBps(params: {
  storePlanTier?: string | null;
  config?: MonetizationConfig | null;
  envCommissionBps?: string | number | null;
  storeOverrideBps?: string | number | null;
}): number {
  const clamp = (val: unknown): number | null => {
    if (val === null || val === undefined || val === '') return null;
    const n = typeof val === 'string' ? Number(val.trim()) : Number(val);
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.min(MAX_COMMISSION_BPS, Math.round(n));
  };

  const storeOverride = clamp(params.storeOverrideBps);
  if (storeOverride !== null) return storeOverride;

  const tierKey = String(params.storePlanTier || 'starter')
    .trim()
    .toLowerCase();
  if (isValidPlanTierId(tierKey) && params.config?.plans?.[tierKey]) {
    const tierBps = clamp(params.config.plans[tierKey].commissionBps);
    if (tierBps !== null) return tierBps;
  }

  const defaultBps = clamp(params.config?.defaultCommissionBps);
  if (defaultBps !== null) return defaultBps;

  const envBps = clamp(params.envCommissionBps);
  if (envBps !== null) return envBps;

  return 0;
}

export function computeCommissionBreakdown(params: {
  grossAmountMinor: number;
  commissionBps: number;
  providerFeeMinor?: number;
}): CommissionBreakdown {
  const gross = Math.max(0, Math.round(params.grossAmountMinor || 0));
  const bps = Math.max(
    0,
    Math.min(MAX_COMMISSION_BPS, Math.round(params.commissionBps || 0))
  );
  const loomaCommissionMinor = bps > 0 && gross > 0 ? Math.round((gross * bps) / 10000) : 0;
  const providerFeeMinor = Math.max(0, Math.round(params.providerFeeMinor || 0));
  const vendorPayableMinor = Math.max(0, gross - loomaCommissionMinor - providerFeeMinor);

  return {
    grossAmountMinor: gross,
    commissionBps: bps,
    loomaCommissionMinor,
    providerFeeMinor,
    vendorPayableMinor,
  };
}

export function resolvePlanPriceMinor(
  plan: MonetizationPlanConfig | null | undefined,
  interval: BillingInterval
): number | null {
  if (!plan) return null;
  const value = interval === 'annual' ? plan.annualPriceMinor : plan.monthlyPriceMinor;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
}

export function isPlanCheckoutAvailable(
  plan: MonetizationPlanConfig | null | undefined,
  interval: BillingInterval,
  currency: string
): boolean {
  if (!plan || !plan.enabled) return false;
  if (!normalizeCurrencyCode(currency)) return false;
  const price = resolvePlanPriceMinor(plan, interval);
  return price !== null && price > 0;
}

export function resolveVerificationFee(params: {
  targetType: 'personal' | 'business';
  storePlanTier?: string | null;
  config?: MonetizationConfig | null;
}): VerificationFeeQuote {
  const cfg = params.config;
  const billingMode: VerificationBillingMode = cfg?.verificationBillingMode || 'one_time';
  const currency = normalizeCurrencyCode(cfg?.currency);

  if (!cfg || !cfg.verificationFeeEnabled) {
    return {
      required: false,
      configured: Boolean(cfg),
      waivedByPlan: false,
      amountMinor: null,
      currency,
      billingMode,
      reason: 'Verification requests are currently reviewed at no fee.',
    };
  }

  if (params.targetType === 'business' && params.storePlanTier) {
    const tier = params.storePlanTier.toLowerCase().trim();
    if (isValidPlanTierId(tier) && cfg.plans[tier]?.includesVerification) {
      return {
        required: false,
        configured: true,
        waivedByPlan: true,
        amountMinor: 0,
        currency,
        billingMode,
        reason: `Included with your ${cfg.plans[tier].label} store plan.`,
      };
    }
  }

  const feeMinor =
    params.targetType === 'business'
      ? cfg.businessVerificationFeeMinor
      : cfg.personalVerificationFeeMinor;

  if (feeMinor === null || feeMinor <= 0) {
    return {
      required: false,
      configured: true,
      waivedByPlan: false,
      amountMinor: null,
      currency,
      billingMode,
      reason: `No fee is currently set for ${params.targetType} verification.`,
    };
  }

  if (!currency) {
    return {
      required: true,
      configured: false,
      waivedByPlan: false,
      amountMinor: feeMinor,
      currency: '',
      billingMode,
      reason: 'Verification fee currency is not configured yet.',
    };
  }

  return {
    required: true,
    configured: true,
    waivedByPlan: false,
    amountMinor: feeMinor,
    currency,
    billingMode,
    reason: '',
  };
}

export function formatMoneyMinor(
  amountMinor: number | null | undefined,
  currency: string | null | undefined
): string {
  if (amountMinor === null || amountMinor === undefined || !Number.isFinite(amountMinor)) {
    return 'Not configured';
  }
  const iso = normalizeCurrencyCode(currency);
  if (!iso) {
    return `${(amountMinor / 100).toFixed(2)}`;
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: iso,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amountMinor / 100);
  } catch {
    return `${iso} ${(amountMinor / 100).toFixed(2)}`;
  }
}

export function formatCommissionBps(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) {
    return 'Not set';
  }
  const pct = bps / 100;
  return `${pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(2)}%`;
}

export function parseMajorPriceToMinor(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function formatMinorToMajorInput(amountMinor: number | null | undefined): string {
  if (amountMinor === null || amountMinor === undefined || !Number.isFinite(amountMinor)) {
    return '';
  }
  return (amountMinor / 100).toFixed(2);
}

export function formatBillingIntervalLabel(mode: VerificationBillingMode | BillingInterval): string {
  switch (mode) {
    case 'monthly':
      return 'per month';
    case 'annual':
      return 'per year';
    default:
      return 'one-time';
  }
}

export function formatBpsToPercentInput(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps)) {
    return '';
  }
  const pct = bps / 100;
  return Number(pct.toFixed(2)).toString();
}

export function parsePercentToBps(
  raw: string
): { valid: true; bps: number | null } | { valid: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, bps: null };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { valid: false, error: 'Enter a percentage between 0 and 100.' };
  }
  return { valid: true, bps: Math.round(num * 100) };
}

export function toPlainMonetizationError(
  rawError?: string | null,
  fallback = "Commerce sync isn't set up yet. Contact the developer."
): string {
  const text = (rawError || '').trim();
  if (!text) return fallback;
  const lower = text.toLowerCase();
  if (
    lower.includes('internal secret') ||
    lower.includes('upstream') ||
    lower.includes('commerce_proxy_unconfigured') ||
    lower.includes('platform_billing_not_configured') ||
    lower.includes('platform_billing_store_id') ||
    lower.includes('looma_commission_bps') ||
    lower.includes('firestore') ||
    lower.includes('database unavailable') ||
    lower.includes('service unavailable') ||
    lower.includes('not configured') ||
    lower.includes('http 503') ||
    lower.includes('http 502') ||
    lower.includes('http 500') ||
    lower.includes('econnrefused') ||
    lower.includes('fetch failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('invalid response') ||
    lower.includes('cannot post') ||
    lower.includes('cannot get')
  ) {
    return "Commerce sync isn't set up yet. Contact the developer.";
  }
  if (lower.includes('forbidden') || lower.includes('permission') || lower.includes('unauthorized')) {
    return "You don't have permission to perform this action.";
  }
  return text;
}

export function isValidPaymentReference(ref: unknown): ref is string {
  if (typeof ref !== 'string') return false;
  const trimmed = ref.trim();
  return /^[a-zA-Z0-9._:-]{6,128}$/.test(trimmed);
}
