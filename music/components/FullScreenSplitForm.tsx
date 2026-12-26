import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, Scale, Trash2 } from 'lucide-react';
import type {
  MusicCollaborationRole,
  MusicSplitEntry,
  MusicSplitSheet,
  MusicSplitSheetStatus,
  MusicTrack,
  StudioCurrency,
} from '@/src/types/music';
import {
  MUSIC_COLLABORATION_ROLES,
  STUDIO_CURRENCIES,
} from '@/src/types/music';
import {
  SPLIT_BAR_COLORS,
  autoBalanceOwnerSplit,
  buildDefaultOwnerEntry,
  formatSplitRole,
  isExactHundred,
  isValidEmail,
  roundPct,
  sumMasterPct,
  sumPublishingPct,
  validateSplitEntries,
} from '@/src/utils/musicSplitsLogic';
import { FullScreenModal, type FullScreenModalSuccessState } from './FullScreenModal';

interface FullScreenSplitFormProps {
  existingSheet: MusicSplitSheet | null;
  tracks: MusicTrack[];
  initialTrack?: MusicTrack | null;
  ownerName: string;
  ownerEmail: string;
  defaultCurrency: StudioCurrency;
  defaultOwnerRole: MusicCollaborationRole;
  onClose: () => void;
  onSave: (input: {
    trackId: string;
    trackTitle: string;
    artist: string;
    currency: StudioCurrency;
    status: MusicSplitSheetStatus;
    entries: MusicSplitEntry[];
    notes?: string;
    isExisting: boolean;
  }) => Promise<void>;
}

