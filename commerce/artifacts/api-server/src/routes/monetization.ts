import { Router, type Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod/v4";
import {
  db,
  appSettingsTable,
  paymentAuditLogsTable,
  paymentTransactionsTable,
  productsTable,
  storesTable,
  teamMembersTable,
} from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { requireAdmin, requirePlatformAdmin } from "../middleware/requireAdmin";
import type { TenantRequest } from "../middleware/tenantContext";
import { getPlanLimits } from "../lib/tenantLimits";
import {
  APP_SETTING_KEYS,
  buildPlatformLedgerSummary,
  loadStoreMonetizationConfig,
  parseMonetizationConfig,
  resolveEffectiveCheckoutCommission,
  type BillingInterval,
  type PlanTierId,
} from "../lib/monetization";
import { paymentService } from "../services/payments/PaymentService";
import type { PaymentProviderType } from "../services/payments/types";

const router = Router();

const planTierSchema = z.enum(["starter", "growth", "enterprise"]);
const billingIntervalSchema = z.enum(["monthly", "annual"]);
const providerSchema = z.enum(["stripe", "paystack", "flutterwave", "loomapay"]);

const planCheckoutSchema = z.object({
  targetPlan: z.enum(["growth", "enterprise"]),
  interval: billingIntervalSchema.default("monthly"),
  provider: providerSchema.optional(),
  callbackUrl: z.string().url().max(1000).optional(),
  cancelUrl: z.string().url().max(1000).optional(),
});

const planVerifySchema = z.object({
  reference: z.string().trim().min(6).max(128),
});

const configUpdateSchema = z.object({
  storeId: z.string().trim().min(1).max(128).optional(),
  config: z.record(z.string(), z.unknown()),
  commissionBpsOverride: z.number().int().min(0).max(10000).nullable().optional(),
});

function hasValidInternalSecret(req: TenantRequest): boolean {
  const expected = (process.env.COMMERCE_INTERNAL_SSO_SECRET || "").trim();
  const provided = String(req.get("x-looma-internal-secret") || "").trim();
  if (!expected || !provided || expected.length !== provided.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

async function upsertAppSetting(storeId: string, key: string, value: string): Promise<void> {
  const [existing] = await db
    .select({ id: appSettingsTable.id })
    .from(appSettingsTable)
    .where(and(eq(appSettingsTable.storeId, storeId), eq(appSettingsTable.key, key)))
    .limit(1);

  if (existing) {
    await db
      .update(appSettingsTable)
      .set({ value, updatedAt: new Date() })
      .where(and(eq(appSettingsTable.storeId, storeId), eq(appSettingsTable.key, key)));
  } else {
    await db.insert(appSettingsTable).values({
      id: randomUUID(),
      storeId,
      key,
      value,
      updatedAt: new Date(),
    });
  }
}

/**
 * GET /api/monetization/plans
 * Returns the authenticated store's current plan, quota usage, effective commission,
 * and configured plan tiers from Postgres/env (zero hardcoded pricing).
 */
router.get("/monetization/plans", requireAdmin, async (req: TenantRequest, res: Response) => {
  try {
    const storeId = req.storeId!;
    const [store] = await db.select().from(storesTable).where(eq(storesTable.id, storeId)).limit(1);
    if (!store) {
      return res.status(404).json({ error: "Store not found." });
    }

    const billingStoreId = (process.env.PLATFORM_BILLING_STORE_ID || "").trim() || storeId;
    const [config, products, teamMembers] = await Promise.all([
      loadStoreMonetizationConfig(billingStoreId),
      db.select({ id: productsTable.id }).from(productsTable).where(eq(productsTable.storeId, storeId)),
      db.select({ id: teamMembersTable.id }).from(teamMembersTable).where(eq(teamMembersTable.storeId, storeId)),
    ]);

    const activeProvider = (store.activePaymentProvider || "stripe")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)[0] as PaymentProviderType | undefined;

    const effectiveFee = await resolveEffectiveCheckoutCommission({
      storeId,
      storePlanTier: store.planTier,
      provider: activeProvider || "stripe",
    });

    const fallbackLimits = getPlanLimits(store.planTier);
    const currentTierKey = (["starter", "growth", "enterprise"].includes(
      String(store.planTier || "starter").toLowerCase()
    )
      ? String(store.planTier || "starter").toLowerCase()
      : "starter") as PlanTierId;
    const configuredTier = config.plans[currentTierKey];

    return res.json({
      storeId: store.id,
      storeName: store.name,
      currentPlan: currentTierKey,
      effectiveCommissionBps: effectiveFee.commissionBps,
      collectionMode: effectiveFee.collectionMode,
      usage: {
        products: products.length,
        maxProducts: configuredTier?.maxProducts ?? (Number.isFinite(fallbackLimits.maxProducts) ? fallbackLimits.maxProducts : null),
        teamMembers: teamMembers.length,
        maxTeamMembers:
          configuredTier?.maxTeamMembers ?? (Number.isFinite(fallbackLimits.maxTeamMembers) ? fallbackLimits.maxTeamMembers : null),
      },
      currency: config.currency,
      plans: config.plans,
      verificationFeeEnabled: config.verificationFeeEnabled,
      businessVerificationFeeMinor: config.businessVerificationFeeMinor,
      verificationBillingMode: config.verificationBillingMode,
      billingConfigured: Boolean(
        (process.env.PLATFORM_BILLING_STORE_ID || "").trim() && config.currency
      ),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load plan details." });
  }
});

/**
 * POST /api/monetization/plan-checkout
 * Initializes a real payment session through the configured platform billing store.
 * Fails closed (503) if pricing or platform billing credentials are not configured.
 */
router.post("/monetization/plan-checkout", requireAdmin, async (req: TenantRequest, res: Response) => {
  const parsed = planCheckoutSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid plan checkout request.", details: parsed.error.flatten() });
  }

  const billingStoreId = (process.env.PLATFORM_BILLING_STORE_ID || "").trim();
  if (!billingStoreId) {
    return res.status(503).json({
      error: "Platform billing store is not configured yet (set PLATFORM_BILLING_STORE_ID and connect a payment provider on that store).",
      code: "PLATFORM_BILLING_NOT_CONFIGURED",
    });
  }

  const storeId = req.storeId!;
  const config = await loadStoreMonetizationConfig(billingStoreId);
  const targetPlan = config.plans[parsed.data.targetPlan];
  const interval: BillingInterval = parsed.data.interval;
  const priceMinor = interval === "annual" ? targetPlan?.annualPriceMinor : targetPlan?.monthlyPriceMinor;

  if (!config.currency || !targetPlan?.enabled || typeof priceMinor !== "number" || priceMinor <= 0) {
    return res.status(503).json({
      error: `${parsed.data.targetPlan} (${interval}) pricing is not configured yet. Configure it in Admin -> Monetization.`,
      code: "PLAN_PRICING_NOT_CONFIGURED",
    });
  }

  const provider = (parsed.data.provider ||
    (process.env.PLATFORM_BILLING_PROVIDER || "").trim() ||
    undefined) as PaymentProviderType | undefined;

  const baseAppUrl = (process.env.PUBLIC_APP_URL || process.env.APP_URL || "https://looma.prigidcollection.workers.dev").replace(/\/+$/, "");
  const reference = `plan_${parsed.data.targetPlan}_${storeId.slice(0, 8)}_${Date.now()}`;
  const callbackUrl = parsed.data.callbackUrl || `${baseAppUrl}/settings?billing=plan_return`;

  try {
    const result = await paymentService.initializeCheckout({
      storeId: billingStoreId,
      provider,
      reference,
      amount: priceMinor,
      baseCurrency: config.currency,
      currency: config.currency,
      customerEmail: req.adminUser?.email || "merchant@looma.app",
      customerName: req.adminUser?.name || req.store?.name || "Looma Merchant",
      callbackUrl,
      cancelUrl: parsed.data.cancelUrl || callbackUrl,
      commissionBps: 0,
      platformFeeCollectionMode: "disabled",
      checkoutSource: "external_checkout",
      items: [
        {
          name: `Looma ${targetPlan.label} Store Plan (${interval})`,
          quantity: 1,
          price: priceMinor / 100,
        },
      ],
      metadata: {
        billingType: "store_plan_upgrade",
        targetStoreId: storeId,
        targetPlan: parsed.data.targetPlan,
        billingInterval: interval,
        expectedAmountMinor: priceMinor,
        expectedCurrency: config.currency,
        actorUserId: req.adminUser?.id || "",
      },
    });

    return res.json({
      reference: result.reference,
      provider: result.provider,
      authorizationUrl: result.authorizationUrl,
      amountMinor: priceMinor,
      currency: config.currency,
      targetPlan: parsed.data.targetPlan,
      interval,
    });
  } catch (err: any) {
    return res.status(err?.statusCode || 502).json({
      error: err?.message || "Unable to initialize plan upgrade checkout.",
    });
  }
});

/**
 * POST /api/monetization/plan-verify
 * Verifies a completed plan upgrade payment server-side and upgrades stores.plan_tier
 * only after exact provider verification passes.
 */
router.post("/monetization/plan-verify", requireAdmin, async (req: TenantRequest, res: Response) => {
  const parsed = planVerifySchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "A valid payment reference is required." });
  }

  const billingStoreId = (process.env.PLATFORM_BILLING_STORE_ID || "").trim();
  if (!billingStoreId) {
    return res.status(503).json({
      error: "Platform billing store is not configured.",
      code: "PLATFORM_BILLING_NOT_CONFIGURED",
    });
  }

  const storeId = req.storeId!;
  const [tx] = await db
    .select()
    .from(paymentTransactionsTable)
    .where(
      and(
        eq(paymentTransactionsTable.storeId, billingStoreId),
        eq(paymentTransactionsTable.reference, parsed.data.reference)
      )
    )
    .limit(1);

  if (!tx) {
    return res.status(404).json({ error: "Plan payment reference not found." });
  }

  const meta = (tx.metadata && typeof tx.metadata === "object" ? tx.metadata : {}) as Record<string, unknown>;
  if (meta.billingType !== "store_plan_upgrade" || meta.targetStoreId !== storeId) {
    return res.status(403).json({ error: "This payment reference does not belong to your store." });
  }

  const targetPlanParsed = planTierSchema.safeParse(meta.targetPlan);
  if (!targetPlanParsed.success || targetPlanParsed.data === "starter") {
    return res.status(400).json({ error: "Payment metadata contains an invalid target plan." });
  }

  try {
    const verification = await paymentService.verifyCheckout({
      storeId: billingStoreId,
      reference: parsed.data.reference,
    });
    if (!verification.success || verification.status !== "paid") {
      return res.status(402).json({
        error: "Payment has not been confirmed as paid yet.",
        status: verification.status,
      });
    }

    const nextPlan = targetPlanParsed.data;
    await db
      .update(storesTable)
      .set({ planTier: nextPlan, updatedAt: new Date() })
      .where(eq(storesTable.id, storeId));

    await db.insert(paymentAuditLogsTable).values({
      id: randomUUID(),
      storeId,
      userId: req.adminUser?.id || null,
      action: "STORE_PLAN_UPGRADED",
      provider: tx.provider,
      details: {
        reference: tx.reference,
        planTier: nextPlan,
        billingInterval: meta.billingInterval || "monthly",
        amountMinor: verification.amount,
        currency: verification.currency,
      },
    });

    return res.json({
      success: true,
      storeId,
      planTier: nextPlan,
      reference: tx.reference,
      amountMinor: verification.amount,
      currency: verification.currency,
    });
  } catch (err: any) {
    return res.status(err?.statusCode || 502).json({
      error: err?.message || "Failed to verify plan upgrade payment.",
    });
  }
});

