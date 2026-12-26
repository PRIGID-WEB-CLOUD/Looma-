import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownToLine,
  Building2,
  Check,
  CreditCard,
  Plus,
  Smartphone,
  Star,
  Trash2,
  Wallet as WalletIcon,
} from 'lucide-react';
import {
  MUSIC_PAYOUT_METHOD_TYPES,
  STUDIO_CURRENCIES,
  type MusicPayoutMethod,
  type MusicPayoutMethodType,
  type MusicPayoutRecord,
  type MusicPayoutStatus,
  type MusicPostUsage,
  type MusicSplitSheet,
  type MusicTrack,
  type StudioCurrency,
} from '@/src/types/music';
import {
  MIN_PAYOUT_THRESHOLD_USD,
  computeTrackStreamAndRevenueMetrics,
  computeWalletSummaryUsd,
  convertUsdToCurrency,
  formatPayoutMethodTypeLabel,
  formatStudioMoney,
  validatePayoutMethodFields,
  validatePayoutRequestFields,
} from '@/src/utils/musicStudioAnalytics';
import { FullScreenModal, type FullScreenModalSuccessState } from './FullScreenModal';

interface WalletViewProps {
  tracks: MusicTrack[];
  posts: MusicPostUsage[];
  splitSheets: MusicSplitSheet[];
  payoutMethods: MusicPayoutMethod[];
  payouts: MusicPayoutRecord[];
  ownerEmail?: string;
  defaultCurrency: StudioCurrency;
  defaultAccountHolder: string;
  onAddPayoutMethod: (input: {
    type: MusicPayoutMethodType;
    label: string;
    accountHolder: string;
    institutionName?: string;
    accountLast4?: string;
    currency: StudioCurrency;
    isDefault: boolean;
  }) => Promise<MusicPayoutMethod>;
  onSetDefaultMethod: (methodId: string) => Promise<void>;
  onDeleteMethod: (methodId: string) => Promise<void>;
  onRequestPayout: (input: {
    method: MusicPayoutMethod;
    amount: number;
    currency: StudioCurrency;
    periodLabel: string;
    note?: string;
  }) => Promise<MusicPayoutRecord>;
  onCancelPayout: (payoutId: string) => Promise<void>;
}

