import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Percent,
  RefreshCw,
  Save,
  Store,
  TrendingUp,
} from 'lucide-react';
import {
  MONETIZATION_PROVIDER_KEYS,
  PLAN_TIER_IDS,
  SUPPORTED_BILLING_CURRENCIES,
  formatBpsToPercentInput,
  formatCommissionBps,
  formatMinorToMajorInput,
  formatMoneyMinor,
  parseMajorPriceToMinor,
  parsePercentToBps,
  toPlainMonetizationError,
  validateMonetizationConfigInput,
  type MonetizationConfig,
  type MonetizationLedgerSummary,
  type MonetizationProviderKey,
  type PlanTierId,
  type VerificationBillingMode,
} from '../../src/utils/monetizationLogic';

interface MonetizationSectionProps {
  config: MonetizationConfig;
  ledgerSummary: MonetizationLedgerSummary | null;
  ledgerLoading: boolean;
  ledgerError: string | null;
  canEdit: boolean;
  onRefreshLedger: () => Promise<void>;
  onSaveConfig: (
    nextConfig: MonetizationConfig,
    options?: { syncCommerce?: boolean }
  ) => Promise<{ ok: boolean; syncedCommerce?: boolean; syncError?: string; error?: string }>;
}

const PROVIDER_LABELS: Record<MonetizationProviderKey, string> = {
  stripe: 'Stripe Connect',
  paystack: 'Paystack Subaccounts',
  flutterwave: 'Flutterwave Subaccounts',
  loomapay: 'LoomaPay Split',
};

const BILLING_MODE_OPTIONS: Array<{ id: VerificationBillingMode; label: string }> = [
  { id: 'one_time', label: 'One-time review fee' },
  { id: 'monthly', label: 'Monthly subscription' },
  { id: 'annual', label: 'Annual subscription' },
];

type FeedbackState =
  | { kind: 'success' | 'warning' | 'error'; text: string }
  | null;

type FieldErrors = Record<string, string>;

function buildPlanPriceInputs(
  config: MonetizationConfig
): Record<PlanTierId, { monthly: string; annual: string }> {
  return {
    starter: {
      monthly: formatMinorToMajorInput(config.plans.starter.monthlyPriceMinor),
      annual: formatMinorToMajorInput(config.plans.starter.annualPriceMinor),
    },
    growth: {
      monthly: formatMinorToMajorInput(config.plans.growth.monthlyPriceMinor),
      annual: formatMinorToMajorInput(config.plans.growth.annualPriceMinor),
    },
    enterprise: {
      monthly: formatMinorToMajorInput(config.plans.enterprise.monthlyPriceMinor),
      annual: formatMinorToMajorInput(config.plans.enterprise.annualPriceMinor),
    },
  };
}

function buildPlanCommissionInputs(config: MonetizationConfig): Record<PlanTierId, string> {
  return {
    starter: formatBpsToPercentInput(config.plans.starter.commissionBps),
    growth: formatBpsToPercentInput(config.plans.growth.commissionBps),
    enterprise: formatBpsToPercentInput(config.plans.enterprise.commissionBps),
  };
}

function validatePositiveIntField(raw: number | null): string | null {
  if (raw === null) return null;
  if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < 1) {
    return 'Enter a whole number greater than 0, or leave blank for unlimited.';
  }
  return null;
}

function validatePriceField(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) {
    return 'Enter a valid amount of 0 or more.';
  }
  return null;
}

