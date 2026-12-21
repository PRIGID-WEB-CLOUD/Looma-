import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cookie,
  Download,
  FileText,
  Scale,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { MemberModerationRecord, ModerationAppeal } from '../../../admin/adminLogic';
import { openCookiePreferencesModal } from '../../utils/cookieConsentLogic';
import {
  LEGAL_CONTACT_EMAIL,
  TERMS_VERSION,
  type LegalDocId,
  type PolicyAcceptanceHistoryEntry,
  type PrivacyRequestRecord,
  type PrivacyRequestType,
} from '../../utils/legalLogic';
import { SettingsHeader } from './SettingsHeader';
import { SettingsLayout } from './SettingsLayout';

interface PrivacyDataRightsScreenProps {
  policyHistory: PolicyAcceptanceHistoryEntry[];
  privacyRequests: PrivacyRequestRecord[];
  userAppeals: ModerationAppeal[];
  memberModeration?: MemberModerationRecord | null;
  onExportData: () => Promise<void>;
  onSubmitPrivacyRequest: (input: {
    requestType: PrivacyRequestType;
    jurisdiction: string;
    details: string;
  }) => Promise<PrivacyRequestRecord>;
  onSubmitAppeal?: (input: {
    reason: string;
    reportId?: string;
    targetId?: string;
  }) => Promise<ModerationAppeal>;
  onOpenLegal?: (docId: LegalDocId) => void;
  onBack: () => void;
}

const REQUEST_TYPE_LABELS: Record<PrivacyRequestType, string> = {
  access: 'Access my personal data',
  export: 'Data portability / copy export',
  correction: 'Correct inaccurate data',
  deletion: 'Erasure / deletion request',
  object_marketing: 'Object to ad measurement / processing',
  restrict_processing: 'Restrict processing',
};

const JURISDICTION_OPTIONS = [
  'Ghana (Data Protection Act 2012, Act 843)',
  'European Union / EEA (GDPR)',
  'United Kingdom (UK GDPR)',
  'United States (California CCPA/CPRA or State Law)',
  'Nigeria (NDPA 2023)',
  'South Africa (POPIA)',
  'Kenya (Data Protection Act 2019)',
  'Other / International',
];

