import { db, appSettingsTable, productsTable, teamMembersTable, type Store } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  APP_SETTING_KEYS,
  loadStoreMonetizationConfig,
  type PlanTierId,
} from "./monetization";

export interface PlanQuota {
  maxProducts: number;
  maxTeamMembers: number;
}

export const PLAN_LIMITS: Record<string, PlanQuota> = {
  starter: {
    maxProducts: 150,
    maxTeamMembers: 3,
  },
  growth: {
    maxProducts: 2500,
    maxTeamMembers: 15,
  },
  enterprise: {
    maxProducts: Number.POSITIVE_INFINITY,
    maxTeamMembers: Number.POSITIVE_INFINITY,
  },
};

export function getPlanLimits(planTier?: string | null): PlanQuota {
  const tier = (planTier || "starter").toLowerCase().trim();
  return PLAN_LIMITS[tier] || PLAN_LIMITS.starter;
}

function parseOptionalPositiveLimit(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "unlimited" || trimmed === "infinity") {
    return Number.POSITIVE_INFINITY;
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return null;
  return n;
}

export async function resolveDynamicPlanLimits(
  storeId: string,
  planTier?: string | null
): Promise<PlanQuota> {
  const tier = (planTier || "starter").toLowerCase().trim();
  const base = getPlanLimits(tier);
  let maxProducts = base.maxProducts;
  let maxTeamMembers = base.maxTeamMembers;

  const billingStoreId = (process.env.PLATFORM_BILLING_STORE_ID || "").trim() || storeId;
  const config = await loadStoreMonetizationConfig(billingStoreId);
  const tierKey: PlanTierId =
    tier === "growth" || tier === "enterprise" ? tier : "starter";
  const planCfg = config.plans[tierKey];
  if (planCfg) {
    if (typeof planCfg.maxProducts === "number" && planCfg.maxProducts > 0) {
      maxProducts = planCfg.maxProducts;
    } else if (tierKey === "enterprise" && planCfg.maxProducts === null) {
      maxProducts = Number.POSITIVE_INFINITY;
    }
    if (typeof planCfg.maxTeamMembers === "number" && planCfg.maxTeamMembers > 0) {
      maxTeamMembers = planCfg.maxTeamMembers;
    } else if (tierKey === "enterprise" && planCfg.maxTeamMembers === null) {
      maxTeamMembers = Number.POSITIVE_INFINITY;
    }
  }

  try {
    const rows = await db
      .select({ key: appSettingsTable.key, value: appSettingsTable.value })
      .from(appSettingsTable)
      .where(eq(appSettingsTable.storeId, storeId));

    for (const row of rows) {
      if (row.key === APP_SETTING_KEYS.QUOTA_MAX_PRODUCTS) {
        const parsed = parseOptionalPositiveLimit(row.value);
        if (parsed !== null) maxProducts = parsed;
      } else if (row.key === APP_SETTING_KEYS.QUOTA_MAX_TEAM_MEMBERS) {
        const parsed = parseOptionalPositiveLimit(row.value);
        if (parsed !== null) maxTeamMembers = parsed;
      }
    }
  } catch {
    // Keep resolved plan limits when store-level override settings cannot be queried.
  }

  return { maxProducts, maxTeamMembers };
}

export type QuotaCheckResult = {
  allowed: boolean;
  limit?: number;
  current?: number;
  planTier?: string;
};

export async function checkProductQuota(storeId: string, store?: Store): Promise<QuotaCheckResult> {
  const planTier = (store?.planTier || "starter").toLowerCase();
  const limits = await resolveDynamicPlanLimits(storeId, planTier);
  if (!Number.isFinite(limits.maxProducts)) {
    return { allowed: true, planTier };
  }

  const rows = await db
    .select({ id: productsTable.id })
    .from(productsTable)
    .where(eq(productsTable.storeId, storeId));

  const current = rows.length;
  if (current >= limits.maxProducts) {
    return { allowed: false, limit: limits.maxProducts, current, planTier };
  }
  return { allowed: true, limit: limits.maxProducts, current, planTier };
}

export async function checkTeamQuota(storeId: string, store?: Store): Promise<QuotaCheckResult> {
  const planTier = (store?.planTier || "starter").toLowerCase();
  const limits = await resolveDynamicPlanLimits(storeId, planTier);
  if (!Number.isFinite(limits.maxTeamMembers)) {
    return { allowed: true, planTier };
  }

  const rows = await db
    .select({ id: teamMembersTable.id })
    .from(teamMembersTable)
    .where(eq(teamMembersTable.storeId, storeId));

  const current = rows.length;
  if (current >= limits.maxTeamMembers) {
    return { allowed: false, limit: limits.maxTeamMembers, current, planTier };
  }
  return { allowed: true, limit: limits.maxTeamMembers, current, planTier };
}
