import { useMemo, useState } from 'react';
import {
  Calculator,
  Edit3,
  Lock,
  PieChart,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  MusicSplitSheet,
  MusicSplitSheetStatus,
  MusicTrack,
  StudioCurrency,
} from '@/src/types/music';
import {
  SPLIT_BAR_COLORS,
  computeAttributedCount,
  formatCurrencyAmount,
  formatSplitRole,
  isExactHundred,
} from '@/src/utils/musicSplitsLogic';

interface RevenueSplitsViewProps {
  mySplitSheets: MusicSplitSheet[];
  sharedSplitSheets: MusicSplitSheet[];
  tracks: MusicTrack[];
  defaultCurrency: StudioCurrency;
  onCreateSplitSheet: (track?: MusicTrack) => void;
  onEditSplitSheet: (sheet: MusicSplitSheet) => void;
  onLockSplitSheet: (sheet: MusicSplitSheet) => Promise<void>;
  onDeleteSplitSheet: (trackId: string) => Promise<void>;
}

const SHEET_STATUS_META: Record<MusicSplitSheetStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'text-slate-300' },
  pending_confirmations: { label: 'Pending confirmations', className: 'text-amber-300' },
  locked: { label: 'Locked', className: 'text-emerald-400' },
};

export function RevenueSplitsView({
  mySplitSheets,
  sharedSplitSheets,
  tracks,
  defaultCurrency,
  onCreateSplitSheet,
  onEditSplitSheet,
  onLockSplitSheet,
  onDeleteSplitSheet,
}: RevenueSplitsViewProps) {
  const [tab, setTab] = useState<'owned' | 'shared'>('owned');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MusicSplitSheetStatus | 'All'>('All');
  const [showEstimator, setShowEstimator] = useState(false);
  const [ratePerThousand, setRatePerThousand] = useState('3.50');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmLockId, setConfirmLockId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const trackById = useMemo(() => {
    const map = new Map<string, MusicTrack>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const stats = useMemo(() => {
    const balanced = mySplitSheets.filter(
      (s) => isExactHundred(s.totalMasterPct) && isExactHundred(s.totalPublishingPct)
    ).length;
    const pendingConfirmations = mySplitSheets.filter(
      (s) =>
        s.status === 'pending_confirmations' ||
        s.entries.some((e) => e.status === 'invited')
    ).length;
    const uniqueHolders = new Set<string>();
    for (const s of mySplitSheets) {
      for (const e of s.entries) {
        if (e.email) uniqueHolders.add(e.email.toLowerCase());
      }
    }
    return {
      configured: mySplitSheets.length,
      balanced,
      pendingConfirmations,
      uniqueHolders: uniqueHolders.size,
    };
  }, [mySplitSheets]);

  const filteredSheets = useMemo(() => {
    const source = tab === 'owned' ? mySplitSheets : sharedSplitSheets;
    const q = searchQuery.trim().toLowerCase();
    return source.filter((sheet) => {
      if (statusFilter !== 'All' && sheet.status !== statusFilter) return false;
      if (!q) return true;
      return (
        sheet.trackTitle.toLowerCase().includes(q) ||
        sheet.artist.toLowerCase().includes(q) ||
        sheet.entries.some(
          (e) =>
            e.name.toLowerCase().includes(q) ||
            e.email.toLowerCase().includes(q)
        )
      );
    });
  }, [tab, mySplitSheets, sharedSplitSheets, searchQuery, statusFilter]);

  const numericRate = Math.max(0, Number(ratePerThousand) || 0);

  const handleLock = async (sheet: MusicSplitSheet) => {
    setBusyId(sheet.trackId);
    try {
      await onLockSplitSheet(sheet);
      setConfirmLockId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (trackId: string) => {
    setBusyId(trackId);
    try {
      await onDeleteSplitSheet(trackId);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Split sheets</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {stats.configured}
          </p>
          <p className="mt-1 text-xs text-slate-500">Of {tracks.length} catalog songs</p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Balanced at 100%</p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {stats.balanced}
          </p>
          <p className="mt-1 text-xs text-slate-500">Master &amp; publishing verified</p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Pending confirmations</p>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
            {stats.pendingConfirmations}
          </p>
          <p className="mt-1 text-xs text-slate-500">Awaiting collaborator sign-off</p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Rights holders</p>
          <p className="mt-2 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
            {stats.uniqueHolders}
          </p>
          <p className="mt-1 text-xs text-slate-500">Unique collaborators credited</p>
        </div>
      </section>

      {/* Tabs & Actions */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 sm:inline-flex rounded-lg border border-white/10 bg-[#0D111A] p-1 w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setTab('owned')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-semibold cursor-pointer transition-colors truncate ${
              tab === 'owned' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            My catalog ({mySplitSheets.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('shared')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-semibold cursor-pointer transition-colors truncate ${
              tab === 'shared' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Shared with me ({sharedSplitSheets.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowEstimator((v) => !v)}
            className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
              showEstimator
                ? 'border-cyan-400/50 bg-cyan-500/12 text-cyan-200'
                : 'border-white/12 text-slate-200 hover:border-white/25 hover:text-white'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
            Estimate calculator
          </button>
          <button
            type="button"
            onClick={() => onCreateSplitSheet()}
            disabled={tracks.length === 0}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New split sheet
          </button>
        </div>
      </section>

      {/* Optional Interactive Hypothetical Estimator */}
      {showEstimator && (
        <section className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.05] p-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1 max-w-xl">
            <h3 className="font-display text-sm font-bold text-white">
              Hypothetical payout estimator
            </h3>
            <p className="text-xs text-slate-400">
              Preview how each collaborator&apos;s master percentage scales with real play counts. Estimates are strictly hypothetical — enter your own rate per 1,000 plays.
            </p>
          </div>
          <label className="block space-y-1.5 w-full sm:w-52 shrink-0">
            <span className="text-xs font-medium text-slate-300">
              Rate per 1,000 plays ({defaultCurrency})
            </span>
            <input
              type="number"
              min={0}
              step={0.1}
              value={ratePerThousand}
              onChange={(e) => setRatePerThousand(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-white/15 bg-[#090C11] px-3 text-sm font-mono text-white focus:border-cyan-400/60 focus:outline-none"
            />
          </label>
        </section>
      )}

      {/* Search & Status Filter */}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by song title, artist, or rights holder..."
            className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as MusicSplitSheetStatus | 'All')}
          aria-label="Filter split sheets by status"
          className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
        >
          <option value="All">All statuses</option>
          <option value="draft">Draft</option>
          <option value="pending_confirmations">Pending confirmations</option>
          <option value="locked">Locked</option>
        </select>
      </div>

      {/* Sheet Cards */}
      {filteredSheets.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400">
            <PieChart className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-white">
              {tab === 'owned' ? 'No revenue split sheets yet' : 'No shared split sheets'}
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              {tab === 'owned'
                ? 'Define master and publishing ownership percentages for every collaborator on your tracks so plays and post uses are accurately attributed.'
                : 'When a collaborator includes your signed-in email on a track split sheet, you can view your share and status here.'}
            </p>
          </div>
          {tab === 'owned' && tracks.length > 0 && (
            <button
              type="button"
              onClick={() => onCreateSplitSheet()}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create split sheet
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredSheets.map((sheet) => {
            const linkedTrack = trackById.get(sheet.trackId);
            const plays = linkedTrack?.playCount || 0;
            const uses = linkedTrack?.useCount || 0;
            const statusMeta = SHEET_STATUS_META[sheet.status] || SHEET_STATUS_META.draft;
            const isLocked = sheet.status === 'locked';
            const canManage = tab === 'owned' && !isLocked;
            const sheetCurrency = sheet.currency || defaultCurrency;

            return (
              <article
                key={sheet.trackId}
                className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden"
              >
                {/* Header */}
                <div className="flex flex-col gap-3 border-b border-white/8 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h3 className="font-display text-base font-bold text-white truncate">
                        {sheet.trackTitle}
                      </h3>
                      <span className={`text-xs font-medium ${statusMeta.className}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {sheet.artist} · {plays.toLocaleString()} plays · {uses.toLocaleString()} post uses · {sheetCurrency}
                    </p>
                  </div>

                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {confirmLockId === sheet.trackId ? (
                        <>
                          <button
                            type="button"
                            disabled={busyId === sheet.trackId}
                            onClick={() => void handleLock(sheet)}
                            className="min-h-[32px] rounded-md bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                          >
                            Confirm lock
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmLockId(null)}
                            className="min-h-[32px] rounded-md border border-white/10 px-2.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : confirmDeleteId === sheet.trackId ? (
                        <>
                          <button
                            type="button"
                            disabled={busyId === sheet.trackId}
                            onClick={() => void handleDelete(sheet.trackId)}
                            className="min-h-[32px] rounded-md bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-400 cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[32px] rounded-md border border-white/10 px-2.5 text-xs text-slate-300 hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditSplitSheet(sheet)}
                            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white cursor-pointer transition-colors"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={
                              !isExactHundred(sheet.totalMasterPct) ||
                              !isExactHundred(sheet.totalPublishingPct)
                            }
                            onClick={() => setConfirmLockId(sheet.trackId)}
                            title={
                              isExactHundred(sheet.totalMasterPct) &&
                              isExactHundred(sheet.totalPublishingPct)
                                ? 'Lock final split sheet'
                                : 'Master and publishing must both total 100% to lock'
                            }
                            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                          >
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            Lock
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(sheet.trackId)}
                            aria-label={`Delete split sheet for ${sheet.trackTitle}`}
                            className="h-8.5 w-8.5 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  ) : isLocked ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 shrink-0">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Immutable
                    </span>
                  ) : null}
                </div>

                {/* Stacked Proportional Bars */}
                <div className="grid gap-4 px-5 py-4 sm:grid-cols-2 border-b border-white/6">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Master split</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          isExactHundred(sheet.totalMasterPct)
                            ? 'text-emerald-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {sheet.totalMasterPct}%
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/5">
                      {sheet.entries.map((entry, idx) => (
                        <div
                          key={`m-${entry.id}`}
                          className={`${SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length]} h-full transition-all`}
                          style={{ width: `${Math.max(0, Math.min(100, entry.masterPct))}%` }}
                          title={`${entry.name}: ${entry.masterPct}% master`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Publishing split</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          isExactHundred(sheet.totalPublishingPct)
                            ? 'text-emerald-400'
                            : 'text-amber-300'
                        }`}
                      >
                        {sheet.totalPublishingPct}%
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/5">
                      {sheet.entries.map((entry, idx) => (
                        <div
                          key={`p-${entry.id}`}
                          className={`${SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length]} h-full transition-all`}
                          style={{ width: `${Math.max(0, Math.min(100, entry.publishingPct))}%` }}
                          title={`${entry.name}: ${entry.publishingPct}% publishing`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Rights Holders Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/6 text-slate-500 font-medium">
                        <th className="px-5 py-2.5">Rights holder</th>
                        <th className="px-4 py-2.5">Role</th>
                        <th className="px-4 py-2.5 text-right">Master %</th>
                        <th className="px-4 py-2.5 text-right">Publishing %</th>
                        <th className="hidden md:table-cell px-4 py-2.5 text-right">Attr. plays</th>
                        <th className="hidden md:table-cell px-4 py-2.5 text-right">Attr. uses</th>
                        {showEstimator && (
                          <th className="px-4 py-2.5 text-right">Est. payout*</th>
                        )}
                        <th className="px-5 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {sheet.entries.map((entry, idx) => {
                        const attrPlays = computeAttributedCount(plays, entry.masterPct);
                        const attrUses = computeAttributedCount(uses, entry.masterPct);
                        const estValue = (attrPlays / 1000) * numericRate;
                        return (
                          <tr key={entry.id}>
                            <td className="px-5 py-2.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`h-2 w-2 rounded-full shrink-0 ${
                                    SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length]
                                  }`}
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-white truncate">
                                    {entry.name}
                                  </p>
                                  <p className="text-[11px] font-mono text-slate-500 truncate">
                                    {entry.email}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">
                              {formatSplitRole(entry.role)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-100 tabular-nums whitespace-nowrap">
                              {entry.masterPct}%
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-cyan-300 tabular-nums whitespace-nowrap">
                              {entry.publishingPct}%
                            </td>
                            <td className="hidden md:table-cell px-4 py-2.5 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                              {attrPlays.toLocaleString()}
                            </td>
                            <td className="hidden md:table-cell px-4 py-2.5 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                              {attrUses.toLocaleString()}
                            </td>
                            {showEstimator && (
                              <td className="px-4 py-2.5 text-right font-mono text-emerald-300 tabular-nums whitespace-nowrap">
                                {formatCurrencyAmount(estValue, sheetCurrency)}
                              </td>
                            )}
                            <td className="px-5 py-2.5 text-right whitespace-nowrap">
                              <span
                                className={
                                  entry.status === 'confirmed'
                                    ? 'text-emerald-400'
                                    : entry.status === 'declined'
                                      ? 'text-rose-400'
                                      : 'text-amber-300'
                                }
                              >
                                {entry.status === 'confirmed'
                                  ? 'Confirmed'
                                  : entry.status === 'declined'
                                    ? 'Declined'
                                    : 'Invited'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {(sheet.notes || showEstimator) && (
                  <div className="border-t border-white/6 px-5 py-3 text-[11px] text-slate-500 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <span>{sheet.notes ? `Notes: ${sheet.notes}` : ''}</span>
                    {showEstimator && (
                      <span>
                        *Hypothetical estimate at {formatCurrencyAmount(numericRate, sheetCurrency)} / 1,000 plays.
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
