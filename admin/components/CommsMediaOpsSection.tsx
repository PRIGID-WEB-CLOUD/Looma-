import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Flag,
  HardDrive,
  Headphones,
  Lock,
  MessageSquareText,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldOff,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { formatRelativeTime } from '../../src/utils/socialLogic';
import {
  formatStorageBytes,
  type AdminRoleLevel,
  type R2MediaObjectItem,
} from '../adminLogic';
import { isCommsAuthorizedRole } from '../../src/utils/commsPrivacyLogic';

interface CommsReportListItem {
  id: string;
  targetType: string;
  targetId: string;
  chatId: string;
  reportedMessageIds: string[];
  targetAuthorUid: string;
  reporterUid: string;
  reporterName: string;
  category: string;
  severity: string;
  reason: string;
  status: string;
  resolutionAction: string;
  reviewedBy: string;
  reviewedAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
  hasMessageScope: boolean;
}

interface CommsExcerptMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAtMs: number;
  isReported?: boolean;
  removedByModeration: boolean;
  messageKind: string;
}

interface SupportThreadSummary {
  id: string;
  title: string;
  isGroup: boolean;
  memberIds: string[];
  lastMessagePreview: string;
  updatedAtMs: number;
  createdAtMs: number;
}

interface SupportMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  isSupportAgent: boolean;
  text: string;
  messageKind: string;
  removedByModeration: boolean;
  createdAtMs: number;
}

interface CommsMediaOpsSectionProps {
  effectiveRole: AdminRoleLevel | null;
  getAuthToken: () => Promise<string | null>;
  r2Objects: R2MediaObjectItem[];
  r2TotalBytes: number;
  r2Loading: boolean;
  r2Error: string | null;
  onLoadR2Objects: (prefix?: string) => Promise<void>;
  onDeleteR2Object: (key: string) => Promise<{ ok: boolean; error?: string }>;
}

function renderMessageKindBadge(kind: string) {
  if (kind === 'voice_call' || kind === 'missed_voice_call') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
        <Phone className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    );
  }
  if (kind === 'video_call' || kind === 'missed_video_call') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
        <Video className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    );
  }
  return null;
}

