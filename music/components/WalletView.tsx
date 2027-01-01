import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileText,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Trash2,
  Users,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import {
  MUSIC_PAYOUT_METHOD_TYPES,
  STUDIO_CURRENCIES,
  type MusicMonetizationConfig,
  type MusicPayoutMethod,
  type MusicPayoutMethodType,
  type MusicPayoutRecord,
  type MusicPayoutSchedule,
  type MusicPayoutStatus,
  type MusicPostUsage,
  type MusicSplitSheet,
  type MusicTaxEntityType,
  type MusicTaxFormType,
  type MusicTaxProfile,
  type MusicTaxStatus,
  type MusicTrack,
  type MusicTrackMonthStat,
  type StudioCurrency,
} from '@/src/types/music';
import {
  MIN_PAYOUT_THRESHOLD_USD,
  computeTrackStreamAndRevenueMetrics,
  computeWalletSummaryUsd,
  convertUsdToCurrency,
  formatPayoutMethodTypeLabel,
  formatStudioMoney,
  validatePayoutRequestFields,
} from '@/src/utils/musicStudioAnalytics';
import {
  PAYOUT_FEE_SCHEDULE,
  PAYOUT_THRESHOLD_PRESETS_USD,
  buildLedgerCsv,
  buildPayoutReadiness,
  buildPayoutsCsv,
  buildStudioLedgerEntries,
  computeCollaboratorRoyaltyAllocations,
  computePayoutBreakdown,
  getNextPayoutCycleDate,
  maskTaxId,
  validateEnhancedPayoutMethod,
  validateTaxProfileFields,
} from '@/src/utils/musicPayoutLogic';
import { FullScreenModal, type FullScreenModalSuccessState } from './FullScreenModal';

export interface PayoutMethodInput {
  type: MusicPayoutMethodType;
  label: string;
  accountHolder: string;
  institutionName?: string;
  networkOrRail?: string;
  countryCode?: string;
  accountLast4?: string;
  accountIdentifierMasked?: string;
  routingOrSwiftLast4?: string;
  currency: StudioCurrency;
  isDefault: boolean;
}

export interface PayoutRequestInput {
  method: MusicPayoutMethod;
  amount: number;
  grossAmount: number;
  feeAmount: number;
  taxWithheldAmount: number;
  netAmount: number;
  exchangeRateToUsd: number;
  currency: StudioCurrency;
  periodLabel: string;
  note?: string;
}

export interface TaxProfileInput {
  legalName: string;
  entityType: MusicTaxEntityType;
  countryCode: string;
  billingEmail: string;
  addressLine1?: string;
  city?: string;
  postalCode?: string;
  taxFormType: MusicTaxFormType;
  taxIdMasked?: string;
  vatRegistered?: boolean;
  preferredCurrency: StudioCurrency;
  payoutSchedule: MusicPayoutSchedule;
  autoPayoutEnabled: boolean;
  autoPayoutThresholdUsd: number;
}

type WalletTab = 'overview' | 'payouts' | 'methods' | 'tax';

interface WalletViewProps {
  tracks: MusicTrack[];
  posts: MusicPostUsage[];
  splitSheets: MusicSplitSheet[];
  payoutMethods: MusicPayoutMethod[];
  payouts: MusicPayoutRecord[];
  taxProfile: MusicTaxProfile | null;
  monetizationConfig?: MusicMonetizationConfig | null;
  trackMonths?: MusicTrackMonthStat[];
  hasStudioProfile: boolean;
  ownerEmail?: string;
  defaultCurrency: StudioCurrency;
  defaultAccountHolder: string;
  initialTab?: WalletTab;
  onAddPayoutMethod: (input: PayoutMethodInput) => Promise<MusicPayoutMethod>;
  onUpdatePayoutMethod: (methodId: string, input: PayoutMethodInput) => Promise<void>;
  onSetDefaultMethod: (methodId: string) => Promise<void>;
  onDeleteMethod: (methodId: string) => Promise<void>;
  onRequestPayout: (input: PayoutRequestInput) => Promise<MusicPayoutRecord>;
  onCancelPayout: (payoutId: string) => Promise<void>;
  onSaveTaxProfile: (input: TaxProfileInput) => Promise<MusicTaxProfile>;
  onNavigateProfile?: () => void;
  onNavigateSplits?: () => void;
}

const PAYOUT_STATUS_META: Record<
  MusicPayoutStatus,
  { label: string; className: string }
> = {
  requested: {
    label: 'Requested',
    className: 'text-amber-300 bg-amber-500/12 border-amber-400/25',
  },
  processing: {
    label: 'Processing',
    className: 'text-cyan-300 bg-cyan-500/12 border-cyan-400/25',
  },
  paid: {
    label: 'Paid',
    className: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25',
  },
  failed: {
    label: 'Failed',
    className: 'text-rose-300 bg-rose-500/12 border-rose-400/25',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'text-slate-300 bg-white/5 border-white/15',
  },
};

const TAX_STATUS_META: Record<MusicTaxStatus, { label: string; className: string }> = {
  incomplete: {
    label: 'Incomplete',
    className: 'text-amber-300 bg-amber-500/12 border-amber-400/25',
  },
  submitted: {
    label: 'Submitted',
    className: 'text-cyan-300 bg-cyan-500/12 border-cyan-400/25',
  },
  verified: {
    label: 'Verified',
    className: 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25',
  },
};

const COUNTRY_OPTIONS: Array<{ code: string; name: string }> = [
  { code: 'GH', name: 'Ghana' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'KE', name: 'Kenya' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'CI', name: "Côte d'Ivoire" },
  { code: 'SN', name: 'Senegal' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'UG', name: 'Uganda' },
  { code: 'RW', name: 'Rwanda' },
  { code: 'AU', name: 'Australia' },
];

const TAX_FORM_OPTIONS: MusicTaxFormType[] = [
  'W-9',
  'W-8BEN',
  'W-8BEN-E',
  'Local',
  'Not submitted',
];

