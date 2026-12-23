import { useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  Pencil,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
} from 'lucide-react';
import type { BusinessMembershipRole, BusinessProfile } from '../../types/business';
import type { BusinessMessagingSettings, QuickReplyItem } from '../../types/businessChat';
import type { ThemeMode, VerificationRequest, VerificationRequestStatus } from '../../types/social';
import {
  launchCommerceDashboardSso,
  saveBusinessMessagingSettings,
  subscribeBusinessMessagingSettings,
  subscribeBusinessVerificationRequests,
} from '../../services/businessProfiles';
import {
  fetchStorePlanOverview,
  startStorePlanCheckout,
  subscribeMonetizationConfig,
  verifyStorePlanUpgrade,
  type StorePlanOverview,
} from '../../services/monetization';
import {
  createEmptyMonetizationConfig,
  formatCommissionBps,
  formatMoneyMinor,
  isPlanCheckoutAvailable,
  resolvePlanPriceMinor,
  type BillingInterval,
  type MonetizationConfig,
} from '../../utils/monetizationLogic';
import { RequestVerificationModal } from '../RequestVerificationModal';
import { VerifiedBadge } from '../VerifiedBadge';
import { Avatar } from '../Avatar';

interface BusinessSettingsViewProps {
  businessProfile: BusinessProfile;
  role: BusinessMembershipRole;
  viewerUid: string;
  theme: ThemeMode;
  onEditBusinessProfile: (bp: BusinessProfile) => void;
  onSubmitVerificationRequest: (
    bp: BusinessProfile,
    reason: string,
    links: string[],
    documentUrls?: string[],
    paymentMeta?: {
      paymentRequired?: boolean;
      paymentStatus?: 'not_required' | 'unpaid' | 'pending' | 'waived';
      paymentReference?: string;
      billingMode?: 'one_time' | 'monthly' | 'annual';
      paymentCurrency?: string;
      paymentAmountMinor?: number;
    }
  ) => Promise<{ ok: boolean; requestId?: string; error?: string }>;
  onResubmitVerificationRequest: (
    requestId: string,
    reason: string,
    links: string[],
    documentUrls?: string[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onStoreProvisioned?: (storeId: string, storeSlug: string) => void;
}

function getVerificationStatusMeta(status: VerificationRequestStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'approved':
      return {
        label: 'Verified',
        tone: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      };
    case 'under_review':
      return {
        label: 'Under Review',
        tone: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
      };
    case 'more_info_required':
      return {
        label: 'More Info Required',
        tone: 'bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        tone: 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
      };
    default:
      return {
        label: 'Pending Review',
        tone: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      };
  }
}

export function BusinessSettingsView({
  businessProfile,
  role,
  viewerUid,
  theme,
  onEditBusinessProfile,
  onSubmitVerificationRequest,
  onResubmitVerificationRequest,
  onStoreProvisioned,
}: BusinessSettingsViewProps) {
  const [messagingSettings, setMessagingSettings] = useState<BusinessMessagingSettings | null>(
    null
  );
  const [welcomeEnabled, setWelcomeEnabled] = useState(false);
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [awayEnabled, setAwayEnabled] = useState(false);
  const [awayMessage, setAwayMessage] = useState('');
  const [quickReplies, setQuickReplies] = useState<QuickReplyItem[]>([]);
  const [newQrLabel, setNewQrLabel] = useState('');
  const [newQrText, setNewQrText] = useState('');
  const [savingMsg, setSavingMsg] = useState(false);

  const [verificationHistory, setVerificationHistory] = useState<VerificationRequest[]>([]);
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [resubmitTarget, setResubmitTarget] = useState<VerificationRequest | null>(null);

  const [portalBusy, setPortalBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [monetizationConfig, setMonetizationConfig] = useState<MonetizationConfig>(() =>
    createEmptyMonetizationConfig()
  );
  const [planOverview, setPlanOverview] = useState<StorePlanOverview | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('monthly');
  const [upgradingPlan, setUpgradingPlan] = useState<string | null>(null);

  const isAdminOrOwner = role === 'OWNER' || role === 'ADMIN';
  const canEditMessaging = role === 'OWNER' || role === 'ADMIN' || role === 'EDITOR';

  useEffect(() => {
    return subscribeMonetizationConfig(setMonetizationConfig);
  }, []);

  useEffect(() => {
    if (!isAdminOrOwner || !businessProfile.commerceStoreId) {
      setPlanOverview(null);
      setPlanError(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      const res = await fetchStorePlanOverview();
      if (cancelled) return;
      if (!res.ok) {
        setPlanError(res.error || null);
      } else if (res.data) {
        setPlanOverview(res.data);
        setPlanError(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdminOrOwner, businessProfile.commerceStoreId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAdminOrOwner || !businessProfile.commerceStoreId) return;
    const params = new URLSearchParams(window.location.search || '');
    if (params.get('billing') !== 'plan_return') return;
    const ref = params.get('reference') || params.get('trxref') || params.get('transaction_id') || '';
    if (!ref) return;

    let cancelled = false;
    void (async () => {
      const res = await verifyStorePlanUpgrade(ref);
      if (cancelled) return;
      if (!res.ok) {
        setError(res.error || 'Unable to confirm store plan upgrade payment.');
      } else {
        setNotice(`Store plan upgraded to ${res.planTier}.`);
        const refreshed = await fetchStorePlanOverview();
        if (refreshed.ok && refreshed.data) {
          setPlanOverview(refreshed.data);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdminOrOwner, businessProfile.commerceStoreId]);

  const handleStartPlanUpgrade = async (targetPlan: 'growth' | 'enterprise') => {
    setError(null);
    setNotice(null);
    setUpgradingPlan(targetPlan);
    try {
      const callbackUrl = `${window.location.origin}${window.location.pathname}?billing=plan_return`;
      const res = await startStorePlanCheckout({
        targetPlan,
        interval: billingInterval,
        callbackUrl,
        cancelUrl: callbackUrl,
      });
      if (!res.ok || !res.authorizationUrl) {
        setError(res.error || 'Unable to start store plan checkout.');
        return;
      }
      window.location.assign(res.authorizationUrl);
    } finally {
      setUpgradingPlan(null);
    }
  };

  useEffect(() => {
    return subscribeBusinessMessagingSettings(businessProfile.id, (settings) => {
      setMessagingSettings(settings);
      setWelcomeEnabled(settings.welcomeEnabled);
      setWelcomeMessage(settings.welcomeMessage);
      setAwayEnabled(settings.awayEnabled);
      setAwayMessage(settings.awayMessage);
      setQuickReplies(settings.quickReplies || []);
    });
  }, [businessProfile.id]);

  useEffect(() => {
    return subscribeBusinessVerificationRequests(
      businessProfile.id,
      businessProfile.ownerUid,
      setVerificationHistory
    );
  }, [businessProfile.id, businessProfile.ownerUid]);

  const latestVerification = verificationHistory[0] || null;
  const canRequestVerification =
    isAdminOrOwner &&
    !businessProfile.verified &&
    (!latestVerification ||
      latestVerification.status === 'rejected' ||
      latestVerification.status === 'more_info_required');

  const handleSaveMessaging = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditMessaging || savingMsg) return;
    setError(null);
    setNotice(null);
    setSavingMsg(true);
    try {
      await saveBusinessMessagingSettings(businessProfile.id, viewerUid, {
        welcomeEnabled,
        welcomeMessage,
        awayEnabled,
        awayMessage,
        quickReplies,
      });
      setNotice('Automated business messaging settings saved.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save messaging settings.'
      );
    } finally {
      setSavingMsg(false);
    }
  };

  const handleAddQuickReply = () => {
    if (!newQrLabel.trim() || !newQrText.trim()) return;
    setQuickReplies((prev) =>
      [
        ...prev,
        {
          id: `qr_${Date.now()}`,
          label: newQrLabel.trim().slice(0, 60),
          text: newQrText.trim().slice(0, 500),
        },
      ].slice(0, 20)
    );
    setNewQrLabel('');
    setNewQrText('');
  };

  const handleCopyBusinessLink = async () => {
    const url = `${window.location.origin}/business/${businessProfile.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handlePortalLaunch = async () => {
    if (!isAdminOrOwner || portalBusy) return;
    if (!businessProfile.commerceStoreId) {
      setError('Storefronts are manually created by a developer administrator.');
      return;
    }
    setError(null);
    setPortalBusy(true);
    try {
      await launchCommerceDashboardSso(businessProfile.id);
    } catch (err) {
      console.warn('[BusinessSettingsView] Failed to open portal via SSO, redirecting directly to /seller/:', err);
      if (typeof window !== 'undefined') {
        window.location.assign(`/seller/?businessProfileId=${encodeURIComponent(businessProfile.id)}`);
      }
    } finally {
      setPortalBusy(false);
    }
  };

  return (
    <section aria-label="Business Profile Settings" className="space-y-6">
      {error && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-2 w-full">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {/* Business Identity Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar
              src={businessProfile.logoUrl}
              name={businessProfile.displayName}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {businessProfile.displayName}
                </h2>
                {businessProfile.verified && <VerifiedBadge size={16} />}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                @{businessProfile.slug} · {businessProfile.category} · {businessProfile.currency}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyBusinessLink()}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
            </button>
            {isAdminOrOwner && (
              <button
                type="button"
                onClick={() => onEditBusinessProfile(businessProfile)}
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Edit Business Details</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Exclusive Business Commerce Seller Portal Card */}
      {isAdminOrOwner && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <Store className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Merchant Storefront & Seller Portal</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {businessProfile.commerceStoreId
                ? `Connected Storefront: ${businessProfile.commerceStoreSlug || businessProfile.slug}`
                : 'Storefronts are manually created and connected by a developer administrator.'}
            </p>
          </div>

          {businessProfile.commerceStoreId && (
            <button
              type="button"
              disabled={portalBusy}
              onClick={() => void handlePortalLaunch()}
              title={portalBusy ? 'Authorizing...' : 'Launch Seller Portal'}
              aria-label={portalBusy ? 'Authorizing...' : 'Launch Seller Portal'}
              className="min-h-[40px] w-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center cursor-pointer disabled:opacity-60 shrink-0"
            >
              <Store className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Store Plan, Quotas & Commission */}
      {isAdminOrOwner && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Store Plan &amp; Platform Commission
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {planOverview
                  ? `Active tier: ${planOverview.currentPlan.toUpperCase()} · Commission: ${formatCommissionBps(planOverview.effectiveCommissionBps)} · ${planOverview.usage.products}${planOverview.usage.maxProducts ? `/${planOverview.usage.maxProducts}` : ''} products · ${planOverview.usage.teamMembers}${planOverview.usage.maxTeamMembers ? `/${planOverview.usage.maxTeamMembers}` : ''} team members`
                  : businessProfile.commerceStoreId
                    ? planError || 'Loading live plan usage from Commerce API...'
                    : 'Connect a merchant storefront to activate plan billing and commission tiers.'}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setBillingInterval('monthly')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  billingInterval === 'monthly'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingInterval('annual')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  billingInterval === 'annual'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Annual
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(['starter', 'growth', 'enterprise'] as const).map((tierId) => {
              const planSource = planOverview?.plans?.[tierId] || monetizationConfig.plans[tierId];
              const currency = planOverview?.currency || monetizationConfig.currency;
              const priceMinor = resolvePlanPriceMinor(planSource, billingInterval);
              const isCurrent = (planOverview?.currentPlan || 'starter') === tierId;
              const canUpgrade =
                tierId !== 'starter' &&
                !isCurrent &&
                Boolean(businessProfile.commerceStoreId) &&
                isPlanCheckoutAvailable(planSource, billingInterval, currency);

              return (
                <div
                  key={tierId}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    isCurrent
                      ? 'border-blue-600 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                        {planSource.label}
                      </span>
                      {isCurrent && (
                        <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                      {priceMinor !== null && currency
                        ? `${formatMoneyMinor(priceMinor, currency)} / ${billingInterval === 'annual' ? 'yr' : 'mo'}`
                        : tierId === 'starter'
                          ? 'Base tier'
                          : 'Price not configured'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Products: {planSource.maxProducts ?? 'Unlimited'} · Team: {planSource.maxTeamMembers ?? 'Unlimited'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Commission: {planSource.commissionBps !== null ? formatCommissionBps(planSource.commissionBps) : 'Platform default'}
                      {planSource.includesVerification ? ' · Verification included' : ''}
                    </p>
                  </div>
                  {canUpgrade && (
                    <button
                      type="button"
                      disabled={upgradingPlan !== null}
                      onClick={() => void handleStartPlanUpgrade(tierId)}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {upgradingPlan === tierId ? 'Starting checkout...' : `Upgrade to ${planSource.label}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Business Verification Application Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Business Verification</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Submit official entity details and documents to earn a verified Business badge on @{businessProfile.slug}.
            </p>
          </div>

          {businessProfile.verified ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <VerifiedBadge size={14} />
              <span>Verified Business</span>
            </span>
          ) : canRequestVerification ? (
            <button
              type="button"
              onClick={() => {
                setResubmitTarget(
                  latestVerification &&
                    (latestVerification.status === 'more_info_required' ||
                      latestVerification.status === 'rejected')
                    ? latestVerification
                    : null
                );
                setVerifyModalOpen(true);
              }}
              title={
                latestVerification?.status === 'more_info_required'
                  ? 'Submit Additional Info'
                  : latestVerification?.status === 'rejected'
                    ? 'Resubmit Verification'
                    : 'Request Verification'
              }
              aria-label={
                latestVerification?.status === 'more_info_required'
                  ? 'Submit Additional Info'
                  : latestVerification?.status === 'rejected'
                    ? 'Resubmit Verification'
                    : 'Request Verification'
              }
              className="min-h-[40px] w-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : latestVerification ? (
            <span
              className={`px-3 py-1 rounded-xl text-xs font-semibold border ${
                getVerificationStatusMeta(latestVerification.status).tone
              }`}
            >
              {getVerificationStatusMeta(latestVerification.status).label}
            </span>
          ) : null}
        </div>

        {verificationHistory.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Verification Request History
            </p>
            {verificationHistory.map((item) => {
              const meta = getVerificationStatusMeta(item.status);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${meta.tone}`}>
                      {meta.label}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {new Date(item.createdAtMs).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">{item.reason}</p>
                  {item.reviewerNote && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Reviewer note: <span className="font-medium text-slate-700 dark:text-slate-200">{item.reviewerNote}</span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Business Messaging Automations & Quick Replies */}
      <form
        onSubmit={handleSaveMessaging}
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>Business Inbox Automations & Quick Replies</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Configure automated welcome/away replies and saved canned responses for customer conversations.
            </p>
          </div>
          {canEditMessaging && messagingSettings && (
            <button
              type="submit"
              disabled={savingMsg}
              className="min-h-[38px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {savingMsg ? 'Saving...' : 'Save Messaging'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <label className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
              <span>Automated Welcome Message</span>
              <input
                type="checkbox"
                disabled={!canEditMessaging}
                checked={welcomeEnabled}
                onChange={(e) => setWelcomeEnabled(e.target.checked)}
                className="rounded border-slate-300"
              />
            </label>
            <textarea
              rows={3}
              maxLength={500}
              disabled={!canEditMessaging}
              value={welcomeMessage}
              onChange={(e) => setWelcomeMessage(e.target.value)}
              placeholder="Hi! Thanks for messaging our store..."
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs resize-none"
            />
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
            <label className="flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer">
              <span>Automated Away Message</span>
              <input
                type="checkbox"
                disabled={!canEditMessaging}
                checked={awayEnabled}
                onChange={(e) => setAwayEnabled(e.target.checked)}
                className="rounded border-slate-300"
              />
            </label>
            <textarea
              rows={3}
              maxLength={500}
              disabled={!canEditMessaging}
              value={awayMessage}
              onChange={(e) => setAwayMessage(e.target.value)}
              placeholder="Our support hours are..."
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs resize-none"
            />
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            Saved Quick Replies ({quickReplies.length}/20)
          </p>
          {quickReplies.length > 0 && (
            <div className="space-y-2">
              {quickReplies.map((qr) => (
                <div
                  key={qr.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white">{qr.label}</p>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">{qr.text}</p>
                  </div>
                  {canEditMessaging && (
                    <button
                      type="button"
                      onClick={() =>
                        setQuickReplies((prev) => prev.filter((item) => item.id !== qr.id))
                      }
                      aria-label={`Delete quick reply ${qr.label}`}
                      className="min-h-[30px] min-w-[30px] rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {canEditMessaging && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={60}
                value={newQrLabel}
                onChange={(e) => setNewQrLabel(e.target.value)}
                placeholder="Label (e.g. Shipping Time)"
                aria-label="Quick reply label"
                className="sm:w-48 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <input
                type="text"
                maxLength={500}
                value={newQrText}
                onChange={(e) => setNewQrText(e.target.value)}
                placeholder="Full response message..."
                aria-label="Quick reply text"
                className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <button
                type="button"
                onClick={handleAddQuickReply}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Reply</span>
              </button>
            </div>
          )}
        </div>
      </form>

      <RequestVerificationModal
        isOpen={verifyModalOpen}
        onClose={() => {
          setVerifyModalOpen(false);
          setResubmitTarget(null);
        }}
        theme={theme}
        targetType="business"
        businessProfile={businessProfile}
        storePlanTier={planOverview?.currentPlan || null}
        initialReason={resubmitTarget?.reason || ''}
        initialLinks={resubmitTarget?.links || []}
        initialDocumentUrls={resubmitTarget?.documentUrls || []}
        onSubmit={async (reason, links, documentUrls, paymentMeta) => {
          if (resubmitTarget && resubmitTarget.status === 'more_info_required') {
            return onResubmitVerificationRequest(
              resubmitTarget.id,
              reason,
              links,
              documentUrls
            );
          }
          return onSubmitVerificationRequest(
            businessProfile,
            reason,
            links,
            documentUrls,
            paymentMeta
          );
        }}
      />
    </section>
  );
}
