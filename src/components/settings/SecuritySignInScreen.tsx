import { useState, type FormEvent } from 'react';
import { AlertCircle, Check, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import {
  formatLinkedSignInMethod,
  validatePasswordChangeInput,
  type LinkedSignInMethod,
} from '../../utils/settingsLogic';
import { SettingsSubScreen } from './SettingsSubScreen';

interface SecuritySignInScreenProps {
  accountEmail: string | null;
  linkedMethods: LinkedSignInMethod[];
  hasPasswordProvider: boolean;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void>;
  onSendPasswordReset?: (email: string) => Promise<void>;
  onBack: () => void;
}

export function SecuritySignInScreen({
  accountEmail,
  linkedMethods,
  hasPasswordProvider,
  onChangePassword,
  onSendPasswordReset,
  onBack,
}: SecuritySignInScreenProps) {
  const [showChangeForm, setShowChangeForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submittingPassword, setSubmittingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [sendingReset, setSendingReset] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const methodLabels =
    linkedMethods.length > 0
      ? linkedMethods.map(formatLinkedSignInMethod).join(', ')
      : hasPasswordProvider
        ? 'Email'
        : 'Linked account';

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onChangePassword || submittingPassword) return;
    setPasswordError(null);
    setPasswordSuccess(null);

    const validation = validatePasswordChangeInput({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!validation.valid) {
      setPasswordError(validation.error || 'Please review your password entries.');
      return;
    }

    setSubmittingPassword(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowChangeForm(false);
      setPasswordSuccess('Your password has been updated.');
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : 'Unable to update your password right now.'
      );
    } finally {
      setSubmittingPassword(false);
    }
  };

  const handleSendReset = async () => {
    if (!accountEmail || !onSendPasswordReset || sendingReset) return;
    setResetError(null);
    setResetMessage(null);
    setSendingReset(true);
    try {
      await onSendPasswordReset(accountEmail);
      setResetMessage(`Password reset link sent to ${accountEmail}.`);
    } catch (err) {
      setResetError(
        err instanceof Error
          ? err.message
          : 'Unable to send password reset email.'
      );
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <SettingsSubScreen
      title="Security & Sign-In"
      onBack={onBack}
      testId="settings-security-screen"
    >
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {/* Linked Sign-In Method & Email */}
        <section className="pb-5 space-y-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Sign-in method
          </h2>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-3 min-w-0">
                <ShieldCheck
                  className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Connected provider
                  </p>
                  <p
                    data-testid="security-linked-method"
                    className="text-xs text-slate-500 dark:text-slate-400 mt-0.5"
                  >
                    {methodLabels}
                  </p>
                </div>
              </div>
            </div>

            {accountEmail && (
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-3 min-w-0">
                  <Mail
                    className="w-5 h-5 text-slate-500 dark:text-slate-400 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Account email
                    </p>
                    <p
                      data-testid="security-account-email"
                      className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate"
                    >
                      {accountEmail}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Password management — email/password accounts only */}
        {hasPasswordProvider ? (
          <section className="py-5 space-y-4" data-testid="security-password-section">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Password
            </h2>

            {passwordSuccess && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            {!showChangeForm ? (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  data-testid="security-open-change-password"
                  onClick={() => {
                    setShowChangeForm(true);
                    setPasswordError(null);
                    setPasswordSuccess(null);
                  }}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors inline-flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <KeyRound className="w-4 h-4 text-slate-500" aria-hidden="true" />
                    <span>Change password</span>
                  </span>
                  <span className="text-xs text-blue-600 dark:text-blue-400 font-semibold">
                    Update
                  </span>
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  For your security, confirm your current password before setting a new one.
                </p>

                {passwordError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{passwordError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="security-current-password"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Current password
                  </label>
                  <input
                    id="security-current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="security-new-password"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    New password
                  </label>
                  <input
                    id="security-new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="security-confirm-password"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Confirm new password
                  </label>
                  <input
                    id="security-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={submittingPassword}
                    className="flex-1 min-h-[48px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {submittingPassword && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
                    <span>{submittingPassword ? 'Updating...' : 'Save password'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submittingPassword}
                    onClick={() => {
                      setShowChangeForm(false);
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmPassword('');
                      setPasswordError(null);
                    }}
                    className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {accountEmail && onSendPasswordReset && (
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  data-testid="security-reset-password-button"
                  disabled={sendingReset}
                  onClick={() => void handleSendReset()}
                  className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors inline-flex items-center justify-between disabled:opacity-50 cursor-pointer"
                >
                  <span>Reset password via email</span>
                  <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                    {sendingReset ? 'Sending...' : 'Send link'}
                  </span>
                </button>
                {resetMessage && (
                  <p role="status" className="text-xs text-emerald-600 dark:text-emerald-400">
                    {resetMessage}
                  </p>
                )}
                {resetError && (
                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                    {resetError}
                  </p>
                )}
              </div>
            )}
          </section>
        ) : (
          <section className="py-5">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Your sign-in is managed through {methodLabels}. Password settings are only shown for email accounts.
            </p>
          </section>
        )}
      </div>
    </SettingsSubScreen>
  );
}
