import { db, appSettingsTable, financialLedgerEntriesTable, storesTable } from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";

export type PlanTierId = "starter" | "growth" | "enterprise";
export type BillingInterval = "monthly" | "annual";
export type MonetizationProviderKey = "stripe" | "paystack" | "flutterwave" | "loomapay";
export type PlatformFeeCollectionMode = "automatic_split" | "ledger_settlement" | "disabled";

export const PLAN_TIER_IDS: readonly PlanTierId[] = ["starter", "growth", "enterprise"] as const;
export const MAX_COMMISSION_BPS = 10000;

export const APP_SETTING_KEYS = {
  COMMISSION_BPS_OVERRIDE: "platform_commission_bps",
  MONETIZATION_CONFIG_JSON: "platform_monetization_config_json",
  QUOTA_MAX_PRODUCTS: "plan_quota_max_products",
  QUOTA_MAX_TEAM_MEMBERS: "plan_quota_max_team_members",
} as const;

export interface MonetizationPlanConfig {
  enabled: boolean;
  label: string;
  description: string;
  monthlyPriceMinor: number | null;
  annualPriceMinor: number | null;
  maxProducts: number | null;
  maxTeamMembers: number | null;
  commissionBps: number | null;
  includesVerification: boolean;
}

export interface MonetizationConfig {
  currency: string;
  defaultCommissionBps: number | null;
  providerFeeCollection: Record<MonetizationProviderKey, boolean>;
  verificationFeeEnabled: boolean;
  personalVerificationFeeMinor: number | null;
  businessVerificationFeeMinor: number | null;
  verificationBillingMode: "one_time" | "monthly" | "annual";
  plans: Record<PlanTierId, MonetizationPlanConfig>;
}

