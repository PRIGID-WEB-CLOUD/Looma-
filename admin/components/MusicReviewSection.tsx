import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Flame,
  Globe,
  Loader2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  MusicMonetizationConfig,
  MusicMonetizationModel,
  MusicPayoutRecord,
  MusicPayoutStatus,
  MusicTrack,
  MusicTrackStatus,
} from '../../src/types/music';
import {
  formatCountryAvailabilitySummary,
  formatPlayCount,
  formatTrackDuration,
  formatUseCount,
} from '../../src/utils/musicLogic';
import {
  DEFAULT_MUSIC_MONETIZATION_CONFIG,
  formatStudioMoney,
  normalizeMusicMonetizationConfig,
} from '../../src/utils/musicStudioAnalytics';
import { generateReceiptNumber } from '../../src/utils/musicPayoutLogic';

interface MusicReviewSectionProps {
  tracks: MusicTrack[];
  loading?: boolean;
  onRefresh?: () => Promise<void>;
  onReviewTrack: (
    trackId: string,
    decision: {
      status: MusicTrackStatus;
      reviewNote?: string;
      isTrending?: boolean;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  payouts?: MusicPayoutRecord[];
  payoutsLoading?: boolean;
  onRefreshPayouts?: () => Promise<void>;
  onUpdatePayoutStatus?: (
    payoutId: string,
    decision: {
      status: MusicPayoutStatus;
      receiptNumber?: string;
      note?: string;
      failureReason?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  monetizationConfig?: MusicMonetizationConfig;
  monetizationLoading?: boolean;
  onSaveMonetizationConfig?: (
    config: Omit<MusicMonetizationConfig, 'id' | 'updatedBy' | 'updatedAtMs'>
  ) => Promise<{ ok: boolean; error?: string }>;
}

const FILTER_TABS: Array<{ id: MusicTrackStatus | 'all'; label: string }> = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'removed', label: 'Removed' },
  { id: 'all', label: 'All' },
];

const PAYOUT_FILTER_TABS: Array<{ id: MusicPayoutStatus | 'all'; label: string }> = [
  { id: 'requested', label: 'Requested' },
  { id: 'processing', label: 'Processing' },
  { id: 'paid', label: 'Paid' },
  { id: 'failed', label: 'Failed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' },
];

function payoutStatusClass(status: MusicPayoutStatus): string {
  switch (status) {
    case 'paid':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'processing':
      return 'text-blue-700 dark:text-cyan-300';
    case 'failed':
      return 'text-rose-700 dark:text-rose-300';
    case 'cancelled':
      return 'text-slate-500 dark:text-slate-400';
    default:
      return 'text-amber-700 dark:text-amber-300';
  }
}

function statusLabelClass(status: MusicTrackStatus): string {
  switch (status) {
    case 'approved':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'rejected':
      return 'text-rose-700 dark:text-rose-300';
    case 'removed':
      return 'text-slate-500 dark:text-slate-400';
    default:
      return 'text-amber-700 dark:text-amber-300';
  }
}

export function MusicReviewSection({
  tracks,
  loading = false,
  onRefresh,
  onReviewTrack,
  payouts = [],
  payoutsLoading = false,
  onRefreshPayouts,
  onUpdatePayoutStatus,
  monetizationConfig,
  monetizationLoading = false,
  onSaveMonetizationConfig,
}: MusicReviewSectionProps) {
  const [activeMode, setActiveMode] = useState<'tracks' | 'payouts' | 'monetization'>('tracks');
  const [filter, setFilter] = useState<MusicTrackStatus | 'all'>('pending');
  const [payoutFilter, setPayoutFilter] = useState<MusicPayoutStatus | 'all'>('requested');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [payingId, setPayingId] = useState<string | null>(null);
  const [receiptInput, setReceiptInput] = useState('');
  const [failingId, setFailingId] = useState<string | null>(null);
  const [failureInput, setFailureInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [policySuccess, setPolicySuccess] = useState<string | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyDraft, setPolicyDraft] = useState<
    Omit<MusicMonetizationConfig, 'id' | 'updatedBy' | 'updatedAtMs'>
  >(() => {
    const src = monetizationConfig || DEFAULT_MUSIC_MONETIZATION_CONFIG;
    return {
      model: src.model,
      creatorSharePct: src.creatorSharePct,
      streamRateUsd: src.streamRateUsd,
      postUseBonusUsd: src.postUseBonusUsd,
      monthlyRevenuePoolUsd: src.monthlyRevenuePoolUsd,
      monthlyBudgetCapUsd: src.monthlyBudgetCapUsd,
      maxCreatorMonthlyUsd: src.maxCreatorMonthlyUsd,
      minListenSeconds: src.minListenSeconds,
      maxPaidPlaysPerUserPerTrackPerDay: src.maxPaidPlaysPerUserPerTrackPerDay,
      maxPaidPlaysPerUserPerDay: src.maxPaidPlaysPerUserPerDay,
      maxPaidUsesPerUserPerDay: src.maxPaidUsesPerUserPerDay,
      maxPaidUsesPerTrackPerMonth: src.maxPaidUsesPerTrackPerMonth,
      holdDays: src.holdDays,
      minPayoutThresholdUsd: src.minPayoutThresholdUsd,
      payoutsPaused: src.payoutsPaused,
      requireVerifiedAccount: src.requireVerifiedAccount,
      blockSelfPlays: src.blockSelfPlays,
    };
  });
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioProgress, setAudioProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!monetizationConfig) return;
    setPolicyDraft({
      model: monetizationConfig.model,
      creatorSharePct: monetizationConfig.creatorSharePct,
      streamRateUsd: monetizationConfig.streamRateUsd,
      postUseBonusUsd: monetizationConfig.postUseBonusUsd,
      monthlyRevenuePoolUsd: monetizationConfig.monthlyRevenuePoolUsd,
      monthlyBudgetCapUsd: monetizationConfig.monthlyBudgetCapUsd,
      maxCreatorMonthlyUsd: monetizationConfig.maxCreatorMonthlyUsd,
      minListenSeconds: monetizationConfig.minListenSeconds,
      maxPaidPlaysPerUserPerTrackPerDay: monetizationConfig.maxPaidPlaysPerUserPerTrackPerDay,
      maxPaidPlaysPerUserPerDay: monetizationConfig.maxPaidPlaysPerUserPerDay,
      maxPaidUsesPerUserPerDay: monetizationConfig.maxPaidUsesPerUserPerDay,
      maxPaidUsesPerTrackPerMonth: monetizationConfig.maxPaidUsesPerTrackPerMonth,
      holdDays: monetizationConfig.holdDays,
      minPayoutThresholdUsd: monetizationConfig.minPayoutThresholdUsd,
      payoutsPaused: monetizationConfig.payoutsPaused,
      requireVerifiedAccount: monetizationConfig.requireVerifiedAccount,
      blockSelfPlays: monetizationConfig.blockSelfPlays,
    });
  }, [monetizationConfig]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
  }, []);

  const counts = useMemo(() => {
    const map: Record<MusicTrackStatus | 'all', number> = {
      pending: 0,
      approved: 0,
      rejected: 0,
      removed: 0,
      all: tracks.length,
    };
    for (const t of tracks) {
      const s = t.status || (t.isLegacy ? 'approved' : 'pending');
      map[s] = (map[s] || 0) + 1;
    }
    return map;
  }, [tracks]);

  const filtered = useMemo(() => {
    if (filter === 'all') return tracks;
    return tracks.filter((t) => (t.status || (t.isLegacy ? 'approved' : 'pending')) === filter);
  }, [tracks, filter]);

  const payoutCounts = useMemo(() => {
    const map: Record<MusicPayoutStatus | 'all', number> = {
      requested: 0,
      processing: 0,
      paid: 0,
      failed: 0,
      cancelled: 0,
      all: payouts.length,
    };
    for (const p of payouts) {
      map[p.status] = (map[p.status] || 0) + 1;
    }
    return map;
  }, [payouts]);

  const filteredPayouts = useMemo(() => {
    if (payoutFilter === 'all') return payouts;
    return payouts.filter((p) => p.status === payoutFilter);
  }, [payouts, payoutFilter]);

  const applyPayoutDecision = async (
    payoutId: string,
    decision: {
      status: MusicPayoutStatus;
      receiptNumber?: string;
      note?: string;
      failureReason?: string;
    }
  ) => {
    if (!onUpdatePayoutStatus) return;
    setBusyId(payoutId);
    setErrorMsg(null);
    try {
      const res = await onUpdatePayoutStatus(payoutId, decision);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to update payout status.');
      } else {
        setPayingId(null);
        setReceiptInput('');
        setFailingId(null);
        setFailureInput('');
      }
    } finally {
      setBusyId(null);
    }
  };

  const toggleAudio = (track: MusicTrack) => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = 'metadata';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.ontimeupdate = () => {
        if (el.duration > 0) {
          setAudioProgress((el.currentTime / el.duration) * 100);
        }
      };
      el.onended = () => {
        setPlayingId(null);
        setAudioProgress(0);
      };
      el.onerror = () => {
        setPlayingId(null);
        setErrorMsg('Unable to audition this audio URL.');
      };
      audioRef.current = el;
    }
    const el = audioRef.current;
    setErrorMsg(null);
    if (playingId === track.id) {
      el.pause();
      setPlayingId(null);
      return;
    }
    el.src = track.audioUrl;
    setAudioProgress(0);
    setPlayingId(track.id);
    void el.play().catch((err: unknown) => {
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name?: string }).name) : '';
      if (name === 'AbortError') return;
      setPlayingId(null);
      setErrorMsg(
        name === 'NotAllowedError'
          ? 'Playback was paused by your browser. Tap play again to listen.'
          : 'This audio preview could not be loaded.'
      );
    });
  };

  const applyDecision = async (
    trackId: string,
    decision: { status: MusicTrackStatus; reviewNote?: string; isTrending?: boolean }
  ) => {
    setBusyId(trackId);
    setErrorMsg(null);
    try {
      const res = await onReviewTrack(trackId, decision);
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to update song status.');
      } else {
        setRejectingId(null);
        setRejectNote('');
        if ((decision.status === 'removed' || decision.status === 'rejected') && playingId === trackId) {
          audioRef.current?.pause();
          setPlayingId(null);
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePolicy = async () => {
    if (!onSaveMonetizationConfig) return;
    setErrorMsg(null);
    setPolicySuccess(null);
    const normalized = normalizeMusicMonetizationConfig({
      ...policyDraft,
      id: 'default',
    });
    if (normalized.creatorSharePct < 10 || normalized.creatorSharePct > 95) {
      setErrorMsg('Creator share must be between 10% and 95%.');
      return;
    }
    if (normalized.model === 'revenue_pool' && normalized.monthlyRevenuePoolUsd <= 0) {
      setErrorMsg('Enter a monthly revenue pool greater than $0 for revenue pool mode.');
      return;
    }
    setSavingPolicy(true);
    try {
      const res = await onSaveMonetizationConfig({
        model: normalized.model,
        creatorSharePct: normalized.creatorSharePct,
        streamRateUsd: normalized.streamRateUsd,
        postUseBonusUsd: normalized.postUseBonusUsd,
        monthlyRevenuePoolUsd: normalized.monthlyRevenuePoolUsd,
        monthlyBudgetCapUsd: normalized.monthlyBudgetCapUsd,
        maxCreatorMonthlyUsd: normalized.maxCreatorMonthlyUsd,
        minListenSeconds: normalized.minListenSeconds,
        maxPaidPlaysPerUserPerTrackPerDay: normalized.maxPaidPlaysPerUserPerTrackPerDay,
        maxPaidPlaysPerUserPerDay: normalized.maxPaidPlaysPerUserPerDay,
        maxPaidUsesPerUserPerDay: normalized.maxPaidUsesPerUserPerDay,
        maxPaidUsesPerTrackPerMonth: normalized.maxPaidUsesPerTrackPerMonth,
        holdDays: normalized.holdDays,
        minPayoutThresholdUsd: normalized.minPayoutThresholdUsd,
        payoutsPaused: normalized.payoutsPaused,
        requireVerifiedAccount: normalized.requireVerifiedAccount,
        blockSelfPlays: normalized.blockSelfPlays,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Unable to save monetization policy.');
      } else {
        setPolicySuccess('Monetization policy saved. Limits apply across new plays within 60 seconds.');
      }
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleResetPolicyDefaults = () => {
    setErrorMsg(null);
    setPolicySuccess(null);
    setPolicyDraft({
      model: DEFAULT_MUSIC_MONETIZATION_CONFIG.model,
      creatorSharePct: DEFAULT_MUSIC_MONETIZATION_CONFIG.creatorSharePct,
      streamRateUsd: DEFAULT_MUSIC_MONETIZATION_CONFIG.streamRateUsd,
      postUseBonusUsd: DEFAULT_MUSIC_MONETIZATION_CONFIG.postUseBonusUsd,
      monthlyRevenuePoolUsd: DEFAULT_MUSIC_MONETIZATION_CONFIG.monthlyRevenuePoolUsd,
      monthlyBudgetCapUsd: DEFAULT_MUSIC_MONETIZATION_CONFIG.monthlyBudgetCapUsd,
      maxCreatorMonthlyUsd: DEFAULT_MUSIC_MONETIZATION_CONFIG.maxCreatorMonthlyUsd,
      minListenSeconds: DEFAULT_MUSIC_MONETIZATION_CONFIG.minListenSeconds,
      maxPaidPlaysPerUserPerTrackPerDay:
        DEFAULT_MUSIC_MONETIZATION_CONFIG.maxPaidPlaysPerUserPerTrackPerDay,
      maxPaidPlaysPerUserPerDay: DEFAULT_MUSIC_MONETIZATION_CONFIG.maxPaidPlaysPerUserPerDay,
      maxPaidUsesPerUserPerDay: DEFAULT_MUSIC_MONETIZATION_CONFIG.maxPaidUsesPerUserPerDay,
      maxPaidUsesPerTrackPerMonth: DEFAULT_MUSIC_MONETIZATION_CONFIG.maxPaidUsesPerTrackPerMonth,
      holdDays: DEFAULT_MUSIC_MONETIZATION_CONFIG.holdDays,
      minPayoutThresholdUsd: DEFAULT_MUSIC_MONETIZATION_CONFIG.minPayoutThresholdUsd,
      payoutsPaused: DEFAULT_MUSIC_MONETIZATION_CONFIG.payoutsPaused,
      requireVerifiedAccount: DEFAULT_MUSIC_MONETIZATION_CONFIG.requireVerifiedAccount,
      blockSelfPlays: DEFAULT_MUSIC_MONETIZATION_CONFIG.blockSelfPlays,
    });
  };

  const platformSharePct = Math.max(0, Math.min(100, 100 - Math.round(policyDraft.creatorSharePct || 0)));

  return (
    <div className="space-y-5">
      {/* Top-level Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-1 w-fit">
          <button
            type="button"
            onClick={() => {
              setActiveMode('tracks');
              setErrorMsg(null);
              setPolicySuccess(null);
            }}
            className={`min-h-[36px] inline-flex items-center gap-2 rounded-lg px-3.5 text-sm font-semibold cursor-pointer transition-colors ${
              activeMode === 'tracks'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Music className="h-4 w-4" />
            Tracks review ({counts.pending})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveMode('payouts');
              setErrorMsg(null);
              setPolicySuccess(null);
            }}
            className={`min-h-[36px] inline-flex items-center gap-2 rounded-lg px-3.5 text-sm font-semibold cursor-pointer transition-colors ${
              activeMode === 'payouts'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CreditCard className="h-4 w-4" />
            Creator payouts ({payoutCounts.requested})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveMode('monetization');
              setErrorMsg(null);
              setPolicySuccess(null);
            }}
            className={`min-h-[36px] inline-flex items-center gap-2 rounded-lg px-3.5 text-sm font-semibold cursor-pointer transition-colors ${
              activeMode === 'monetization'
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Monetization & limits
          </button>
        </div>

        {activeMode !== 'monetization' && (activeMode === 'tracks' ? onRefresh : onRefreshPayouts) && (
          <button
            type="button"
            disabled={activeMode === 'tracks' ? loading : payoutsLoading}
            onClick={() =>
              void (activeMode === 'tracks' ? onRefresh?.() : onRefreshPayouts?.())
            }
            className="w-full sm:w-auto justify-center min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                (activeMode === 'tracks' ? loading : payoutsLoading) ? 'animate-spin' : ''
              }`}
            />
            Refresh
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {policySuccess && activeMode === 'monetization' && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
          {policySuccess}
        </div>
      )}

      {activeMode === 'monetization' ? (
        <div className="space-y-5">
          {monetizationLoading && !monetizationConfig ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] py-14 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading monetization policy...
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Revenue split & payout model
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Control how gross royalties divide between creators and the platform, plus monthly spending ceilings.
                    </p>
                  </div>
                  {monetizationConfig?.updatedAtMs ? (
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Updated {new Date(monetizationConfig.updatedAtMs).toLocaleString()}
                    </span>
                  ) : null}
                </div>

                {/* Model picker */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: 'fixed_capped' as MusicMonetizationModel,
                        title: 'Fixed rate with monthly cap',
                        desc: 'Pays a steady rate per verified stream and post use, scaled down proportionally if total hits the monthly budget cap.',
                      },
                      {
                        id: 'revenue_pool' as MusicMonetizationModel,
                        title: 'Pro-rata revenue pool',
                        desc: 'Distributes a fixed monthly pool across all verified streams and uses so payouts never exceed allocated revenue.',
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = policyDraft.model === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPolicyDraft((prev) => ({ ...prev, model: opt.id }))}
                        className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                          selected
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {opt.title}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Split bar */}
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <label className="space-y-1">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Creator share (%)
                      </span>
                      <input
                        type="number"
                        min={10}
                        max={95}
                        step={1}
                        value={policyDraft.creatorSharePct}
                        onChange={(e) =>
                          setPolicyDraft((prev) => ({
                            ...prev,
                            creatorSharePct: Math.max(
                              10,
                              Math.min(95, Math.round(Number(e.target.value) || 0))
                            ),
                          }))
                        }
                        className="w-28 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                    <div className="flex items-center gap-5 text-sm font-semibold tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-300">
                        Creators: {Math.round(policyDraft.creatorSharePct)}%
                      </span>
                      <span className="text-blue-700 dark:text-cyan-300">
                        Platform: {platformSharePct}%
                      </span>
                    </div>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.max(10, Math.min(95, policyDraft.creatorSharePct))}%` }}
                    />
                    <div
                      className="h-full bg-blue-500 transition-all"
                      style={{ width: `${platformSharePct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Rates & Caps */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Rates, caps & settlement hold
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    All earnings use server-verified plays only. Legacy unverified counters are excluded.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Verified stream rate (USD)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={0.1}
                      step={0.0005}
                      value={policyDraft.streamRateUsd}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          streamRateUsd: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Qualified post use bonus (USD)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={0.5}
                      step={0.001}
                      value={policyDraft.postUseBonusUsd}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          postUseBonusUsd: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  {policyDraft.model === 'revenue_pool' ? (
                    <label className="space-y-1">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Monthly revenue pool (USD)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={1000000}
                        step={50}
                        value={policyDraft.monthlyRevenuePoolUsd}
                        onChange={(e) =>
                          setPolicyDraft((prev) => ({
                            ...prev,
                            monthlyRevenuePoolUsd: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  ) : (
                    <label className="space-y-1">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Monthly platform budget cap (USD)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={1000000}
                        step={50}
                        value={policyDraft.monthlyBudgetCapUsd}
                        onChange={(e) =>
                          setPolicyDraft((prev) => ({
                            ...prev,
                            monthlyBudgetCapUsd: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  )}

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Max per-creator monthly (USD)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={10}
                      value={policyDraft.maxCreatorMonthlyUsd}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          maxCreatorMonthlyUsd: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Min payout threshold (USD)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      step={1}
                      value={policyDraft.minPayoutThresholdUsd}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          minPayoutThresholdUsd: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Review hold (days after month-end)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      step={1}
                      value={policyDraft.holdDays}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          holdDays: Math.max(0, Math.min(90, Math.round(Number(e.target.value) || 0))),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              {/* Anti-abuse Daily Listening Limits */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Daily listening & anti-abuse limits
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Enforced server-side per UTC day with atomic receipts. Short clips below the threshold require 80% active unmuted playback.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Min active listen (seconds)
                    </span>
                    <input
                      type="number"
                      min={10}
                      max={180}
                      step={5}
                      value={policyDraft.minListenSeconds}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          minListenSeconds: Math.max(
                            10,
                            Math.min(180, Math.round(Number(e.target.value) || 30))
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Paid plays / user / track / day
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      step={1}
                      value={policyDraft.maxPaidPlaysPerUserPerTrackPerDay}
                      disabled
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 py-2 text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400 cursor-not-allowed"
                    />
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Locked at 1/track/day by atomic receipt ID.
                    </span>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Paid plays / user / day (total)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      step={1}
                      value={policyDraft.maxPaidPlaysPerUserPerDay}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          maxPaidPlaysPerUserPerDay: Math.max(
                            1,
                            Math.min(200, Math.round(Number(e.target.value) || 50))
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Paid post uses / user / day
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      value={policyDraft.maxPaidUsesPerUserPerDay}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          maxPaidUsesPerUserPerDay: Math.max(
                            1,
                            Math.min(20, Math.round(Number(e.target.value) || 5))
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Paid post uses / track / month
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      step={10}
                      value={policyDraft.maxPaidUsesPerTrackPerMonth}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          maxPaidUsesPerTrackPerMonth: Math.max(
                            0,
                            Math.min(5000, Math.round(Number(e.target.value) || 0))
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Safety switches */}
                <div className="grid gap-3 pt-2 sm:grid-cols-3 border-t border-slate-200/80 dark:border-slate-800">
                  <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyDraft.blockSelfPlays}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({ ...prev, blockSelfPlays: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 accent-blue-600"
                    />
                    <span className="text-xs leading-snug">
                      <span className="block font-semibold text-slate-900 dark:text-white">
                        Block self-plays
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Always enforced in security rules.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyDraft.requireVerifiedAccount}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({
                          ...prev,
                          requireVerifiedAccount: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-blue-600"
                    />
                    <span className="text-xs leading-snug">
                      <span className="block font-semibold text-slate-900 dark:text-white">
                        Require verified accounts
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Only signed-in verified listeners count.
                      </span>
                    </span>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer ${
                      policyDraft.payoutsPaused
                        ? 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={policyDraft.payoutsPaused}
                      onChange={(e) =>
                        setPolicyDraft((prev) => ({ ...prev, payoutsPaused: e.target.checked }))
                      }
                      className="mt-0.5 h-4 w-4 accent-amber-600"
                    />
                    <span className="text-xs leading-snug">
                      <span className="flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
                        {policyDraft.payoutsPaused && (
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        )}
                        Pause withdrawals
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Emergency kill-switch in Music Manager.
                      </span>
                    </span>
                  </label>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={handleResetPolicyDefaults}
                    disabled={savingPolicy}
                    className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                  >
                    Reset to safe defaults
                  </button>
                  <button
                    type="button"
                    disabled={savingPolicy || !onSaveMonetizationConfig}
                    onClick={() => void handleSavePolicy()}
                    className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500 cursor-pointer disabled:opacity-50"
                  >
                    {savingPolicy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Save monetization policy
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : activeMode === 'payouts' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
            Review creator withdrawal requests, start processing, and record completed transfers with receipt numbers or failure reasons. Live automated bank/Mobile Money disbursement requires connecting a payment provider backend.
          </div>

          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200/80 dark:border-slate-800/80 pb-2">
            {PAYOUT_FILTER_TABS.map((tab) => {
              const active = payoutFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPayoutFilter(tab.id)}
                  className={`min-h-[38px] shrink-0 rounded-lg px-3.5 text-sm font-semibold cursor-pointer transition-colors tabular-nums ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label} ({payoutCounts[tab.id]})
                </button>
              );
            })}
          </div>

          {payoutsLoading && payouts.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] py-14 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading creator payouts...
            </div>
          ) : filteredPayouts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] px-6 py-14 text-center">
              <p className="font-semibold text-slate-900 dark:text-white">
                No {payoutFilter === 'all' ? '' : `${payoutFilter} `}payout requests
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Withdrawal requests submitted in Looma Music Studio appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPayouts.map((payout) => {
                const isBusy = busyId === payout.id;
                const gross = payout.grossAmount ?? payout.amount;
                const fee = payout.feeAmount ?? 0;
                const net = payout.netAmount ?? Math.max(0, gross - fee);
                const requestedDate = new Date(payout.createdAtMs).toLocaleDateString();
                const canAct =
                  Boolean(onUpdatePayoutStatus) &&
                  (payout.status === 'requested' || payout.status === 'processing');

                return (
                  <div
                    key={payout.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-4 space-y-3"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                          <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                            {payout.reference}
                          </span>
                          <span
                            className={`text-xs font-semibold capitalize ${payoutStatusClass(payout.status)}`}
                          >
                            {payout.status}
                          </span>
                          {payout.receiptNumber && (
                            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                              Receipt: {payout.receiptNumber}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300">
                          {payout.methodLabel}
                          {payout.methodMasked ? ` · ${payout.methodMasked}` : ''}
                          {` · ${payout.periodLabel}`}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Requested {requestedDate} · Owner UID:{' '}
                          <span className="font-mono">{payout.ownerUid}</span>
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          Gross {formatStudioMoney(gross, payout.currency)}
                          {fee > 0 ? ` · Fee ${formatStudioMoney(fee, payout.currency)}` : ''}
                          {` · Net ${formatStudioMoney(net, payout.currency)}`}
                        </p>
                        {payout.note && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Note: {payout.note}
                          </p>
                        )}
                        {payout.failureReason && (
                          <p className="text-xs text-rose-700 dark:text-rose-300">
                            Failure reason: {payout.failureReason}
                          </p>
                        )}
                      </div>

                      {canAct && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {payout.status === 'requested' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void applyPayoutDecision(payout.id, { status: 'processing' })
                              }
                              className="min-h-[38px] rounded-lg border border-blue-200 dark:border-blue-800 px-3 text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer disabled:opacity-50"
                            >
                              Start processing
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setPayingId(payingId === payout.id ? null : payout.id);
                              setFailingId(null);
                              setReceiptInput(
                                payout.receiptNumber || generateReceiptNumber(payout.reference)
                              );
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Mark paid
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setFailingId(failingId === payout.id ? null : payout.id);
                              setPayingId(null);
                              setFailureInput(payout.failureReason || '');
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Mark failed
                          </button>
                        </div>
                      )}
                    </div>

                    {payingId === payout.id && (
                      <div className="flex flex-col gap-2 border-t border-slate-200/80 dark:border-slate-800/80 pt-3 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={receiptInput}
                          onChange={(e) => setReceiptInput(e.target.value)}
                          placeholder="Receipt or transfer confirmation number..."
                          maxLength={64}
                          className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void applyPayoutDecision(payout.id, {
                                status: 'paid',
                                receiptNumber:
                                  receiptInput.trim() || generateReceiptNumber(payout.reference),
                              })
                            }
                            className="min-h-[38px] rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                          >
                            Confirm paid
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPayingId(null);
                              setReceiptInput('');
                            }}
                            className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {failingId === payout.id && (
                      <div className="flex flex-col gap-2 border-t border-slate-200/80 dark:border-slate-800/80 pt-3 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={failureInput}
                          onChange={(e) => setFailureInput(e.target.value)}
                          placeholder="Failure reason (visible to creator)..."
                          maxLength={300}
                          className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy || !failureInput.trim()}
                            onClick={() =>
                              void applyPayoutDecision(payout.id, {
                                status: 'failed',
                                failureReason: failureInput.trim(),
                              })
                            }
                            className="min-h-[38px] rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer disabled:opacity-50"
                          >
                            Confirm failed
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFailingId(null);
                              setFailureInput('');
                            }}
                            className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Approve, reject, or remove uploaded tracks. Removed songs go silent in Looma posts.
          </p>

          {/* Segmented Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200/80 dark:border-slate-800/80 pb-2">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[38px] shrink-0 rounded-lg px-3.5 text-sm font-semibold cursor-pointer transition-colors tabular-nums ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label} ({counts[tab.id]})
                </button>
              );
            })}
          </div>

      {/* Queue List */}
      {loading && tracks.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] py-14 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading submitted songs...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] px-6 py-14 text-center">
          <p className="font-semibold text-slate-900 dark:text-white">
            No {filter === 'all' ? '' : `${filter} `}songs in queue
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            New uploads from Looma Music Studio appear here for review.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((track) => {
            const effectiveStatus: MusicTrackStatus =
              track.status || (track.isLegacy ? 'approved' : 'pending');
            const isPlaying = playingId === track.id;
            const isBusy = busyId === track.id;
            const rightsDate = track.rightsConfirmedAtMs
              ? new Date(track.rightsConfirmedAtMs).toLocaleDateString()
              : 'Legacy';

            return (
              <div
                key={track.id}
                className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-4 space-y-3"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleAudio(track)}
                      className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
                      title={isPlaying ? 'Pause preview' : 'Audition song'}
                    >
                      <img
                        src={track.coverUrl}
                        alt={track.title}
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        {isPlaying ? (
                          <Pause className="h-5 w-5 text-white" />
                        ) : (
                          <Play className="h-5 w-5 text-white ml-0.5" />
                        )}
                      </div>
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                          {track.title}
                        </h3>
                        <span className={`text-xs font-semibold capitalize ${statusLabelClass(effectiveStatus)}`}>
                          {effectiveStatus}
                        </span>
                        {track.isTrending && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 dark:text-orange-400">
                            <Flame className="h-3.5 w-3.5" />
                            Trending
                          </span>
                        )}
                      </div>

                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ''}
                        {` · ${track.genre}`}
                        {` · ${formatTrackDuration(track.durationSeconds)}`}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3.5 w-3.5" />
                          {formatCountryAvailabilitySummary(track.countryAvailability)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          Rights confirmed {rightsDate}
                        </span>
                        <span>{formatPlayCount(track.playCount || 0)}</span>
                        <span>{formatUseCount(track.useCount || 0)}</span>
                      </div>

                      {(track.credits?.composers ||
                        track.credits?.producers ||
                        track.credits?.isrc ||
                        track.credits?.labelName) && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {[
                            track.credits.composers ? `Comp: ${track.credits.composers}` : null,
                            track.credits.producers ? `Prod: ${track.credits.producers}` : null,
                            track.credits.labelName ? `Label: ${track.credits.labelName}` : null,
                            track.credits.isrc ? `ISRC: ${track.credits.isrc}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}

                      {track.reviewNote && (
                        <p className="text-xs text-rose-700 dark:text-rose-300">
                          Note: {track.reviewNote}
                        </p>
                      )}

                      {isPlaying && (
                        <div className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700 mt-1">
                          <div
                            className="h-full bg-blue-600 dark:bg-blue-400 transition-all"
                            style={{ width: `${audioProgress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {effectiveStatus !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void applyDecision(track.id, { status: 'approved' })}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                      </button>
                    )}

                    {effectiveStatus === 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void applyDecision(track.id, {
                            status: 'approved',
                            isTrending: !track.isTrending,
                          })
                        }
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                          track.isTrending
                            ? 'border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Flame className="h-3.5 w-3.5" />
                        {track.isTrending ? 'Unpin trending' : 'Mark trending'}
                      </button>
                    )}

                    {effectiveStatus !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectingId(rejectingId === track.id ? null : track.id);
                          setRejectNote(track.reviewNote || '');
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900 px-3 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}

                    {effectiveStatus !== 'removed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void applyDecision(track.id, {
                            status: 'removed',
                            reviewNote: 'Removed by Looma Admin.',
                          })
                        }
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline rejection note form */}
                {rejectingId === track.id && (
                  <div className="flex flex-col gap-2 border-t border-slate-200/80 dark:border-slate-800/80 pt-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={rejectNote}
                      onChange={(e) => setRejectNote(e.target.value)}
                      placeholder="Reason for rejection (visible to the uploader)..."
                      maxLength={500}
                      className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy || !rejectNote.trim()}
                        onClick={() =>
                          void applyDecision(track.id, {
                            status: 'rejected',
                            reviewNote: rejectNote.trim(),
                          })
                        }
                        className="min-h-[38px] rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer disabled:opacity-50"
                      >
                        Confirm reject
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectNote('');
                        }}
                        className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}
    </div>
  );
}