const PAYOUT_STATUS_META: Record<MusicPayoutStatus, { label: string; className: string }> = {
  requested: { label: 'Requested', className: 'text-amber-300 bg-amber-500/12 border-amber-400/25' },
  processing: { label: 'Processing', className: 'text-cyan-300 bg-cyan-500/12 border-cyan-400/25' },
  paid: { label: 'Paid', className: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25' },
  failed: { label: 'Failed', className: 'text-rose-300 bg-rose-500/12 border-rose-400/25' },
};

export function WalletView({
  tracks,
  posts,
  splitSheets,
  payoutMethods,
  payouts,
  ownerEmail,
  defaultCurrency,
  defaultAccountHolder,
  onAddPayoutMethod,
  onSetDefaultMethod,
  onDeleteMethod,
  onRequestPayout,
  onCancelPayout,
}: WalletViewProps) {
  const [addMethodOpen, setAddMethodOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [confirmDeleteMethodId, setConfirmDeleteMethodId] = useState<string | null>(null);
  const [confirmCancelPayoutId, setConfirmCancelPayoutId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const revenue = useMemo(
    () =>
      computeTrackStreamAndRevenueMetrics({
        tracks,
        posts,
        splitSheets,
        ownerEmail,
      }),
    [tracks, posts, splitSheets, ownerEmail]
  );

  const walletUsd = useMemo(
    () =>
      computeWalletSummaryUsd({
        ownerNetUsd: revenue.ownerNetUsd,
        payouts,
      }),
    [revenue.ownerNetUsd, payouts]
  );

  const availableDisplay = convertUsdToCurrency(walletUsd.availableBalanceUsd, defaultCurrency);
  const minThresholdDisplay = convertUsdToCurrency(MIN_PAYOUT_THRESHOLD_USD, defaultCurrency);

  const toMoney = (usd: number) =>
    formatStudioMoney(convertUsdToCurrency(usd, defaultCurrency), defaultCurrency);

  return (
    <div className="space-y-6">
      {/* Wallet KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-emerald-200/80 truncate">Available balance</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums truncate">
            {formatStudioMoney(availableDisplay, defaultCurrency)}
          </p>
          <p className="mt-1 text-[11px] text-emerald-300/80 truncate">
            Min withdrawal: {formatStudioMoney(minThresholdDisplay, defaultCurrency)}
          </p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Pending payouts</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-amber-300 tabular-nums truncate">
            {toMoney(walletUsd.pendingWithdrawalsUsd)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">In review or processing</p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Total paid out</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-cyan-300 tabular-nums truncate">
            {toMoney(walletUsd.paidOutUsd)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">Settled transfers</p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
          <div>
            <p className="text-xs text-slate-400 truncate">Quick payout</p>
            <p className="mt-1 text-xs text-slate-300 truncate">
              {payoutMethods.length === 0
                ? 'Add a payout account first'
                : `${payoutMethods.length} destination${payoutMethods.length === 1 ? '' : 's'} linked`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWithdrawOpen(true)}
            className="min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
            Withdraw funds
          </button>
        </div>
      </div>

      {/* Payout Methods */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
        <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">Payout methods</h3>
            <p className="text-xs text-slate-400">Bank, Mobile Money, PayPal, or Wise accounts</p>
          </div>
          <button
            type="button"
            onClick={() => setAddMethodOpen(true)}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-semibold text-white hover:border-cyan-400/50 cursor-pointer transition-colors shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            Add method
          </button>
        </div>

        {payoutMethods.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-3">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-slate-400">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-white">No payout accounts saved yet</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Add your bank, Mobile Money, PayPal, or Wise account to request creator royalty withdrawals.
            </p>
            <button
              type="button"
              onClick={() => setAddMethodOpen(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add payout method
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {payoutMethods.map((method) => {
              const Icon =
                method.type === 'mobile_money'
                  ? Smartphone
                  : method.type === 'bank'
                    ? Building2
                    : CreditCard;
              return (
                <div
                  key={method.id}
                  className="px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5 text-cyan-300">
                      <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-white truncate">{method.label}</p>
                        {method.isDefault && (
                          <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {formatPayoutMethodTypeLabel(method.type)}
                        {method.institutionName ? ` · ${method.institutionName}` : ''}
                        {method.accountLast4 ? ` · •••• ${method.accountLast4}` : ''}
                        {` · ${method.currency}`}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Account holder: {method.accountHolder}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!method.isDefault && (
                      <button
                        type="button"
                        disabled={busyActionId === method.id}
                        onClick={async () => {
                          setBusyActionId(method.id);
                          try {
                            await onSetDefaultMethod(method.id);
                          } finally {
                            setBusyActionId(null);
                          }
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs font-medium text-slate-300 hover:text-white hover:border-white/25 cursor-pointer"
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        Set default
                      </button>
                    )}

                    {confirmDeleteMethodId === method.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyActionId === method.id}
                          onClick={async () => {
                            setBusyActionId(method.id);
                            try {
                              await onDeleteMethod(method.id);
                              setConfirmDeleteMethodId(null);
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                          className="min-h-[32px] rounded-md bg-rose-500 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-400 cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMethodId(null)}
                          className="min-h-[32px] rounded-md border border-white/10 px-2 text-[11px] text-slate-300 cursor-pointer"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteMethodId(method.id)}
                        aria-label={`Remove ${method.label}`}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Payout History */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
        <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">Withdrawal history</h3>
            <p className="text-xs text-slate-400">All payout requests and royalty settlements</p>
          </div>
          <WalletIcon className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
        </div>

        {payouts.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-400">
            No withdrawal requests yet. Request a payout once your available balance reaches{' '}
            {formatStudioMoney(minThresholdDisplay, defaultCurrency)}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="hidden sm:table-cell px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {payouts.map((item) => {
                  const statusMeta = PAYOUT_STATUS_META[item.status];
                  const dateLabel = new Date(item.createdAtMs).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                  return (
                    <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3">
                        <p className="font-mono text-xs font-semibold text-white">{item.reference}</p>
                        <p className="text-[11px] text-slate-500 truncate max-w-[160px]">
                          {item.periodLabel}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300 truncate max-w-[160px]">
                        {item.methodLabel}
                      </td>
                      <td className="hidden sm:table-cell px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                        {dateLabel}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-white tabular-nums whitespace-nowrap">
                        {formatStudioMoney(item.amount, item.currency)}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        {item.status === 'requested' ? (
                          confirmCancelPayoutId === item.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyActionId === item.id}
                                onClick={async () => {
                                  setBusyActionId(item.id);
                                  try {
                                    await onCancelPayout(item.id);
                                    setConfirmCancelPayoutId(null);
                                  } finally {
                                    setBusyActionId(null);
                                  }
                                }}
                                className="min-h-[28px] rounded bg-rose-500 px-2 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelPayoutId(null)}
                                className="min-h-[28px] rounded border border-white/10 px-2 text-[11px] text-slate-300 cursor-pointer"
                              >
                                Keep
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelPayoutId(item.id)}
                              className="text-xs font-medium text-rose-300 hover:text-rose-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          )
                        ) : (
                          <span className="text-xs text-slate-500">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {addMethodOpen && (
        <FullScreenAddPayoutMethodModal
          defaultCurrency={defaultCurrency}
          defaultAccountHolder={defaultAccountHolder}
          isFirstMethod={payoutMethods.length === 0}
          onClose={() => setAddMethodOpen(false)}
          onSave={onAddPayoutMethod}
        />
      )}

      {withdrawOpen && (
        <FullScreenRequestPayoutModal
          methods={payoutMethods}
          availableBalance={availableDisplay}
          currency={defaultCurrency}
          onClose={() => setWithdrawOpen(false)}
          onOpenAddMethod={() => {
            setWithdrawOpen(false);
            setAddMethodOpen(true);
          }}
          onSubmitRequest={onRequestPayout}
        />
      )}
    </div>
  );
}

function FullScreenAddPayoutMethodModal({
  defaultCurrency,
  defaultAccountHolder,
  isFirstMethod,
  onClose,
  onSave,
}: {
  defaultCurrency: StudioCurrency;
  defaultAccountHolder: string;
  isFirstMethod: boolean;
  onClose: () => void;
  onSave: (input: {
    type: MusicPayoutMethodType;
    label: string;
    accountHolder: string;
    institutionName?: string;
    accountLast4?: string;
    currency: StudioCurrency;
    isDefault: boolean;
  }) => Promise<MusicPayoutMethod>;
}) {
  const [type, setType] = useState<MusicPayoutMethodType>('bank');
  const [label, setLabel] = useState('');
  const [accountHolder, setAccountHolder] = useState(defaultAccountHolder);
  const [institutionName, setInstitutionName] = useState('');
  const [accountLast4, setAccountLast4] = useState('');
  const [currency, setCurrency] = useState<StudioCurrency>(defaultCurrency);
  const [isDefault, setIsDefault] = useState(isFirstMethod);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successState, setSuccessState] = useState<FullScreenModalSuccessState | null>(null);

  const validation = useMemo(
    () =>
      validatePayoutMethodFields({
        label,
        accountHolder,
        institutionName,
        accountLast4,
      }),
    [label, accountHolder, institutionName, accountLast4]
  );

  const isDirty = Boolean(label.trim() || institutionName.trim() || accountLast4.trim());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (!validation.valid) return;

    setSaving(true);
    try {
      const saved = await onSave({
        type,
        label,
        accountHolder,
        institutionName: institutionName.trim() || undefined,
        accountLast4: accountLast4.trim() || undefined,
        currency,
        isDefault,
      });
      setSuccessState({
        title: 'Payout method added',
        message: `${saved.label} (${formatPayoutMethodTypeLabel(saved.type)}) is ready for withdrawals.`,
        meta: `Currency: ${saved.currency}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save payout method.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FullScreenModal
      title="Add payout method"
      submitLabel="Save payout method"
      savingLabel="Saving method..."
      saving={saving}
      isDirty={isDirty}
      error={error}
      successState={successState}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {/* Flat Section 1: Channel */}
      <section className="py-5 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Payout channel
        </p>
        <div className="flex flex-wrap gap-2">
          {MUSIC_PAYOUT_METHOD_TYPES.map((opt) => {
            const active = type === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => setType(opt)}
                className={`min-h-[38px] rounded-lg border px-3.5 text-xs font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25'
                }`}
              >
                {formatPayoutMethodTypeLabel(opt)}
              </button>
            );
          })}
        </div>
      </section>

      {/* Flat Section 2: Account Summary */}
      <section className="py-5 space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Destination summary
        </p>

        <div className="space-y-1.5">
          <label htmlFor="pm-label" className="block text-xs font-medium text-slate-200">
            Account nickname <span className="text-rose-400">*</span>
          </label>
          <input
            id="pm-label"
            type="text"
            autoCapitalize="words"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Primary Checking or MTN MoMo"
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
          {submitted && validation.errors.label && (
            <p className="text-xs text-rose-400">{validation.errors.label}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pm-holder" className="block text-xs font-medium text-slate-200">
            Account holder name <span className="text-rose-400">*</span>
          </label>
          <input
            id="pm-holder"
            type="text"
            autoCapitalize="words"
            autoComplete="name"
            value={accountHolder}
            onChange={(e) => setAccountHolder(e.target.value)}
            placeholder="Full legal or company name"
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
          {submitted && validation.errors.accountHolder && (
            <p className="text-xs text-rose-400">{validation.errors.accountHolder}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="pm-inst" className="block text-xs font-medium text-slate-200">
              Bank / provider name
            </label>
            <input
              id="pm-inst"
              type="text"
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              placeholder={type === 'mobile_money' ? 'e.g. MTN / Telecel' : 'e.g. GTBank / Chase'}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pm-last4" className="block text-xs font-medium text-slate-200">
              Last 4 digits (reference only)
            </label>
            <input
              id="pm-last4"
              type="text"
              maxLength={8}
              value={accountLast4}
              onChange={(e) => setAccountLast4(e.target.value)}
              placeholder="4821"
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            {submitted && validation.errors.accountLast4 && (
              <p className="text-xs text-rose-400">{validation.errors.accountLast4}</p>
            )}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pm-currency" className="block text-xs font-medium text-slate-200">
            Settlement currency
          </label>
          <select
            id="pm-currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value as StudioCurrency)}
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
          >
            {STUDIO_CURRENCIES.map((cur) => (
              <option key={cur} value={cur}>
                {cur}
              </option>
            ))}
          </select>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="accent-cyan-500"
          />
          Use as default payout destination
        </label>
      </section>
    </FullScreenModal>
  );
}

function FullScreenRequestPayoutModal({
  methods,
  availableBalance,
  currency,
  onClose,
  onOpenAddMethod,
  onSubmitRequest,
}: {
  methods: MusicPayoutMethod[];
  availableBalance: number;
  currency: StudioCurrency;
  onClose: () => void;
  onOpenAddMethod: () => void;
  onSubmitRequest: (input: {
    method: MusicPayoutMethod;
    amount: number;
    currency: StudioCurrency;
    periodLabel: string;
    note?: string;
  }) => Promise<MusicPayoutRecord>;
}) {
  const defaultMethod = methods.find((m) => m.isDefault) || methods[0];
  const [selectedMethodId, setSelectedMethodId] = useState(defaultMethod?.id || '');
  const [amountRaw, setAmountRaw] = useState(
    availableBalance > 0 ? String(Math.floor(availableBalance * 100) / 100) : ''
  );
  const [periodLabel, setPeriodLabel] = useState(
    `Royalty Cycle · ${new Date().toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`
  );
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successState, setSuccessState] = useState<FullScreenModalSuccessState | null>(null);

  const selectedMethod = useMemo(
    () => methods.find((m) => m.id === selectedMethodId) || null,
    [methods, selectedMethodId]
  );

  const validation = useMemo(
    () =>
      validatePayoutRequestFields({
        amountRaw,
        availableBalanceCurrency: availableBalance,
        methodId: selectedMethodId,
        currency,
      }),
    [amountRaw, availableBalance, selectedMethodId, currency]
  );

  const isDirty = Boolean(amountRaw.trim() || note.trim());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (!validation.valid || !selectedMethod) return;

    setSaving(true);
    try {
      const record = await onSubmitRequest({
        method: selectedMethod,
        amount: validation.amount,
        currency,
        periodLabel,
        note: note.trim() || undefined,
      });
      setSuccessState({
        title: 'Withdrawal request submitted',
        message: `${formatStudioMoney(record.amount, record.currency)} queued for transfer to ${record.methodLabel}.`,
        meta: `Reference: ${record.reference}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payout request.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FullScreenModal
      title="Withdraw funds"
      submitLabel="Request payout"
      savingLabel="Submitting request..."
      saving={saving}
      submitDisabled={methods.length === 0}
      isDirty={isDirty}
      error={error}
      successState={successState}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {/* Flat Section 1: Available Balance */}
      <section className="py-5 space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Available wallet balance
        </p>
        <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
          {formatStudioMoney(availableBalance, currency)}
        </p>
      </section>

      {/* Flat Section 2: Destination */}
      <section className="py-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Payout destination
          </p>
          <button
            type="button"
            onClick={onOpenAddMethod}
            className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
          >
            + Add new method
          </button>
        </div>

        {methods.length === 0 ? (
          <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs text-amber-200">
            No payout methods saved yet. Tap &ldquo;+ Add new method&rdquo; first.
          </div>
        ) : (
          <select
            value={selectedMethodId}
            onChange={(e) => setSelectedMethodId(e.target.value)}
            aria-label="Payout destination"
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
          >
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} ({formatPayoutMethodTypeLabel(m.type)}
                {m.accountLast4 ? ` •••• ${m.accountLast4}` : ''})
              </option>
            ))}
          </select>
        )}
        {submitted && validation.errors.methodId && (
          <p className="text-xs text-rose-400">{validation.errors.methodId}</p>
        )}
      </section>

      {/* Flat Section 3: Amount & Note */}
      <section className="py-5 space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Withdrawal details
        </p>

        <div className="space-y-1.5">
          <label htmlFor="pay-amount" className="block text-xs font-medium text-slate-200">
            Amount ({currency}) <span className="text-rose-400">*</span>
          </label>
          <input
            id="pay-amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={amountRaw}
            onChange={(e) => setAmountRaw(e.target.value)}
            placeholder="0.00"
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
          {submitted && validation.errors.amount && (
            <p className="text-xs text-rose-400">{validation.errors.amount}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pay-period" className="block text-xs font-medium text-slate-200">
            Statement cycle label
          </label>
          <input
            id="pay-period"
            type="text"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            maxLength={80}
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pay-note" className="block text-xs font-medium text-slate-200">
            Note (optional)
          </label>
          <textarea
            id="pay-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional invoice reference or payout note..."
            className="w-full rounded-lg border border-white/12 bg-[#10151F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>
      </section>
    </FullScreenModal>
  );
}
