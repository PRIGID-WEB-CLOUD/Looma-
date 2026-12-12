import { useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { ArrowUpRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { auth, appleProvider, googleProvider } from '../services/firebase';
import {
  buildMobileAuthDeepLink,
  isValidMobileAuthProvider,
  isValidMobileAuthState,
  type MobileAuthProvider,
} from '../utils/mobileAuthHandoff';
import { LoomaLogoMark } from './LoomaLogo';

function parseBridgeParams(): {
  provider: MobileAuthProvider;
  state: string;
  valid: boolean;
} {
  if (typeof window === 'undefined') {
    return { provider: 'google', state: '', valid: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawProvider = params.get('provider');
  const rawState = (params.get('state') || '').trim();
  const provider: MobileAuthProvider = isValidMobileAuthProvider(rawProvider)
    ? rawProvider
    : 'google';
  const valid = isValidMobileAuthProvider(rawProvider) && isValidMobileAuthState(rawState);
  return { provider, state: rawState, valid };
}

export function MobileAuthBridgeView() {
  const { provider, state, valid } = useMemo(() => parseBridgeParams(), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  const providerLabel = provider === 'apple' ? 'Apple' : 'Google';

  const handleStartSignIn = async () => {
    if (!valid || busy) return;
    setError(null);
    setBusy(true);

    try {
      const authProvider = provider === 'apple' ? appleProvider : googleProvider;
      const result = await signInWithPopup(auth, authProvider);
      const oauthCred =
        provider === 'apple'
          ? OAuthProvider.credentialFromResult(result)
          : GoogleAuthProvider.credentialFromResult(result);

      const idToken = oauthCred?.idToken || undefined;
      const accessToken = oauthCred?.accessToken || undefined;
      if (!idToken && !accessToken) {
        throw new Error(
          `Unable to retrieve ${providerLabel} sign-in credentials. Please try again.`
        );
      }

      const firebaseIdToken = await result.user.getIdToken();
      const res = await fetch('/api/auth/mobile-handoff/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${firebaseIdToken}`,
        },
        body: JSON.stringify({
          provider,
          state,
          idToken,
          accessToken,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        handoff?: string;
        error?: string;
      };
      if (!res.ok || !data.handoff) {
        throw new Error(data.error || 'Unable to complete mobile sign-in handoff.');
      }

      const deepLink = buildMobileAuthDeepLink(data.handoff, state);
      setReturnUrl(deepLink);
      await signOut(auth).catch(() => {});
      window.location.assign(deepLink);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `${providerLabel} sign-in could not be completed.`;
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-white text-slate-900 flex items-center justify-center p-5">
      <main className="w-full max-w-sm bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-5">
        <div className="flex flex-col items-center text-center gap-2.5">
          <LoomaLogoMark
            size="md"
            forceLight
            className="w-11 h-11 rounded-2xl shadow-sm"
          />
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Sign in to Looma
            </h1>
            <p className="text-xs text-slate-500">
              Secure Android app handoff
            </p>
          </div>
        </div>

        {!valid ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            This sign-in link is missing required verification details. Return to the Looma app and tap Continue with {providerLabel} again.
          </div>
        ) : returnUrl ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-sm text-emerald-800">
                Signed in with {providerLabel}. Returning you to the Looma app now.
              </div>
            </div>
            <a
              href={returnUrl}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm py-3 px-4 transition-colors"
            >
              <span>Return to Looma App</span>
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 leading-relaxed text-center">
              Tap below to continue signing in with {providerLabel} and return directly to the Looma app.
            </p>

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleStartSignIn}
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 transition-colors cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in with {providerLabel}...</span>
                </>
              ) : (
                <span>Continue with {providerLabel}</span>
              )}
            </button>

            <div className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-1">
              <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
              <span>Encrypted one-time handoff back to Looma</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