/**
 * GET /api/admin/monetization/ledger-summary
 * Returns real aggregated revenue, commission, vendor payable, and store plan counts.
 * Accessible by PLATFORM_ADMIN session OR trusted Worker internal SSO secret.
 */
router.get("/admin/monetization/ledger-summary", async (req: TenantRequest, res: Response) => {
  if (!hasValidInternalSecret(req)) {
    return requirePlatformAdmin(req, res, async () => {
      try {
        const summary = await buildPlatformLedgerSummary();
        return res.json(summary);
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || "Failed to load ledger summary." });
      }
    });
  }
  try {
    const summary = await buildPlatformLedgerSummary();
    return res.json(summary);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load ledger summary." });
  }
});

/**
 * POST /api/admin/monetization/config
 * Persists platform monetization config into app_settings on the platform billing store
 * (or per-store commission override). Requires PLATFORM_ADMIN or internal Worker secret.
 */
router.post("/admin/monetization/config", async (req: TenantRequest, res: Response) => {
  const handleSave = async () => {
    const parsed = configUpdateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid monetization config payload.", details: parsed.error.flatten() });
    }
    const targetStoreId = parsed.data.storeId || (process.env.PLATFORM_BILLING_STORE_ID || "").trim();
    if (!targetStoreId) {
      return res.status(400).json({
        error: "Specify storeId or configure PLATFORM_BILLING_STORE_ID before syncing monetization settings to Commerce API.",
      });
    }
    const [exists] = await db
      .select({ id: storesTable.id })
      .from(storesTable)
      .where(eq(storesTable.id, targetStoreId))
      .limit(1);
    if (!exists) {
      return res.status(404).json({ error: "Target store not found." });
    }

    const sanitized = parseMonetizationConfig(parsed.data.config);
    await upsertAppSetting(
      targetStoreId,
      APP_SETTING_KEYS.MONETIZATION_CONFIG_JSON,
      JSON.stringify(sanitized)
    );

    if (parsed.data.commissionBpsOverride !== undefined) {
      await upsertAppSetting(
        targetStoreId,
        APP_SETTING_KEYS.COMMISSION_BPS_OVERRIDE,
        parsed.data.commissionBpsOverride === null ? "" : String(parsed.data.commissionBpsOverride)
      );
    }

    return res.json({ success: true, storeId: targetStoreId, config: sanitized });
  };

  if (!hasValidInternalSecret(req)) {
    return requirePlatformAdmin(req, res, () => {
      void handleSave();
    });
  }
  return handleSave();
});