function downloadCsvFile(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function WalletView({
  tracks,
  posts,
  splitSheets,
  payoutMethods,
  payouts,
  taxProfile,
  monetizationConfig,
  trackMonths,
  hasStudioProfile,
  ownerEmail,
  defaultCurrency,
  defaultAccountHolder,
  initialTab = 'overview',
  onAddPayoutMethod,
  onUpdatePayoutMethod,
  onSetDefaultMethod,
  onDeleteMethod,
  onRequestPayout,
  onCancelPayout,
  onSaveTaxProfile,
  onNavigateProfile,
  onNavigateSplits,
}: WalletViewProps) {
  const [activeTab, setActiveTab] = useState<WalletTab>(initialTab);
  const [addMethodOpen, setAddMethodOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState<MusicPayoutMethod | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [receiptPayout, setReceiptPayout] = useState<MusicPayoutRecord | null>(null);
  const [confirmDeleteMethodId, setConfirmDeleteMethodId] = useState<string | null>(null);
  const [confirmCancelPayoutId, setConfirmCancelPayoutId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Filters
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'credit' | 'debit' | 'info'>('all');
  const [payoutSearch, setPayoutSearch] = useState('');
  const [payoutStatusFilter, setPayoutStatusFilter] = useState<'all' | MusicPayoutStatus>('all');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const revenue = useMemo(
    () =>
      computeTrackStreamAndRevenueMetrics({
        tracks,
        posts,
        splitSheets,
        ownerEmail,
        monetizationConfig,
        trackMonths,
      }),
    [tracks, posts, splitSheets, ownerEmail, monetizationConfig, trackMonths]
  );

  const walletUsd = useMemo(
    () =>
      computeWalletSummaryUsd({
        ownerNetUsd: revenue.ownerNetUsd,
        matureOwnerNetUsd: revenue.matureOwnerNetUsd,
        pendingHoldOwnerNetUsd: revenue.pendingHoldOwnerNetUsd,
        payouts,
      }),
    [revenue.ownerNetUsd, revenue.matureOwnerNetUsd, revenue.pendingHoldOwnerNetUsd, payouts]
  );

  const readiness = useMemo(
    () =>
      buildPayoutReadiness({
        hasStudioProfile,
        payoutMethods,
        taxProfile,
        availableBalanceUsd: walletUsd.availableBalanceUsd,
      }),
    [hasStudioProfile, payoutMethods, taxProfile, walletUsd.availableBalanceUsd]
  );

  const allocations = useMemo(
    () =>
      computeCollaboratorRoyaltyAllocations({
        tracks,
        posts,
        splitSheets,
        ownerEmail,
        monetizationConfig,
        trackMonths,
      }),
    [tracks, posts, splitSheets, ownerEmail, monetizationConfig, trackMonths]
  );

  const ledgerEntries = useMemo(
    () =>
      buildStudioLedgerEntries({
        tracks,
        posts,
        splitSheets,
        payouts,
        ownerEmail,
        currency: defaultCurrency,
        monetizationConfig,
        trackMonths,
      }),
    [tracks, posts, splitSheets, payouts, ownerEmail, defaultCurrency, monetizationConfig, trackMonths]
  );

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return ledgerEntries.filter((entry) => {
      if (ledgerFilter !== 'all' && entry.direction !== ledgerFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.reference.toLowerCase().includes(q)
      );
    });
  }, [ledgerEntries, ledgerFilter, ledgerSearch]);

  const filteredPayouts = useMemo(() => {
    const q = payoutSearch.trim().toLowerCase();
    return payouts.filter((item) => {
      if (payoutStatusFilter !== 'all' && item.status !== payoutStatusFilter) return false;
      if (!q) return true;
      return (
        item.reference.toLowerCase().includes(q) ||
        (item.receiptNumber || '').toLowerCase().includes(q) ||
        item.methodLabel.toLowerCase().includes(q) ||
        item.periodLabel.toLowerCase().includes(q)
      );
    });
  }, [payouts, payoutSearch, payoutStatusFilter]);

  const availableDisplay = convertUsdToCurrency(walletUsd.availableBalanceUsd, defaultCurrency);
  const minThresholdDisplay = convertUsdToCurrency(MIN_PAYOUT_THRESHOLD_USD, defaultCurrency);
  const activeSchedule: MusicPayoutSchedule = taxProfile?.payoutSchedule || 'manual';
  const nextCycleDate = getNextPayoutCycleDate(activeSchedule);

  const toMoney = (usd: number) =>
    formatStudioMoney(convertUsdToCurrency(usd, defaultCurrency), defaultCurrency);

  const tabs: Array<{ id: WalletTab; label: string; count?: number }> = [
    { id: 'overview', label: 'Overview & Ledger' },
    { id: 'payouts', label: 'Payouts & Receipts', count: payouts.length },
    { id: 'methods', label: 'Payout Methods', count: payoutMethods.length },
    { id: 'tax', label: 'Tax & Schedule' },
  ];

  const handleSetDefault = async (methodId: string) => {
    setBusyActionId(methodId);
    setActionError(null);
    setActionNotice(null);
    try {
      await onSetDefaultMethod(methodId);
      setActionNotice('Default payout destination updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update default payout method.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteMethod = async (methodId: string) => {
    setBusyActionId(methodId);
    setActionError(null);
    setActionNotice(null);
    try {
      await onDeleteMethod(methodId);
      setConfirmDeleteMethodId(null);
      setActionNotice('Payout method removed.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to remove payout method.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCancelPayout = async (payoutId: string) => {
    setBusyActionId(payoutId);
    setActionError(null);
    setActionNotice(null);
    try {
      await onCancelPayout(payoutId);
      setConfirmCancelPayoutId(null);
      setActionNotice('Withdrawal request cancelled. Funds returned to your available balance.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to cancel payout request.');
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation + Primary Withdraw CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-3 print:hidden">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
          role="tablist"
          aria-label="Wallet sections"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  setActionError(null);
                  setActionNotice(null);
                }}
                className={`min-h-[36px] shrink-0 inline-flex items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/35'
                    : 'text-slate-400 border border-transparent hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-cyan-300' : 'text-slate-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={revenue.payoutsPaused}
          onClick={() => setWithdrawOpen(true)}
          className="min-h-[38px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
          {revenue.payoutsPaused ? 'Payouts paused' : 'Withdraw funds'}
        </button>
      </div>

      {revenue.payoutsPaused && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2 print:hidden"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            New withdrawal requests are temporarily paused while Looma Finance completes a review. Your mature balance remains safe in USD.
          </span>
        </div>
      )}

      {walletUsd.pendingHoldUsd > 0 && (
        <div className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-2.5 text-xs text-slate-300 flex items-center gap-2 print:hidden">
          <Clock className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            <strong className="text-white">{toMoney(walletUsd.pendingHoldUsd)}</strong> is inside the{' '}
            {revenue.holdDays}-day verification hold and will unlock for withdrawal after review.
          </span>
        </div>
      )}

      {/* Inline Feedback Banners */}
      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3 print:hidden"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{actionError}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="text-rose-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center justify-between gap-3 print:hidden"
        >
          <span className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>{actionNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* KPI Strip (always visible on Overview & Payouts) */}
      {(activeTab === 'overview' || activeTab === 'payouts') && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 print:hidden">
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-4 sm:p-5 min-w-0">
            <p className="text-xs text-emerald-200/80 truncate">Available balance</p>
            <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums truncate">
              {formatStudioMoney(availableDisplay, defaultCurrency)}
            </p>
            <p className="mt-1 text-[11px] text-emerald-300/80 truncate">
              Min withdrawal {formatStudioMoney(minThresholdDisplay, defaultCurrency)}
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
            <p className="text-xs text-slate-400 truncate">Pending payouts</p>
            <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-amber-300 tabular-nums truncate">
              {toMoney(walletUsd.pendingWithdrawalsUsd)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 truncate">
              {payouts.filter((p) => p.status === 'requested' || p.status === 'processing').length}{' '}
              active request
              {payouts.filter((p) => p.status === 'requested' || p.status === 'processing').length ===
              1
                ? ''
                : 's'}
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
            <p className="text-xs text-slate-400 truncate">Total paid out</p>
            <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-cyan-300 tabular-nums truncate">
              {toMoney(walletUsd.paidOutUsd)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 truncate">
              {payouts.filter((p) => p.status === 'paid').length} settled transfer
              {payouts.filter((p) => p.status === 'paid').length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0 flex flex-col justify-between">
            <div>
              <p className="text-xs text-slate-400 truncate flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                Payout schedule
              </p>
              <p className="mt-2 font-display text-base sm:text-lg font-bold text-white truncate">
                {activeSchedule === 'manual'
                  ? 'On demand'
                  : activeSchedule === 'biweekly'
                    ? nextCycleDate || 'Biweekly'
                    : nextCycleDate || 'Monthly'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('tax')}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer w-fit"
            >
              {activeSchedule === 'manual' ? 'Set schedule' : `${activeSchedule} · Edit`}
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: Overview & Ledger */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Payout Readiness + Settlement Transparency */}
          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-white/8 bg-[#10151F] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">Payout readiness</h3>
                  <p className="text-xs text-slate-400">
                    {readiness.completedCount} of {readiness.totalCount} steps ready
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-cyan-300 tabular-nums">
                  {Math.round((readiness.completedCount / readiness.totalCount) * 100)}%
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-white/8 overflow-hidden">
                <div
                  className="h-full rounded-full bg-cyan-400 transition-all duration-300"
                  style={{
                    width: `${Math.round((readiness.completedCount / readiness.totalCount) * 100)}%`,
                  }}
                />
              </div>

              <ul className="space-y-3">
                {readiness.items.map((item) => {
                  const action =
                    item.id === 'profile'
                      ? onNavigateProfile
                      : item.id === 'method'
                        ? () => setAddMethodOpen(true)
                        : item.id === 'tax'
                          ? () => setActiveTab('tax')
                          : undefined;
                  return (
                    <li key={item.id} className="flex items-start gap-2.5">
                      <span
                        className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border ${
                          item.done
                            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                            : 'border-white/15 bg-white/[0.03] text-slate-500'
                        }`}
                      >
                        {item.done ? (
                          <Check className="h-2.5 w-2.5" aria-hidden="true" />
                        ) : (
                          <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-xs font-semibold truncate ${
                              item.done ? 'text-white' : 'text-slate-300'
                            }`}
                          >
                            {item.label}
                          </p>
                          {!item.done && action && (
                            <button
                              type="button"
                              onClick={action}
                              className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer shrink-0"
                            >
                              Set up
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{item.detail}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Collaborator Royalty Allocations Preview */}
            <section className="lg:col-span-2 rounded-xl border border-white/8 bg-[#10151F] overflow-hidden flex flex-col">
              <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                    <Users className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                    Royalty split allocations
                  </h3>
                  <p className="text-xs text-slate-400">
                    Attributed share across your split sheets and qualified plays
                  </p>
                </div>
                {onNavigateSplits && (
                  <button
                    type="button"
                    onClick={onNavigateSplits}
                    className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer shrink-0"
                  >
                    Manage splits
                  </button>
                )}
              </div>

              {allocations.length === 0 ? (
                <div className="px-5 py-8 text-xs text-slate-400 flex-1 flex items-center justify-center text-center">
                  No split allocations yet. Once approved songs earn plays and have split sheets,
                  co-creator shares appear here automatically.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/8 text-slate-400">
                        <th className="px-5 py-2.5 font-medium">Payee</th>
                        <th className="px-4 py-2.5 font-medium text-right">Tracks</th>
                        <th className="hidden sm:table-cell px-4 py-2.5 font-medium text-right">
                          Avg share
                        </th>
                        <th className="px-5 py-2.5 font-medium text-right">Allocated</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {allocations.slice(0, 5).map((row) => (
                        <tr key={row.key} className="hover:bg-white/[0.02]">
                          <td className="px-5 py-3 min-w-0">
                            <p className="font-semibold text-white truncate max-w-[180px]">
                              {row.name}
                              {row.isOwner ? ' (You)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                              {row.email}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-300 tabular-nums">
                            {row.tracksCount}
                          </td>
                          <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-slate-300 tabular-nums">
                            {row.avgMasterPct}%
                          </td>
                          <td className="px-5 py-3 text-right font-mono font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                            {toMoney(row.allocatedUsd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="mt-auto border-t border-white/8 bg-white/[0.015] px-5 py-3 text-[11px] text-slate-400 flex items-start gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Withdrawal requests are reviewed and disbursed by Looma Finance. Sensitive account
                  numbers and tax IDs are always stored masked. Automated bank or Mobile Money
                  settlement activates once a live payout provider (e.g. Paystack, Flutterwave, or
                  Stripe Connect) is linked to your platform backend.
                </span>
              </div>
            </section>
          </div>

          {/* Unified Transaction Ledger */}
          <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
            <div className="border-b border-white/8 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-white">Transaction ledger</h3>
                <p className="text-xs text-slate-400">
                  Chronological log of royalty credits, post bonuses, fees, and withdrawals
                </p>
              </div>
              <button
                type="button"
                disabled={filteredLedger.length === 0}
                onClick={() =>
                  downloadCsvFile(
                    `looma-wallet-ledger-${defaultCurrency}-${new Date().toISOString().slice(0, 10)}.csv`,
                    buildLedgerCsv(filteredLedger)
                  )
                }
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </button>
            </div>

            <div className="border-b border-white/8 px-5 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  placeholder="Search tracks, references, or payout destinations..."
                  className="w-full min-h-[36px] rounded-lg border border-white/10 bg-[#090C11] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'credit', label: 'Credits' },
                    { id: 'debit', label: 'Withdrawals & fees' },
                    { id: 'info', label: 'Splits & cancelled' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLedgerFilter(opt.id)}
                    className={`min-h-[32px] rounded-md px-2.5 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      ledgerFilter === opt.id
                        ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/35'
                        : 'text-slate-400 border border-white/8 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-slate-400">
                {ledgerEntries.length === 0
                  ? 'No financial activity yet. Earnings credits and payout requests will appear here.'
                  : 'No ledger entries match your current filter.'}
              </div>
            ) : (
              <div className="divide-y divide-white/6">
                {filteredLedger.slice(0, 60).map((entry) => {
                  const dateLabel = new Date(entry.timestampMs).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                  const amountColor =
                    entry.direction === 'credit'
                      ? 'text-emerald-400'
                      : entry.direction === 'debit'
                        ? 'text-rose-300'
                        : 'text-slate-400';
                  const sign =
                    entry.direction === 'credit' ? '+' : entry.direction === 'debit' ? '−' : '';
                  return (
                    <div
                      key={entry.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-medium text-white truncate">
                          {entry.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {dateLabel} · <span className="font-mono">{entry.reference}</span>
                          {entry.subtitle ? ` · ${entry.subtitle}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono text-xs sm:text-sm font-semibold tabular-nums whitespace-nowrap ${amountColor}`}
                        >
                          {sign}
                          {formatStudioMoney(entry.displayAmount, entry.displayCurrency)}
                        </p>
                        <p className="text-[10px] uppercase tracking-wider text-slate-500">
                          {entry.status}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Payouts & Receipts */}
      {activeTab === 'payouts' && (
        <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden print:hidden">
          <div className="border-b border-white/8 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-white">Withdrawal history</h3>
              <p className="text-xs text-slate-400">
                Track requests, fees, receipts, and settlement status
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={filteredPayouts.length === 0}
                onClick={() =>
                  downloadCsvFile(
                    `looma-payouts-${new Date().toISOString().slice(0, 10)}.csv`,
                    buildPayoutsCsv(filteredPayouts)
                  )
                }
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white disabled:opacity-40 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export CSV
              </button>
              <WalletIcon className="h-4 w-4 text-slate-500 hidden sm:block" aria-hidden="true" />
            </div>
          </div>

          <div className="border-b border-white/8 px-5 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={payoutSearch}
                onChange={(e) => setPayoutSearch(e.target.value)}
                placeholder="Search by reference, receipt #, or account..."
                className="w-full min-h-[36px] rounded-lg border border-white/10 bg-[#090C11] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
              />
            </div>
            <select
              value={payoutStatusFilter}
              onChange={(e) =>
                setPayoutStatusFilter(e.target.value as 'all' | MusicPayoutStatus)
              }
              aria-label="Filter payouts by status"
              className="min-h-[36px] rounded-lg border border-white/10 bg-[#090C11] px-3 text-xs font-medium text-white focus:border-cyan-400/50 focus:outline-none"
            >
              <option value="all">All statuses</option>
              <option value="requested">Requested</option>
              <option value="processing">Processing</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {filteredPayouts.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-2">
              <p className="text-sm font-medium text-white">
                {payouts.length === 0 ? 'No withdrawal requests yet' : 'No matching payouts'}
              </p>
              <p className="text-xs text-slate-400">
                {payouts.length === 0
                  ? `Request a payout once your available balance reaches ${formatStudioMoney(
                      minThresholdDisplay,
                      defaultCurrency
                    )}.`
                  : 'Try clearing the search query or selecting a different status.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-4 py-3">Destination</th>
                    <th className="hidden md:table-cell px-4 py-3">Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="hidden sm:table-cell px-4 py-3 text-right">Fee</th>
                    <th className="px-4 py-3 text-right">Net payout</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {filteredPayouts.map((item) => {
                    const statusMeta = PAYOUT_STATUS_META[item.status] || PAYOUT_STATUS_META.requested;
                    const dateLabel = new Date(item.createdAtMs).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    });
                    const gross = item.grossAmount ?? item.amount;
                    const fee = item.feeAmount ?? 0;
                    const net = item.netAmount ?? Math.max(0, gross - fee);
                    return (
                      <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-5 py-3">
                          <p className="font-mono text-xs font-semibold text-white">
                            {item.reference}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate max-w-[170px]">
                            {item.receiptNumber ? `${item.receiptNumber} · ` : ''}
                            {item.periodLabel}
                          </p>
                        </td>
                        <td className="px-4 py-3 min-w-0">
                          <p className="text-xs text-slate-200 truncate max-w-[160px]">
                            {item.methodLabel}
                          </p>
                          {item.methodMasked && (
                            <p className="font-mono text-[11px] text-slate-500 truncate">
                              {item.methodMasked}
                            </p>
                          )}
                        </td>
                        <td className="hidden md:table-cell px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                          {dateLabel}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                          {item.failureReason && item.status === 'failed' && (
                            <p className="mt-1 text-[10px] text-rose-300 truncate max-w-[150px]">
                              {item.failureReason}
                            </p>
                          )}
                        </td>
                        <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                          {fee > 0 ? formatStudioMoney(fee, item.currency) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <p className="font-mono text-xs font-semibold text-white tabular-nums">
                            {formatStudioMoney(net, item.currency)}
                          </p>
                          {fee > 0 && (
                            <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                              Gross {formatStudioMoney(gross, item.currency)}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setReceiptPayout(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200 cursor-pointer"
                            >
                              <Receipt className="h-3 w-3" aria-hidden="true" />
                              Receipt
                            </button>
                            {item.status === 'requested' &&
                              (confirmCancelPayoutId === item.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyActionId === item.id}
                                    onClick={() => handleCancelPayout(item.id)}
                                    className="min-h-[26px] rounded bg-rose-500 px-2 text-[11px] font-semibold text-white cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelPayoutId(null)}
                                    className="min-h-[26px] rounded border border-white/10 px-2 text-[11px] text-slate-300 cursor-pointer"
                                  >
                                    Keep
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmCancelPayoutId(item.id)}
                                  className="text-[11px] font-medium text-rose-300 hover:text-rose-200 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Payout Methods */}
      {activeTab === 'methods' && (
        <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden print:hidden">
          <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-white">Payout methods</h3>
              <p className="text-xs text-slate-400">
                Bank, Mobile Money, PayPal, or Wise accounts stored masked for security
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingMethod(null);
                setAddMethodOpen(true);
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add method
            </button>
          </div>

          {payoutMethods.length === 0 ? (
            <div className="px-6 py-12 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-white/5 text-slate-400">
                <CreditCard className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-white">No payout accounts saved yet</p>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Add your bank, Mobile Money wallet, PayPal, or Wise account to request creator
                royalty withdrawals.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingMethod(null);
                  setAddMethodOpen(true);
                }}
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
                const schedule = PAYOUT_FEE_SCHEDULE[method.type] || PAYOUT_FEE_SCHEDULE.bank;
                const verified = method.verificationStatus === 'verified';
                return (
                  <div
                    key={method.id}
                    className="px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5 text-cyan-300">
                        <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-white truncate">
                            {method.label}
                          </p>
                          {method.isDefault && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300">
                              <Check className="h-3 w-3" aria-hidden="true" />
                              Default
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-medium ${
                              verified ? 'text-emerald-300' : 'text-amber-300/90'
                            }`}
                          >
                            · {verified ? 'Verified' : 'Pending verification'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 truncate">
                          {formatPayoutMethodTypeLabel(method.type)}
                          {method.networkOrRail ? ` · ${method.networkOrRail}` : ''}
                          {method.institutionName ? ` · ${method.institutionName}` : ''}
                          {method.accountIdentifierMasked
                            ? ` · ${method.accountIdentifierMasked}`
                            : method.accountLast4
                              ? ` · •••• ${method.accountLast4}`
                              : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {method.accountHolder} · {method.currency}
                          {method.countryCode ? ` · ${method.countryCode}` : ''} · Fee{' '}
                          {(schedule.pctRate * 100).toFixed(schedule.pctRate < 0.01 ? 2 : 1)}% ·{' '}
                          {schedule.etaLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {!method.isDefault && (
                        <button
                          type="button"
                          disabled={busyActionId === method.id}
                          onClick={() => handleSetDefault(method.id)}
                          className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs font-medium text-slate-300 hover:text-white hover:border-white/25 cursor-pointer"
                        >
                          <Star className="h-3.5 w-3.5" aria-hidden="true" />
                          Set default
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditingMethod(method);
                          setAddMethodOpen(true);
                        }}
                        aria-label={`Edit ${method.label}`}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      {confirmDeleteMethodId === method.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyActionId === method.id}
                            onClick={() => handleDeleteMethod(method.id)}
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

          {/* Fee Schedule Comparison */}
          <div className="border-t border-white/8 bg-white/[0.015] px-5 py-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
              Standard transfer fees &amp; estimated arrival
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {MUSIC_PAYOUT_METHOD_TYPES.map((t) => {
                const s = PAYOUT_FEE_SCHEDULE[t];
                return (
                  <div
                    key={t}
                    className="rounded-lg border border-white/8 bg-[#090C11]/70 px-3.5 py-2.5"
                  >
                    <p className="font-semibold text-white">{formatPayoutMethodTypeLabel(t)}</p>
                    <p className="font-mono text-[11px] text-cyan-300 mt-0.5 tabular-nums">
                      {(s.pctRate * 100).toFixed(s.pctRate < 0.01 ? 2 : 1)}% (${s.minUsd.toFixed(2)}–
                      ${s.maxUsd.toFixed(2)} cap)
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">{s.etaLabel}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: Tax & Schedule */}
      {activeTab === 'tax' && (
        <TaxAndScheduleForm
          taxProfile={taxProfile}
          defaultAccountHolder={defaultAccountHolder}
          ownerEmail={ownerEmail || ''}
          defaultCurrency={defaultCurrency}
          onSave={onSaveTaxProfile}
        />
      )}

      {/* Add / Edit Payout Method Modal */}
      {addMethodOpen && (
        <FullScreenPayoutMethodModal
          editingMethod={editingMethod}
          defaultCurrency={defaultCurrency}
          defaultAccountHolder={defaultAccountHolder}
          isFirstMethod={payoutMethods.length === 0}
          onClose={() => {
            setAddMethodOpen(false);
            setEditingMethod(null);
          }}
          onSave={async (input) => {
            if (editingMethod) {
              await onUpdatePayoutMethod(editingMethod.id, input);
              return {
                ...editingMethod,
                ...input,
                updatedAtMs: Date.now(),
              };
            }
            return onAddPayoutMethod(input);
          }}
        />
      )}

      {/* Request Withdrawal Modal */}
      {withdrawOpen && (
        <FullScreenRequestPayoutModal
          methods={payoutMethods}
          taxProfile={taxProfile}
          availableBalance={availableDisplay}
          currency={defaultCurrency}
          onClose={() => setWithdrawOpen(false)}
          onOpenAddMethod={() => {
            setWithdrawOpen(false);
            setEditingMethod(null);
            setAddMethodOpen(true);
          }}
          onOpenTaxTab={() => {
            setWithdrawOpen(false);
            setActiveTab('tax');
          }}
          onSubmitRequest={onRequestPayout}
        />
      )}

      {/* Printable Payout Receipt Modal */}
      {receiptPayout && (
        <PayoutReceiptModal
          payout={receiptPayout}
          taxProfile={taxProfile}
          onClose={() => setReceiptPayout(null)}
        />
      )}
    </div>
  );
}

function TaxAndScheduleForm({
  taxProfile,
  defaultAccountHolder,
  ownerEmail,
  defaultCurrency,
  onSave,
}: {
  taxProfile: MusicTaxProfile | null;
  defaultAccountHolder: string;
  ownerEmail: string;
  defaultCurrency: StudioCurrency;
  onSave: (input: TaxProfileInput) => Promise<MusicTaxProfile>;
}) {
  const [legalName, setLegalName] = useState(taxProfile?.legalName || defaultAccountHolder);
  const [entityType, setEntityType] = useState<MusicTaxEntityType>(
    taxProfile?.entityType || 'individual'
  );
  const [countryCode, setCountryCode] = useState(taxProfile?.countryCode || 'GH');
  const [billingEmail, setBillingEmail] = useState(taxProfile?.billingEmail || ownerEmail);
  const [addressLine1, setAddressLine1] = useState(taxProfile?.addressLine1 || '');
  const [city, setCity] = useState(taxProfile?.city || '');
  const [postalCode, setPostalCode] = useState(taxProfile?.postalCode || '');
  const [taxFormType, setTaxFormType] = useState<MusicTaxFormType>(
    taxProfile?.taxFormType || 'Local'
  );
  const [taxIdRaw, setTaxIdRaw] = useState('');
  const [vatRegistered, setVatRegistered] = useState(Boolean(taxProfile?.vatRegistered));
  const [preferredCurrency, setPreferredCurrency] = useState<StudioCurrency>(
    taxProfile?.preferredCurrency || defaultCurrency
  );
  const [payoutSchedule, setPayoutSchedule] = useState<MusicPayoutSchedule>(
    taxProfile?.payoutSchedule || 'monthly'
  );
  const [autoPayoutEnabled, setAutoPayoutEnabled] = useState(
    Boolean(taxProfile?.autoPayoutEnabled)
  );
  const [autoPayoutThresholdUsd, setAutoPayoutThresholdUsd] = useState(
    taxProfile?.autoPayoutThresholdUsd || 25
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!taxProfile) return;
    setLegalName(taxProfile.legalName);
    setEntityType(taxProfile.entityType);
    setCountryCode(taxProfile.countryCode);
    setBillingEmail(taxProfile.billingEmail);
    setAddressLine1(taxProfile.addressLine1 || '');
    setCity(taxProfile.city || '');
    setPostalCode(taxProfile.postalCode || '');
    setTaxFormType(taxProfile.taxFormType);
    setVatRegistered(Boolean(taxProfile.vatRegistered));
    setPreferredCurrency(taxProfile.preferredCurrency);
    setPayoutSchedule(taxProfile.payoutSchedule);
    setAutoPayoutEnabled(Boolean(taxProfile.autoPayoutEnabled));
    setAutoPayoutThresholdUsd(taxProfile.autoPayoutThresholdUsd);
  }, [taxProfile]);

  const validation = useMemo(
    () =>
      validateTaxProfileFields({
        legalName,
        entityType,
        countryCode,
        billingEmail,
        taxIdRaw,
        autoPayoutThresholdUsd,
      }),
    [legalName, entityType, countryCode, billingEmail, taxIdRaw, autoPayoutThresholdUsd]
  );

  const statusMeta = TAX_STATUS_META[taxProfile?.taxStatus || 'incomplete'];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    setSavedAt(null);
    if (!validation.valid) return;

    setSaving(true);
    try {
      const nextTaxIdMasked = taxIdRaw.trim()
        ? maskTaxId(taxIdRaw.trim())
        : taxProfile?.taxIdMasked;
      await onSave({
        legalName: legalName.trim(),
        entityType,
        countryCode,
        billingEmail: billingEmail.trim(),
        addressLine1: addressLine1.trim() || undefined,
        city: city.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
        taxFormType,
        taxIdMasked: nextTaxIdMasked,
        vatRegistered,
        preferredCurrency,
        payoutSchedule,
        autoPayoutEnabled,
        autoPayoutThresholdUsd,
      });
      setTaxIdRaw('');
      setSavedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save tax & schedule settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl print:hidden">
      {/* Tax & Billing Identity */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/12 text-cyan-300 shrink-0">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Tax &amp; billing profile
              </h3>
              <p className="text-xs text-slate-400">
                Used on payout receipts and annual royalty statements. Tax IDs are stored masked.
              </p>
            </div>
          </div>
          <span
            className={`w-fit inline-flex rounded-md border px-2.5 py-1 text-[11px] font-semibold ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="tax-legal" className="block text-xs font-medium text-slate-300">
              Legal full name or business entity <span className="text-rose-400">*</span>
            </label>
            <input
              id="tax-legal"
              type="text"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="e.g. Kwame Mensah or Goldcoast Records Ltd"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            {submitted && validation.errors.legalName && (
              <p className="text-xs text-rose-400">{validation.errors.legalName}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-entity" className="block text-xs font-medium text-slate-300">
              Entity type
            </label>
            <select
              id="tax-entity"
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as MusicTaxEntityType)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              <option value="individual">Individual artist / producer</option>
              <option value="business">Registered business / LLC</option>
              <option value="label">Record label / publisher</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-country" className="block text-xs font-medium text-slate-300">
              Country of tax residence <span className="text-rose-400">*</span>
            </label>
            <select
              id="tax-country"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
            {submitted && validation.errors.countryCode && (
              <p className="text-xs text-rose-400">{validation.errors.countryCode}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-email" className="block text-xs font-medium text-slate-300">
              Billing email for receipts <span className="text-rose-400">*</span>
            </label>
            <input
              id="tax-email"
              type="email"
              value={billingEmail}
              onChange={(e) => setBillingEmail(e.target.value)}
              placeholder="finance@yourlabel.com"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            {submitted && validation.errors.billingEmail && (
              <p className="text-xs text-rose-400">{validation.errors.billingEmail}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-form" className="block text-xs font-medium text-slate-300">
              Tax declaration form
            </label>
            <select
              id="tax-form"
              value={taxFormType}
              onChange={(e) => setTaxFormType(e.target.value as MusicTaxFormType)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {TAX_FORM_OPTIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-id" className="block text-xs font-medium text-slate-300">
              Tax ID / TIN (stored masked)
            </label>
            <input
              id="tax-id"
              type="text"
              value={taxIdRaw}
              onChange={(e) => setTaxIdRaw(e.target.value)}
              placeholder={
                taxProfile?.taxIdMasked
                  ? `Saved: ${taxProfile.taxIdMasked} (enter to replace)`
                  : 'e.g. P001234567'
              }
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            {submitted && validation.errors.taxId && (
              <p className="text-xs text-rose-400">{validation.errors.taxId}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-addr" className="block text-xs font-medium text-slate-300">
              Street address
            </label>
            <input
              id="tax-addr"
              type="text"
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              placeholder="Optional billing street address"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-city" className="block text-xs font-medium text-slate-300">
              City
            </label>
            <input
              id="tax-city"
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Accra"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tax-postal" className="block text-xs font-medium text-slate-300">
              Postal / ZIP code
            </label>
            <input
              id="tax-postal"
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="GA-123-4567"
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={vatRegistered}
            onChange={(e) => setVatRegistered(e.target.checked)}
            className="accent-cyan-500"
          />
          VAT / GST registered entity
        </label>
      </section>

      {/* Payout Schedule & Auto-Payout */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/5 text-slate-300 shrink-0">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Payout schedule &amp; thresholds
            </h3>
            <p className="text-xs text-slate-400">
              Choose how often earnings are queued and the minimum balance before release.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="sched-freq" className="block text-xs font-medium text-slate-300">
              Disbursement cadence
            </label>
            <select
              id="sched-freq"
              value={payoutSchedule}
              onChange={(e) => setPayoutSchedule(e.target.value as MusicPayoutSchedule)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              <option value="manual">Manual (request anytime)</option>
              <option value="biweekly">Biweekly (1st &amp; 15th)</option>
              <option value="monthly">Monthly (1st of month)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sched-cur" className="block text-xs font-medium text-slate-300">
              Preferred settlement currency
            </label>
            <select
              id="sched-cur"
              value={preferredCurrency}
              onChange={(e) => setPreferredCurrency(e.target.value as StudioCurrency)}
              className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#090C11] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {STUDIO_CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">Auto-queue payouts</p>
              <p className="text-xs text-slate-400">
                Flag eligible balance for scheduled review once it meets your threshold.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoPayoutEnabled}
              onClick={() => setAutoPayoutEnabled((v) => !v)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                autoPayoutEnabled ? 'bg-cyan-500' : 'bg-white/15'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                  autoPayoutEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="pt-2 space-y-2">
            <label htmlFor="sched-threshold" className="block text-xs font-medium text-slate-300">
              Minimum auto-payout threshold (USD)
            </label>
            <div className="flex flex-wrap gap-2">
              {PAYOUT_THRESHOLD_PRESETS_USD.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAutoPayoutThresholdUsd(preset)}
                  className={`min-h-[34px] rounded-lg border px-3 font-mono text-xs font-semibold tabular-nums cursor-pointer transition-colors ${
                    autoPayoutThresholdUsd === preset
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-[#090C11] text-slate-300 hover:border-white/25'
                  }`}
                >
                  ${preset}
                </button>
              ))}
              <input
                id="sched-threshold"
                type="number"
                min={MIN_PAYOUT_THRESHOLD_USD}
                max={100000}
                step="1"
                value={autoPayoutThresholdUsd}
                onChange={(e) => setAutoPayoutThresholdUsd(Number(e.target.value) || 0)}
                className="w-28 min-h-[34px] rounded-lg border border-white/12 bg-[#090C11] px-2.5 font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none"
              />
            </div>
            {submitted && validation.errors.autoPayoutThresholdUsd && (
              <p className="text-xs text-rose-400">{validation.errors.autoPayoutThresholdUsd}</p>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {savedAt && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          Tax &amp; payout schedule saved successfully.
        </div>
      )}

      <div className="flex items-center justify-end">
        <button
          type="submit"
          disabled={saving}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer transition-colors"
        >
          {saving ? 'Saving profile...' : 'Save tax & schedule'}
        </button>
      </div>
    </form>
  );
}

function FullScreenPayoutMethodModal({
  editingMethod,
  defaultCurrency,
  defaultAccountHolder,
  isFirstMethod,
  onClose,
  onSave,
}: {
  editingMethod: MusicPayoutMethod | null;
  defaultCurrency: StudioCurrency;
  defaultAccountHolder: string;
  isFirstMethod: boolean;
  onClose: () => void;
  onSave: (input: PayoutMethodInput) => Promise<MusicPayoutMethod>;
}) {
  const isEditing = Boolean(editingMethod);
  const [type, setType] = useState<MusicPayoutMethodType>(editingMethod?.type || 'bank');
  const [label, setLabel] = useState(editingMethod?.label || '');
  const [accountHolder, setAccountHolder] = useState(
    editingMethod?.accountHolder || defaultAccountHolder
  );
  const [institutionName, setInstitutionName] = useState(editingMethod?.institutionName || '');
  const [networkOrRail, setNetworkOrRail] = useState(
    editingMethod?.networkOrRail || PAYOUT_FEE_SCHEDULE[editingMethod?.type || 'bank'].rails[0]
  );
  const [countryCode, setCountryCode] = useState(editingMethod?.countryCode || 'GH');
  const [accountIdentifierRaw, setAccountIdentifierRaw] = useState('');
  const [routingOrSwiftLast4, setRoutingOrSwiftLast4] = useState(
    editingMethod?.routingOrSwiftLast4 || ''
  );
  const [currency, setCurrency] = useState<StudioCurrency>(
    editingMethod?.currency || defaultCurrency
  );
  const [isDefault, setIsDefault] = useState(editingMethod ? editingMethod.isDefault : isFirstMethod);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successState, setSuccessState] = useState<FullScreenModalSuccessState | null>(null);

  const schedule = PAYOUT_FEE_SCHEDULE[type];

  const handleSelectType = (nextType: MusicPayoutMethodType) => {
    setType(nextType);
    const rails = PAYOUT_FEE_SCHEDULE[nextType].rails;
    if (!rails.includes(networkOrRail)) {
      setNetworkOrRail(rails[0]);
    }
  };

  const validation = useMemo(
    () =>
      validateEnhancedPayoutMethod({
        type,
        label,
        accountHolder,
        institutionName,
        networkOrRail,
        countryCode,
        accountIdentifierRaw,
        routingOrSwiftLast4,
        isEditing,
      }),
    [
      type,
      label,
      accountHolder,
      institutionName,
      networkOrRail,
      countryCode,
      accountIdentifierRaw,
      routingOrSwiftLast4,
      isEditing,
    ]
  );

  const isDirty = Boolean(
    label.trim() !== (editingMethod?.label || '') ||
      institutionName.trim() !== (editingMethod?.institutionName || '') ||
      accountIdentifierRaw.trim() ||
      routingOrSwiftLast4.trim() !== (editingMethod?.routingOrSwiftLast4 || '')
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (!validation.valid) return;

    setSaving(true);
    try {
      const saved = await onSave({
        type,
        label: label.trim(),
        accountHolder: accountHolder.trim(),
        institutionName: institutionName.trim() || undefined,
        networkOrRail: networkOrRail || undefined,
        countryCode: countryCode || undefined,
        accountLast4: validation.last4 || editingMethod?.accountLast4 || undefined,
        accountIdentifierMasked:
          validation.masked || editingMethod?.accountIdentifierMasked || undefined,
        routingOrSwiftLast4: routingOrSwiftLast4.trim() || undefined,
        currency,
        isDefault,
      });
      setSuccessState({
        title: isEditing ? 'Payout method updated' : 'Payout method added',
        message: `${saved.label} (${formatPayoutMethodTypeLabel(saved.type)}) is saved and masked for withdrawals.`,
        meta: `${saved.currency} · Fee ${(schedule.pctRate * 100).toFixed(schedule.pctRate < 0.01 ? 2 : 1)}% · ${schedule.etaLabel}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save payout method.');
    } finally {
      setSaving(false);
    }
  };

  const identifierLabel =
    type === 'paypal' || type === 'wise'
      ? `${formatPayoutMethodTypeLabel(type)} email`
      : type === 'mobile_money'
        ? 'Mobile money phone number'
        : 'Account number / IBAN';

  return (
    <FullScreenModal
      title={isEditing ? 'Edit payout method' : 'Add payout method'}
      submitLabel={isEditing ? 'Save changes' : 'Save payout method'}
      savingLabel="Saving method..."
      saving={saving}
      isDirty={isDirty}
      error={error}
      successState={successState}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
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
                onClick={() => handleSelectType(opt)}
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
        <p className="text-[11px] text-slate-400">
          Transfer fee:{' '}
          <span className="font-mono text-cyan-300">
            {(schedule.pctRate * 100).toFixed(schedule.pctRate < 0.01 ? 2 : 1)}%
          </span>{' '}
          (${schedule.minUsd.toFixed(2)} min, ${schedule.maxUsd.toFixed(2)} max) · Estimated
          arrival: {schedule.etaLabel}
        </p>
      </section>

      <section className="py-5 space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Destination details
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="pm-label" className="block text-xs font-medium text-slate-200">
              Account nickname <span className="text-rose-400">*</span>
            </label>
            <input
              id="pm-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Primary MTN MoMo or Studio Bank"
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            {submitted && validation.errors.label && (
              <p className="text-xs text-rose-400">{validation.errors.label}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pm-rail" className="block text-xs font-medium text-slate-200">
              Payment rail / network
            </label>
            <select
              id="pm-rail"
              value={networkOrRail}
              onChange={(e) => setNetworkOrRail(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {schedule.rails.map((rail) => (
                <option key={rail} value={rail}>
                  {rail}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="pm-holder" className="block text-xs font-medium text-slate-200">
            Account holder name <span className="text-rose-400">*</span>
          </label>
          <input
            id="pm-holder"
            type="text"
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
            <label htmlFor="pm-ident" className="block text-xs font-medium text-slate-200">
              {identifierLabel} {!isEditing && <span className="text-rose-400">*</span>}
            </label>
            <input
              id="pm-ident"
              type={type === 'paypal' || type === 'wise' ? 'email' : 'text'}
              value={accountIdentifierRaw}
              onChange={(e) => setAccountIdentifierRaw(e.target.value)}
              placeholder={
                isEditing && editingMethod?.accountIdentifierMasked
                  ? `Saved: ${editingMethod.accountIdentifierMasked}`
                  : type === 'paypal' || type === 'wise'
                    ? 'payouts@yourlabel.com'
                    : type === 'mobile_money'
                      ? '+233 24 000 4821'
                      : 'Account number or last 4 digits'
              }
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">
              Automatically masked before saving — full account numbers are never stored.
            </p>
            {submitted && validation.errors.accountIdentifier && (
              <p className="text-xs text-rose-400">{validation.errors.accountIdentifier}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pm-inst" className="block text-xs font-medium text-slate-200">
              {type === 'mobile_money' ? 'Network provider' : 'Bank / institution name'}
            </label>
            <input
              id="pm-inst"
              type="text"
              value={institutionName}
              onChange={(e) => setInstitutionName(e.target.value)}
              placeholder={type === 'mobile_money' ? 'e.g. MTN Ghana' : 'e.g. Ecobank / Chase'}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="pm-country" className="block text-xs font-medium text-slate-200">
              Country
            </label>
            <select
              id="pm-country"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pm-currency" className="block text-xs font-medium text-slate-200">
              Settlement currency
            </label>
            <select
              id="pm-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as StudioCurrency)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              {STUDIO_CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>

          {type === 'bank' && (
            <div className="space-y-1.5">
              <label htmlFor="pm-routing" className="block text-xs font-medium text-slate-200">
                Routing / SWIFT last 4
              </label>
              <input
                id="pm-routing"
                type="text"
                maxLength={8}
                value={routingOrSwiftLast4}
                onChange={(e) => setRoutingOrSwiftLast4(e.target.value)}
                placeholder="e.g. GHAC"
                className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
              />
              {submitted && validation.errors.routingOrSwiftLast4 && (
                <p className="text-xs text-rose-400">{validation.errors.routingOrSwiftLast4}</p>
              )}
            </div>
          )}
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
  taxProfile,
  availableBalance,
  currency,
  onClose,
  onOpenAddMethod,
  onOpenTaxTab,
  onSubmitRequest,
}: {
  methods: MusicPayoutMethod[];
  taxProfile: MusicTaxProfile | null;
  availableBalance: number;
  currency: StudioCurrency;
  onClose: () => void;
  onOpenAddMethod: () => void;
  onOpenTaxTab: () => void;
  onSubmitRequest: (input: PayoutRequestInput) => Promise<MusicPayoutRecord>;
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

  const breakdown = useMemo(
    () =>
      computePayoutBreakdown({
        grossAmount: validation.amount,
        currency,
        methodType: selectedMethod?.type || 'bank',
        taxProfile,
      }),
    [validation.amount, currency, selectedMethod, taxProfile]
  );

  const isTaxIncomplete = !taxProfile || taxProfile.taxStatus === 'incomplete';
  const isDirty = Boolean(amountRaw.trim() || note.trim());

  const setPercentAmount = (pct: number) => {
    const val = Math.floor(Math.max(0, availableBalance) * pct * 100) / 100;
    setAmountRaw(val > 0 ? String(val) : '');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (!validation.valid || !selectedMethod) return;

    setSaving(true);
    try {
      const record = await onSubmitRequest({
        method: selectedMethod,
        amount: breakdown.grossAmount,
        grossAmount: breakdown.grossAmount,
        feeAmount: breakdown.feeAmount,
        taxWithheldAmount: breakdown.taxWithheldAmount,
        netAmount: breakdown.netAmount,
        exchangeRateToUsd: breakdown.exchangeRateToUsd,
        currency,
        periodLabel,
        note: note.trim() || undefined,
      });
      setSuccessState({
        title: 'Withdrawal request submitted',
        message: `${formatStudioMoney(
          record.netAmount ?? record.amount,
          record.currency
        )} net queued for review to ${record.methodLabel}.`,
        meta: `Reference: ${record.reference} · Est. ${breakdown.etaLabel}`,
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
      <section className="py-5 space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Available wallet balance
        </p>
        <p className="font-mono text-2xl font-bold text-emerald-400 tabular-nums">
          {formatStudioMoney(availableBalance, currency)}
        </p>
        {isTaxIncomplete && (
          <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-3">
            <span>Tax &amp; billing info is incomplete. Finance may hold release until added.</span>
            <button
              type="button"
              onClick={onOpenTaxTab}
              className="font-semibold underline underline-offset-2 text-amber-100 shrink-0 cursor-pointer"
            >
              Complete now
            </button>
          </div>
        )}
      </section>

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
                {m.accountIdentifierMasked
                  ? ` · ${m.accountIdentifierMasked}`
                  : m.accountLast4
                    ? ` · •••• ${m.accountLast4}`
                    : ''}
                )
              </option>
            ))}
          </select>
        )}
        {selectedMethod && (
          <p className="text-[11px] text-slate-400">
            Est. arrival: {breakdown.etaLabel} · Transfer fee: {breakdown.feePctDisplay}
          </p>
        )}
        {submitted && validation.errors.methodId && (
          <p className="text-xs text-rose-400">{validation.errors.methodId}</p>
        )}
      </section>

      <section className="py-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Withdrawal amount ({currency})
          </p>
          <div className="flex items-center gap-1.5">
            {[
              { label: '25%', pct: 0.25 },
              { label: '50%', pct: 0.5 },
              { label: 'Max', pct: 1 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPercentAmount(p.pct)}
                className="rounded border border-white/12 px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:border-cyan-400/40 hover:text-cyan-200 cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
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

        {/* Live Breakdown */}
        <div className="rounded-xl border border-white/8 bg-[#0D111A] p-4 space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-300">
            <span>Gross withdrawal</span>
            <span className="font-mono tabular-nums">
              {formatStudioMoney(breakdown.grossAmount, currency)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Estimated transfer fee ({breakdown.feePctDisplay})</span>
            <span className="font-mono tabular-nums">
              −{formatStudioMoney(breakdown.feeAmount, currency)}
            </span>
          </div>
          <div className="border-t border-white/8 pt-2 flex items-center justify-between text-sm font-bold text-white">
            <span>Estimated net payout</span>
            <span className="font-mono text-emerald-400 tabular-nums">
              {formatStudioMoney(breakdown.netAmount, currency)}
            </span>
          </div>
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

function PayoutReceiptModal({
  payout,
  taxProfile,
  onClose,
}: {
  payout: MusicPayoutRecord;
  taxProfile: MusicTaxProfile | null;
  onClose: () => void;
}) {
  const gross = payout.grossAmount ?? payout.amount;
  const fee = payout.feeAmount ?? 0;
  const tax = payout.taxWithheldAmount ?? 0;
  const net = payout.netAmount ?? Math.max(0, gross - fee - tax);
  const statusMeta = PAYOUT_STATUS_META[payout.status] || PAYOUT_STATUS_META.requested;

  const formatDate = (ms?: number) =>
    ms
      ? new Date(ms).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-white/12 bg-[#0D111A] text-slate-100 shadow-2xl overflow-hidden print:border-0 print:bg-white print:text-slate-900 print:shadow-none">
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-4 print:border-slate-200">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 print:text-slate-600">
              Looma Music Studio
            </p>
            <h2 id="receipt-title" className="font-display text-base font-bold text-white print:text-slate-900">
              Payout Receipt
            </h2>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-semibold text-white hover:border-cyan-400/40 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-xs">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-slate-400 print:text-slate-600">Reference</p>
              <p className="font-mono text-sm font-bold text-white print:text-slate-900">
                {payout.reference}
              </p>
              {payout.receiptNumber && (
                <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                  Receipt: {payout.receiptNumber}
                </p>
              )}
            </div>
            <span
              className={`inline-flex rounded-md border px-2.5 py-1 text-[11px] font-semibold ${statusMeta.className}`}
            >
              {statusMeta.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-xl border border-white/8 bg-[#10151F] p-4 print:border-slate-200 print:bg-slate-50">
            <div>
              <p className="text-slate-500">Statement cycle</p>
              <p className="font-medium text-white print:text-slate-900 mt-0.5">
                {payout.periodLabel}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Destination</p>
              <p className="font-medium text-white print:text-slate-900 mt-0.5">
                {payout.methodLabel}
              </p>
              {payout.methodMasked && (
                <p className="font-mono text-[11px] text-slate-400">{payout.methodMasked}</p>
              )}
            </div>
            {taxProfile?.legalName && (
              <div>
                <p className="text-slate-500">Payee legal name</p>
                <p className="font-medium text-white print:text-slate-900 mt-0.5">
                  {taxProfile.legalName}
                </p>
              </div>
            )}
            <div>
              <p className="text-slate-500">Requested</p>
              <p className="font-medium text-white print:text-slate-900 mt-0.5">
                {formatDate(payout.createdAtMs)}
              </p>
            </div>
            {payout.paidAtMs && (
              <div className="col-span-2">
                <p className="text-slate-500">Settled on</p>
                <p className="font-medium text-emerald-300 print:text-emerald-700 mt-0.5">
                  {formatDate(payout.paidAtMs)}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-white/8 pt-4 print:border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-slate-400 print:text-slate-600">Gross withdrawal</span>
              <span className="font-mono tabular-nums text-white print:text-slate-900">
                {formatStudioMoney(gross, payout.currency)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 print:text-slate-600">Transfer fee</span>
              <span className="font-mono tabular-nums text-slate-300 print:text-slate-700">
                −{formatStudioMoney(fee, payout.currency)}
              </span>
            </div>
            {tax > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-slate-400 print:text-slate-600">Tax withheld</span>
                <span className="font-mono tabular-nums text-slate-300 print:text-slate-700">
                  −{formatStudioMoney(tax, payout.currency)}
                </span>
              </div>
            )}
            <div className="border-t border-white/8 pt-2.5 flex items-center justify-between text-sm font-bold print:border-slate-200">
              <span className="text-white print:text-slate-900">Net payout</span>
              <span className="font-mono tabular-nums text-emerald-400 print:text-emerald-700">
                {formatStudioMoney(net, payout.currency)}
              </span>
            </div>
          </div>

          {payout.failureReason && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-200">
              <p className="font-semibold">Failure reason</p>
              <p className="mt-0.5">{payout.failureReason}</p>
            </div>
          )}

          {payout.note && (
            <div className="rounded-lg border border-white/8 bg-white/[0.02] p-3 text-slate-300 print:border-slate-200 print:text-slate-700">
              <p className="text-slate-500 font-semibold">Note</p>
              <p className="mt-0.5">{payout.note}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
