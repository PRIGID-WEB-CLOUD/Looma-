import { useState } from 'react';
import { Check, FileText, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import {
  LEGAL_EFFECTIVE_DATE,
  TERMS_VERSION,
  type LegalDocId,
} from '../utils/legalLogic';

interface PolicyReacceptanceModalProps {
  previousVersion?: string | null;
  onAccept: () => Promise<void>;
  onOpenLegal: (docId: LegalDocId) => void;
  onLogout: () => Promise<void>;
}

const UPDATED_DOCS: Array<{ id: LegalDocId; label: string }> = [
  { id: 'terms', label: 'Terms of Service' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'cookies', label: 'Cookie Policy' },
  { id: 'guidelines', label: 'Community Standards' },
  { id: 'online-safety', label: 'Online Safety & Live Audio Rules' },
  { id: 'data-rights', label: 'Data Subject Rights Policy' },
];

export function PolicyReacceptanceModal({
  previousVersion,
  onAccept,
  onOpenLegal,
  onLogout,
}: PolicyReacceptanceModalProps) {
  const [termsChecked, setTermsChecked] = useState(false);
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canContinue = termsChecked && privacyChecked && !submitting;

  const handleConfirm = async () => {
    if (!termsChecked || !privacyChecked) {
      setError('Please confirm both policy acknowledgements before continuing.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onAccept();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not record policy acceptance. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-reaccept-title"
      data-testid="policy-reacceptance-modal"
      className="fixed inset-0 z-[65] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100 my-auto">
        <header className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              Policy Update · Version {TERMS_VERSION}
            </span>
          </div>
          <h2
            id="policy-reaccept-title"
            className="font-display text-xl font-bold tracking-tight"
          >
            We&apos;ve updated Looma&apos;s Legal &amp; Privacy Policies
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Effective {LEGAL_EFFECTIVE_DATE}.{' '}
            {previousVersion
              ? `Your account last accepted version ${previousVersion}. `
              : ''}
            Please review and confirm our updated Terms, Privacy Policy, and Community Standards to continue using Looma.
          </p>
        </header>

        <div className="px-6 py-5 space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Key updated policies you can review now:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {UPDATED_DOCS.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenLegal(doc.id)}
                  className="text-left px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-xs font-medium text-blue-700 dark:text-blue-400 inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{doc.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={termsChecked}
                onChange={(e) => {
                  setTermsChecked(e.target.checked);
                  if (error) setError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600 shrink-0 cursor-pointer"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                I agree to the updated{' '}
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Terms of Service
                </button>
                ,{' '}
                <button
                  type="button"
                  onClick={() => onOpenLegal('acceptable-use')}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Acceptable Use Policy
                </button>
                , and{' '}
                <button
                  type="button"
                  onClick={() => onOpenLegal('guidelines')}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Community Standards
                </button>
                .
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={privacyChecked}
                onChange={(e) => {
                  setPrivacyChecked(e.target.checked);
                  if (error) setError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-blue-600 shrink-0 cursor-pointer"
              />
              <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                I acknowledge the updated{' '}
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Privacy Policy
                </button>{' '}
                and{' '}
                <button
                  type="button"
                  onClick={() => onOpenLegal('cookies')}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Cookie Policy
                </button>
                .
              </span>
            </label>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl px-3 py-2"
            >
              {error}
            </p>
          )}
        </div>

        <footer className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void onLogout()}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>

          <button
            type="button"
            disabled={!canContinue}
            data-testid="policy-reaccept-submit"
            onClick={() => void handleConfirm()}
            className="min-h-[42px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{submitting ? 'Saving...' : 'I Agree & Continue'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
