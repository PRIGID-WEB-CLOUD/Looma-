import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import type {
  MusicAlbum,
  MusicCollaboration,
  MusicCollaborationRole,
  MusicTrack,
} from '@/src/types/music';
import {
  COLLAB_INVITE_ROLE_OPTIONS,
  computeRemainingShareForProject,
  formatCollabRevenueSummary,
  formatInviteChipRoleLabel,
  normalizeCollaboratorEmail,
  normalizeInviteChipRole,
  parsePctInput,
  roundPct,
  validateCollabInviteFields,
  type CollabInviteFieldErrors,
} from '@/src/utils/musicSplitsLogic';

interface FullScreenCollaborationFormProps {
  existingCollab: MusicCollaboration | null;
  tracks: MusicTrack[];
  albums: MusicAlbum[];
  existingCollaborations?: ReadonlyArray<MusicCollaboration>;
  onClose: () => void;
  onSave: (input: {
    trackId?: string;
    trackTitle?: string;
    albumId?: string;
    albumTitle?: string;
    collaboratorName: string;
    collaboratorEmail: string;
    role: MusicCollaborationRole;
    masterSplitPct: number;
    publishingSplitPct: number;
    notes?: string;
  }) => Promise<void>;
}

interface SentSummary {
  name: string;
  email: string;
  role: MusicCollaborationRole;
  masterPct: number;
  publishingPct: number;
  projectLabel: string;
}

function resolveInitialLinkValue(collab: MusicCollaboration | null): string {
  if (collab?.trackId) return `track:${collab.trackId}`;
  if (collab?.albumId) return `album:${collab.albumId}`;
  return '';
}

