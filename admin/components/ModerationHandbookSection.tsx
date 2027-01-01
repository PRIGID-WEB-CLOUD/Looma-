import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Scale,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  CRITICAL_ESCALATION_PROTOCOLS,
  ENFORCEMENT_LADDER,
  STATEMENT_OF_REASONS_TEMPLATES,
} from '../../src/legal/moderationHandbook';
import type {
  PrivacyRequestRecord,
  PrivacyRequestStatus,
} from '../../src/utils/legalLogic';
import { formatRelativeTime } from '../../src/utils/socialLogic';
import { filterPrivacyRequests } from '../adminLogic';

interface ModerationHandbookSectionProps {
  mode: 'dsar' | 'handbook';
  privacyRequests?: PrivacyRequestRecord[];
  onReviewPrivacyRequest?: (
    requestId: string,
    status: Exclude<PrivacyRequestStatus, 'submitted'>,
    reviewerNote: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const REQUEST_TYPE_LABELS: Record<PrivacyRequestRecord['requestType'], string> = {
  access: 'Access / Copy of Data',
  export: 'Data Portability Export',
  correction: 'Correction / Rectification',
  deletion: 'Erasure / Deletion',
  object_marketing: 'Objection to Ads / Processing',
  restrict_processing: 'Restriction of Processing',
};

export function ModerationHandbookSection({
  mode,
  privacyRequests = [],
  onReviewPrivacyRequest,
}: ModerationHandbookSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | PrivacyRequestStatus>('all');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleRequests = useMemo(
    () => filterPrivacyRequests(privacyRequests, statusFilter),
    [privacyRequests, statusFilter]
  );

  const handleDecision = async (
    req: PrivacyRequestRecord,
    status: Exclude<PrivacyRequestStatus, 'submitted'>
  ) => {
    if (!onReviewPrivacyRequest) return;
    setFeedback(null);
    setBusyId(req.id);
    try {
      const note = notesById[req.id] ?? req.reviewerNote ?? '';
      const res = await onReviewPrivacyRequest(req.id, status, note);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'Could not update privacy request.' });
      } else {
        setFeedback({
          type: 'ok',
          text: `Request ${req.id.slice(0, 12)} marked as ${status.replace('_', ' ')}.`,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyTemplate = (id: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => {
        setCopiedId(id);
        window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
      });
    }
  };

  if (mode === 'dsar') {
    const openCount = privacyRequests.filter(
      (r) => r.status === 'submitted' || r.status === 'in_review'
    ).length;

    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Data Subject Access &amp; Privacy Requests (DSAR Queue)
                </h2>
              </div>
              <p className="text-base text-slate-500 dark:text-slate-400">
                Track Ghana Act 843, GDPR/UK GDPR, CCPA/CPRA, and international member privacy requests. Target statutory response window: 30 days.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base text-slate-600 dark:text-slate-300 tabular-nums">
                {openCount} open · {privacyRequests.length} total
              </span>
              <select
                aria-label="Filter privacy requests by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | PrivacyRequestStatus)}
                className="min-h-[36px] px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 text-base font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="submitted">Submitted</option>
                <option value="in_review">In Review</option>
                <option value="completed">Completed</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-2.5 text-base font-medium ${
                feedback.type === 'err'
                  ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {visibleRequests.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200/80 dark:border-slate-800/80 p-8 text-center text-base text-slate-500 dark:text-slate-400">
              No privacy requests match the selected status.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800/80 rounded-xl overflow-hidden">
              {visibleRequests.map((req) => {
                const noteValue = notesById[req.id] ?? req.reviewerNote ?? '';
                const isBusy = busyId === req.id;
                return (
                  <article key={req.id} className="p-4 space-y-3 bg-white dark:bg-[#111827]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-base">
                        <span
                          className={`font-mono uppercase font-bold ${
                            req.status === 'submitted'
                              ? 'text-red-600 dark:text-red-400'
                              : req.status === 'in_review'
                                ? 'text-amber-700 dark:text-amber-400'
                                : req.status === 'completed'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          [{req.status.replace('_', ' ')}]
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {REQUEST_TYPE_LABELS[req.requestType] || req.requestType}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {req.jurisdiction || 'General'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatRelativeTime(req.createdAtMs)}
                        </span>
                      </div>
                      <span className="font-mono text-base text-slate-500 dark:text-slate-400">
                        UID: {req.uid} {req.email ? `(${req.email})` : ''}
                      </span>
                    </div>

                    <p className="text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                      {req.details}
                    </p>

                    <div className="flex flex-col md:flex-row md:items-center gap-2.5 pt-1">
                      <input
                        type="text"
                        value={noteValue}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        maxLength={500}
                        placeholder="Reviewer response note (visible to member; required if rejecting)"
                        className="flex-1 min-h-[36px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 text-base focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {req.status === 'submitted' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecision(req, 'in_review')}
                            className="min-h-[36px] px-3 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-base font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/40 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Start Review</span>
                          </button>
                        )}
                        {req.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecision(req, 'completed')}
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-base font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Mark Completed</span>
                          </button>
                        )}
                        {req.status !== 'rejected' && req.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDecision(req, 'rejected')}
                            className="min-h-[36px] px-3 rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-base font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 8-Level Enforcement Ladder */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              8-Level Platform Enforcement Ladder
            </h2>
          </div>
          <span className="font-mono text-base text-slate-500 dark:text-slate-400">
            Internal Moderation Standard
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {ENFORCEMENT_LADDER.map((step) => (
            <div
              key={step.level}
              className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"
            >
              <div className="lg:col-span-3 flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-base font-bold flex items-center justify-center shrink-0 tabular-nums">
                  L{step.level}
                </span>
                <div>
                  <p className="text-base font-semibold text-slate-900 dark:text-white">
                    {step.action}
                  </p>
                  <p className="text-base font-mono text-slate-500 dark:text-slate-400">
                    Notice: {step.userNoticeRequired ? 'Required' : 'Withheld if unsafe'} · Appeal:{' '}
                    {step.appealEligible ? 'Eligible' : 'N/A'}
                  </p>
                </div>
              </div>
              <div className="lg:col-span-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                {step.description}
              </div>
              <ul className="lg:col-span-5 list-disc pl-4 space-y-1 text-base text-slate-600 dark:text-slate-300">
                {step.typicalTriggers.map((trigger) => (
                  <li key={trigger}>{trigger}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Critical Safety Escalation Runbook */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-red-600 dark:text-red-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Critical Safety Incident Escalation Runbook
            </h2>
          </div>
          <span className="font-mono text-base text-red-600 dark:text-red-400 font-semibold">
            Zero-Tolerance SLA
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5">
          {CRITICAL_ESCALATION_PROTOCOLS.map((proto) => (
            <article
              key={proto.id}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <span
                    className={`font-mono text-base uppercase font-bold ${
                      proto.severity === 'critical'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    [{proto.severity}] · SLA: {proto.slaTarget}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {proto.incidentType}
                  </h3>
                </div>
                <ShieldAlert
                  className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              </div>

              <div className="space-y-1">
                <p className="text-base font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Immediate Actions
                </p>
                <ol className="list-decimal pl-4 space-y-1 text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                  {proto.immediateActions.map((act) => (
                    <li key={act}>{act}</li>
                  ))}
                </ol>
              </div>

              <div className="space-y-1 pt-1 border-t border-slate-200/80 dark:border-slate-800/80 text-base">
                <p className="text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">Preservation: </span>
                  {proto.preservationRule}
                </p>
                <p className="text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    External Reporting:{' '}
                  </span>
                  {proto.externalReporting}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Statement of Reasons Templates */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Statement of Reasons Notice Templates (EU DSA Art. 17 Aligned)
            </h2>
          </div>
          <span className="font-mono text-base text-slate-500 dark:text-slate-400">
            Copy into Warning / Suspension Reason
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {STATEMENT_OF_REASONS_TEMPLATES.map((tpl) => {
            const isCopied = copiedId === tpl.id;
            return (
              <div
                key={tpl.id}
                className="p-4 flex flex-col md:flex-row md:items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-slate-900 dark:text-white">
                      {tpl.label}
                    </span>
                    <span className="font-mono text-base text-blue-700 dark:text-blue-400">
                      {tpl.policyRef}
                    </span>
                  </div>
                  <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tpl.templateText}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyTemplate(tpl.id, tpl.templateText)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-base font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Notice</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