const internalVerificationCheckoutSchema = z.object({
  uid: z.string().trim().min(1).max(128),
  email: z.string().trim().email().max(254).optional(),
  customerName: z.string().trim().min(1).max(120).optional(),
  targetType: z.enum(["personal", "business"]),
  businessProfileId: z.string().trim().max(128).optional(),
  amountMinor: z.number().int().min(1).max(100_000_000),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/),
  billingMode: z.enum(["one_time", "monthly", "annual"]).default("one_time"),
  provider: providerSchema.optional(),
  callbackUrl: z.string().url().max(1000).optional(),
  cancelUrl: z.string().url().max(1000).optional(),
});

const internalVerificationVerifySchema = z.object({
  reference: z.string().trim().min(6).max(128),
  uid: z.string().trim().min(1).max(128),
});

/**
 * POST /api/internal/monetization/verification/checkout
 * Server-to-server endpoint invoked by the main Worker to create a real paid
 * badge verification checkout session on PLATFORM_BILLING_STORE_ID.
 */
router.post(
  "/internal/monetization/verification/checkout",
  async (req: TenantRequest, res: Response) => {
    if (!hasValidInternalSecret(req)) {
      return res.status(403).json({ error: "Forbidden: invalid internal secret." });
    }
    const parsed = internalVerificationCheckoutSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid verification checkout payload.", details: parsed.error.flatten() });
    }

    const billingStoreId = (process.env.PLATFORM_BILLING_STORE_ID || "").trim();
    if (!billingStoreId) {
      return res.status(503).json({
        error: "Platform billing store is not configured yet (set PLATFORM_BILLING_STORE_ID and connect a payment provider on that store).",
        code: "PLATFORM_BILLING_NOT_CONFIGURED",
      });
    }

    const currency = parsed.data.currency.toUpperCase();
    const provider = (parsed.data.provider ||
      (process.env.PLATFORM_BILLING_PROVIDER || "").trim() ||
      undefined) as PaymentProviderType | undefined;
    const baseAppUrl = (
      process.env.PUBLIC_APP_URL ||
      process.env.APP_URL ||
      "https://looma.prigidcollection.workers.dev"
    ).replace(/\/+$/, "");
    const callbackUrl =
      parsed.data.callbackUrl || `${baseAppUrl}/settings/verification?billing=verification_return`;
    const reference = `ver_${parsed.data.targetType}_${parsed.data.uid.slice(0, 8)}_${Date.now()}`;

    try {
      const result = await paymentService.initializeCheckout({
        storeId: billingStoreId,
        provider,
        reference,
        amount: parsed.data.amountMinor,
        baseCurrency: currency,
        currency,
        customerEmail: parsed.data.email || "user@looma.app",
        customerName: parsed.data.customerName || "Looma Member",
        callbackUrl,
        cancelUrl: parsed.data.cancelUrl || callbackUrl,
        commissionBps: 0,
        platformFeeCollectionMode: "disabled",
        checkoutSource: "external_checkout",
        items: [
          {
            name: `Looma ${parsed.data.targetType === "business" ? "Business" : "Personal"} Badge Verification (${parsed.data.billingMode})`,
            quantity: 1,
            price: parsed.data.amountMinor / 100,
          },
        ],
        metadata: {
          billingType: "badge_verification",
          actorUid: parsed.data.uid,
          targetType: parsed.data.targetType,
          businessProfileId: parsed.data.businessProfileId || "",
          billingMode: parsed.data.billingMode,
          expectedAmountMinor: parsed.data.amountMinor,
          expectedCurrency: currency,
        },
      });

      return res.json({
        reference: result.reference,
        provider: result.provider,
        authorizationUrl: result.authorizationUrl,
        amountMinor: parsed.data.amountMinor,
        currency,
        billingMode: parsed.data.billingMode,
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 502).json({
        error: err?.message || "Unable to initialize badge verification checkout.",
      });
    }
  }
);

