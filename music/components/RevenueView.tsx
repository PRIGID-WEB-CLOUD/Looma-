import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  FileSpreadsheet,
  Info,
  PieChart,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import type {
  MusicMonetizationConfig,
  MusicPayoutRecord,
  MusicPostUsage,
  MusicSplitSheet,
  MusicTrack,
  MusicTrackMonthStat,
  StudioCurrency,
} from '@/src/types/music';
import { STUDIO_CURRENCIES } from '@/src/types/music';
import {
  DEFAULT_MUSIC_MONETIZATION_CONFIG,
  buildCsvReport,
  computeTrackStreamAndRevenueMetrics,
  computeWalletSummaryUsd,
  convertUsdToCurrency,
  formatStudioMoney,
  normalizeMusicMonetizationConfig,
} from '@/src/utils/musicStudioAnalytics';
import { computeCollaboratorRoyaltyAllocations } from '@/src/utils/musicPayoutLogic';
import defaultCoverImg from '../../src/assets/images/music_default_cover_1798161965224.jpg';

interface RevenueViewProps {
  tracks: MusicTrack[];
  posts: MusicPostUsage[];
  splitSheets: MusicSplitSheet[];
  payouts: MusicPayoutRecord[];
  monetizationConfig?: MusicMonetizationConfig | null;
  trackMonths?: MusicTrackMonthStat[];
  ownerEmail?: string;
  defaultCurrency: StudioCurrency;
  onNavigateSplits: () => void;
  onNavigateWallet: () => void;
  onUploadClick: () => void;
}