export function createEmptyMonetizationConfig(): MonetizationConfig {
  return {
    currency: "",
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
    verificationBillingMode: "one_time",
    plans: {
      starter: {
        enabled: true,
        label: "Starter",
        description: "",
        monthlyPriceMinor: null,
        annualPriceMinor: null,
        maxProducts: null,
        maxTeamMembers: null,
        commissionBps: null,
        includesVerification: false,
      },
      growth: {
        enabled: false,
        label: "Growth",
        description: "",
        monthlyPriceMinor: null,
        annualPriceMinor: null,
        maxProducts: null,
        maxTeamMembers: null,
        commissionBps: null,
        includesVerification: false,
      },
      enterprise: {
        enabled: false,
        label: "Enterprise",
        description: "",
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

function clampBps(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "string" ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(MAX_COMMISSION_BPS, Math.round(n));
}

function normalizeOptionalNonNegativeInt(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "string" ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > max) return null;
  return n;
}

function normalizeOptionalPositiveInt(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "string" ? Number(value.trim()) : Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1 || n > max) return null;
  return n;
}

export function normalizeCurrency(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const upper = raw.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(upper) ? upper : "";
}

export function parseMonetizationConfig(raw: unknown): MonetizationConfig {
  const empty = createEmptyMonetizationConfig();
  if (!raw || typeof raw !== "object") return empty;
  const obj = raw as Partial<MonetizationConfig>;
  const currency = normalizeCurrency(obj.currency);
  const plans = { ...empty.plans };

  for (const tier of PLAN_TIER_IDS) {
    const incoming = obj.plans?.[tier];
    const base = empty.plans[tier];
    plans[tier] = {
      enabled: Boolean(incoming?.enabled ?? base.enabled),
      label:
        typeof incoming?.label === "string" && incoming.label.trim()
          ? incoming.label.trim().slice(0, 40)
          : base.label,
      description:
        typeof incoming?.description === "string"
          ? incoming.description.trim().slice(0, 240)
          : "",
      monthlyPriceMinor: normalizeOptionalNonNegativeInt(incoming?.monthlyPriceMinor, 100_000_000),
      annualPriceMinor: normalizeOptionalNonNegativeInt(incoming?.annualPriceMinor, 1_000_000_000),
      maxProducts: normalizeOptionalPositiveInt(incoming?.maxProducts, 1_000_000),
      maxTeamMembers: normalizeOptionalPositiveInt(incoming?.maxTeamMembers, 100_000),
      commissionBps: clampBps(incoming?.commissionBps),
      includesVerification: Boolean(incoming?.includesVerification),
    };
  }

  return {
    currency,
    defaultCommissionBps: clampBps(obj.defaultCommissionBps),
    providerFeeCollection: {
      stripe: Boolean(obj.providerFeeCollection?.stripe),
      paystack: Boolean(obj.providerFeeCollection?.paystack),
      flutterwave: Boolean(obj.providerFeeCollection?.flutterwave),
      loomapay: Boolean(obj.providerFeeCollection?.loomapay),
    },
    verificationFeeEnabled: Boolean(obj.verificationFeeEnabled),
    personalVerificationFeeMinor: normalizeOptionalNonNegativeInt(obj.personalVerificationFeeMinor, 100_000_000),
    businessVerificationFeeMinor: normalizeOptionalNonNegativeInt(obj.businessVerificationFeeMinor, 100_000_000),
    verificationBillingMode:
      obj.verificationBillingMode === "monthly" || obj.verificationBillingMode === "annual"
        ? obj.verificationBillingMode
        : "one_time",
    plans,
  };
}

export function loadEnvMonetizationConfig(): MonetizationConfig {
  const rawJson = (process.env.LOOMA_PLAN_CONFIG_JSON || "").trim();
  if (!rawJson) return createEmptyMonetizationConfig();
  try {
    return parseMonetizationConfig(JSON.parse(rawJson));
  } catch {
    return createEmptyMonetizationConfig();
  }
}

export async function loadStoreMonetizationConfig(storeId?: string): Promise<MonetizationConfig> {
  const envConfig = loadEnvMonetizationConfig();
  if (!storeId) return envConfig;

  try {
    const [row] = await db
      .select({ value: appSettingsTable.value })
      .from(appSettingsTable)
      .where(
        and(
          eq(appSettingsTable.storeId, storeId),
          eq(appSettingsTable.key, APP_SETTING_KEYS.MONETIZATION_CONFIG_JSON)
        )
      )
      .limit(1);

    if (row?.value) {
      return parseMonetizationConfig(JSON.parse(row.value));
    }
  } catch {
    // Table unavailable or unreadable; fall through strictly to env config (no hardcoded prices).
  }

  return envConfig;
}

export function isProviderAutomaticSplitEnabled(
  provider: MonetizationProviderKey,
  config?: MonetizationConfig | null
): boolean {
  if (config?.providerFeeCollection?.[provider]) {
    return true;
  }
  const envKey =
    provider === "stripe"
      ? "STRIPE_COLLECT_PLATFORM_FEE"
      : provider === "paystack"
        ? "PAYSTACK_COLLECT_PLATFORM_FEE"
        : provider === "flutterwave"
          ? "FLUTTERWAVE_COLLECT_PLATFORM_FEE"
          : "LOOMA_PAY_COLLECT_PLATFORM_FEE";
  return (process.env[envKey] || "").trim().toLowerCase() === "true";
}

export async function resolveEffectiveCheckoutCommission(params: {
  storeId: string;
  storePlanTier?: string | null;
  provider: MonetizationProviderKey;
}): Promise<{ commissionBps: number; collectionMode: PlatformFeeCollectionMode }> {
  const config = await loadStoreMonetizationConfig(params.storeId);

  let storeOverrideBps: number | null = null;
  try {
    const [overrideRow] = await db
      .select({ value: appSettingsTable.value })
      .from(appSettingsTable)
      .where(
        and(
          eq(appSettingsTable.storeId, params.storeId),
          eq(appSettingsTable.key, APP_SETTING_KEYS.COMMISSION_BPS_OVERRIDE)
        )
      )
      .limit(1);
    storeOverrideBps = clampBps(overrideRow?.value);
  } catch {
    storeOverrideBps = null;
  }

  const tierKey = String(params.storePlanTier || "starter").toLowerCase().trim() as PlanTierId;
  const tierBps =
    tierKey === "starter" || tierKey === "growth" || tierKey === "enterprise"
      ? clampBps(config.plans[tierKey]?.commissionBps)
      : null;

  const envBps = clampBps(process.env.LOOMA_COMMISSION_BPS);
  const commissionBps = storeOverrideBps ?? tierBps ?? config.defaultCommissionBps ?? envBps ?? 0;

  if (commissionBps <= 0) {
    return { commissionBps: 0, collectionMode: "disabled" };
  }

  const automaticSplit = isProviderAutomaticSplitEnabled(params.provider, config);
  return {
    commissionBps,
    collectionMode: automaticSplit ? "automatic_split" : "ledger_settlement",
  };
}

export async function buildPlatformLedgerSummary(options?: { limit?: number }) {
  const limit = Math.max(1, Math.min(2000, Math.round(options?.limit ?? 1000)));
  const [entries, stores] = await Promise.all([
    db
      .select()
      .from(financialLedgerEntriesTable)
      .orderBy(desc(financialLedgerEntriesTable.createdAt))
      .limit(limit),
    db.select({ id: storesTable.id, planTier: storesTable.planTier }).from(storesTable),
  ]);

  const byPlanTier: Record<PlanTierId, number> = {
    starter: 0,
    growth: 0,
    enterprise: 0,
  };
  for (const s of stores) {
    const tier = String(s.planTier || "starter").toLowerCase().trim();
    if (tier === "growth" || tier === "enterprise" || tier === "starter") {
      byPlanTier[tier] += 1;
    } else {
      byPlanTier.starter += 1;
    }
  }

  const byProvider: Record<
    string,
    { grossVolumeMinor: number; platformCommissionMinor: number; transactionCount: number }
  > = {};
  const currencyBreakdown: Record<
    string,
    {
      grossVolumeMinor: number;
      platformCommissionMinor: number;
      vendorPayableMinor: number;
      refundMinor: number;
      pendingSettlementMinor: number;
      transactionCount: number;
    }
  > = {};

  let grossVolumeMinor = 0;
  let platformCommissionMinor = 0;
  let providerFeeMinor = 0;
  let refundMinor = 0;
  let vendorPayableMinor = 0;
  let pendingSettlementMinor = 0;

  for (const e of entries) {
    const curr = (e.currency || "USD").toUpperCase();
    const prov = (e.provider || "unknown").toLowerCase();
    grossVolumeMinor += e.grossAmount || 0;
    platformCommissionMinor += e.loomaCommissionAmount || 0;
    providerFeeMinor += e.providerFeeAmount || 0;
    refundMinor += e.refundAmount || 0;
    vendorPayableMinor += e.vendorPayableAmount || 0;
    if (e.settlementStatus === "PENDING") {
      pendingSettlementMinor += Math.max(0, e.settlementAmount || 0);
    }

    if (!byProvider[prov]) {
      byProvider[prov] = { grossVolumeMinor: 0, platformCommissionMinor: 0, transactionCount: 0 };
    }
    byProvider[prov].grossVolumeMinor += e.grossAmount || 0;
    byProvider[prov].platformCommissionMinor += e.loomaCommissionAmount || 0;
    byProvider[prov].transactionCount += 1;

    if (!currencyBreakdown[curr]) {
      currencyBreakdown[curr] = {
        grossVolumeMinor: 0,
        platformCommissionMinor: 0,
        vendorPayableMinor: 0,
        refundMinor: 0,
        pendingSettlementMinor: 0,
        transactionCount: 0,
      };
    }
    currencyBreakdown[curr].grossVolumeMinor += e.grossAmount || 0;
    currencyBreakdown[curr].platformCommissionMinor += e.loomaCommissionAmount || 0;
    currencyBreakdown[curr].vendorPayableMinor += e.vendorPayableAmount || 0;
    currencyBreakdown[curr].refundMinor += e.refundAmount || 0;
    if (e.settlementStatus === "PENDING") {
      currencyBreakdown[curr].pendingSettlementMinor += Math.max(0, e.settlementAmount || 0);
    }
    currencyBreakdown[curr].transactionCount += 1;
  }

  const currencies = Object.keys(currencyBreakdown);
  return {
    configured: entries.length > 0 || stores.length > 0,
    currency: currencies.length === 1 ? currencies[0] : "",
    grossVolumeMinor,
    platformCommissionMinor,
    providerFeeMinor,
    refundMinor,
    vendorPayableMinor,
    pendingSettlementMinor,
    transactionCount: entries.length,
    platformDefaultCommissionBps: clampBps(process.env.LOOMA_COMMISSION_BPS),
    byProvider,
    byPlanTier,
    currencyBreakdown,
  };
}