/**
 * POST /api/internal/monetization/verification/verify
 * Server-to-server endpoint invoked by the main Worker to confirm exact provider
 * capture for a badge verification payment reference belonging to `uid`.
 */
router.post(
  "/internal/monetization/verification/verify",
  async (req: TenantRequest, res: Response) => {
    if (!hasValidInternalSecret(req)) {
      return res.status(403).json({ error: "Forbidden: invalid internal secret." });
    }
    const parsed = internalVerificationVerifySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid verification verify payload." });
    }

    const billingStoreId = (process.env.PLATFORM_BILLING_STORE_ID || "").trim();
    if (!billingStoreId) {
      return res.status(503).json({
        error: "Platform billing store is not configured.",
        code: "PLATFORM_BILLING_NOT_CONFIGURED",
      });
    }

    const [tx] = await db
      .select()
      .from(paymentTransactionsTable)
      .where(
        and(
          eq(paymentTransactionsTable.storeId, billingStoreId),
          eq(paymentTransactionsTable.reference, parsed.data.reference)
        )
      )
      .limit(1);

    if (!tx) {
      return res.status(404).json({ error: "Verification payment reference not found." });
    }

    const meta = (tx.metadata && typeof tx.metadata === "object" ? tx.metadata : {}) as Record<string, unknown>;
    if (meta.billingType !== "badge_verification" || meta.actorUid !== parsed.data.uid) {
      return res.status(403).json({ error: "This payment reference does not belong to this account." });
    }

    try {
      const verification = await paymentService.verifyCheckout({
        storeId: billingStoreId,
        reference: parsed.data.reference,
      });
      if (!verification.success || verification.status !== "paid") {
        return res.status(402).json({
          error: "Payment has not been confirmed as paid yet.",
          status: verification.status,
        });
      }

      return res.json({
        success: true,
        reference: tx.reference,
        provider: tx.provider,
        amountMinor: verification.amount,
        currency: verification.currency,
        billingMode:
          meta.billingMode === "monthly" || meta.billingMode === "annual"
            ? meta.billingMode
            : "one_time",
        targetType: meta.targetType === "business" ? "business" : "personal",
        businessProfileId:
          typeof meta.businessProfileId === "string" ? meta.businessProfileId : "",
        paidAtMs: Date.now(),
      });
    } catch (err: any) {
      return res.status(err?.statusCode || 502).json({
        error: err?.message || "Failed to verify badge verification payment.",
      });
    }
  }
);

export default router;
