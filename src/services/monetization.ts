import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  createEmptyMonetizationConfig,
  parseMonetizationConfigJson,
  toPlainMonetizationError,
  type BillingInterval,
  type MonetizationConfig,
  type MonetizationLedgerSummary,
  type MonetizationProviderKey,
  type PlanTierId,
} from '../utils/monetizationLogic';

const getApiBase = (): string => {
  const envUrl = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_API_BASE_URL || ''
  ).trim();
  return envUrl.replace(/\/+$/, '');
};

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to complete this action.');
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export function subscribeMonetizationConfig(
  onUpdate: (config: MonetizationConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'adminConfig', 'monetization'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(createEmptyMonetizationConfig());
        return;
      }
      const data = snap.data() as { monetizationConfigJson?: string };
      onUpdate(parseMonetizationConfigJson(data.monetizationConfigJson));
    },
    () => {
      onUpdate(createEmptyMonetizationConfig());
    }
  );
}

export async function fetchMonetizationConfigOnce(): Promise<MonetizationConfig> {
  try {
    const snap = await getDoc(doc(db, 'adminConfig', 'monetization'));
    if (!snap.exists()) {
      return createEmptyMonetizationConfig();
    }
    const data = snap.data() as { monetizationConfigJson?: string };
    return parseMonetizationConfigJson(data.monetizationConfigJson);
  } catch {
    return createEmptyMonetizationConfig();
  }
}

export interface StorePlanOverview {
  storeId: string;
  storeName: string;
  currentPlan: PlanTierId;
  effectiveCommissionBps: number;
  collectionMode: 'automatic_split' | 'ledger_settlement' | 'disabled';
  usage: {
    products: number;
    maxProducts: number | null;
    teamMembers: number;
    maxTeamMembers: number | null;
  };
  currency: string;
  plans: MonetizationConfig['plans'];
  verificationFeeEnabled: boolean;
  businessVerificationFeeMinor: number | null;
  verificationBillingMode: MonetizationConfig['verificationBillingMode'];
  billingConfigured: boolean;
}

export async function fetchStorePlanOverview(): Promise<{
  ok: boolean;
  data?: StorePlanOverview;
  error?: string;
}> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch(`${getApiBase()}/api/commerce/monetization/plans`, {
      method: 'GET',
      headers,
      credentials: 'include',
    });
    const json = (await res.json().catch(() => ({}))) as StorePlanOverview & { error?: string };
    if (!res.ok) {
      return { ok: false, error: json.error || `Unable to load store plan (HTTP ${res.status}).` };
    }
    return { ok: true, data: json };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach billing service.',
    };
  }
}

export async function startStorePlanCheckout(params: {
  targetPlan: 'growth' | 'enterprise';
  interval: BillingInterval;
  provider?: MonetizationProviderKey;
  callbackUrl?: string;
  cancelUrl?: string;
}): Promise<{
  ok: boolean;
  reference?: string;
  authorizationUrl?: string;
  provider?: string;
  error?: string;
}> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch(`${getApiBase()}/api/commerce/monetization/plan-checkout`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(params),
    });
    const json = (await res.json().catch(() => ({}))) as {
      reference?: string;
      authorizationUrl?: string;
      provider?: string;
      error?: string;
    };
    if (!res.ok || !json.authorizationUrl) {
      return { ok: false, error: json.error || 'Unable to start plan upgrade checkout.' };
    }
    return {
      ok: true,
      reference: json.reference,
      authorizationUrl: json.authorizationUrl,
      provider: json.provider,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to start plan upgrade checkout.',
    };
  }
}

export async function verifyStorePlanUpgrade(reference: string): Promise<{
  ok: boolean;
  planTier?: PlanTierId;
  error?: string;
}> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch(`${getApiBase()}/api/commerce/monetization/plan-verify`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({ reference }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      planTier?: PlanTierId;
      error?: string;
    };
    if (!res.ok || !json.success) {
      return { ok: false, error: json.error || 'Unable to verify plan payment.' };
    }
    return { ok: true, planTier: json.planTier };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify plan payment.',
    };
  }
}

export async function startVerificationCheckout(params: {
  targetType: 'personal' | 'business';
  businessProfileId?: string;
  storePlanTier?: string;
  provider?: MonetizationProviderKey;
  callbackUrl?: string;
  cancelUrl?: string;
}): Promise<{
  ok: boolean;
  required?: boolean;
  waivedByPlan?: boolean;
  reason?: string;
  reference?: string;
  authorizationUrl?: string;
  provider?: string;
  amountMinor?: number;
  currency?: string;
  error?: string;
}> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch(`${getApiBase()}/api/monetization/verification/checkout`, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const json = (await res.json().catch(() => ({}))) as {
      required?: boolean;
      waivedByPlan?: boolean;
      reason?: string;
      reference?: string;
      authorizationUrl?: string;
      provider?: string;
      amountMinor?: number;
      currency?: string;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, error: json.error || 'Unable to start verification checkout.' };
    }
    return { ok: true, ...json };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to start verification checkout.',
    };
  }
}

export async function verifyVerificationPayment(params: {
  reference: string;
  requestId?: string;
}): Promise<{
  ok: boolean;
  firestoreUpdated?: boolean;
  amountMinor?: number;
  currency?: string;
  provider?: string;
  error?: string;
}> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch(`${getApiBase()}/api/monetization/verification/verify`, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const json = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      firestoreUpdated?: boolean;
      amountMinor?: number;
      currency?: string;
      provider?: string;
      error?: string;
    };
    if (!res.ok || !json.success) {
      return { ok: false, error: json.error || 'Payment verification failed.' };
    }
    return {
      ok: true,
      firestoreUpdated: json.firestoreUpdated,
      amountMinor: json.amountMinor,
      currency: json.currency,
      provider: json.provider,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Payment verification failed.',
    };
  }
}

export async function fetchAdminLedgerSummary(): Promise<{
  ok: boolean;
  data?: MonetizationLedgerSummary;
  error?: string;
}> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch(`${getApiBase()}/api/admin/monetization/ledger-summary`, {
      method: 'GET',
      headers,
    });
    const json = (await res.json().catch(() => ({}))) as MonetizationLedgerSummary & {
      error?: string;
    };
    if (!res.ok) {
      const rawError = json.error || `HTTP ${res.status}`;
      console.warn('[Monetization] Ledger summary request failed:', rawError);
      return { ok: false, error: toPlainMonetizationError(rawError) };
    }
    return { ok: true, data: json };
  } catch (err) {
    console.warn('[Monetization] Ledger summary unreachable:', err);
    return {
      ok: false,
      error: "Commerce sync isn't set up yet. Contact the developer.",
    };
  }
}

export async function syncAdminMonetizationToCommerce(params: {
  config: MonetizationConfig;
  storeId?: string;
  commissionBpsOverride?: number | null;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const headers = await getBearerHeaders();
    const res = await fetch(`${getApiBase()}/api/admin/monetization/sync`, {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string; success?: boolean };
    if (!res.ok || !json.success) {
      const rawError = json.error || `HTTP ${res.status}`;
      console.warn('[Monetization] Commerce sync failed:', rawError);
      return { ok: false, error: toPlainMonetizationError(rawError) };
    }
    return { ok: true };
  } catch (err) {
    console.warn('[Monetization] Commerce sync unreachable:', err);
    return {
      ok: false,
      error: "Commerce sync isn't set up yet. Contact the developer.",
    };
  }
}
