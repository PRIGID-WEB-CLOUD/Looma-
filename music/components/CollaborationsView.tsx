import { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Handshake,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  MusicCollaboration,
  MusicCollaborationRole,
  MusicCollaborationStatus,
} from '@/src/types/music';
import { MUSIC_COLLABORATION_ROLES } from '@/src/types/music';
import { formatSplitRole } from '@/src/utils/musicSplitsLogic';

interface CollaborationsViewProps {
  myCollaborations: MusicCollaboration[];
  incomingCollaborations: MusicCollaboration[];
  onInviteClick: () => void;
  onEditCollaboration: (collab: MusicCollaboration) => void;
  onDeleteCollaboration: (collabId: string) => Promise<void>;
  onRespondInvitation: (collabId: string, decision: 'accepted' | 'declined') => Promise<void>;
}

const STATUS_STYLE: Record<MusicCollaborationStatus, { label: string; className: string }> = {
  invited: { label: 'Pending', className: 'text-amber-300' },
  accepted: { label: 'Accepted', className: 'text-emerald-400' },
  declined: { label: 'Declined', className: 'text-rose-400' },
};

export function CollaborationsView({
  myCollaborations,
  incomingCollaborations,
  onInviteClick,
  onEditCollaboration,
  onDeleteCollaboration,
  onRespondInvitation,
}: CollaborationsViewProps) {
  const [tab, setTab] = useState<'sent' | 'incoming'>('sent');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<MusicCollaborationRole | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<MusicCollaborationStatus | 'All'>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const active =
      myCollaborations.filter((c) => c.status === 'accepted').length +
      incomingCollaborations.filter((c) => c.status === 'accepted').length;
    const pendingSent = myCollaborations.filter((c) => c.status === 'invited').length;
    const pendingIncoming = incomingCollaborations.filter((c) => c.status === 'invited').length;
    return {
      active,
      pendingSent,
      pendingIncoming,
      totalRecords: myCollaborations.length + incomingCollaborations.length,
    };
  }, [myCollaborations, incomingCollaborations]);

  const filteredList = useMemo(() => {
    const source = tab === 'sent' ? myCollaborations : incomingCollaborations;
    const q = searchQuery.trim().toLowerCase();
    return source.filter((item) => {
      if (roleFilter !== 'All' && item.role !== roleFilter) return false;
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.collaboratorName.toLowerCase().includes(q) ||
        item.collaboratorEmail.toLowerCase().includes(q) ||
        item.ownerName.toLowerCase().includes(q) ||
        (item.trackTitle || '').toLowerCase().includes(q) ||
        (item.albumTitle || '').toLowerCase().includes(q)
      );
    });
  }, [tab, myCollaborations, incomingCollaborations, searchQuery, roleFilter, statusFilter]);

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteCollaboration(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleRespond = async (id: string, decision: 'accepted' | 'declined') => {
    setBusyId(id);
    try {
      await onRespondInvitation(id, decision);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Active collaborations</p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-400 tabular-nums">
            {stats.active}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Pending invites sent</p>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-300 tabular-nums">
            {stats.pendingSent}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Invitations received</p>
          <p className="mt-2 font-mono text-2xl font-bold text-cyan-300 tabular-nums">
            {stats.pendingIncoming}
          </p>
        </div>
        <div className="rounded-xl border border-white/8 bg-[#10151F] p-5">
          <p className="text-xs text-slate-400">Total records</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {stats.totalRecords}
          </p>
        </div>
      </section>

      {/* Tabs + Controls */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 sm:inline-flex rounded-lg border border-white/10 bg-[#0D111A] p-1 w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setTab('sent')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-semibold cursor-pointer transition-colors truncate ${
              tab === 'sent' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Collaborations ({myCollaborations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('incoming')}
            className={`min-h-[34px] rounded-md px-3 text-xs font-semibold cursor-pointer transition-colors truncate ${
              tab === 'incoming' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Invitations ({incomingCollaborations.length}
            {stats.pendingIncoming > 0 ? ` · ${stats.pendingIncoming}` : ''})
          </button>
        </div>

        <button
          type="button"
          onClick={onInviteClick}
          className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Invite collaborator
        </button>
      </section>

      {/* Filter Bar */}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by collaborator, email, track, or release..."
            className="w-full min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as MusicCollaborationRole | 'All')}
          aria-label="Filter by role"
          className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
        >
          <option value="All">All roles</option>
          {MUSIC_COLLABORATION_ROLES.map((r) => (
            <option key={r} value={r}>
              {formatSplitRole(r)}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as MusicCollaborationStatus | 'All')}
          aria-label="Filter by status"
          className="min-h-[40px] rounded-lg border border-white/10 bg-[#10151F] px-3 text-xs text-slate-200 focus:border-cyan-400/60 focus:outline-none"
        >
          <option value="All">All statuses</option>
          <option value="invited">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="declined">Declined</option>
        </select>
      </div>

      {/* Table / Empty State */}
      {filteredList.length === 0 ? (
        <div className="rounded-2xl border border-white/8 bg-[#10151F] px-6 py-16 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 text-slate-400">
            <Handshake className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="font-display text-base font-bold text-white">
              {tab === 'sent' ? 'No collaborations yet' : 'No invitations received'}
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              {tab === 'sent'
                ? 'Invite featured artists, producers, songwriters, beatmakers, engineers, or publishers to credit their contribution and align revenue splits.'
                : 'When another creator invites your signed-in email to collaborate on a song or release, it appears here for you to accept or decline.'}
            </p>
          </div>
          {tab === 'sent' && (
            <button
              type="button"
              onClick={onInviteClick}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite collaborator
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-white/8 bg-[#10151F] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/8 text-xs font-medium text-slate-400">
                  <th className="px-4 py-3 sm:px-5">
                    {tab === 'sent' ? 'Collaborator' : 'Invited by'}
                  </th>
                  <th className="hidden md:table-cell px-4 py-3">Project</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="hidden sm:table-cell px-4 py-3 text-right">Master</th>
                  <th className="hidden sm:table-cell px-4 py-3 text-right">Publishing</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 sm:px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {filteredList.map((item) => {
                  const statusMeta = STATUS_STYLE[item.status] || STATUS_STYLE.invited;
                  const projectLabel = item.trackTitle
                    ? item.trackTitle
                    : item.albumTitle
                      ? item.albumTitle
                      : 'General studio';
                  return (
                    <tr key={item.id} className="hover:bg-white/[0.025] transition-colors">
                      <td className="px-4 py-3.5 sm:px-5 min-w-0 max-w-[200px] sm:max-w-none">
                        <p className="font-semibold text-white truncate">
                          {tab === 'sent' ? item.collaboratorName : item.ownerName}
                        </p>
                        <p className="text-xs text-slate-400 truncate font-mono">
                          {tab === 'sent' ? item.collaboratorEmail : item.trackTitle || 'Studio collaborator'}
                        </p>
                        <p className="sm:hidden mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                          M {item.masterSplitPct}% · P {item.publishingSplitPct}%
                        </p>
                        {item.notes && (
                          <p className="mt-0.5 text-[11px] text-slate-500 truncate max-w-xs">
                            {item.notes}
                          </p>
                        )}
                      </td>
                      <td className="hidden md:table-cell px-4 py-3.5 text-xs text-slate-300">
                        <span className="truncate block max-w-[180px]">{projectLabel}</span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-200 whitespace-nowrap">
                        {formatSplitRole(item.role)}
                      </td>
                      <td className="hidden sm:table-cell px-4 py-3.5 text-right font-mono text-xs text-slate-200 tabular-nums whitespace-nowrap">
                        {item.masterSplitPct}%
                      </td>
                      <td className="hidden sm:table-cell px-4 py-3.5 text-right font-mono text-xs text-cyan-300 tabular-nums whitespace-nowrap">
                        {item.publishingSplitPct}%
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium whitespace-nowrap">
                        <span className={statusMeta.className}>{statusMeta.label}</span>
                      </td>
                      <td className="px-4 py-3.5 sm:px-5 text-right whitespace-nowrap">
                        {tab === 'sent' ? (
                          confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleDelete(item.id)}
                                disabled={busyId === item.id}
                                className="min-h-[30px] rounded-md bg-rose-500 px-2.5 text-[11px] font-semibold text-white hover:bg-rose-400 cursor-pointer"
                              >
                                Remove
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[30px] rounded-md border border-white/10 px-2 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditCollaboration(item)}
                                aria-label={`Edit ${item.collaboratorName}`}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer transition-colors"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete ${item.collaboratorName}`}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {item.status !== 'accepted' && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void handleRespond(item.id, 'accepted')}
                                className="min-h-[30px] inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                                Accept
                              </button>
                            )}
                            {item.status !== 'declined' && (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => void handleRespond(item.id, 'declined')}
                                className="min-h-[30px] inline-flex items-center gap-1 rounded-md border border-white/12 px-2.5 text-[11px] font-medium text-slate-300 hover:border-rose-400/40 hover:text-rose-300 disabled:opacity-50 cursor-pointer"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                                Decline
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
