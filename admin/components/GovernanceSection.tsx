import { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Megaphone,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { formatRelativeTime } from '../../src/utils/socialLogic';
import {
  ALL_LEGAL_DOC_IDS,
  LEGAL_DOCUMENTS,
  getLegalRoutePath,
  type LegalDocId,
  type PrivacyRequestRecord,
  type PrivacyRequestStatus,
} from '../../src/utils/legalLogic';
import {
  ADMIN_EMAILS,
  type AdminAccessInquiry,
  type AnnouncementAudience,
  type AnnouncementSeverity,
  type CommunityGuidelinesConfig,
  type LegalPolicyConfig,
  type PlatformAnnouncement,
} from '../adminLogic';
import { ModerationHandbookSection } from './ModerationHandbookSection';

interface GovernanceSectionProps {
  announcements: PlatformAnnouncement[];
  guidelines: CommunityGuidelinesConfig;
  termsConfig: LegalPolicyConfig;
  privacyConfig: LegalPolicyConfig;
  inquiries: AdminAccessInquiry[];
  onPublishAnnouncement: (input: {
    title: string;
    body: string;
    severity: AnnouncementSeverity;
    audience: AnnouncementAudience;
  }) => Promise<{ ok: boolean; error?: string }>;
  onToggleAnnouncement: (id: string) => Promise<void>;
  onDeleteAnnouncement?: (id: string) => Promise<void>;
  onSaveLegalPolicy: (
    docId: LegalDocId,
    input: {
      version: string;
      summary: string;
      rulesText: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdateInquiryStatus: (id: string, status: AdminAccessInquiry['status']) => void;
  privacyRequests?: PrivacyRequestRecord[];
  onReviewPrivacyRequest?: (
    requestId: string,
    status: Exclude<PrivacyRequestStatus, 'submitted'>,
    reviewerNote: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

const LEGAL_DOC_TABS: Array<{ id: LegalDocId; label: string }> = [
  { id: 'guidelines', label: 'Community Guidelines' },
  { id: 'terms', label: 'Terms & Conditions' },
  { id: 'privacy', label: 'Privacy Policy' },
];

export function GovernanceSection({
  announcements,
  guidelines,
  termsConfig,
  privacyConfig,
  inquiries,
  onPublishAnnouncement,
  onToggleAnnouncement,
  onDeleteAnnouncement,
  onSaveLegalPolicy,
  onUpdateInquiryStatus,
  privacyRequests = [],
  onReviewPrivacyRequest,
}: GovernanceSectionProps) {
  const [subTab, setSubTab] = useState<'policies' | 'dsar' | 'handbook'>('policies');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [severity, setSeverity] = useState<AnnouncementSeverity>('info');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');

  const [selectedDocId, setSelectedDocId] = useState<LegalDocId>('guidelines');
  const activePolicy =
    selectedDocId === 'terms'
      ? termsConfig
      : selectedDocId === 'privacy'
        ? privacyConfig
        : guidelines;

  const [version, setVersion] = useState(activePolicy.version);
  const [summary, setSummary] = useState(activePolicy.summary);
  const [rulesText, setRulesText] = useState(activePolicy.rulesText);

  useEffect(() => {
    setVersion(activePolicy.version);
    setSummary(activePolicy.summary);
    setRulesText(activePolicy.rulesText);
  }, [activePolicy.rulesText, activePolicy.summary, activePolicy.version, selectedDocId]);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await onPublishAnnouncement({ title, body, severity, audience });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Could not publish announcement.' });
      return;
    }
    setTitle('');
    setBody('');
    setFeedback({ type: 'ok', text: 'Platform announcement published and logged.' });
  };

  const activePolicyLabel =
    LEGAL_DOC_TABS.find((t) => t.id === selectedDocId)?.label || 'Community Guidelines';

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await onSaveLegalPolicy(selectedDocId, { version, summary, rulesText });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || `Could not update ${activePolicyLabel}.` });
      return;
    }
    setFeedback({ type: 'ok', text: `${activePolicyLabel} updated to v${version}.` });
  };

  const openDsarCount = privacyRequests.filter(
    (r) => r.status === 'submitted' || r.status === 'in_review'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Governance, Legal Policies &amp; Trust Playbook
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Publish announcements, manage live policy revisions, process DSAR privacy requests, and follow Looma&apos;s enforcement handbook.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Governance sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'policies'}
            onClick={() => setSubTab('policies')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'policies'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Announcements &amp; Policies</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'dsar'}
            onClick={() => setSubTab('dsar')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'dsar'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>DSAR Queue</span>
            {openDsarCount > 0 && (
              <span className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                ({openDsarCount})
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'handbook'}
            onClick={() => setSubTab('handbook')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === 'handbook'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Scale className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Moderation Handbook</span>
          </button>
        </div>
      </div>

      {subTab === 'dsar' && (
        <ModerationHandbookSection
          mode="dsar"
          privacyRequests={privacyRequests}
          onReviewPrivacyRequest={onReviewPrivacyRequest}
        />
      )}

      {subTab === 'handbook' && <ModerationHandbookSection mode="handbook" />}

      {subTab === 'policies' && (
        <>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            feedback.type === 'err'
              ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              : 'border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Platform Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <form
          onSubmit={handlePublish}
          className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Publish Announcement
            </h2>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Title</span>
            <input
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Scheduled R2 Storage Upgrade"
              className="w-full min-h-[38px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Message</span>
            <textarea
              required
              rows={3}
              minLength={10}
              maxLength={600}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Provide concise member guidance and timing."
              className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Severity
              </span>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as AnnouncementSeverity)}
                className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Audience
              </span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                className="w-full min-h-[38px] px-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <option value="all">All Members</option>
                <option value="verified">Verified Only</option>
                <option value="admins">Admins Only</option>
              </select>
            </label>
          </div>

          <button
            type="submit"
            className="w-full min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Broadcast Announcement</span>
          </button>
        </form>

        <section className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Published Announcements
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {announcements.length} total
            </span>
          </div>

          {announcements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No announcements created yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {announcements.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </span>
                      <span
                        className={`font-mono uppercase font-semibold ${
                          item.severity === 'maintenance'
                            ? 'text-red-600 dark:text-red-400'
                            : item.severity === 'warning'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {item.severity}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">
                        · audience:{item.audience}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        · {formatRelativeTime(item.createdAtMs)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {item.body}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onToggleAnnouncement(item.id)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                        item.active
                          ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.active ? 'Active (Pause)' : 'Paused (Activate)'}
                    </button>
                    {onDeleteAnnouncement && (
                      <button
                        type="button"
                        onClick={() => void onDeleteAnnouncement(item.id)}
                        aria-label={`Delete announcement ${item.title}`}
                        className="min-h-[38px] px-3 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Live Legal Policies & Community Guidelines Editor */}
      <form
        onSubmit={handleSavePolicy}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Live Legal &amp; Policy Documents
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Legal policy document tabs"
              className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
            >
              {LEGAL_DOC_TABS.map((tab) => {
                const isActive = tab.id === selectedDocId;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setSelectedDocId(tab.id)}
                    className={`min-h-[32px] px-3 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              v{activePolicy.version}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Policy Version
            </span>
            <input
              type="text"
              required
              maxLength={32}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </label>
          <label className="md:col-span-3 block space-y-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Executive Summary
            </span>
            <input
              type="text"
              required
              minLength={10}
              maxLength={300}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {activePolicyLabel} Sections &amp; Clauses (separate sections with blank lines)
          </span>
          <textarea
            rows={10}
            required
            minLength={20}
            maxLength={40000}
            value={rulesText}
            onChange={(e) => setRulesText(e.target.value)}
            className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="text-right font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {rulesText.length.toLocaleString()} / 40,000 chars
          </div>
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            Save {activePolicyLabel} Revision
          </button>
        </div>
      </form>

      {/* Allowlist + Workspace Access Inquiries */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Bootstrap Allowlist
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Verified operator accounts allowed direct console bootstrap:
          </p>
          <ul className="space-y-2 text-xs font-mono text-slate-800 dark:text-slate-200">
            {ADMIN_EMAILS.map((addr) => (
              <li
                key={addr}
                className="flex items-center gap-2 py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              >
                <CheckCircle2
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{addr}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Workspace Access Requests
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {inquiries.length} total
            </span>
          </div>

          {inquiries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No pending workspace access inquiries.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {inquiries.map((inq) => (
                <div
                  key={inq.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {inq.fullName}
                      </span>
                      <span>{inq.email}</span>
                      <span aria-hidden="true">·</span>
                      <span>{inq.organization}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {inq.status}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      {inq.note}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateInquiryStatus(inq.id, 'approved')}
                      className="min-h-[34px] px-3 rounded-lg border border-emerald-300 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateInquiryStatus(inq.id, 'archived')}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Archive
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Full 22-Document Public Legal & Trust Center Directory */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Published Legal &amp; Policy Corpus ({ALL_LEGAL_DOC_IDS.length} Documents)
            </h2>
          </div>
          <a
            href="/legal"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
          >
            <span>Open Legal Center</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {ALL_LEGAL_DOC_IDS.map((docId) => {
            const docItem = LEGAL_DOCUMENTS[docId];
            return (
              <a
                key={docId}
                href={getLegalRoutePath(docId)}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex flex-col justify-between gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {docItem.title}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    v{docItem.version}
                  </span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                  {docItem.summary}
                </span>
              </a>
            );
          })}
        </div>
      </section>
        </>
      )}
    </div>
  );
}
