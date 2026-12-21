export type FirebaseSdkTarget = 'android-native' | 'ios-native' | 'web';

export type GoogleSignInStrategy = 'native-sdk' | 'web-popup';

export interface CapacitorRuntimeLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  isPluginAvailable?: (name: string) => boolean;
}

export interface NativeGoogleSignInRawResult {
  idToken?: unknown;
  uid?: unknown;
  email?: unknown;
  displayName?: unknown;
  photoUrl?: unknown;
  sdk?: unknown;
}

export interface ParsedNativeGoogleSignInSuccess {
  ok: true;
  idToken: string;
  uid: string | null;
  email: string | null;
  displayName: string | null;
  photoUrl: string | null;
  sdk: string;
}

export interface ParsedNativeGoogleSignInFailure {
  ok: false;
  error: string;
}

export type ParsedNativeGoogleSignIn =
  | ParsedNativeGoogleSignInSuccess
  | ParsedNativeGoogleSignInFailure;

export interface FirebaseSdkRuntimeInfo {
  target: FirebaseSdkTarget;
  isNative: boolean;
  googleStrategy: GoogleSignInStrategy;
  nativePluginAvailable: boolean;
  nativeGoogleSignInSupported: boolean;
}

export function detectFirebaseSdkTarget(
  cap?: CapacitorRuntimeLike | null
): FirebaseSdkTarget {
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) {
    return 'web';
  }
  const platform =
    typeof cap.getPlatform === 'function'
      ? String(cap.getPlatform() || '')
          .trim()
          .toLowerCase()
      : '';
  if (platform === 'ios') {
    return 'ios-native';
  }
  if (platform === 'web') {
    return 'web';
  }
  return 'android-native';
}

export function resolveGoogleSignInStrategy(
  target: FirebaseSdkTarget
): GoogleSignInStrategy {
  return target === 'web' ? 'web-popup' : 'native-sdk';
}

export function buildFirebaseSdkRuntimeInfo(params: {
  capacitor?: CapacitorRuntimeLike | null;
  hasLoomaAuthPlugin: boolean;
  hasNativeGoogleSignInMethod: boolean;
}): FirebaseSdkRuntimeInfo {
  const target = detectFirebaseSdkTarget(params.capacitor);
  const isNative = target !== 'web';
  return {
    target,
    isNative,
    googleStrategy: resolveGoogleSignInStrategy(target),
    nativePluginAvailable: isNative && params.hasLoomaAuthPlugin,
    nativeGoogleSignInSupported:
      isNative && params.hasLoomaAuthPlugin && params.hasNativeGoogleSignInMethod,
  };
}

function readOptionalNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseNativeGoogleSignInResult(
  payload: unknown
): ParsedNativeGoogleSignIn {
  if (!payload || typeof payload !== 'object') {
    return {
      ok: false,
      error: 'Native Google Sign-In returned an empty response.',
    };
  }

  const raw = payload as NativeGoogleSignInRawResult;
  const idToken = readOptionalNonEmptyString(raw.idToken);
  if (!idToken || idToken.split('.').length < 3 || idToken.length < 20) {
    return {
      ok: false,
      error: 'Native Google Sign-In did not return a valid Google ID token.',
    };
  }

  return {
    ok: true,
    idToken,
    uid: readOptionalNonEmptyString(raw.uid),
    email: readOptionalNonEmptyString(raw.email),
    displayName: readOptionalNonEmptyString(raw.displayName),
    photoUrl: readOptionalNonEmptyString(raw.photoUrl),
    sdk: readOptionalNonEmptyString(raw.sdk) || 'android-native',
  };
}

export function mapNativeGoogleAuthError(error: unknown): string {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : typeof error === 'object' &&
            error !== null &&
            'message' in error &&
            typeof (error as { message?: unknown }).message === 'string'
          ? (error as { message: string }).message
          : '';

  const normalized = rawMessage.trim().toLowerCase();

  if (
    normalized.includes('not implemented') ||
    normalized.includes('unimplemented') ||
    normalized.includes('signingwithgooglenative') ||
    normalized.includes('signinwithgooglenative')
  ) {
    return 'This installed Looma Android build does not include native Google Sign-In yet. Please install the updated Looma Android build.';
  }

  if (
    normalized.includes('developer_error') ||
    normalized.includes('28444') ||
    normalized.includes('default_web_client_id') ||
    normalized.includes('sha-1') ||
    normalized.includes('sha1') ||
    normalized.includes('reauth failed') ||
    normalized.includes('configuration error') ||
    /\bcode\s*[:=]?\s*10\b/.test(normalized)
  ) {
    const shaMatch = rawMessage.match(/APK SHA-1:\s*([0-9A-Fa-f:]+)/i);
    if (shaMatch?.[1]) {
      return `Native Google Sign-In is not configured for this Android signing certificate (SHA-1: ${shaMatch[1].toUpperCase()}). Add this SHA-1 fingerprint to your Android app in Firebase Console and try again.`;
    }
    return 'Native Google Sign-In is not configured for this Android signing certificate yet. Register the app SHA-1/SHA-256 fingerprint in Firebase Console and rebuild with the updated google-services.json.';
  }

  if (
    normalized.includes('cancel') ||
    normalized.includes('getcredentialcancellationexception')
  ) {
    return 'Google sign-in was cancelled.';
  }

  if (
    normalized.includes('nocredentialexception') ||
    normalized.includes('no google account') ||
    normalized.includes('no credentials available')
  ) {
    return 'No Google account was found on this device. Add a Google account in Android Settings and try again.';
  }

  if (
    normalized.includes('network') ||
    normalized.includes('offline') ||
    normalized.includes('timeout')
  ) {
    return 'Unable to reach Google Sign-In. Check your internet connection and try again.';
  }

  return rawMessage.trim() || 'Unable to complete native Google Sign-In.';
}
