import { useState } from 'react';
import { Bug, Check, Copy, Mail } from 'lucide-react';
import { LEGAL_CONTACT_EMAIL } from '../../utils/legalLogic';
import { APP_VERSION } from '../../utils/settingsLogic';
import { SettingsRow } from './SettingsRow';
import { SettingsSubScreen } from './SettingsSubScreen';

interface SupportScreenProps {
  onOpenReportBug: () => void;
  onBack: () => void;
}

export function SupportScreen({
  onOpenReportBug,
  onBack,
}: SupportScreenProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(LEGAL_CONTACT_EMAIL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <SettingsSubScreen
      title="Support"
      onBack={onBack}
      padded={false}
      testId="settings-support-screen"
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        <div className="px-4 sm:px-5 py-5 space-y-3">
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Need help with your account, orders, or privacy? Contact our support team directly or send a bug report.
          </p>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3 min-w-0">
              <Mail
                className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Support email
                </p>
                <a
                  href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                  data-testid="support-email-link"
                  className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline break-all"
                >
                  {LEGAL_CONTACT_EMAIL}
                </a>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyEmail()}
              aria-label="Copy support email"
              className="shrink-0 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        <SettingsRow
          icon={<Bug className="w-5 h-5" />}
          label="Report a bug"
          description="Send a description and optional screenshot"
          onClick={onOpenReportBug}
          testId="support-open-report-bug"
        />

        <SettingsRow
          label="App version"
          value={APP_VERSION}
          showChevron={false}
          testId="support-app-version"
        />
      </div>
    </SettingsSubScreen>
  );
}