export function FullScreenSplitForm({
  existingSheet,
  tracks,
  initialTrack,
  ownerName,
  ownerEmail,
  defaultCurrency,
  defaultOwnerRole,
  onClose,
  onSave,
}: FullScreenSplitFormProps) {
  const initialSelectedTrackId =
    existingSheet?.trackId || initialTrack?.id || tracks[0]?.id || '';
  const initialCurrency: StudioCurrency = existingSheet?.currency || defaultCurrency;
  const initialStatus: MusicSplitSheetStatus = existingSheet?.status || 'draft';
  const initialNotes = existingSheet?.notes || '';
  const initialEntriesJson = useMemo(() => {
    const base = existingSheet?.entries?.length
      ? existingSheet.entries.map((e) => ({ ...e }))
      : [
          buildDefaultOwnerEntry({
            name: ownerName,
            email: ownerEmail,
            role: defaultOwnerRole,
          }),
        ];
    return JSON.stringify(base);
  }, [existingSheet, ownerName, ownerEmail, defaultOwnerRole]);

  const [selectedTrackId, setSelectedTrackId] = useState(initialSelectedTrackId);
  const [currency, setCurrency] = useState<StudioCurrency>(initialCurrency);
  const [status, setStatus] = useState<MusicSplitSheetStatus>(initialStatus);
  const [notes, setNotes] = useState(initialNotes);
  const [entries, setEntries] = useState<MusicSplitEntry[]>(
    () => JSON.parse(initialEntriesJson) as MusicSplitEntry[]
  );
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedSummary, setSavedSummary] = useState<{
    trackTitle: string;
    count: number;
    status: MusicSplitSheetStatus;
  } | null>(null);

  const masterTotal = sumMasterPct(entries);
  const publishingTotal = sumPublishingPct(entries);
  const masterDelta = Math.round((100 - masterTotal) * 100) / 100;
  const publishingDelta = Math.round((100 - publishingTotal) * 100) / 100;

  const isOverCap = masterTotal > 100.001 || publishingTotal > 100.001;

  const validation = useMemo(() => {
    const requireExact = status === 'pending_confirmations' || status === 'locked';
    return validateSplitEntries(entries, { requireExactHundred: requireExact });
  }, [entries, status]);

  const isDirty = useMemo(() => {
    if (savedSummary) return false;
    return (
      selectedTrackId !== initialSelectedTrackId ||
      currency !== initialCurrency ||
      status !== initialStatus ||
      notes !== initialNotes ||
      JSON.stringify(entries) !== initialEntriesJson
    );
  }, [
    savedSummary,
    selectedTrackId,
    initialSelectedTrackId,
    currency,
    initialCurrency,
    status,
    initialStatus,
    notes,
    initialNotes,
    entries,
    initialEntriesJson,
  ]);

  const updateEntry = <K extends keyof MusicSplitEntry>(
    id: string,
    key: K,
    value: MusicSplitEntry[K]
  ) => {
    setEntries((prev) =>
      prev.map((entry) => (entry.id === id ? { ...entry, [key]: value } : entry))
    );
  };

  const addCollaborator = () => {
    if (entries.length >= 20) return;
    setEntries((prev) => [
      ...prev,
      {
        id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        email: '',
        role: 'featured_artist',
        masterPct: 0,
        publishingPct: 0,
        status: 'invited',
        isOwner: false,
      },
    ]);
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleAutoBalance = () => {
    setEntries((prev) => autoBalanceOwnerSplit(prev));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSubmitAttempted(true);
    setSubmitError(null);

    const track = tracks.find((t) => t.id === selectedTrackId);
    if (!track && !existingSheet) {
      setSubmitError('Select a song for this split sheet.');
      return;
    }

    if (!validation.valid) {
      setSubmitError(validation.error || 'Please fix split percentages.');
      return;
    }

    setSaving(true);
    try {
      const targetTitle = existingSheet?.trackTitle || track!.title;
      await onSave({
        trackId: existingSheet?.trackId || track!.id,
        trackTitle: targetTitle,
        artist: existingSheet?.artist || track!.artist,
        currency,
        status,
        entries: entries.map((entry) => ({
          ...entry,
          name: entry.name.trim(),
          email: entry.email.trim().toLowerCase(),
          masterPct: roundPct(entry.masterPct),
          publishingPct: roundPct(entry.publishingPct),
        })),
        notes: notes.trim() || undefined,
        isExisting: Boolean(existingSheet),
      });
      setSavedSummary({
        trackTitle: targetTitle,
        count: entries.length,
        status,
      });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save split sheet.');
    } finally {
      setSaving(false);
    }
  };

  const successState: FullScreenModalSuccessState | null = savedSummary
    ? {
        title: existingSheet ? 'Split sheet updated' : 'Split sheet saved',
        message: `${savedSummary.trackTitle} · ${savedSummary.count} rights ${savedSummary.count === 1 ? 'holder' : 'holders'}`,
        meta: `Status: ${savedSummary.status.replace('_', ' ')} · Master 100% · Publishing 100%`,
      }
    : null;

  return (
    <FullScreenModal
      title={
        existingSheet
          ? `Edit split sheet — ${existingSheet.trackTitle}`
          : 'New revenue split sheet'
      }
      submitLabel={status === 'locked' ? 'Save & lock splits' : 'Save split sheet'}
      savingLabel={status === 'locked' ? 'Locking split sheet...' : 'Saving split sheet...'}
      saving={saving}
      submitDisabled={isOverCap}
      isDirty={isDirty}
      discardMessage="Your split percentages and collaborator changes haven’t been saved yet."
      error={submitError}
      successState={successState}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {/* Song & Sheet Settings */}
      <section className="py-5 sm:py-6 space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Sheet settings
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="split-track" className="block text-xs font-medium text-slate-300">
              Song *
            </label>
            {existingSheet ? (
              <div className="min-h-[44px] flex items-center rounded-lg border border-white/10 bg-[#0D111A] px-3.5 text-sm text-white truncate">
                {existingSheet.trackTitle}
              </div>
            ) : (
              <select
                id="split-track"
                value={selectedTrackId}
                onChange={(e) => setSelectedTrackId(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
              >
                {tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} — {t.artist}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="split-currency" className="block text-xs font-medium text-slate-300">
              Currency
            </label>
            <select
              id="split-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as StudioCurrency)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
            >
              {STUDIO_CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="split-status" className="block text-xs font-medium text-slate-300">
              Split sheet status
            </label>
            <select
              id="split-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as MusicSplitSheetStatus)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
            >
              <option value="draft">Draft</option>
              <option value="pending_confirmations">Pending confirmations (100%)</option>
              <option value="locked">Locked / Final (100%)</option>
            </select>
          </div>
        </div>

        {status === 'locked' && (
          <div className="flex items-start gap-2.5 border-l-2 border-amber-400/80 pl-3.5 py-1 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
            <span>
              Once locked, this split sheet becomes immutable and cannot be edited or deleted later.
            </span>
          </div>
        )}
      </section>

      {/* Live Proportional Preview */}
      <section className="py-5 sm:py-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Live split allocation
          </h3>
          <button
            type="button"
            onClick={handleAutoBalance}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 text-xs font-medium text-cyan-300 hover:border-cyan-400/40 hover:text-cyan-200 cursor-pointer transition-colors"
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-balance owner share
          </button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Master total</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isExactHundred(masterTotal)
                    ? 'text-emerald-400'
                    : masterTotal > 100
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }`}
              >
                {masterTotal}% (
                {masterDelta === 0
                  ? 'Balanced'
                  : masterDelta > 0
                    ? `${masterDelta}% remaining`
                    : `${Math.abs(masterDelta)}% over`}
                )
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/8">
              {entries.map((entry, idx) => (
                <div
                  key={`mb-${entry.id}`}
                  className={`${SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length]} h-full transition-all`}
                  style={{ width: `${Math.max(0, Math.min(100, entry.masterPct))}%` }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Publishing total</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isExactHundred(publishingTotal)
                    ? 'text-emerald-400'
                    : publishingTotal > 100
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }`}
              >
                {publishingTotal}% (
                {publishingDelta === 0
                  ? 'Balanced'
                  : publishingDelta > 0
                    ? `${publishingDelta}% remaining`
                    : `${Math.abs(publishingDelta)}% over`}
                )
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/8">
              {entries.map((entry, idx) => (
                <div
                  key={`pb-${entry.id}`}
                  className={`${SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length]} h-full transition-all`}
                  style={{ width: `${Math.max(0, Math.min(100, entry.publishingPct))}%` }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Rights Holders Editor */}
      <section className="py-5 sm:py-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Rights holders ({entries.length}/20)
          </h3>
          <button
            type="button"
            onClick={addCollaborator}
            disabled={entries.length >= 20}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 px-3.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 cursor-pointer transition-colors"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add rights holder
          </button>
        </div>

        <div className="divide-y divide-white/10 border-t border-white/10">
          {entries.map((entry, idx) => {
            const nameMissing = submitAttempted && !entry.name.trim();
            const emailInvalid =
              submitAttempted && (!entry.email.trim() || !isValidEmail(entry.email));
            return (
              <div key={entry.id} className="py-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length]
                      }`}
                    />
                    <span>{entry.isOwner ? 'Primary owner' : `Collaborator ${idx + 1}`}</span>
                  </div>
                  {!entry.isOwner && entries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeEntry(entry.id)}
                      aria-label={`Remove ${entry.name || 'collaborator'}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs text-slate-400">Name *</label>
                    <input
                      type="text"
                      autoCapitalize="words"
                      autoComplete="name"
                      maxLength={80}
                      value={entry.name}
                      onChange={(e) => updateEntry(entry.id, 'name', e.target.value)}
                      placeholder="Full or artist name"
                      aria-invalid={nameMissing}
                      className={`w-full min-h-[42px] rounded-lg border bg-[#0D111A] px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                        nameMissing
                          ? 'border-rose-500/70 focus:border-rose-400'
                          : 'border-white/12 focus:border-cyan-400/70'
                      }`}
                    />
                    {nameMissing && (
                      <p role="alert" className="text-xs text-rose-400">
                        Enter collaborator name.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-slate-400">Email *</label>
                    <input
                      type="email"
                      inputMode="email"
                      autoCapitalize="none"
                      autoComplete="email"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={200}
                      value={entry.email}
                      onChange={(e) => updateEntry(entry.id, 'email', e.target.value)}
                      placeholder="name@studio.com"
                      aria-invalid={emailInvalid}
                      className={`w-full min-h-[42px] rounded-lg border bg-[#0D111A] px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                        emailInvalid
                          ? 'border-rose-500/70 focus:border-rose-400'
                          : 'border-white/12 focus:border-cyan-400/70'
                      }`}
                    />
                    {emailInvalid && (
                      <p role="alert" className="text-xs text-rose-400">
                        Enter a valid email address.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-slate-400">Role</label>
                    <select
                      value={entry.role}
                      onChange={(e) =>
                        updateEntry(entry.id, 'role', e.target.value as MusicCollaborationRole)
                      }
                      className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                    >
                      {MUSIC_COLLABORATION_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {formatSplitRole(r)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-slate-400">Status</label>
                    <select
                      value={entry.isOwner ? 'confirmed' : entry.status}
                      disabled={Boolean(entry.isOwner)}
                      onChange={(e) =>
                        updateEntry(
                          entry.id,
                          'status',
                          e.target.value as MusicSplitEntry['status']
                        )
                      }
                      className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm text-white disabled:opacity-60 focus:border-cyan-400/70 focus:outline-none"
                    >
                      <option value="confirmed">Confirmed</option>
                      <option value="invited">Invited</option>
                      <option value="declined">Declined</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-slate-400">Master %</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      step="any"
                      value={entry.masterPct}
                      onChange={(e) =>
                        updateEntry(entry.id, 'masterPct', Number(e.target.value) || 0)
                      }
                      className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm font-mono text-white focus:border-cyan-400/70 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-slate-400">Publishing %</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      max={100}
                      step="any"
                      value={entry.publishingPct}
                      onChange={(e) =>
                        updateEntry(entry.id, 'publishingPct', Number(e.target.value) || 0)
                      }
                      className="w-full min-h-[42px] rounded-lg border border-white/12 bg-[#0D111A] px-3 text-sm font-mono text-white focus:border-cyan-400/70 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Notes */}
      <section className="py-5 sm:py-6 space-y-2">
        <label
          htmlFor="split-notes"
          className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
        >
          Agreement notes (optional)
        </label>
        <textarea
          id="split-notes"
          rows={3}
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="PRO affiliation, sample clearance notes, recoupment terms, or split agreement date."
          className="w-full rounded-lg border border-white/12 bg-[#0D111A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
        />
      </section>
    </FullScreenModal>
  );
}
