import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Mail,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  MusicManager,
  MusicManagerRole,
  MusicManagerStatus,
} from '@/src/types/music';
import {
  MANAGER_ROLE_OPTIONS,
  formatManagerRoleLabel,
  validateManagerInviteFields,
} from '@/src/utils/musicStudioAnalytics';
import { FullScreenModal, type FullScreenModalSuccessState } from './FullScreenModal';

interface ManagersViewProps {
  ownerEmail?: string;
  myManagers: MusicManager[];
  incomingInvites: MusicManager[];
  onInviteManager: (input: {
    managerName: string;
    managerEmail: string;
    role: MusicManagerRole;
    notes?: string;
  }) => Promise<MusicManager>;
  onUpdateManager: (
    managerId: string,
    updates: {
      managerName: string;
      managerEmail: string;
      role: MusicManagerRole;
      status: MusicManagerStatus;
      notes?: string;
    }
  ) => Promise<void>;
  onDeleteManager: (managerId: string) => Promise<void>;
  onRespondManagerInvite: (managerId: string, decision: 'active' | 'revoked') => Promise<void>;
}

const STATUS_BADGE: Record<MusicManagerStatus, { label: string; className: string }> = {
  invited: {
    label: 'Invite pending',
    className: 'bg-amber-500/12 text-amber-300 border-amber-400/25',
  },
  active: {
    label: 'Active member',
    className: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/25',
  },
  revoked: {
    label: 'Revoked',
    className: 'bg-rose-500/12 text-rose-300 border-rose-400/25',
  },
};