export function MonetizationSection({
  config,
  ledgerSummary,
  ledgerLoading,
  ledgerError,
  canEdit,
  onRefreshLedger,
  onSaveConfig,
}: MonetizationSectionProps) {
  const [draft, setDraft] = useState<MonetizationConfig>(config);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const autoFetchedLedgerRef = useRef(false);

  const [personalFeeInput, setPersonalFeeInput] = useState(() =>
    formatMinorToMajorInput(config.personalVerificationFeeMinor)
  );
  const [businessFeeInput, setBusinessFeeInput] = useState(() =>
    formatMinorToMajorInput(config.businessVerificationFeeMinor)
  );
  const [defaultCommissionInput, setDefaultCommissionInput] = useState(() =>
    formatBpsToPercentInput(config.defaultCommissionBps)
  );
  const [planPriceInputs, setPlanPriceInputs] = useState(() => buildPlanPriceInputs(config));
  const [planCommissionInputs, setPlanCommissionInputs] = useState(() =>
    buildPlanCommissionInputs(config)
  );

  useEffect(() => {
    if (autoFetchedLedgerRef.current) return;
    if (!ledgerSummary && !ledgerLoading) {
      autoFetchedLedgerRef.current = true;
      void onRefreshLedger();
    }
  }, [ledgerSummary, ledgerLoading, onRefreshLedger]);

  useEffect(() => {
    setDraft(config);
    setPersonalFeeInput(formatMinorToMajorInput(config.personalVerificationFeeMinor));
    setBusinessFeeInput(formatMinorToMajorInput(config.businessVerificationFeeMinor));
    setDefaultCommissionInput(formatBpsToPercentInput(config.defaultCommissionBps));
    setPlanPriceInputs(buildPlanPriceInputs(config));
    setPlanCommissionInputs(buildPlanCommissionInputs(config));
    setFieldErrors({});
  }, [config]);

  const resetDraft = () => {
    setDraft(config);
    setPersonalFeeInput(formatMinorToMajorInput(config.personalVerificationFeeMinor));
    setBusinessFeeInput(formatMinorToMajorInput(config.businessVerificationFeeMinor));
    setDefaultCommissionInput(formatBpsToPercentInput(config.defaultCommissionBps));
    setPlanPriceInputs(buildPlanPriceInputs(config));
    setPlanCommissionInputs(buildPlanCommissionInputs(config));
    setFieldErrors({});
    setFeedback(null);
  };

  const isDirty = useMemo(() => {
    if (draft.currency !== config.currency) return true;
    if (draft.verificationFeeEnabled !== config.verificationFeeEnabled) return true;
    if (draft.verificationBillingMode !== config.verificationBillingMode) return true;
    if (defaultCommissionInput.trim() !== formatBpsToPercentInput(config.defaultCommissionBps)) {
      return true;
    }
    if (personalFeeInput.trim() !== formatMinorToMajorInput(config.personalVerificationFeeMinor)) {
      return true;
    }
    if (businessFeeInput.trim() !== formatMinorToMajorInput(config.businessVerificationFeeMinor)) {
      return true;
    }
    for (const key of MONETIZATION_PROVIDER_KEYS) {
      if (draft.providerFeeCollection[key] !== config.providerFeeCollection[key]) return true;
    }
    for (const tierId of PLAN_TIER_IDS) {
      const a = draft.plans[tierId];
      const b = config.plans[tierId];
      if (a.enabled !== b.enabled) return true;
      if (a.includesVerification !== b.includesVerification) return true;
      if (a.maxProducts !== b.maxProducts) return true;
      if (a.maxTeamMembers !== b.maxTeamMembers) return true;
      if (planPriceInputs[tierId].monthly.trim() !== formatMinorToMajorInput(b.monthlyPriceMinor)) {
        return true;
      }
      if (planPriceInputs[tierId].annual.trim() !== formatMinorToMajorInput(b.annualPriceMinor)) {
        return true;
      }
      if (planCommissionInputs[tierId].trim() !== formatBpsToPercentInput(b.commissionBps)) {
        return true;
      }
    }
    return false;
  }, [
    config,
    defaultCommissionInput,
    draft,
    personalFeeInput,
    planCommissionInputs,
    planPriceInputs,
    businessFeeInput,
  ]);

  const currencyCode = draft.currency.trim().toUpperCase();
  const hasLegacyCurrencyOption =
    Boolean(currencyCode) &&
    !SUPPORTED_BILLING_CURRENCIES.some((opt) => opt.code === currencyCode);

  const parsedDefaultCommission = useMemo(
    () => parsePercentToBps(defaultCommissionInput),
    [defaultCommissionInput]
  );

  const platformEnvDefaultBps =
    typeof ledgerSummary?.platformDefaultCommissionBps === 'number' &&
    Number.isFinite(ledgerSummary.platformDefaultCommissionBps)
      ? ledgerSummary.platformDefaultCommissionBps
      : null;

  const effectiveDefaultForPlansBps =
    parsedDefaultCommission.valid && parsedDefaultCommission.bps !== null
      ? parsedDefaultCommission.bps
      : platformEnvDefaultBps;

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const setSingleFieldError = (key: string, message: string | null) => {
    setFieldErrors((prev) => {
      if (!message) {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      if (prev[key] === message) return prev;
      return { ...prev, [key]: message };
    });
  };

  const validateAllFields = ():
    | { ok: true; candidate: MonetizationConfig }
    | { ok: false; errors: FieldErrors } => {
    const errors: FieldErrors = {};

    const defaultCommRes = parsePercentToBps(defaultCommissionInput);
    if (!defaultCommRes.valid) {
      errors.defaultCommission = defaultCommRes.error;
    }

    const personalErr = validatePriceField(personalFeeInput);
    if (personalErr) errors.personalFee = personalErr;
    const businessErr = validatePriceField(businessFeeInput);
    if (businessErr) errors.businessFee = businessErr;

    const personalFeeMinor = parseMajorPriceToMinor(personalFeeInput);
    const businessFeeMinor = parseMajorPriceToMinor(businessFeeInput);

    if (draft.verificationFeeEnabled) {
      if (!currencyCode) {
        errors.currency = 'Select a billing currency before enabling paid verification.';
      }
      if (
        !errors.personalFee &&
        !errors.businessFee &&
        (personalFeeMinor === null || personalFeeMinor <= 0) &&
        (businessFeeMinor === null || businessFeeMinor <= 0)
      ) {
        errors.personalFee = 'Enter a fee greater than 0 for personal or business verification.';
      }
    }

    const plans: MonetizationConfig['plans'] = {
      starter: { ...draft.plans.starter },
      growth: { ...draft.plans.growth },
      enterprise: { ...draft.plans.enterprise },
    };

    for (const tierId of PLAN_TIER_IDS) {
      const mErr = validatePriceField(planPriceInputs[tierId].monthly);
      if (mErr) errors[`${tierId}.monthly`] = mErr;
      const aErr = validatePriceField(planPriceInputs[tierId].annual);
      if (aErr) errors[`${tierId}.annual`] = aErr;

      const maxProdErr = validatePositiveIntField(draft.plans[tierId].maxProducts);
      if (maxProdErr) errors[`${tierId}.maxProducts`] = maxProdErr;
      const maxTeamErr = validatePositiveIntField(draft.plans[tierId].maxTeamMembers);
      if (maxTeamErr) errors[`${tierId}.maxTeamMembers`] = maxTeamErr;

      const cRes = parsePercentToBps(planCommissionInputs[tierId]);
      if (!cRes.valid) {
        errors[`${tierId}.commission`] = cRes.error;
      }

      const monthlyPriceMinor = parseMajorPriceToMinor(planPriceInputs[tierId].monthly);
      const annualPriceMinor = parseMajorPriceToMinor(planPriceInputs[tierId].annual);

      if (
        draft.plans[tierId].enabled &&
        tierId !== 'starter' &&
        !currencyCode &&
        ((monthlyPriceMinor !== null && monthlyPriceMinor > 0) ||
          (annualPriceMinor !== null && annualPriceMinor > 0))
      ) {
        errors.currency = `Select a billing currency before enabling paid pricing on ${draft.plans[tierId].label}.`;
      }

      plans[tierId] = {
        ...draft.plans[tierId],
        monthlyPriceMinor,
        annualPriceMinor,
        commissionBps: cRes.valid ? cRes.bps : null,
      };
    }

    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    const candidate: MonetizationConfig = {
      ...draft,
      currency: currencyCode,
      defaultCommissionBps: defaultCommRes.valid ? defaultCommRes.bps : null,
      personalVerificationFeeMinor: personalFeeMinor,
      businessVerificationFeeMinor: businessFeeMinor,
      plans,
    };

    return { ok: true, candidate };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setFeedback(null);

    const validation = validateAllFields();
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      setFeedback({
        kind: 'error',
        text: 'Fix the highlighted fields before saving.',
      });
      return;
    }

    const check = validateMonetizationConfigInput(validation.candidate);
    if (!check.valid) {
      setFeedback({ kind: 'error', text: check.error });
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const res = await onSaveConfig(check.config, { syncCommerce: true });
      if (!res.ok) {
        if (res.error) console.error('[Monetization] Save failed:', res.error);
        setFeedback({
          kind: 'error',
          text: toPlainMonetizationError(
            res.error,
            "Couldn't save settings right now. Please try again."
          ),
        });
      } else if (res.syncError) {
        console.warn('[Monetization] Commerce sync pending:', res.syncError);
        setFeedback({
          kind: 'warning',
          text: 'Saved. Sync with the commerce service is pending.',
        });
      } else {
        setFeedback({
          kind: 'success',
          text: 'Settings saved and synced.',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const currencyBreakdownEntries = ledgerSummary
    ? Object.entries(ledgerSummary.currencyBreakdown || {})
    : [];
  const providerEntries = ledgerSummary ? Object.entries(ledgerSummary.byProvider || {}) : [];

  const ledgerEmptyMessage = ledgerError
    ? toPlainMonetizationError(ledgerError)
    : "Commerce sync isn't set up yet. Contact the developer.";

  return (
    <div className="space-y-6 text-base">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Manage storefront plans, commission percentages, provider fee splits, and badge verification fees.
      </p>

      {/* Live Ledger Summary */}
      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Commerce Ledger Summary
            </h2>
          </div>
          {ledgerSummary && (
            <span className="text-base text-slate-500 dark:text-slate-400 tabular-nums">
              {ledgerSummary.transactionCount} entries
            </span>
          )}
        </div>

        {ledgerLoading && !ledgerSummary ? (
          <p className="text-base text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
            Loading ledger totals...
          </p>
        ) : ledgerError || !ledgerSummary ? (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-base text-slate-600 dark:text-slate-300">
              {ledgerEmptyMessage}
            </p>
            <button
              type="button"
              onClick={() => void onRefreshLedger()}
              disabled={ledgerLoading}
              className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 text-base font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${ledgerLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{ledgerLoading ? 'Retrying...' : 'Retry'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <p className="text-base text-slate-500 dark:text-slate-400">Starter stores</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ledgerSummary.byPlanTier.starter}
                </p>
              </div>
              <div>
                <p className="text-base text-slate-500 dark:text-slate-400">Growth stores</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ledgerSummary.byPlanTier.growth}
                </p>
              </div>
              <div>
                <p className="text-base text-slate-500 dark:text-slate-400">Enterprise stores</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ledgerSummary.byPlanTier.enterprise}
                </p>
              </div>
              <div>
                <p className="text-base text-slate-500 dark:text-slate-400">Transactions</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {ledgerSummary.transactionCount}
                </p>
              </div>
            </div>

            {currencyBreakdownEntries.length > 0 ? (
              <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-4">
                <table className="w-full text-left text-base">
                  <thead>
                    <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                      <th className="py-2.5 pr-4 font-semibold">Currency</th>
                      <th className="py-2.5 pr-4 font-semibold">Gross Volume</th>
                      <th className="py-2.5 pr-4 font-semibold">Commission</th>
                      <th className="py-2.5 pr-4 font-semibold">Vendor Payable</th>
                      <th className="py-2.5 pr-4 font-semibold">Pending</th>
                      <th className="py-2.5 font-semibold">Refunds</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {currencyBreakdownEntries.map(([curr, row]) => (
                      <tr key={curr} className="text-slate-900 dark:text-slate-100">
                        <td className="py-3 pr-4 font-semibold">{curr}</td>
                        <td className="py-3 pr-4">{formatMoneyMinor(row.grossVolumeMinor, curr)}</td>
                        <td className="py-3 pr-4 font-semibold">
                          {formatMoneyMinor(row.platformCommissionMinor, curr)}
                        </td>
                        <td className="py-3 pr-4">{formatMoneyMinor(row.vendorPayableMinor, curr)}</td>
                        <td className="py-3 pr-4">{formatMoneyMinor(row.pendingSettlementMinor, curr)}</td>
                        <td className="py-3">{formatMoneyMinor(row.refundMinor, curr)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-base text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-4">
                No transactions have been recorded yet.
              </p>
            )}

            {providerEntries.length > 0 && (
              <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
                <p className="text-base font-semibold text-slate-800 dark:text-slate-200 mb-3">
                  By Payment Provider
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-base tabular-nums">
                  {providerEntries.map(([provider, stats]) => (
                    <div
                      key={provider}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 px-3.5 py-3"
                    >
                      <p className="font-semibold text-slate-900 dark:text-white capitalize">
                        {provider}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                        {stats.transactionCount} transactions
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <form
        onSubmit={handleSubmit}
        noValidate
        className={`space-y-6 ${canEdit && isDirty ? 'pb-28' : ''}`}
      >
        {feedback && (
          <div
            role={feedback.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-3.5 text-base font-medium ${
              feedback.kind === 'error'
                ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200'
                : feedback.kind === 'warning'
                  ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                  : 'border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Commission & Currency */}
        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5">
          <div className="flex items-start gap-2.5">
            <Percent className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Platform Commission &amp; Currency
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 mt-0.5">
                Enter commission as a percentage from 0% to 100% (for example, 2.5).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="monetization-currency"
                className="block text-base font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Billing currency
              </label>
              <select
                id="monetization-currency"
                disabled={!canEdit}
                value={currencyCode}
                aria-invalid={Boolean(fieldErrors.currency)}
                aria-describedby={fieldErrors.currency ? 'monetization-currency-error' : undefined}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, currency: e.target.value }));
                  clearFieldError('currency');
                }}
                className={`w-full min-h-[46px] px-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white ${
                  fieldErrors.currency
                    ? 'border-red-500 dark:border-red-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <option value="">Select currency</option>
                {hasLegacyCurrencyOption && (
                  <option value={currencyCode}>{currencyCode}</option>
                )}
                {SUPPORTED_BILLING_CURRENCIES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {fieldErrors.currency && (
                <p
                  id="monetization-currency-error"
                  role="alert"
                  className="mt-1.5 text-base text-red-600 dark:text-red-400"
                >
                  {fieldErrors.currency}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="monetization-default-commission"
                className="block text-base font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Default commission (%)
              </label>
              <div className="relative">
                <input
                  id="monetization-default-commission"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  inputMode="decimal"
                  disabled={!canEdit}
                  value={defaultCommissionInput}
                  aria-invalid={Boolean(fieldErrors.defaultCommission)}
                  aria-describedby={
                    fieldErrors.defaultCommission
                      ? 'monetization-default-commission-error'
                      : 'monetization-default-commission-help'
                  }
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDefaultCommissionInput(nextVal);
                    const check = parsePercentToBps(nextVal);
                    setSingleFieldError('defaultCommission', check.valid ? null : check.error);
                  }}
                  placeholder="e.g. 2.5"
                  className={`w-full min-h-[46px] pl-3.5 pr-9 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                    fieldErrors.defaultCommission
                      ? 'border-red-500 dark:border-red-500'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-base text-slate-500 dark:text-slate-400"
                >
                  %
                </span>
              </div>
              {fieldErrors.defaultCommission ? (
                <p
                  id="monetization-default-commission-error"
                  role="alert"
                  className="mt-1.5 text-base text-red-600 dark:text-red-400"
                >
                  {fieldErrors.defaultCommission}
                </p>
              ) : defaultCommissionInput.trim() === '' ? (
                <p
                  id="monetization-default-commission-help"
                  className="mt-1.5 text-base text-slate-500 dark:text-slate-400"
                >
                  {platformEnvDefaultBps !== null
                    ? `Using platform default: ${formatCommissionBps(platformEnvDefaultBps)}`
                    : 'Leave blank to use the platform default.'}
                </p>
              ) : null}
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
            <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
              Automatic Provider Fee Splits
            </p>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              When turned on, checkout sends the commission directly to the payment provider split. Otherwise, commission is tracked in the settlement ledger.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {MONETIZATION_PROVIDER_KEYS.map((key) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800/80 px-4 py-3 text-base cursor-pointer min-h-[48px]"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {PROVIDER_LABELS[key]}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.providerFeeCollection[key]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        providerFeeCollection: {
                          ...prev.providerFeeCollection,
                          [key]: e.target.checked,
                        },
                      }))
                    }
                    className="h-5 w-5 accent-blue-600 shrink-0"
                  />
                </label>
              ))}
            </div>
          </div>
        </section>

        {/* Storefront Plan Tiers */}
        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-2.5">
            <Store className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                E-Commerce Storefront Plans
              </h2>
              <p className="text-base text-slate-600 dark:text-slate-300 mt-0.5">
                Leave prices blank until ready for paid billing. Blank product or team limits mean unlimited.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {PLAN_TIER_IDS.map((tierId) => {
              const plan = draft.plans[tierId];
              const commErrKey = `${tierId}.commission`;
              const monthlyErrKey = `${tierId}.monthly`;
              const annualErrKey = `${tierId}.annual`;
              const maxProdErrKey = `${tierId}.maxProducts`;
              const maxTeamErrKey = `${tierId}.maxTeamMembers`;

              return (
                <div key={tierId} className="py-5 first:pt-2 last:pb-0 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="text-base font-bold uppercase tracking-wide text-slate-900 dark:text-white">
                        {plan.label || tierId}
                      </span>
                      <label className="inline-flex items-center gap-2 text-base text-slate-700 dark:text-slate-200 cursor-pointer min-h-[44px]">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={plan.enabled}
                          onChange={(e) => {
                            setDraft((prev) => ({
                              ...prev,
                              plans: {
                                ...prev.plans,
                                [tierId]: { ...prev.plans[tierId], enabled: e.target.checked },
                              },
                            }));
                            clearFieldError('currency');
                          }}
                          className="h-5 w-5 accent-blue-600"
                        />
                        <span>Enabled</span>
                      </label>
                    </div>
                    <label className="inline-flex items-center gap-2 text-base text-slate-700 dark:text-slate-200 cursor-pointer min-h-[44px]">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={plan.includesVerification}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            plans: {
                              ...prev.plans,
                              [tierId]: {
                                ...prev.plans[tierId],
                                includesVerification: e.target.checked,
                              },
                            },
                          }))
                        }
                        className="h-5 w-5 accent-blue-600"
                      />
                      <span>Waives business verification fee</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    <div>
                      <label
                        htmlFor={`${tierId}-monthly`}
                        className="block text-base font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Monthly price{currencyCode ? ` (${currencyCode})` : ''}
                      </label>
                      <input
                        id={`${tierId}-monthly`}
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        disabled={!canEdit}
                        value={planPriceInputs[tierId].monthly}
                        aria-invalid={Boolean(fieldErrors[monthlyErrKey])}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setPlanPriceInputs((prev) => ({
                            ...prev,
                            [tierId]: { ...prev[tierId], monthly: nextVal },
                          }));
                          setSingleFieldError(monthlyErrKey, validatePriceField(nextVal));
                          clearFieldError('currency');
                        }}
                        placeholder="Unset"
                        className={`w-full min-h-[46px] px-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                          fieldErrors[monthlyErrKey]
                            ? 'border-red-500 dark:border-red-500'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      />
                      {fieldErrors[monthlyErrKey] && (
                        <p role="alert" className="mt-1.5 text-base text-red-600 dark:text-red-400">
                          {fieldErrors[monthlyErrKey]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor={`${tierId}-annual`}
                        className="block text-base font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Annual price{currencyCode ? ` (${currencyCode})` : ''}
                      </label>
                      <input
                        id={`${tierId}-annual`}
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        disabled={!canEdit}
                        value={planPriceInputs[tierId].annual}
                        aria-invalid={Boolean(fieldErrors[annualErrKey])}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setPlanPriceInputs((prev) => ({
                            ...prev,
                            [tierId]: { ...prev[tierId], annual: nextVal },
                          }));
                          setSingleFieldError(annualErrKey, validatePriceField(nextVal));
                          clearFieldError('currency');
                        }}
                        placeholder="Unset"
                        className={`w-full min-h-[46px] px-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                          fieldErrors[annualErrKey]
                            ? 'border-red-500 dark:border-red-500'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      />
                      {fieldErrors[annualErrKey] && (
                        <p role="alert" className="mt-1.5 text-base text-red-600 dark:text-red-400">
                          {fieldErrors[annualErrKey]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor={`${tierId}-max-products`}
                        className="block text-base font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Max products
                      </label>
                      <input
                        id={`${tierId}-max-products`}
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={plan.maxProducts ?? ''}
                        aria-invalid={Boolean(fieldErrors[maxProdErrKey])}
                        onChange={(e) => {
                          const nextNum = e.target.value === '' ? null : Number(e.target.value);
                          setDraft((prev) => ({
                            ...prev,
                            plans: {
                              ...prev.plans,
                              [tierId]: {
                                ...prev.plans[tierId],
                                maxProducts: nextNum,
                              },
                            },
                          }));
                          setSingleFieldError(maxProdErrKey, validatePositiveIntField(nextNum));
                        }}
                        placeholder="Unlimited"
                        className={`w-full min-h-[46px] px-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                          fieldErrors[maxProdErrKey]
                            ? 'border-red-500 dark:border-red-500'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      />
                      {fieldErrors[maxProdErrKey] && (
                        <p role="alert" className="mt-1.5 text-base text-red-600 dark:text-red-400">
                          {fieldErrors[maxProdErrKey]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor={`${tierId}-max-team`}
                        className="block text-base font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Max team members
                      </label>
                      <input
                        id={`${tierId}-max-team`}
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        disabled={!canEdit}
                        value={plan.maxTeamMembers ?? ''}
                        aria-invalid={Boolean(fieldErrors[maxTeamErrKey])}
                        onChange={(e) => {
                          const nextNum = e.target.value === '' ? null : Number(e.target.value);
                          setDraft((prev) => ({
                            ...prev,
                            plans: {
                              ...prev.plans,
                              [tierId]: {
                                ...prev.plans[tierId],
                                maxTeamMembers: nextNum,
                              },
                            },
                          }));
                          setSingleFieldError(maxTeamErrKey, validatePositiveIntField(nextNum));
                        }}
                        placeholder="Unlimited"
                        className={`w-full min-h-[46px] px-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                          fieldErrors[maxTeamErrKey]
                            ? 'border-red-500 dark:border-red-500'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      />
                      {fieldErrors[maxTeamErrKey] && (
                        <p role="alert" className="mt-1.5 text-base text-red-600 dark:text-red-400">
                          {fieldErrors[maxTeamErrKey]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor={`${tierId}-commission`}
                        className="block text-base font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                      >
                        Commission (%)
                      </label>
                      <div className="relative">
                        <input
                          id={`${tierId}-commission`}
                          type="number"
                          min={0}
                          max={100}
                          step="0.01"
                          inputMode="decimal"
                          disabled={!canEdit}
                          value={planCommissionInputs[tierId]}
                          aria-invalid={Boolean(fieldErrors[commErrKey])}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setPlanCommissionInputs((prev) => ({
                              ...prev,
                              [tierId]: nextVal,
                            }));
                            const check = parsePercentToBps(nextVal);
                            setSingleFieldError(commErrKey, check.valid ? null : check.error);
                          }}
                          placeholder="Default"
                          className={`w-full min-h-[46px] pl-3.5 pr-9 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                            fieldErrors[commErrKey]
                              ? 'border-red-500 dark:border-red-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-base text-slate-500 dark:text-slate-400"
                        >
                          %
                        </span>
                      </div>
                      {fieldErrors[commErrKey] ? (
                        <p role="alert" className="mt-1.5 text-base text-red-600 dark:text-red-400">
                          {fieldErrors[commErrKey]}
                        </p>
                      ) : planCommissionInputs[tierId].trim() === '' ? (
                        <p className="mt-1.5 text-base text-slate-500 dark:text-slate-400">
                          {effectiveDefaultForPlansBps !== null
                            ? `Using platform default: ${formatCommissionBps(effectiveDefaultForPlansBps)}`
                            : 'Uses platform default.'}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Badge Verification Pricing */}
        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <BadgeCheck className="w-5 h-5 text-slate-700 dark:text-slate-300 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Badge Verification Fees
                </h2>
                <p className="text-base text-slate-600 dark:text-slate-300 mt-0.5">
                  Optional fee collected before manual review. Badges are still granted by staff only.
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2.5 text-base font-semibold text-slate-800 dark:text-slate-200 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={draft.verificationFeeEnabled}
                onChange={(e) => {
                  setDraft((prev) => ({ ...prev, verificationFeeEnabled: e.target.checked }));
                  if (!e.target.checked) {
                    clearFieldError('currency');
                    clearFieldError('personalFee');
                  }
                }}
                className="h-5 w-5 accent-blue-600"
              />
              <span>Require payment</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label
                htmlFor="ver-billing-mode"
                className="block text-base font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Billing mode
              </label>
              <select
                id="ver-billing-mode"
                disabled={!canEdit}
                value={draft.verificationBillingMode}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    verificationBillingMode: e.target.value as VerificationBillingMode,
                  }))
                }
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white"
              >
                {BILLING_MODE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="ver-personal-fee"
                className="block text-base font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Personal fee{currencyCode ? ` (${currencyCode})` : ''}
              </label>
              <input
                id="ver-personal-fee"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                disabled={!canEdit}
                value={personalFeeInput}
                aria-invalid={Boolean(fieldErrors.personalFee)}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setPersonalFeeInput(nextVal);
                  setSingleFieldError('personalFee', validatePriceField(nextVal));
                }}
                placeholder="Free / Unset"
                className={`w-full min-h-[46px] px-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                  fieldErrors.personalFee
                    ? 'border-red-500 dark:border-red-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {fieldErrors.personalFee && (
                <p role="alert" className="mt-1.5 text-base text-red-600 dark:text-red-400">
                  {fieldErrors.personalFee}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="ver-business-fee"
                className="block text-base font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
              >
                Business fee{currencyCode ? ` (${currencyCode})` : ''}
              </label>
              <input
                id="ver-business-fee"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                disabled={!canEdit}
                value={businessFeeInput}
                aria-invalid={Boolean(fieldErrors.businessFee)}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setBusinessFeeInput(nextVal);
                  setSingleFieldError('businessFee', validatePriceField(nextVal));
                  clearFieldError('personalFee');
                }}
                placeholder="Free / Unset"
                className={`w-full min-h-[46px] px-3.5 rounded-xl border bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white tabular-nums ${
                  fieldErrors.businessFee
                    ? 'border-red-500 dark:border-red-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {fieldErrors.businessFee && (
                <p role="alert" className="mt-1.5 text-base text-red-600 dark:text-red-400">
                  {fieldErrors.businessFee}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Sticky Save Bar — rendered only when there are unsaved changes */}
        {canEdit && isDirty && (
          <div
            role="region"
            aria-label="Unsaved changes"
            className="fixed bottom-0 left-0 right-0 lg:left-72 z-30 border-t border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-950 px-4 md:px-8 pt-3 looma-safe-footer-bar shadow-[0_-4px_20px_rgba(15,23,42,0.08)] dark:shadow-[0_-4px_20px_rgba(0,0,0,0.45)]"
          >
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
              <p className="text-base font-medium text-slate-700 dark:text-slate-200">
                You have unsaved changes
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={resetDraft}
                  disabled={saving}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-base font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                >
                  Discard
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-base font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