export function RevenueView({
  tracks,
  posts,
  splitSheets,
  payouts,
  monetizationConfig,
  trackMonths,
  ownerEmail,
  defaultCurrency,
  onNavigateSplits,
  onNavigateWallet,
  onUploadClick,
}: RevenueViewProps) {
  const [displayCurrency, setDisplayCurrency] = useState<StudioCurrency>(defaultCurrency);

  const policy = useMemo(
    () => normalizeMusicMonetizationConfig(monetizationConfig || DEFAULT_MUSIC_MONETIZATION_CONFIG),
    [monetizationConfig]
  );

  const revenueMetrics = useMemo(
    () =>
      computeTrackStreamAndRevenueMetrics({
        tracks,
        posts,
        splitSheets,
        ownerEmail,
        monetizationConfig: policy,
        trackMonths,
      }),
    [tracks, posts, splitSheets, ownerEmail, policy, trackMonths]
  );

  const walletUsd = useMemo(
    () =>
      computeWalletSummaryUsd({
        ownerNetUsd: revenueMetrics.ownerNetUsd,
        matureOwnerNetUsd: revenueMetrics.matureOwnerNetUsd,
        pendingHoldOwnerNetUsd: revenueMetrics.pendingHoldOwnerNetUsd,
        payouts,
      }),
    [revenueMetrics.ownerNetUsd, revenueMetrics.matureOwnerNetUsd, revenueMetrics.pendingHoldOwnerNetUsd, payouts]
  );

  const allocations = useMemo(
    () =>
      computeCollaboratorRoyaltyAllocations({
        tracks,
        posts,
        splitSheets,
        ownerEmail,
        monetizationConfig: policy,
        trackMonths,
      }),
    [tracks, posts, splitSheets, ownerEmail, policy, trackMonths]
  );

  const toMoney = (usd: number) =>
    formatStudioMoney(convertUsdToCurrency(usd, displayCurrency), displayCurrency);

  const handleExportStatement = () => {
    const csv = buildCsvReport(
      [
        'Song',
        'Artist',
        'Qualified Plays',
        'Post Placements',
        `Gross Revenue (${displayCurrency})`,
        'Your Master Share (%)',
        `Your Net Earnings (${displayCurrency})`,
      ],
      revenueMetrics.rows.map((row) => [
        row.track.title,
        row.track.artist,
        row.qualifiedPlays,
        row.postAttachments,
        convertUsdToCurrency(row.estimatedGrossUsd, displayCurrency),
        row.ownerSharePct,
        convertUsdToCurrency(row.ownerNetUsd, displayCurrency),
      ])
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `looma-earnings-report-${displayCurrency}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (tracks.length === 0) {
    return (
      <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400">
          <TrendingUp className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">No earnings reports yet</h3>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Upload your songs and configure revenue split sheets to track royalties, partner shares, and downloadable statements.
          </p>
        </div>
        <button
          type="button"
          onClick={onUploadClick}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Upload song
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <label htmlFor="rev-currency" className="text-xs font-medium text-slate-400">
            Statement currency
          </label>
          <select
            id="rev-currency"
            value={displayCurrency}
            onChange={(e) => setDisplayCurrency(e.target.value as StudioCurrency)}
            className="min-h-[36px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs font-semibold text-white focus:border-cyan-400/50 focus:outline-none"
          >
            {STUDIO_CURRENCIES.map((cur) => (
              <option key={cur} value={cur}>
                {cur}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNavigateSplits}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3.5 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white cursor-pointer transition-colors"
          >
            <PieChart className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
            Revenue splits
          </button>
          <button
            type="button"
            onClick={handleExportStatement}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download report (CSV)
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Your net royalties</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-emerald-400 tabular-nums truncate">
            {toMoney(revenueMetrics.ownerNetUsd)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {revenueMetrics.creatorSharePct}% creator pool · after splits
          </p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Gross &amp; platform share</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums truncate">
            {toMoney(revenueMetrics.grossUsd)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            Looma fee ({revenueMetrics.platformSharePct}%): {toMoney(revenueMetrics.platformFeeUsd)}
          </p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 min-w-0">
          <p className="text-xs text-slate-400 truncate">Pending review hold</p>
          <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-amber-300 tabular-nums truncate">
            {toMoney(walletUsd.pendingHoldUsd)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {revenueMetrics.holdDays}-day verification hold
          </p>
        </div>

        <div className="rounded-xl border border-white/8 bg-[#10151F] p-4 sm:p-5 flex flex-col justify-between min-w-0">
          <div>
            <p className="text-xs text-slate-400 truncate">Available in Wallet</p>
            <p className="mt-2 font-mono text-xl sm:text-2xl font-bold text-white tabular-nums truncate">
              {toMoney(walletUsd.availableBalanceUsd)}
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateWallet}
            className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer w-fit"
          >
            Withdraw in Wallet <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Transparency Note */}
      <div className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 flex items-start gap-3 text-xs text-slate-300">
        <Info className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed">
          <span className="font-semibold text-white">
            {revenueMetrics.model === 'revenue_pool' ? 'Monthly revenue pool' : 'Capped fixed rate'}
          </span>{' '}
          (${revenueMetrics.effectiveStreamRateUsd.toFixed(4)}/qualified daily stream + $
          {revenueMetrics.effectivePostUseBonusUsd.toFixed(4)}/qualified post bonus). Split:{' '}
          <span className="text-white font-semibold">{revenueMetrics.creatorSharePct}% creator pool</span> /{' '}
          <span className="text-white font-semibold">{revenueMetrics.platformSharePct}% platform</span>. Earnings unlock after a{' '}
          <span className="text-white font-semibold">{revenueMetrics.holdDays}-day</span> verification hold; balances are anchored in USD.
          {revenueMetrics.capApplied ? ' Monthly budget cap applied.' : ''}
          {revenueMetrics.creatorMonthlyCapApplied ? ' Per-creator monthly cap applied.' : ''}
          {revenueMetrics.totalLegacyUnverifiedPlays > 0
            ? ` ${revenueMetrics.totalLegacyUnverifiedPlays.toLocaleString()} unverified legacy play(s) are excluded from payouts.`
            : ''}
        </p>
      </div>

      {/* Earnings by Song Table */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
        <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">Earnings by song</h3>
            <p className="text-xs text-slate-400">Real-time royalty report per uploaded release</p>
          </div>
          <FileSpreadsheet className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                <th className="px-4 py-3 sm:px-5">Song</th>
                <th className="hidden sm:table-cell px-4 py-3 text-right">Qualified plays</th>
                <th className="hidden md:table-cell px-4 py-3 text-right">Post uses</th>
                <th className="hidden sm:table-cell px-4 py-3 text-right">Gross</th>
                <th className="px-4 py-3 text-right">Your split</th>
                <th className="px-4 py-3 sm:px-5 text-right">Your net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {revenueMetrics.rows.map((row) => (
                <tr key={row.track.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-4 py-3 sm:px-5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={row.track.coverUrl || defaultCoverImg}
                        alt={row.track.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.src = defaultCoverImg;
                        }}
                        className="h-8 w-8 shrink-0 rounded object-cover border border-white/10"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white max-w-[160px] sm:max-w-xs">
                          {row.track.title}
                        </p>
                        <p className="truncate text-xs text-slate-400">{row.track.artist}</p>
                      </div>
                    </div>
                  </td>
                  <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {row.qualifiedPlays.toLocaleString()}
                  </td>
                  <td className="hidden md:table-cell px-4 py-3 text-right font-mono text-xs text-cyan-300 tabular-nums">
                    {row.postAttachments.toLocaleString()}
                  </td>
                  <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {toMoney(row.estimatedGrossUsd)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {row.ownerSharePct}%
                  </td>
                  <td className="px-4 py-3 sm:px-5 text-right font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                    {toMoney(row.ownerNetUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Collaborator Royalty Allocations */}
      {allocations.length > 0 && (
        <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
          <div className="border-b border-white/8 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Users className="h-4 w-4 text-cyan-300" aria-hidden="true" />
                Collaborator royalty allocations
              </h3>
              <p className="text-xs text-slate-400">
                Attributed master share payouts across all split sheets
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const csv = buildCsvReport(
                  [
                    'Payee Name',
                    'Email',
                    'Role Type',
                    'Tracks',
                    'Avg Master Share (%)',
                    'Attributed Plays',
                    `Allocated Amount (${displayCurrency})`,
                  ],
                  allocations.map((row) => [
                    row.name,
                    row.email,
                    row.isOwner ? 'Owner' : 'Collaborator',
                    row.tracksCount,
                    row.avgMasterPct,
                    row.attributedPlays,
                    convertUsdToCurrency(row.allocatedUsd, displayCurrency),
                  ])
                );
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `looma-collaborator-allocations-${displayCurrency}-${new Date()
                  .toISOString()
                  .slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white cursor-pointer shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export allocations
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                  <th className="px-4 py-3 sm:px-5">Payee</th>
                  <th className="hidden sm:table-cell px-4 py-3 text-right">Tracks</th>
                  <th className="hidden md:table-cell px-4 py-3 text-right">Attributed plays</th>
                  <th className="px-4 py-3 text-right">Avg share</th>
                  <th className="px-4 py-3 sm:px-5 text-right">Allocated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {allocations.map((row) => (
                  <tr key={row.key} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-3 sm:px-5 min-w-0">
                      <p className="text-sm font-semibold text-white truncate max-w-[200px]">
                        {row.name}
                        {row.isOwner ? ' (You)' : ''}
                      </p>
                      <p className="text-xs text-slate-400 truncate max-w-[240px]">{row.email}</p>
                    </td>
                    <td className="hidden sm:table-cell px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                      {row.tracksCount}
                    </td>
                    <td className="hidden md:table-cell px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                      {row.attributedPlays.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-300 tabular-nums">
                      {row.avgMasterPct}%
                    </td>
                    <td className="px-4 py-3 sm:px-5 text-right font-mono text-xs font-semibold text-emerald-400 tabular-nums whitespace-nowrap">
                      {toMoney(row.allocatedUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