function formatDateTime(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return 'Recorded';
  return new Date(ms).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PrivacyDataRightsScreen({
  policyHistory,
  privacyRequests,
  userAppeals,
  memberModeration,
  onExportData,
  onSubmitPrivacyRequest,
  onSubmitAppeal,
  onOpenLegal,
  onBack,
}: PrivacyDataRightsScreenProps) {
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const [requestType, setRequestType] = useState<PrivacyRequestType>('access');
  const [jurisdiction, setJurisdiction] = useState<string>(JURISDICTION_OPTIONS[0]);
  const [details, setDetails] = useState('');
  const [submittingDsar, setSubmittingDsar] = useState(false);
  const [dsarError, setDsarError] = useState<string | null>(null);
  const [dsarSuccess, setDsarSuccess] = useState<string | null>(null);

  const [appealReason, setAppealReason] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);
  const [appealSuccess, setAppealSuccess] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setExportMessage(null);
    try {
      await onExportData();
      setExportMessage('Your JSON data export has been downloaded.');
    } catch (err) {
      setExportMessage(
        err instanceof Error ? err.message : 'Unable to generate data export.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleDsarSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setDsarError(null);
    setDsarSuccess(null);
    if (details.trim().length < 8) {
      setDsarError('Please provide at least a short description of your request (8+ characters).');
      return;
    }
    setSubmittingDsar(true);
    try {
      const created = await onSubmitPrivacyRequest({
        requestType,
        jurisdiction,
        details: details.trim(),
      });
      setDetails('');
      setDsarSuccess(
        `Privacy request ${created.id} submitted. We aim to respond within 30 calendar days.`
      );
    } catch (err) {
      setDsarError(
        err instanceof Error ? err.message : 'Could not submit privacy request.'
      );
    } finally {
      setSubmittingDsar(false);
    }
  };

  const handleAppealSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onSubmitAppeal) return;
    setAppealError(null);
    setAppealSuccess(null);
    if (appealReason.trim().length < 10) {
      setAppealError('Please explain why you believe the moderation action should be reviewed (10+ characters).');
      return;
    }
    setSubmittingAppeal(true);
    try {
      const created = await onSubmitAppeal({ reason: appealReason.trim() });
      setAppealReason('');
      setAppealSuccess(`Appeal ${created.id} submitted for human review.`);
    } catch (err) {
      setAppealError(
        err instanceof Error ? err.message : 'Could not submit appeal.'
      );
    } finally {
      setSubmittingAppeal(false);
    }
  };

  const standingStatus = memberModeration?.status || 'active';

  return (
    <SettingsLayout
      testId="settings-data-rights-screen"
      header={
        <SettingsHeader
          title="Privacy, Data Rights & Legal"
          onBack={onBack}
          backLabel="Back to Settings"
        />
      }
    >
      <div className="px-4 sm:px-5 py-4 space-y-8">
        {/* 1. Self-Service Data Export & Cookie Controls */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Your Data &amp; Cookie Controls
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Download a portable JSON copy of your Looma profile, private settings, policy acceptance history, authored posts, stories, bookmarks, notifications, and privacy requests.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={exporting}
              data-testid="export-my-data-btn"
              onClick={() => void handleExport()}
              className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{exporting ? 'Preparing JSON...' : 'Download My Data (JSON)'}</span>
            </button>
            <button
              type="button"
              data-testid="open-cookie-prefs-btn"
              onClick={() => openCookiePreferencesModal()}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Cookie className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cookie &amp; Ad Preferences</span>
            </button>
          </div>
          {exportMessage && (
            <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
              {exportMessage}
            </p>
          )}
        </section>

        {/* 2. Submit a Privacy / Data Subject Request (DSAR) */}
        <section className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Submit a Privacy Request (DSAR)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Exercise rights under Ghana&apos;s Data Protection Act (Act 843), EU/UK GDPR, CCPA/CPRA, NDPA, POPIA, or Kenya DPA. You can also email{' '}
            <a
              href={`mailto:${LEGAL_CONTACT_EMAIL}`}
              className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
            >
              {LEGAL_CONTACT_EMAIL}
            </a>
            .
          </p>

          <form onSubmit={handleDsarSubmit} className="space-y-3" data-testid="dsar-form">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="dsar-type"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Request type
                </label>
                <select
                  id="dsar-type"
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value as PrivacyRequestType)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                >
                  {(Object.keys(REQUEST_TYPE_LABELS) as PrivacyRequestType[]).map((key) => (
                    <option key={key} value={key}>
                      {REQUEST_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="dsar-jurisdiction"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Region / Legal framework
                </label>
                <select
                  id="dsar-jurisdiction"
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                >
                  {JURISDICTION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="dsar-details"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Request details
              </label>
              <textarea
                id="dsar-details"
                rows={3}
                maxLength={1000}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe the specific data, correction, or deletion request..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white resize-y"
              />
            </div>

            {dsarError && (
              <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                {dsarError}
              </p>
            )}
            {dsarSuccess && (
              <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{dsarSuccess}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={submittingDsar}
              data-testid="dsar-submit-btn"
              className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{submittingDsar ? 'Submitting...' : 'Submit Privacy Request'}</span>
            </button>
          </form>

          {privacyRequests.length > 0 && (
            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Your submitted requests ({privacyRequests.length})
              </p>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {privacyRequests.map((req) => (
                  <div key={req.id} className="p-3 bg-white dark:bg-slate-900 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {REQUEST_TYPE_LABELS[req.requestType] || req.requestType}
                      </span>
                      <span className="font-semibold uppercase text-[11px] text-blue-600 dark:text-blue-400">
                        {req.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{req.details}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {req.jurisdiction} · {formatDateTime(req.createdAtMs)}
                    </p>
                    {req.reviewerNote && (
                      <p className="text-[11px] text-slate-700 dark:text-slate-300 pt-1">
                        <strong>Reviewer note:</strong> {req.reviewerNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 3. Policy Acceptance History */}
        <section className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Policy Acceptance History
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Current Looma Legal Suite version: <strong className="tabular-nums">{TERMS_VERSION}</strong>.
          </p>
          {policyHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No prior policy versions logged on this account yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {policyHistory.map((entry) => (
                <div key={entry.id} className="p-3 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                      Version {entry.version}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Terms, Privacy, Community Standards · via {entry.authMethod}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatDateTime(entry.acceptedAtMs)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Account Standing & Moderation Appeals */}
        <section className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Account Standing &amp; Appeals
            </h2>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs space-y-1">
            <p className="font-semibold text-slate-900 dark:text-white">
              Current standing:{' '}
              <span
                className={
                  standingStatus === 'active'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }
              >
                {standingStatus === 'active'
                  ? 'Good standing (Active)'
                  : standingStatus === 'restricted'
                    ? 'Temporarily restricted'
                    : 'Suspended'}
              </span>
            </p>
            {memberModeration?.reason && (
              <p className="text-slate-600 dark:text-slate-400">
                Reason: {memberModeration.reason}
              </p>
            )}
          </div>

          {onSubmitAppeal && (
            <form onSubmit={handleAppealSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="settings-appeal-reason"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Appeal a moderation or content decision
                </label>
                <textarea
                  id="settings-appeal-reason"
                  rows={3}
                  maxLength={600}
                  value={appealReason}
                  onChange={(e) => setAppealReason(e.target.value)}
                  placeholder="Include context or why you believe a content removal or restriction should be reversed..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white resize-y"
                />
              </div>
              {appealError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {appealError}
                </p>
              )}
              {appealSuccess && (
                <p role="status" className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  {appealSuccess}
                </p>
              )}
              <button
                type="submit"
                disabled={submittingAppeal}
                className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer disabled:opacity-60"
              >
                {submittingAppeal ? 'Submitting appeal...' : 'Submit Appeal'}
              </button>
            </form>
          )}

          {userAppeals.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Your appeals ({userAppeals.length})
              </p>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {userAppeals.map((appeal) => (
                  <div key={appeal.id} className="p-3 bg-white dark:bg-slate-900 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {appeal.id}
                      </span>
                      <span className="uppercase text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        {appeal.status}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{appeal.reason}</p>
                    {appeal.reviewerNote && (
                      <p className="text-[11px] text-slate-700 dark:text-slate-300">
                        <strong>Decision note:</strong> {appeal.reviewerNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 5. Legal Center Quick Links */}
        {onOpenLegal && (
          <section className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Looma Legal &amp; Trust Center
            </h2>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
              {(
                [
                  ['terms', 'Terms of Service'],
                  ['privacy', 'Privacy Policy'],
                  ['cookies', 'Cookie Policy'],
                  ['guidelines', 'Community Standards'],
                  ['data-rights', 'Data Subject Rights'],
                  ['data-retention', 'Data Retention & Deletion'],
                  ['child-safety', 'Child Safety'],
                  ['appeals', 'Appeals Policy'],
                  ['business', 'Business Policy'],
                  ['advertising', 'Advertising Policy'],
                ] as Array<[LegalDocId, string]>
              ).map(([docId, label]) => (
                <button
                  key={docId}
                  type="button"
                  onClick={() => onOpenLegal(docId)}
                  className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer font-medium"
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </SettingsLayout>
  );
}
