import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ThemeMode, UserProfile } from '../types/social';
import {
  hasRequiredAccountConsent,
  validateAccountCreationConsent,
  type AccountConsentState,
  type ConsentAuthMethod,
  type LegalDocId,
} from '../utils/legalLogic';
import { validatePasswordResetEmail } from '../utils/socialLogic';
import { buildAuthModeUrl, resolveAuthModeFromUrl } from '../utils/workspaceAccess';
import { Avatar } from './Avatar';
import { LoomaLogoMark } from './LoomaLogo';

export type AuthMode = 'signin' | 'signup';

interface AuthViewProps {
  initialMode?: AuthMode;
  mode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
  consent?: AccountConsentState;
  onConsentChange?: (next: AccountConsentState) => void;
  onOpenLegal?: (docId: LegalDocId) => void;
  profile: UserProfile;
  firebaseUser: User | null;
  authLoading: boolean;
  authError: string | null;
  theme?: ThemeMode;
  onSetTheme?: (theme: ThemeMode) => void;
  onLoginGoogle: (options?: {
    isSignup?: boolean;
    consent?: AccountConsentState;
  }) => Promise<void>;
  onLoginApple: (options?: {
    isSignup?: boolean;
    consent?: AccountConsentState;
  }) => Promise<void>;
  onLoginEmail: (email: string, pass: string) => Promise<void>;
  onSignupEmail: (
    email: string,
    pass: string,
    name: string,
    consent?: AccountConsentState
  ) => Promise<void>;
  onResendVerification?: () => Promise<void>;
  onCheckVerified?: () => Promise<boolean>;
  onSendPasswordReset?: (email: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onContinueAuthenticated: () => void;
  protectedRedirectNotice?: string | null;
  registrationsOpen?: boolean;
  maintenanceMode?: boolean;
}

function GoogleMark() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg className="w-5 h-5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 5.15c.57-.69 0.96-1.65.86-2.61-.84.04-1.85.56-2.45 1.25-.53.6-1 1.58-.87 2.54.94.07 1.89-.48 2.46-1.18z" />
    </svg>
  );
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function mapAuthErrorToFields(rawError: string | null): {
  emailError: string | null;
  passwordError: string | null;
  generalError: string | null;
} {
  if (!rawError) {
    return { emailError: null, passwordError: null, generalError: null };
  }
  const lower = rawError.toLowerCase();
  if (lower.includes('invalid-email') || lower.includes('valid email')) {
    return {
      emailError: 'Enter a valid email address.',
      passwordError: null,
      generalError: null,
    };
  }
  if (lower.includes('user-not-found') || lower.includes('no user record')) {
    return {
      emailError: 'No account found with this email address.',
      passwordError: null,
      generalError: null,
    };
  }
  if (lower.includes('email-already-in-use') || lower.includes('already in use')) {
    return {
      emailError: 'This email address is already registered.',
      passwordError: null,
      generalError: null,
    };
  }
  if (
    lower.includes('wrong-password') ||
    lower.includes('invalid-credential') ||
    lower.includes('invalid login credentials') ||
    lower.includes('incorrect password') ||
    lower.includes('invalid email or password')
  ) {
    return {
      emailError: null,
      passwordError: 'Incorrect password. Please try again.',
      generalError: null,
    };
  }
  if (lower.includes('weak-password') || lower.includes('at least 6 characters')) {
    return {
      emailError: null,
      passwordError: 'Password is too weak. Use at least 6 characters.',
      generalError: null,
    };
  }
  return {
    emailError: null,
    passwordError: null,
    generalError: rawError,
  };
}