export function ManagersView({
  ownerEmail,
  myManagers,
  incomingInvites,
  onInviteManager,
  onUpdateManager,
  onDeleteManager,
  onRespondManagerInvite,
}: ManagersViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingManager, setEditingManager] = useState<MusicManager | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const existingEmails = useMemo(
    () => myManagers.map((m) => m.managerEmail),
    [myManagers]
  );

  const activeCount = useMemo(
    () => myManagers.filter((m) => m.status === 'active').length,
    [myManagers]
  );

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <div className="rounded-xl border border-white/8 bg-[#10151F] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-cyan-300" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-white">
              Authorized team members
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            Grant role-based Studio access to label A&amp;Rs, catalog managers, finance leads, or read-only analysts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingManager(null);
            setModalOpen(true);
          }}
          className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          Add team member
        </button>
      </div>

      {/* Role Reference Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {MANAGER_ROLE_OPTIONS.map((roleOpt) => (
          <div
            key={roleOpt.value}
            className="rounded-xl border border-white/8 bg-[#10151F] p-4 space-y-1"
          >
            <p className="text-xs font-semibold text-white">{roleOpt.label}</p>
            <p className="text-[11px] text-slate-400 leading-relaxed">{roleOpt.description}</p>
          </div>
        ))}
      </div>

      {/* Incoming Studio Access Invites (if user was invited by another label/artist) */}
      {incomingInvites.length > 0 && (
        <section className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.04] overflow-hidden">
          <div className="border-b border-white/8 px-5 py-3.5">
            <h3 className="font-display text-sm font-bold text-white">
              Studio team invitations sent to you ({incomingInvites.length})
            </h3>
          </div>
          <div className="divide-y divide-white/8">
            {incomingInvites.map((invite) => {
              const badge = STATUS_BADGE[invite.status];
              return (
                <div
                  key={invite.id}
                  className="px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-white">{invite.ownerName}</p>
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      Role: {formatManagerRoleLabel(invite.role)} · {invite.managerEmail}
                    </p>
                  </div>

                  {invite.status === 'invited' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === invite.id}
                        onClick={async () => {
                          setBusyId(invite.id);
                          try {
                            await onRespondManagerInvite(invite.id, 'active');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Accept role
                      </button>
                      <button
                        type="button"
                        disabled={busyId === invite.id}
                        onClick={async () => {
                          setBusyId(invite.id);
                          try {
                            await onRespondManagerInvite(invite.id, 'revoked');
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-white/12 px-3 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Your Team Roster */}
      <section className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
        <div className="border-b border-white/8 px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">Studio team</h3>
            <p className="text-xs text-slate-400">
              {activeCount} active · {myManagers.length} total authorized members
            </p>
          </div>
          <Shield className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
        </div>

        {myManagers.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-white">Only you have access right now</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Add authorized team members if a manager, label coordinator, or accountant helps run your catalog and royalty statements.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingManager(null);
                setModalOpen(true);
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-4 text-xs font-semibold text-white hover:border-white/25 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite team member
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {myManagers.map((member) => {
              const badge = STATUS_BADGE[member.status];
              return (
                <div
                  key={member.id}
                  className="px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/8 text-xs font-bold text-cyan-300">
                      {member.managerName.trim().charAt(0).toUpperCase() || 'M'}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-white truncate">
                          {member.managerName}
                        </p>
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 flex items-center gap-1.5 truncate">
                        <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{member.managerEmail}</span>
                      </p>
                      <p className="text-xs text-cyan-300 font-medium">
                        {formatManagerRoleLabel(member.role)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingManager(member);
                        setModalOpen(true);
                      }}
                      aria-label={`Edit ${member.managerName}`}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs font-medium text-slate-200 hover:border-white/25 hover:text-white cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit role
                    </button>

                    {confirmDeleteId === member.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === member.id}
                          onClick={async () => {
                            setBusyId(member.id);
                            try {
                              await onDeleteManager(member.id);
                              setConfirmDeleteId(null);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="min-h-[32px] rounded-md bg-rose-500 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-400 cursor-pointer"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[32px] rounded-md border border-white/10 px-2 text-[11px] text-slate-300 cursor-pointer"
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(member.id)}
                        aria-label={`Remove ${member.managerName}`}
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

      {modalOpen && (
        <FullScreenManagerModal
          existing={editingManager}
          ownerEmail={ownerEmail}
          existingEmails={existingEmails}
          onClose={() => {
            setModalOpen(false);
            setEditingManager(null);
          }}
          onSave={async (input) => {
            if (editingManager) {
              await onUpdateManager(editingManager.id, input);
            } else {
              await onInviteManager({
                managerName: input.managerName,
                managerEmail: input.managerEmail,
                role: input.role,
                notes: input.notes,
              });
            }
          }}
        />
      )}
    </div>
  );
}

function FullScreenManagerModal({
  existing,
  ownerEmail,
  existingEmails,
  onClose,
  onSave,
}: {
  existing: MusicManager | null;
  ownerEmail?: string;
  existingEmails: string[];
  onClose: () => void;
  onSave: (input: {
    managerName: string;
    managerEmail: string;
    role: MusicManagerRole;
    status: MusicManagerStatus;
    notes?: string;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(existing?.managerName || '');
  const [email, setEmail] = useState(existing?.managerEmail || '');
  const [role, setRole] = useState<MusicManagerRole>(existing?.role || 'catalog_manager');
  const [status, setStatus] = useState<MusicManagerStatus>(existing?.status || 'invited');
  const [notes, setNotes] = useState(existing?.notes || '');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successState, setSuccessState] = useState<FullScreenModalSuccessState | null>(null);

  const validation = useMemo(
    () =>
      validateManagerInviteFields({
        name,
        email,
        ownerEmail,
        existingEmails,
        editingManagerId: existing?.id,
      }),
    [name, email, ownerEmail, existingEmails, existing?.id]
  );

  const isDirty = existing
    ? name !== existing.managerName ||
      email !== existing.managerEmail ||
      role !== existing.role ||
      status !== existing.status ||
      notes !== (existing.notes || '')
    : Boolean(name.trim() || email.trim() || notes.trim());

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setError(null);
    if (!validation.valid) return;

    setSaving(true);
    try {
      await onSave({
        managerName: name.trim(),
        managerEmail: email.trim().toLowerCase(),
        role,
        status: existing ? status : 'invited',
        notes: notes.trim() || undefined,
      });
      setSuccessState({
        title: existing ? 'Team member updated' : 'Team invitation sent',
        message: `${name.trim()} (${email.trim().toLowerCase()}) has been assigned as ${formatManagerRoleLabel(
          role
        )}.`,
        meta: existing
          ? `Status: ${STATUS_BADGE[status].label}`
          : 'They can accept the invitation from Managers in Looma Music Studio.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save team member.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FullScreenModal
      title={existing ? 'Edit team member' : 'Invite team member'}
      submitLabel={existing ? 'Save changes' : 'Send team invite'}
      savingLabel={existing ? 'Saving changes...' : 'Sending invite...'}
      saving={saving}
      isDirty={isDirty}
      error={error}
      successState={successState}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {/* Flat Section 1: Member Identity */}
      <section className="py-5 space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Member details
        </p>

        <div className="space-y-1.5">
          <label htmlFor="mgr-name" className="block text-xs font-medium text-slate-200">
            Full name <span className="text-rose-400">*</span>
          </label>
          <input
            id="mgr-name"
            type="text"
            autoCapitalize="words"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ama Boateng"
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
          {submitted && validation.errors.name && (
            <p className="text-xs text-rose-400">{validation.errors.name}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="mgr-email" className="block text-xs font-medium text-slate-200">
            Email address <span className="text-rose-400">*</span>
          </label>
          <input
            id="mgr-email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="manager@label.com"
            className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
          {submitted && validation.errors.email && (
            <p className="text-xs text-rose-400">{validation.errors.email}</p>
          )}
        </div>
      </section>

      {/* Flat Section 2: Role Chips */}
      <section className="py-5 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Access role
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {MANAGER_ROLE_OPTIONS.map((opt) => {
            const active = role === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRole(opt.value)}
                className={`rounded-xl border p-3.5 text-left cursor-pointer transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/12'
                    : 'border-white/10 bg-white/[0.02] hover:border-white/25'
                }`}
              >
                <p className={`text-xs font-semibold ${active ? 'text-cyan-200' : 'text-white'}`}>
                  {opt.label}
                </p>
                <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">{opt.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Flat Section 3: Status (Edit only) & Notes */}
      <section className="py-5 space-y-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Access status &amp; notes
        </p>

        {existing && (
          <div className="space-y-1.5">
            <label htmlFor="mgr-status" className="block text-xs font-medium text-slate-200">
              Membership status
            </label>
            <select
              id="mgr-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as MusicManagerStatus)}
              className="w-full min-h-[44px] rounded-lg border border-white/12 bg-[#10151F] px-3.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            >
              <option value="invited">Invite pending</option>
              <option value="active">Active member</option>
              <option value="revoked">Revoked</option>
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="mgr-notes" className="block text-xs font-medium text-slate-200">
            Internal note (optional)
          </label>
          <textarea
            id="mgr-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional scope note (e.g. Q2 release distribution)..."
            className="w-full rounded-lg border border-white/12 bg-[#10151F] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>
      </section>
    </FullScreenModal>
  );
}