export function CommsMediaOpsSection({
  effectiveRole,
  getAuthToken,
  r2Objects,
  r2TotalBytes,
  r2Loading,
  r2Error,
  onLoadR2Objects,
  onDeleteR2Object,
}: CommsMediaOpsSectionProps) {
  const canAccessComms = isCommsAuthorizedRole(effectiveRole);
  const [subTab, setSubTab] = useState<'reports' | 'support' | 'storage'>('reports');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Reported chats queue state (served strictly by backend API)
  const [reports, setReports] = useState<CommsReportListItem[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportsError, setReportsError] = useState<string | null>(null);
  const [reportSearch, setReportSearch] = useState('');

  // Report review modal state
  const [selectedReport, setSelectedReport] = useState<CommsReportListItem | null>(null);
  const [viewReason, setViewReason] = useState('');
  const [excerptLoading, setExcerptLoading] = useState(false);
  const [excerptLoaded, setExcerptLoaded] = useState(false);
  const [excerptMessages, setExcerptMessages] = useState<CommsExcerptMessage[]>([]);
  const [legacyThreadOnly, setLegacyThreadOnly] = useState(false);
  const [participantCount, setParticipantCount] = useState<number | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Support threads state (Looma Administration participant only)
  const [supportConfigured, setSupportConfigured] = useState<boolean>(true);
  const [supportThreads, setSupportThreads] = useState<SupportThreadSummary[]>([]);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportError, setSupportError] = useState<string | null>(null);
  const [selectedSupportThread, setSelectedSupportThread] = useState<SupportThreadSummary | null>(null);
  const [supportViewReason, setSupportViewReason] = useState('');
  const [supportMessages, setSupportMessages] = useState<SupportMessageItem[]>([]);
  const [supportMessagesLoaded, setSupportMessagesLoaded] = useState(false);
  const [supportReplyDraft, setSupportReplyDraft] = useState('');
  const [supportReplyReason, setSupportReplyReason] = useState('');
  const [supportBusy, setSupportBusy] = useState(false);

  // Public R2 media browser state
  const [storagePrefix, setStoragePrefix] = useState('');
  const [storageSearch, setStorageSearch] = useState('');
  const [deletingR2Key, setDeletingR2Key] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    if (!canAccessComms) return;
    setReportsLoading(true);
    setReportsError(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setReportsError('Authentication session expired. Please sign in again.');
        return;
      }
      const res = await fetch('/api/admin/comms/reports', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        reports?: CommsReportListItem[];
        error?: string;
      };
      if (!res.ok) {
        setReportsError(data.error || `Access denied (HTTP ${res.status}).`);
        setReports([]);
        return;
      }
      setReports(Array.isArray(data.reports) ? data.reports : []);
    } catch {
      setReportsError('Unable to reach reported conversations endpoint.');
    } finally {
      setReportsLoading(false);
    }
  }, [canAccessComms, getAuthToken]);

  const loadSupportThreads = useCallback(async () => {
    if (!canAccessComms) return;
    setSupportLoading(true);
    setSupportError(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setSupportError('Authentication session expired. Please sign in again.');
        return;
      }
      const res = await fetch('/api/admin/comms/support-threads', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        configured?: boolean;
        threads?: SupportThreadSummary[];
        error?: string;
      };
      if (!res.ok) {
        setSupportError(data.error || `Access denied (HTTP ${res.status}).`);
        setSupportThreads([]);
        return;
      }
      setSupportConfigured(Boolean(data.configured));
      setSupportThreads(Array.isArray(data.threads) ? data.threads : []);
    } catch {
      setSupportError('Unable to reach support threads endpoint.');
    } finally {
      setSupportLoading(false);
    }
  }, [canAccessComms, getAuthToken]);

  useEffect(() => {
    if (!canAccessComms) return;
    if (subTab === 'reports') {
      void loadReports();
    } else if (subTab === 'support') {
      void loadSupportThreads();
    } else if (subTab === 'storage' && r2Objects.length === 0 && !r2Loading) {
      void onLoadR2Objects('');
    }
  }, [canAccessComms, loadReports, loadSupportThreads, onLoadR2Objects, r2Loading, r2Objects.length, subTab]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter(
      (r) =>
        r.id.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q)
    );
  }, [reportSearch, reports]);

  const filteredR2Objects = useMemo(() => {
    const q = storageSearch.trim().toLowerCase();
    if (!q) return r2Objects;
    return r2Objects.filter(
      (item) =>
        item.key.toLowerCase().includes(q) ||
        item.ownerUid.toLowerCase().includes(q) ||
        item.folder.toLowerCase().includes(q)
    );
  }, [r2Objects, storageSearch]);

  const openReportModal = (rep: CommsReportListItem) => {
    setSelectedReport(rep);
    setViewReason('');
    setExcerptMessages([]);
    setExcerptLoaded(false);
    setLegacyThreadOnly(false);
    setParticipantCount(null);
    setActionReason('');
    setFeedback(null);
  };

  const handleLoadReportExcerpt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    const cleanReason = viewReason.trim();
    if (cleanReason.length < 3) {
      setFeedback({ type: 'err', text: 'Enter a short reason (at least 3 characters) to record in the audit log.' });
      return;
    }
    setExcerptLoading(true);
    setFeedback(null);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/admin/comms/reports/${encodeURIComponent(selectedReport.id)}?reason=${encodeURIComponent(cleanReason)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = (await res.json().catch(() => ({}))) as {
        excerpt?: CommsExcerptMessage[];
        legacyThreadOnly?: boolean;
        participantCount?: number;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || `Unable to load excerpt (HTTP ${res.status}).` });
        return;
      }
      setExcerptMessages(Array.isArray(data.excerpt) ? data.excerpt : []);
      setLegacyThreadOnly(Boolean(data.legacyThreadOnly));
      setParticipantCount(typeof data.participantCount === 'number' ? data.participantCount : null);
      setExcerptLoaded(true);
      setActionReason(cleanReason);
    } catch {
      setFeedback({ type: 'err', text: 'Network error while loading report excerpt.' });
    } finally {
      setExcerptLoading(false);
    }
  };

  const handleReportAction = async (
    action: 'dismiss' | 'remove-message' | 'warn' | 'suspend',
    opts?: { targetMessageId?: string; targetUid?: string }
  ) => {
    if (!selectedReport) return;
    const cleanReason = actionReason.trim();
    if (cleanReason.length < 3) {
      setFeedback({ type: 'err', text: 'Provide a moderation reason (at least 3 characters) before taking action.' });
      return;
    }
    setActionBusy(true);
    setFeedback(null);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/admin/comms/reports/${encodeURIComponent(selectedReport.id)}/action`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action,
            reason: cleanReason,
            ...(opts?.targetMessageId ? { targetMessageId: opts.targetMessageId } : {}),
            ...(opts?.targetUid ? { targetUid: opts.targetUid } : {}),
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        resolutionAction?: string;
        status?: string;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || `Action failed (HTTP ${res.status}).` });
        return;
      }
      setFeedback({
        type: 'ok',
        text: data.resolutionAction || 'Moderation action recorded and logged.',
      });
      if (action === 'remove-message' && opts?.targetMessageId) {
        setExcerptMessages((prev) =>
          prev.map((m) =>
            m.id === opts.targetMessageId
              ? { ...m, text: '[Message removed by moderation]', removedByModeration: true, messageKind: 'removed' }
              : m
          )
        );
      }
      await loadReports();
      setSelectedReport((prev) =>
        prev
          ? {
              ...prev,
              status: data.status || prev.status,
              resolutionAction: data.resolutionAction || prev.resolutionAction,
            }
          : null
      );
    } catch {
      setFeedback({ type: 'err', text: 'Network error while applying moderation action.' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenSupportThread = (thread: SupportThreadSummary) => {
    setSelectedSupportThread(thread);
    setSupportViewReason('');
    setSupportMessages([]);
    setSupportMessagesLoaded(false);
    setSupportReplyDraft('');
    setSupportReplyReason('');
    setFeedback(null);
  };

  const handleLoadSupportMessages = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupportThread) return;
    const cleanReason = supportViewReason.trim();
    if (cleanReason.length < 3) {
      setFeedback({ type: 'err', text: 'Enter a viewing reason (at least 3 characters) to record in the audit log.' });
      return;
    }
    setSupportBusy(true);
    setFeedback(null);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/admin/comms/support-threads/${encodeURIComponent(selectedSupportThread.id)}/messages?reason=${encodeURIComponent(cleanReason)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = (await res.json().catch(() => ({}))) as {
        messages?: SupportMessageItem[];
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || `Unable to load support thread (HTTP ${res.status}).` });
        return;
      }
      setSupportMessages(Array.isArray(data.messages) ? data.messages : []);
      setSupportMessagesLoaded(true);
      setSupportReplyReason(cleanReason);
    } catch {
      setFeedback({ type: 'err', text: 'Network error while loading support thread.' });
    } finally {
      setSupportBusy(false);
    }
  };

  const handleSendSupportReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupportThread) return;
    const text = supportReplyDraft.trim();
    const reason = supportReplyReason.trim();
    if (!text) return;
    if (reason.length < 3) {
      setFeedback({ type: 'err', text: 'Enter a brief reply reason (at least 3 characters) for the audit log.' });
      return;
    }
    setSupportBusy(true);
    setFeedback(null);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(
        `/api/admin/comms/support-threads/${encodeURIComponent(selectedSupportThread.id)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ text, reason }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        message?: SupportMessageItem;
        error?: string;
      };
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || `Reply failed (HTTP ${res.status}).` });
        return;
      }
      if (data.message) {
        setSupportMessages((prev) => [...prev, data.message!]);
      }
      setSupportReplyDraft('');
      setFeedback({ type: 'ok', text: 'Support reply sent as Looma Administration and logged.' });
      await loadSupportThreads();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while sending support reply.' });
    } finally {
      setSupportBusy(false);
    }
  };

  const handleDeleteR2 = async (key: string) => {
    setDeletingR2Key(key);
    setFeedback(null);
    const res = await onDeleteR2Object(key);
    setDeletingR2Key(null);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Could not delete object.' });
      return;
    }
    setFeedback({ type: 'ok', text: `Deleted public media object ${key}.` });
  };

  if (!canAccessComms) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-6 flex items-start gap-3"
      >
        <Lock className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Restricted to Moderator and Support roles
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            To protect user privacy, only accounts explicitly assigned the{' '}
            <span className="font-mono font-semibold">moderator</span> or{' '}
            <span className="font-mono font-semibold">support</span> role can access reported chats
            or official support threads. Private direct and group chats are never browsable.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Privacy-protected moderation: private user chats cannot be browsed. Review only reported
          message excerpts or Looma Administration support threads. Every view and action is audit logged.
        </p>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 self-start shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`min-h-[34px] px-3 rounded-md text-sm font-medium cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'reports'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reported Chats ({reports.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('support')}
            className={`min-h-[34px] px-3 rounded-md text-sm font-medium cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'support'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Support Threads ({supportThreads.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('storage')}
            className={`min-h-[34px] px-3 rounded-md text-sm font-medium cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'storage'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Public Media ({r2Objects.length})</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'err'
              ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              : 'border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search reported conversations"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Search report ID, category, or reporter"
                className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadReports()}
              disabled={reportsLoading}
              className="min-h-[40px] px-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${reportsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>

          {reportsError && (
            <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {reportsError}
            </div>
          )}

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800">
            {reportsLoading ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Loading reported conversations...
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No reported chats or messages in queue. Unreported private conversations are hidden.
              </div>
            ) : (
              filteredReports.map((rep) => (
                <article
                  key={rep.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase">
                      <span
                        className={
                          rep.severity === 'critical' || rep.severity === 'high'
                            ? 'text-red-600 dark:text-red-400 font-bold'
                            : 'text-amber-700 dark:text-amber-400 font-semibold'
                        }
                      >
                        [{rep.severity}]
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {rep.targetType} · {rep.category}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">·</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {rep.status}
                      </span>
                      <span className="text-slate-400 tabular-nums">
                        {formatRelativeTime(rep.createdAtMs)}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {rep.reason}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Reported by {rep.reporterName} ·{' '}
                      {rep.hasMessageScope
                        ? `${rep.reportedMessageIds.length || 1} reported message(s)`
                        : 'Thread-level report (metadata only)'}
                    </p>
                    {rep.resolutionAction && (
                      <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                        Resolution: {rep.resolutionAction}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openReportModal(rep)}
                    className="min-h-[38px] px-4 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-blue-600 dark:hover:bg-blue-500 dark:hover:text-white text-sm font-semibold shrink-0 cursor-pointer transition-colors"
                  >
                    Review Report
                  </button>
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'support' && (
        <div className="space-y-4">
          {!supportConfigured ? (
            <div className="rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-5 text-sm text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-semibold">Support account not configured yet</p>
              <p>
                Set <span className="font-mono font-semibold">LOOMA_SUPPORT_UID</span> in the backend
                Worker environment to the official Looma Administration account UID so only threads
                where Looma Administration is a participant appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Showing only conversations where Looma Administration is a participant.
                </p>
                <button
                  type="button"
                  onClick={() => void loadSupportThreads()}
                  disabled={supportLoading}
                  className="min-h-[38px] px-3.5 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${supportLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>Refresh</span>
                </button>
              </div>

              {supportError && (
                <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                  {supportError}
                </div>
              )}

              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800">
                {supportLoading ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Loading support threads...
                  </div>
                ) : supportThreads.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No active Looma Administration support threads found.
                  </div>
                ) : (
                  supportThreads.map((thread) => (
                    <article
                      key={thread.id}
                      className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <MessageSquareText className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {thread.title}
                          </p>
                          <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                            {formatRelativeTime(thread.updatedAtMs)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300 truncate">
                          {thread.lastMessagePreview || 'No messages yet'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleOpenSupportThread(thread)}
                        className="min-h-[38px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shrink-0 cursor-pointer"
                      >
                        Open &amp; Reply
                      </button>
                    </article>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {subTab === 'storage' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <select
                aria-label="Filter public storage folder"
                value={storagePrefix}
                onChange={(e) => {
                  setStoragePrefix(e.target.value);
                  void onLoadR2Objects(e.target.value);
                }}
                className="min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 text-sm"
              >
                <option value="">All Public Media</option>
                <option value="posts">Posts</option>
                <option value="stories">Stories</option>
                <option value="avatars">Avatars</option>
              </select>
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search public R2 media"
                  value={storageSearch}
                  onChange={(e) => setStorageSearch(e.target.value)}
                  placeholder="Search key or owner UID"
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-white dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{r2Objects.length} public objects</span>
              <span>·</span>
              <span>{formatStorageBytes(r2TotalBytes)}</span>
              <button
                type="button"
                onClick={() => void onLoadR2Objects(storagePrefix)}
                disabled={r2Loading}
                className="min-h-[38px] px-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${r2Loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Private chat attachments and voice messages are excluded by the backend API.
          </p>

          {r2Error && (
            <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
              {r2Error}
            </div>
          )}

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] divide-y divide-slate-100 dark:divide-slate-800">
            {r2Loading ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Loading public media objects...
              </div>
            ) : filteredR2Objects.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No public media objects match the current filter.
              </div>
            ) : (
              filteredR2Objects.map((item) => (
                <div
                  key={item.key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-mono text-slate-900 dark:text-white truncate">
                      {item.key}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {item.folder} · {formatStorageBytes(item.size)} · owner {item.ownerUid}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deletingR2Key === item.key}
                    onClick={() => void handleDeleteR2(item.key)}
                    className="min-h-[34px] px-3 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{deletingR2Key === item.key ? 'Deleting...' : 'Delete'}</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Report Excerpt Review Modal */}
      {selectedReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Review reported conversation"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Report {selectedReport.id}
                </h2>
                <p className="text-xs font-mono uppercase text-slate-500 dark:text-slate-400">
                  {selectedReport.category} · {selectedReport.severity} · {selectedReport.status}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close report review"
                onClick={() => setSelectedReport(null)}
                className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200/80 dark:border-slate-800/80 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Report reason from {selectedReport.reporterName}
              </p>
              <p className="text-sm text-slate-900 dark:text-white">{selectedReport.reason}</p>
            </div>

            {!excerptLoaded ? (
              <form onSubmit={handleLoadReportExcerpt} className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Reason for viewing (recorded in audit log)
                  </span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={300}
                    value={viewReason}
                    onChange={(e) => setViewReason(e.target.value)}
                    placeholder="e.g. Investigating harassment report from participant"
                    className="w-full min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
                <button
                  type="submit"
                  disabled={excerptLoading}
                  className="min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {excerptLoading ? 'Loading excerpt...' : 'Log Access & View Reported Excerpt'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                {legacyThreadOnly ? (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950 p-4 text-sm text-slate-600 dark:text-slate-300">
                    This thread-level report has no specific reported message IDs attached. Full
                    private conversation history cannot be browsed.
                    {participantCount !== null ? ` (${participantCount} participants verified.)` : ''}
                  </div>
                ) : excerptMessages.length === 0 ? (
                  <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950 p-4 text-sm text-slate-600 dark:text-slate-300">
                    No matching reported messages were found.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Reported message(s) with minimal surrounding context (±2 messages)
                    </p>
                    {excerptMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-3.5 space-y-1.5 ${
                          msg.isReported
                            ? 'border-red-300 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30'
                            : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {msg.senderName}
                            {msg.isReported ? ' · REPORTED' : ' · context'}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {formatRelativeTime(msg.createdAtMs)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                          {renderMessageKindBadge(msg.messageKind)}
                          <span>{msg.text}</span>
                        </p>
                        {msg.isReported && !msg.removedByModeration && (
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={() =>
                                void handleReportAction('remove-message', { targetMessageId: msg.id })
                              }
                              className="min-h-[32px] px-3 rounded-lg border border-red-300 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/60 cursor-pointer disabled:opacity-60"
                            >
                              Remove Reported Message
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-3 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
                  <label className="block space-y-1.5">
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Action reason (required &amp; audit logged)
                    </span>
                    <input
                      type="text"
                      maxLength={300}
                      value={actionReason}
                      onChange={(e) => setActionReason(e.target.value)}
                      placeholder="Explain why this action is being taken"
                      className="w-full min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleReportAction('dismiss')}
                      className="min-h-[38px] px-3.5 rounded-lg border border-slate-200/80 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-60"
                    >
                      Dismiss Report
                    </button>
                    {selectedReport.targetAuthorUid && (
                      <>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            void handleReportAction('warn', {
                              targetUid: selectedReport.targetAuthorUid,
                            })
                          }
                          className="min-h-[38px] px-3.5 rounded-lg border border-amber-300 dark:border-amber-800 text-sm font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Warn User</span>
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() =>
                            void handleReportAction('suspend', {
                              targetUid: selectedReport.targetAuthorUid,
                            })
                          }
                          className="min-h-[38px] px-3.5 rounded-lg border border-red-300 dark:border-red-900 text-sm font-semibold text-red-700 dark:text-red-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Suspend User</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Support Thread Modal */}
      {selectedSupportThread && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Looma Administration support thread"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {selectedSupportThread.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Official Looma Administration support thread
                </p>
              </div>
              <button
                type="button"
                aria-label="Close support thread"
                onClick={() => setSelectedSupportThread(null)}
                className="min-w-[36px] min-h-[36px] rounded-lg border border-slate-200/80 dark:border-slate-800/80 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {!supportMessagesLoaded ? (
              <form onSubmit={handleLoadSupportMessages} className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Reason for viewing support thread (audit logged)
                  </span>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={300}
                    value={supportViewReason}
                    onChange={(e) => setSupportViewReason(e.target.value)}
                    placeholder="e.g. Responding to member account inquiry"
                    className="w-full min-h-[40px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </label>
                <button
                  type="submit"
                  disabled={supportBusy}
                  className="min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {supportBusy ? 'Opening...' : 'Log Access & View Thread'}
                </button>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {supportMessages.length === 0 ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">No messages yet.</p>
                  ) : (
                    supportMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl border p-3 space-y-1 ${
                          msg.isSupportAgent
                            ? 'border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 ml-6'
                            : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950 mr-6'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {msg.senderName}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {formatRelativeTime(msg.createdAtMs)}
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                          {renderMessageKindBadge(msg.messageKind)}
                          <span>{msg.text}</span>
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendSupportReply} className="space-y-3 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Reply reason (audit logged)
                    </span>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={300}
                      value={supportReplyReason}
                      onChange={(e) => setSupportReplyReason(e.target.value)}
                      className="w-full min-h-[38px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </label>
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={2}
                      required
                      maxLength={1000}
                      value={supportReplyDraft}
                      onChange={(e) => setSupportReplyDraft(e.target.value)}
                      placeholder="Reply as Looma Administration..."
                      className="flex-1 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="submit"
                      disabled={supportBusy}
                      className="min-h-[44px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span>Send</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