export function FullScreenCollaborationForm({
  existingCollab,
  tracks,
  albums,
  existingCollaborations = [],
  onClose,
  onSave,
}: FullScreenCollaborationFormProps) {
  const initialName = existingCollab?.collaboratorName || '';
  const initialEmail = existingCollab?.collaboratorEmail || '';
  const initialRole: MusicCollaborationRole = existingCollab?.role
    ? normalizeInviteChipRole(existingCollab.role)
    : 'featured_artist';
  const initialLink = resolveInitialLinkValue(existingCollab);
  const initialMaster = String(existingCollab?.masterSplitPct ?? 20);
  const initialPub = String(existingCollab?.publishingSplitPct ?? 20);
  const initialNotes = existingCollab?.notes || '';

  const [collaboratorName, setCollaboratorName] = useState(initialName);
  const [collaboratorEmail, setCollaboratorEmail] = useState(initialEmail);
  const [role, setRole] = useState<MusicCollaborationRole>(initialRole);
  const [linkSelection, setLinkSelection] = useState(initialLink);
  const [masterRaw, setMasterRaw] = useState(initialMaster);
  const [publishingRaw, setPublishingRaw] = useState(initialPub);
  const [notes, setNotes] = useState(initialNotes);

  const [touched, setTouched] = useState<{
    name: boolean;
    email: boolean;
    master: boolean;
    publishing: boolean;
  }>({ name: false, email: false, master: false, publishing: false });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [sentSummary, setSentSummary] = useState<SentSummary | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const masterInputRef = useRef<HTMLInputElement | null>(null);
  const pubInputRef = useRef<HTMLInputElement | null>(null);

  const parsedLink = useMemo(() => {
    if (linkSelection.startsWith('track:')) {
      const id = linkSelection.slice('track:'.length);
      const track = tracks.find((t) => t.id === id);
      return {
        trackId: track?.id || id,
        trackTitle: track?.title,
        albumId: undefined,
        albumTitle: undefined,
        projectLabel: track ? `${track.title} — ${track.artist}` : 'Selected song',
      };
    }
    if (linkSelection.startsWith('album:')) {
      const id = linkSelection.slice('album:'.length);
      const album = albums.find((a) => a.id === id);
      return {
        trackId: undefined,
        trackTitle: undefined,
        albumId: album?.id || id,
        albumTitle: album?.title,
        projectLabel: album ? `${album.title} (${album.releaseYear})` : 'Selected release',
      };
    }
    return {
      trackId: undefined,
      trackTitle: undefined,
      albumId: undefined,
      albumTitle: undefined,
      projectLabel: 'General collaboration',
    };
  }, [linkSelection, tracks, albums]);

  const parsedMaster = useMemo(() => parsePctInput(masterRaw), [masterRaw]);
  const parsedPub = useMemo(() => parsePctInput(publishingRaw), [publishingRaw]);

  const allocation = useMemo(
    () =>
      computeRemainingShareForProject({
        inputMasterPct: Number.isFinite(Number(masterRaw)) ? Number(masterRaw) : 0,
        inputPublishingPct: Number.isFinite(Number(publishingRaw)) ? Number(publishingRaw) : 0,
        trackId: parsedLink.trackId,
        albumId: parsedLink.albumId,
        editingCollabId: existingCollab?.id,
        existingCollaborations,
      }),
    [masterRaw, publishingRaw, parsedLink.trackId, parsedLink.albumId, existingCollab?.id, existingCollaborations]
  );

  const validation = useMemo(
    () =>
      validateCollabInviteFields({
        name: collaboratorName,
        email: collaboratorEmail,
        masterRaw,
        publishingRaw,
        trackId: parsedLink.trackId,
        albumId: parsedLink.albumId,
        editingCollabId: existingCollab?.id,
        existingCollaborations,
      }),
    [
      collaboratorName,
      collaboratorEmail,
      masterRaw,
      publishingRaw,
      parsedLink.trackId,
      parsedLink.albumId,
      existingCollab?.id,
      existingCollaborations,
    ]
  );

  // Show share cap/range errors immediately as user types; show name/email errors once touched or on submit
  const visibleErrors: CollabInviteFieldErrors = {
    name: touched.name || submitAttempted ? validation.errors.name : undefined,
    email: touched.email || submitAttempted ? validation.errors.email : undefined,
    master:
      touched.master || submitAttempted || !parsedMaster.valid || allocation.masterOverCap
        ? validation.errors.master
        : undefined,
    publishing:
      touched.publishing || submitAttempted || !parsedPub.valid || allocation.publishingOverCap
        ? validation.errors.publishing
        : undefined,
  };

  const isOverHundredPct =
    allocation.masterOverCap ||
    allocation.publishingOverCap ||
    (masterRaw.trim() !== '' && Number(masterRaw) > 100) ||
    (publishingRaw.trim() !== '' && Number(publishingRaw) > 100);

  const isDirty = useMemo(() => {
    if (sentSummary) return false;
    return (
      collaboratorName !== initialName ||
      collaboratorEmail !== initialEmail ||
      role !== initialRole ||
      linkSelection !== initialLink ||
      masterRaw !== initialMaster ||
      publishingRaw !== initialPub ||
      notes !== initialNotes
    );
  }, [
    sentSummary,
    collaboratorName,
    initialName,
    collaboratorEmail,
    initialEmail,
    role,
    initialRole,
    linkSelection,
    initialLink,
    masterRaw,
    initialMaster,
    publishingRaw,
    initialPub,
    notes,
    initialNotes,
  ]);

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (confirmDiscardOpen) {
          setConfirmDiscardOpen(false);
        } else if (isDirty) {
          setConfirmDiscardOpen(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmDiscardOpen, isDirty, onClose, saving]);

  const summarySentence = useMemo(
    () =>
      formatCollabRevenueSummary({
        name: collaboratorName,
        role,
        masterPct: parsedMaster.valid ? parsedMaster.value : 0,
        publishingPct: parsedPub.valid ? parsedPub.value : 0,
        projectTitle: parsedLink.trackTitle || parsedLink.albumTitle,
      }),
    [collaboratorName, role, parsedMaster, parsedPub, parsedLink.trackTitle, parsedLink.albumTitle]
  );

  const handleResetForAnother = () => {
    setCollaboratorName('');
    setCollaboratorEmail('');
    setRole('featured_artist');
    setLinkSelection('');
    setMasterRaw('20');
    setPublishingRaw('20');
    setNotes('');
    setTouched({ name: false, email: false, master: false, publishing: false });
    setSubmitAttempted(false);
    setSubmitError(null);
    setSentSummary(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSubmitAttempted(true);
    setSubmitError(null);

    if (!validation.valid) {
      if (validation.errors.name) nameInputRef.current?.focus();
      else if (validation.errors.email) emailInputRef.current?.focus();
      else if (validation.errors.master) masterInputRef.current?.focus();
      else if (validation.errors.publishing) pubInputRef.current?.focus();
      return;
    }

    const masterPct = roundPct(validation.masterPct);
    const pubPct = roundPct(validation.publishingPct);

    setSaving(true);
    try {
      await onSave({
        trackId: parsedLink.trackId,
        trackTitle: parsedLink.trackTitle,
        albumId: parsedLink.albumId,
        albumTitle: parsedLink.albumTitle,
        collaboratorName: collaboratorName.trim(),
        collaboratorEmail: normalizeCollaboratorEmail(collaboratorEmail),
        role,
        masterSplitPct: masterPct,
        publishingSplitPct: pubPct,
        notes: notes.trim() || undefined,
      });

      setSentSummary({
        name: collaboratorName.trim(),
        email: normalizeCollaboratorEmail(collaboratorEmail),
        role,
        masterPct,
        publishingPct: pubPct,
        projectLabel: parsedLink.projectLabel,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to send collaboration invite.'
      );
    } finally {
      setSaving(false);
    }
  };

  const screenTitle = existingCollab ? 'Edit collaboration' : 'Invite collaborator';
  const primaryButtonLabel = existingCollab
    ? saving
      ? 'Saving changes...'
      : 'Save changes'
    : saving
      ? 'Sending invite...'
      : 'Send invite';

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      role="dialog"
      aria-modal="true"
      aria-label={screenTitle}
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#090C11] text-slate-100"
    >
      {/* Single Minimal Header: X + Title only */}
      <header className="shrink-0 border-b border-white/10 bg-[#0D111A]/95 backdrop-blur-md looma-safe-top">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label={`Close ${screenTitle}`}
            className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-white/25 hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
          <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
            {screenTitle}
          </h2>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {sentSummary ? (
          <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 pb-32 sm:pb-24">
            <div
              role="status"
              className="border-t border-b border-white/10 py-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="font-display text-base font-bold text-white">
                    {existingCollab ? 'Collaboration updated' : 'Invitation sent'}
                  </h3>
                  <p className="text-sm text-slate-300 break-words">
                    {existingCollab
                      ? `Updated terms for ${sentSummary.name} (${sentSummary.email}).`
                      : `Sent to ${sentSummary.name} (${sentSummary.email}) as ${formatInviteChipRoleLabel(sentSummary.role)}.`}
                  </p>
                  <p className="text-xs text-slate-400 tabular-nums">
                    {sentSummary.projectLabel} · Master {sentSummary.masterPct}% · Publishing{' '}
                    {sentSummary.publishingPct}%
                  </p>
                </div>
              </div>

              {!existingCollab && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleResetForAnother}
                    className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs font-semibold text-slate-200 hover:border-white/30 hover:text-white cursor-pointer transition-colors"
                  >
                    Invite another collaborator
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-2xl px-4 pt-2 pb-32 sm:px-6 sm:pt-4 sm:pb-24 divide-y divide-white/10">
            {submitError && (
              <div className="py-4">
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-200 break-words"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              </div>
            )}

            {/* Section 1: Collaborator */}
            <section className="py-5 sm:py-6 space-y-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Collaborator
              </h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 min-w-0">
                  <label htmlFor="collab-name" className="block text-xs font-medium text-slate-300">
                    Name *
                  </label>
                  <input
                    ref={nameInputRef}
                    id="collab-name"
                    type="text"
                    required
                    maxLength={80}
                    autoCapitalize="words"
                    autoComplete="name"
                    value={collaboratorName}
                    onChange={(e) => setCollaboratorName(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                    placeholder="e.g. Kwesi Boateng"
                    aria-invalid={Boolean(visibleErrors.name)}
                    aria-describedby={visibleErrors.name ? 'collab-name-error' : undefined}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                      visibleErrors.name
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {visibleErrors.name && (
                    <p id="collab-name-error" role="alert" className="text-xs text-rose-400">
                      {visibleErrors.name}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 min-w-0">
                  <label htmlFor="collab-email" className="block text-xs font-medium text-slate-300">
                    Email *
                  </label>
                  <input
                    ref={emailInputRef}
                    id="collab-email"
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    autoComplete="email"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    maxLength={200}
                    value={collaboratorEmail}
                    onChange={(e) => setCollaboratorEmail(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                    placeholder="kwesi@studio.com"
                    aria-invalid={Boolean(visibleErrors.email)}
                    aria-describedby={visibleErrors.email ? 'collab-email-error' : undefined}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none ${
                      visibleErrors.email
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {visibleErrors.email && (
                    <p id="collab-email-error" role="alert" className="text-xs text-rose-400">
                      {visibleErrors.email}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Section 2: Role & Link */}
            <section className="py-5 sm:py-6 space-y-5">
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Contribution role
                </h3>
                <div
                  role="radiogroup"
                  aria-label="Contribution role"
                  className="flex flex-wrap gap-2"
                >
                  {COLLAB_INVITE_ROLE_OPTIONS.map((opt) => {
                    const selected = normalizeInviteChipRole(role) === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setRole(opt.value)}
                        className={`min-h-[38px] rounded-lg border px-3.5 text-xs font-semibold cursor-pointer transition-colors ${
                          selected
                            ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                            : 'border-white/12 bg-[#0D111A] text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="collab-link-to" className="block text-xs font-medium text-slate-300">
                  Link to (optional)
                </label>
                <select
                  id="collab-link-to"
                  value={linkSelection}
                  onChange={(e) => setLinkSelection(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#0D111A] px-3.5 text-sm text-white focus:border-cyan-400/70 focus:outline-none"
                >
                  <option value="">General collaboration</option>
                  {tracks.length > 0 && (
                    <optgroup label="Songs">
                      {tracks.map((t) => (
                        <option key={t.id} value={`track:${t.id}`}>
                          {t.title} — {t.artist}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {albums.length > 0 && (
                    <optgroup label="Releases">
                      {albums.map((a) => (
                        <option key={a.id} value={`album:${a.id}`}>
                          {a.title} ({a.releaseYear})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            </section>

            {/* Section 3: Revenue Share */}
            <section className="py-5 sm:py-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Revenue share
                </h3>
                <span className="text-xs text-slate-400 tabular-nums">
                  {allocation.otherMasterPct > 0 || allocation.otherPublishingPct > 0
                    ? `Other active invites on project: M ${allocation.otherMasterPct}% · P ${allocation.otherPublishingPct}%`
                    : '0% to 100%'}
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="collab-master-pct" className="text-xs font-medium text-slate-300">
                      Master share (%)
                    </label>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        allocation.remainingMasterPct < 0
                          ? 'text-rose-400'
                          : allocation.remainingMasterPct === 0
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {allocation.remainingMasterPct >= 0
                        ? `${allocation.remainingMasterPct}% remaining`
                        : `${Math.abs(allocation.remainingMasterPct)}% over 100%`}
                    </span>
                  </div>
                  <input
                    ref={masterInputRef}
                    id="collab-master-pct"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    value={masterRaw}
                    onChange={(e) => setMasterRaw(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, master: true }))}
                    aria-invalid={Boolean(visibleErrors.master)}
                    aria-describedby={visibleErrors.master ? 'collab-master-error' : undefined}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white font-mono focus:outline-none ${
                      visibleErrors.master
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {visibleErrors.master && (
                    <p id="collab-master-error" role="alert" className="text-xs text-rose-400">
                      {visibleErrors.master}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="collab-pub-pct" className="text-xs font-medium text-slate-300">
                      Publishing share (%)
                    </label>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        allocation.remainingPublishingPct < 0
                          ? 'text-rose-400'
                          : allocation.remainingPublishingPct === 0
                            ? 'text-amber-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {allocation.remainingPublishingPct >= 0
                        ? `${allocation.remainingPublishingPct}% remaining`
                        : `${Math.abs(allocation.remainingPublishingPct)}% over 100%`}
                    </span>
                  </div>
                  <input
                    ref={pubInputRef}
                    id="collab-pub-pct"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step="any"
                    value={publishingRaw}
                    onChange={(e) => setPublishingRaw(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, publishing: true }))}
                    aria-invalid={Boolean(visibleErrors.publishing)}
                    aria-describedby={visibleErrors.publishing ? 'collab-pub-error' : undefined}
                    className={`w-full min-h-[44px] rounded-lg border bg-[#0D111A] px-3.5 text-sm text-white font-mono focus:outline-none ${
                      visibleErrors.publishing
                        ? 'border-rose-500/70 focus:border-rose-400'
                        : 'border-white/12 focus:border-cyan-400/70'
                    }`}
                  />
                  {visibleErrors.publishing && (
                    <p id="collab-pub-error" role="alert" className="text-xs text-rose-400">
                      {visibleErrors.publishing}
                    </p>
                  )}
                </div>
              </div>

              {/* Plain-English Live Summary + Non-Contract Note */}
              <div className="border-l-2 border-cyan-400/70 pl-3.5 py-0.5 space-y-1">
                <p className="text-sm font-medium text-slate-100">{summarySentence}</p>
                <p className="text-xs text-slate-400">This invite is not a signed contract.</p>
              </div>
            </section>

            {/* Section 4: Notes */}
            <section className="py-5 sm:py-6 space-y-2">
              <label
                htmlFor="collab-notes"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Session notes (optional)
              </label>
              <textarea
                id="collab-notes"
                rows={3}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Vocal stems, beat license terms, credits, or agreement notes."
                className="w-full rounded-lg border border-white/12 bg-[#0D111A] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/70 focus:outline-none"
              />
            </section>
          </div>
        )}
      </div>

      {/* Bottom Bar: Full-width single primary CTA with safe-area padding */}
      <footer className="shrink-0 border-t border-white/10 bg-[#0D111A]/95 backdrop-blur-md px-4 pt-3 sm:px-6 looma-safe-footer-bar">
        <div className="mx-auto w-full max-w-2xl">
          {sentSummary ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] inline-flex items-center justify-center rounded-lg bg-cyan-500 px-5 text-sm font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
            >
              Done
            </button>
          ) : (
            <button
              type="submit"
              disabled={saving || isOverHundredPct}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{primaryButtonLabel}</span>
            </button>
          )}
        </div>
      </footer>

      {/* Unsaved Changes Confirmation Dialog */}
      {confirmDiscardOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-4 looma-safe-bottom"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="discard-collab-title"
          aria-describedby="discard-collab-desc"
          onClick={() => setConfirmDiscardOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#10151F] p-5 shadow-2xl space-y-4"
          >
            <div className="space-y-1">
              <h3 id="discard-collab-title" className="font-display text-base font-bold text-white">
                Discard unsaved changes?
              </h3>
              <p id="discard-collab-desc" className="text-xs text-slate-400">
                Your collaborator details and proposed splits haven’t been sent yet.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="min-h-[42px] rounded-lg border border-white/12 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white cursor-pointer transition-colors"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="min-h-[42px] rounded-lg bg-rose-500 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer transition-colors"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