export function AuthView({
  initialMode = 'signin',
  mode: controlledMode,
  onModeChange,
  consent: controlledConsent,
  onConsentChange,
  onOpenLegal,
  profile,
  firebaseUser,
  authLoading,
  authError,
  onLoginGoogle,
  onLoginApple,
  onLoginEmail,
  onSignupEmail,
  onResendVerification,
  onCheckVerified,
  onSendPasswordReset,
  onLogout,
  onContinueAuthenticated,
  protectedRedirectNotice = null,
  registrationsOpen = true,
  maintenanceMode = false,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>(() => {
    if (controlledMode) return controlledMode;
    if (typeof window !== 'undefined') {
      return resolveAuthModeFromUrl(window.location.pathname, window.location.search);
    }
    return initialMode;
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordReset, setShowPasswordReset] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [nameFieldError, setNameFieldError] = useState<string | null>(null);
  const [emailFieldError, setEmailFieldError] = useState<string | null>(null);
  const [passwordFieldError, setPasswordFieldError] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  const [internalConsent, setInternalConsent] = useState<AccountConsentState>({
    termsAccepted: false,
    privacyAccepted: false,
  });

  useEffect(() => {
    if (controlledMode && controlledMode !== mode) {
      setMode(controlledMode);
    }
  }, [controlledMode, mode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromLocation = () => {
      const urlMode = resolveAuthModeFromUrl(
        window.location.pathname,
        window.location.search
      );
      setMode(urlMode);
    };
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  const activeConsent = controlledConsent ?? internalConsent;
  const isConsentReady = hasRequiredAccountConsent(activeConsent);
  const isSignedIn = Boolean(firebaseUser);
  const isBusy = authLoading || submittingEmail;

  const setSingleCheckboxConsent = (accepted: boolean) => {
    const next: AccountConsentState = {
      termsAccepted: accepted,
      privacyAccepted: accepted,
    };
    if (onConsentChange) {
      onConsentChange(next);
    } else {
      setInternalConsent(next);
    }
    if (accepted) {
      setLocalError(null);
    }
  };

  const clearErrors = () => {
    setNameFieldError(null);
    setEmailFieldError(null);
    setPasswordFieldError(null);
    setLocalError(null);
    setResetError(null);
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    if (onModeChange) {
      onModeChange(nextMode);
    } else if (typeof window !== 'undefined') {
      const targetUrl = buildAuthModeUrl(nextMode, window.location.search);
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== targetUrl) {
        window.history.pushState({}, '', targetUrl);
      }
    }
    clearErrors();
    setVerificationNotice(null);
    setShowPasswordReset(false);
    setResetNotice(null);
  };

  const openLegal = (docId: LegalDocId) => {
    if (onOpenLegal) {
      onOpenLegal(docId);
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/${docId}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const mappedRemoteErrors = mapAuthErrorToFields(authError);
  const activeEmailError = emailFieldError || mappedRemoteErrors.emailError;
  const activePasswordError = passwordFieldError || mappedRemoteErrors.passwordError;
  const displayGeneralError = localError || mappedRemoteErrors.generalError;

  const ensureConsentBeforeAuth = (authMethod: ConsentAuthMethod): boolean => {
    const check = validateAccountCreationConsent({
      mode,
      authMethod,
      consent: activeConsent,
    });
    if (!check.allowed) {
      setLocalError(
        'Please agree to the Terms, Privacy Policy and Community Guidelines to continue.'
      );
      return false;
    }
    return true;
  };

  const handleGoogleAction = async () => {
    clearErrors();
    if (mode === 'signup' && !registrationsOpen) {
      setLocalError('New registrations are currently paused by administrators.');
      return;
    }
    if (!ensureConsentBeforeAuth('google')) return;
    try {
      await onLoginGoogle({
        isSignup: mode === 'signup',
        consent: activeConsent,
      });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Google authentication failed.'
      );
    }
  };

  const handleAppleAction = async () => {
    clearErrors();
    if (mode === 'signup' && !registrationsOpen) {
      setLocalError('New registrations are currently paused by administrators.');
      return;
    }
    if (!ensureConsentBeforeAuth('apple')) return;
    try {
      await onLoginApple({
        isSignup: mode === 'signup',
        consent: activeConsent,
      });
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Apple authentication failed.'
      );
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearErrors();

    if (mode === 'signup' && !registrationsOpen) {
      setLocalError('New registrations are currently paused by administrators.');
      return;
    }

    const cleanName = displayName.trim();
    const cleanEmail = email.trim();
    let hasValidationError = false;

    if (mode === 'signup' && !cleanName) {
      setNameFieldError('Enter your name.');
      hasValidationError = true;
    }

    if (!cleanEmail || !EMAIL_PATTERN.test(cleanEmail)) {
      setEmailFieldError('Enter a valid email address.');
      hasValidationError = true;
    }

    if (!password) {
      setPasswordFieldError('Enter your password.');
      hasValidationError = true;
    } else if (mode === 'signup' && password.length < 6) {
      setPasswordFieldError('Password is too weak. Use at least 6 characters.');
      hasValidationError = true;
    }

    if (hasValidationError) return;
    if (!ensureConsentBeforeAuth('email')) return;

    setSubmittingEmail(true);
    try {
      if (mode === 'signin') {
        await onLoginEmail(cleanEmail, password);
      } else {
        await onSignupEmail(cleanEmail, password, cleanName, activeConsent);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      const classified = mapAuthErrorToFields(msg);
      if (classified.emailError) setEmailFieldError(classified.emailError);
      if (classified.passwordError) setPasswordFieldError(classified.passwordError);
      if (classified.generalError) setLocalError(classified.generalError);
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handlePasswordResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetNotice(null);
    const check = validatePasswordResetEmail(resetEmail || email);
    if (!check.valid || !check.email) {
      setResetError(check.error || 'Enter a valid email address.');
      return;
    }
    if (!onSendPasswordReset) {
      setResetError('Password reset is unavailable right now.');
      return;
    }
    setResetSending(true);
    try {
      await onSendPasswordReset(check.email);
      setResetNotice(
        `If an account matches ${check.email}, a password reset link has been sent.`
      );
    } catch (err) {
      setResetError(
        err instanceof Error
          ? err.message
          : 'Unable to send password reset email.'
      );
    } finally {
      setResetSending(false);
    }
  };

  const isSignupActionDisabled =
    isBusy || (mode === 'signup' && (!isConsentReady || !registrationsOpen));

  return (
    <div className="min-h-[100dvh] w-full bg-[#0f172a] text-slate-100 flex flex-col justify-between transition-colors">
      <main
        aria-label={mode === 'signin' ? 'Sign in form' : 'Create account form'}
        className="w-full max-w-md mx-auto px-5 pt-[calc(1rem+var(--looma-safe-top,0px))] pb-6 flex-1 flex flex-col justify-center"
      >
        <div className="w-full space-y-5">
          {/* Brand Logo & Heading (centered top) */}
          <div className="space-y-3 text-center flex flex-col items-center">
            <div className="inline-flex items-center justify-center gap-2.5">
              <LoomaLogoMark size="md" />
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                Looma
              </span>
            </div>
            {!isSignedIn && (
              <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold tracking-tight text-slate-900 dark:text-white text-center">
                {mode === 'signin'
                  ? 'Welcome back to Looma'
                  : 'Create your Looma account'}
              </h1>
            )}
          </div>

          {maintenanceMode && (
            <div
              role="status"
              data-testid="auth-maintenance-banner"
              className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
            >
              <AlertCircle
                className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Looma is undergoing scheduled maintenance. Some actions may be temporarily paused.
              </span>
            </div>
          )}

          {!isSignedIn && mode === 'signup' && !registrationsOpen && (
            <div
              role="status"
              data-testid="registrations-paused-banner"
              className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
            >
              <Lock
                className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                New registrations are currently paused by administrators. You can still sign in to an existing account.
              </span>
            </div>
          )}

          {!isSignedIn && protectedRedirectNotice && !displayGeneralError && (
            <div
              role="status"
              data-testid="protected-workspace-redirect-banner"
              className="p-3 rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/80 dark:bg-blue-950/40 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5"
            >
              <Lock
                className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{protectedRedirectNotice}</span>
            </div>
          )}

          {displayGeneralError && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
            >
              {displayGeneralError}
            </div>
          )}

          {firebaseUser ? (
            !firebaseUser.emailVerified ? (
              <div
                data-testid="email-verification-gate"
                className="p-4 sm:p-5 rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle
                    className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Email Verification Required
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                      We sent a verification link to{' '}
                      <span className="font-semibold">
                        {firebaseUser.email || 'your email'}
                      </span>
                      . Verify your inbox before accessing posts, chat, or uploads.
                    </p>
                  </div>
                </div>

                {verificationNotice && (
                  <p
                    role="status"
                    className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3 py-2"
                  >
                    {verificationNotice}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  {onCheckVerified && (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={async () => {
                        clearErrors();
                        setVerificationNotice(null);
                        const ok = await onCheckVerified();
                        if (ok) onContinueAuthenticated();
                      }}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${authLoading ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Continue</span>
                    </button>
                  )}

                  {onResendVerification && (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={async () => {
                        clearErrors();
                        setVerificationNotice(null);
                        try {
                          await onResendVerification();
                          setVerificationNotice(
                            `Verification email resent to ${firebaseUser.email || 'your address'}.`
                          );
                        } catch {
                          // authError updated in store
                        }
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/60 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      Resend Verification Email
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onLogout}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            ) : (
              <div
                data-testid="authenticated-account-card"
                className="p-4 sm:p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      src={profile.avatarUrl || firebaseUser.photoURL || ''}
                      name={
                        profile.displayName ||
                        firebaseUser.displayName ||
                        'Looma Member'
                      }
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {profile.displayName || firebaseUser.displayName}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {firebaseUser.email}
                      </p>
                    </div>
                  </div>
                  <Check
                    className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onContinueAuthenticated}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )
          ) : mode === 'signin' && showPasswordReset ? (
            <form
              onSubmit={handlePasswordResetSubmit}
              noValidate
              data-testid="password-reset-form"
              className="space-y-4"
            >
              <div className="flex items-start gap-2.5">
                <KeyRound
                  className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Reset your password
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enter your account email and we will send you a password reset link.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="auth-reset-email" className="sr-only">
                  Email
                </label>
                <input
                  id="auth-reset-email"
                  type="email"
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value);
                    if (resetError) setResetError(null);
                  }}
                  placeholder="Email address"
                  required
                  aria-invalid={Boolean(resetError)}
                  aria-describedby={resetError ? 'auth-reset-email-error' : undefined}
                  className={`w-full min-h-[48px] px-4 rounded-xl bg-slate-50 dark:bg-slate-900 border text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent ${
                    resetError
                      ? 'border-red-500 dark:border-red-500'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                />
                {resetError && (
                  <p
                    id="auth-reset-email-error"
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                  >
                    {resetError}
                  </p>
                )}
              </div>

              {resetNotice && (
                <p
                  role="status"
                  className="text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3.5 py-2.5"
                >
                  {resetNotice}
                </p>
              )}

              <div className="space-y-2.5">
                <button
                  type="submit"
                  disabled={resetSending}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {resetSending && (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  )}
                  <span>{resetSending ? 'Sending link...' : 'Send reset link'}</span>
                </button>
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      clearErrors();
                      setResetNotice(null);
                      setShowPasswordReset(false);
                    }}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    Back to Log in
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Main Email & Password Form */}
              <form onSubmit={handleEmailSubmit} noValidate className="space-y-3.5">
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-display-name"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Name
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (nameFieldError) setNameFieldError(null);
                      }}
                      placeholder="Full name"
                      aria-invalid={Boolean(nameFieldError)}
                      aria-describedby={nameFieldError ? 'auth-name-error' : undefined}
                      className={`w-full min-h-[48px] px-4 rounded-xl bg-slate-50 dark:bg-slate-900 border text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent ${
                        nameFieldError
                          ? 'border-red-500 dark:border-red-500'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    />
                    {nameFieldError && (
                      <p
                        id="auth-name-error"
                        role="alert"
                        className="mt-1 text-xs font-medium text-red-600 dark:text-red-400"
                      >
                        {nameFieldError}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailFieldError) setEmailFieldError(null);
                      if (localError) setLocalError(null);
                    }}
                    placeholder="Email address"
                    aria-invalid={Boolean(activeEmailError)}
                    aria-describedby={activeEmailError ? 'auth-email-error' : undefined}
                    className={`w-full min-h-[48px] px-4 rounded-xl bg-slate-50 dark:bg-slate-900 border text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent ${
                      activeEmailError
                        ? 'border-red-500 dark:border-red-500'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  />
                  {activeEmailError && (
                    <p
                      id="auth-email-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-red-600 dark:text-red-400"
                    >
                      {activeEmailError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (passwordFieldError) setPasswordFieldError(null);
                        if (localError) setLocalError(null);
                      }}
                      placeholder="Password"
                      aria-invalid={Boolean(activePasswordError)}
                      aria-describedby={
                        activePasswordError ? 'auth-password-error' : undefined
                      }
                      className={`w-full min-h-[48px] pl-4 pr-11 rounded-xl bg-slate-50 dark:bg-slate-900 border text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent ${
                        activePasswordError
                          ? 'border-red-500 dark:border-red-500'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 px-3.5 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {activePasswordError && (
                    <p
                      id="auth-password-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-red-600 dark:text-red-400"
                    >
                      {activePasswordError}
                    </p>
                  )}
                </div>

                {/* Sign up mode: One small consent checkbox (no bordered card) */}
                {mode === 'signup' && (
                  <label
                    htmlFor="auth-signup-consent"
                    className="flex items-start gap-2.5 pt-1 cursor-pointer select-none"
                  >
                    <input
                      id="auth-signup-consent"
                      type="checkbox"
                      checked={isConsentReady}
                      onChange={(e) => setSingleCheckboxConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 shrink-0 cursor-pointer"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      I agree to the{' '}
                      <a
                        href="/terms"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegal('terms');
                        }}
                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Terms
                      </a>
                      ,{' '}
                      <a
                        href="/privacy"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegal('privacy');
                        }}
                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Privacy Policy
                      </a>{' '}
                      and{' '}
                      <a
                        href="/guidelines"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openLegal('guidelines');
                        }}
                        className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Community Guidelines
                      </a>
                    </span>
                  </label>
                )}

                {/* Large Primary Submit Button */}
                <button
                  type="submit"
                  disabled={
                    mode === 'signin' ? isBusy : isSignupActionDisabled
                  }
                  className="w-full min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {isBusy && (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {mode === 'signin'
                      ? isBusy
                        ? 'Logging in...'
                        : 'Log in'
                      : isBusy
                        ? 'Creating account...'
                        : 'Create account'}
                  </span>
                </button>

                {/* Sign in mode: Small "Forgot password?" link under the button */}
                {mode === 'signin' && (
                  <div className="text-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        clearErrors();
                        setResetNotice(null);
                        setResetEmail(email);
                        setShowPasswordReset(true);
                      }}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </form>

              {/* Thin Divider: "or continue with" */}
              <div className="relative flex items-center gap-3" aria-hidden="true">
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">
                  or continue with
                </span>
                <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
              </div>

              {/* Google and Apple: Two round icon-only buttons (~48px, centered side by side) */}
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  aria-label="Continue with Google"
                  disabled={
                    mode === 'signin' ? isBusy : isSignupActionDisabled
                  }
                  onClick={handleGoogleAction}
                  className="w-12 h-12 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <GoogleMark />
                </button>

                <button
                  type="button"
                  aria-label="Continue with Apple"
                  disabled={
                    mode === 'signin' ? isBusy : isSignupActionDisabled
                  }
                  onClick={handleAppleAction}
                  className="w-12 h-12 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <AppleMark />
                </button>
              </div>

            </div>
          )}
        </div>
      </main>

      {/* Footer: Mode switch link above Terms, Privacy and Guidelines */}
      <footer className="w-full px-5 pt-3 pb-[calc(1rem+var(--looma-safe-bottom,0px))] border-t border-slate-800 bg-[#0f172a] text-xs text-slate-400">
        <div className="w-full max-w-md mx-auto flex flex-col items-center gap-2 text-center">
          {!isSignedIn && (
            <p
              data-testid="auth-footer-mode-switch"
              className="text-xs sm:text-sm text-slate-600 dark:text-slate-300"
            >
              {mode === 'signin' ? 'New to Looma?' : 'Already have an account?'}{' '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {mode === 'signin' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
          )}

          <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                openLegal('terms');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Terms
            </a>
            <span aria-hidden="true">&middot;</span>
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                openLegal('privacy');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Privacy
            </a>
            <span aria-hidden="true">&middot;</span>
            <a
              href="/guidelines"
              onClick={(e) => {
                e.preventDefault();
                openLegal('guidelines');
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Guidelines
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
