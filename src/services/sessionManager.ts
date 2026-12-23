import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import type { User } from 'firebase/auth';
import type { UserPrivateSettings, UserProfile } from '../types/social';
import { auth, waitForAuthReady } from './firebase';
import { registerLinkPreviewAuthTokenProvider } from '../utils/linkPreviewLogic';
import {
  buildApiUrl,
  classifySessionError,
  createSessionLifecycleGuard,
  isJwtExpiredOrExpiring,
  parseCachedSessionSnapshot,
  retrySessionRequest,
  serializeCachedSessionSnapshot,
  SESSION_BACKOFF_MS,
  SESSION_MAX_RETRIES,
  SESSION_REQUEST_TIMEOUT_MS,
  SessionHttpError,
  verifySessionAttemptWithRefresh,
  type BackgroundSessionState,
  type CachedSessionSnapshot,
  type SessionErrorKind,
  type SessionRetryResult,
  type SessionVerificationResponsePayload,
} from '../utils/sessionLogic';

const PREF_SESSION_KEY = 'looma_cached_session_v1';
const PREF_TOKEN_KEY = 'looma_auth_token_v1';
const LOCAL_SESSION_ACTIVE_KEY = 'looma_session_active_v1';

function isNativeCapacitorRuntime(): boolean {
  try {
    return Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

function purgeLegacyLocalStorageTokens(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PREF_TOKEN_KEY);
    window.localStorage.removeItem(PREF_SESSION_KEY);
    window.localStorage.removeItem(`CapacitorStorage.${PREF_TOKEN_KEY}`);
    window.localStorage.removeItem(`CapacitorStorage.${PREF_SESSION_KEY}`);
  } catch {
    // Ignore storage access errors
  }
}

export type SessionVerificationPayload = SessionVerificationResponsePayload;

export interface SessionStatusSnapshot {
  status: BackgroundSessionState;
  isOffline: boolean;
  errorKind: SessionErrorKind | null;
  statusCode: number | null;
  message: string | null;
  lastAttemptAtMs: number | null;
  lastVerifiedAtMs: number | null;
}

type StatusListener = (snapshot: SessionStatusSnapshot) => void;

let currentStatus: SessionStatusSnapshot = {
  status: 'idle',
  isOffline:
    typeof navigator !== 'undefined' && navigator.onLine === false ? true : false,
  errorKind: null,
  statusCode: null,
  message: null,
  lastAttemptAtMs: null,
  lastVerifiedAtMs: null,
};

const statusListeners = new Set<StatusListener>();
const sessionLifecycle = createSessionLifecycleGuard();
let activeVerifyPromise: Promise<SessionRetryResult<SessionVerificationPayload>> | null =
  null;
let activeVerifyController: AbortController | null = null;
let networkWatchStarted = false;
let lastTokenForRetry: string | null = null;

export function beginAuthenticatedSession(): number {
  const epoch = sessionLifecycle.beginSession();
  if (currentStatus.status === 'unauthorized') {
    updateStatus({
      status: 'idle',
      errorKind: null,
      statusCode: null,
      message: null,
    });
  }
  return epoch;
}

export function isSessionExplicitlySignedOut(): boolean {
  return sessionLifecycle.isSignedOut();
}

function emitStatus(): void {
  for (const listener of statusListeners) {
    listener(currentStatus);
  }
}

function updateStatus(partial: Partial<SessionStatusSnapshot>): void {
  currentStatus = {
    ...currentStatus,
    ...partial,
  };
  emitStatus();
}

export function getSessionStatusSnapshot(): SessionStatusSnapshot {
  return currentStatus;
}

export function subscribeSessionStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}

export function logSessionRequestFailure(info: {
  url: string;
  method: string;
  attempt: number;
  maxAttempts: number;
  status?: number;
  kind: SessionErrorKind;
  message: string;
}): void {
  const statusLabel = info.status !== undefined ? String(info.status) : 'network/timeout';
  const line = `[LoomaSession] ${info.method} ${info.url} failed (attempt ${info.attempt}/${info.maxAttempts}, status=${statusLabel}, kind=${info.kind}): ${info.message}`;
  if (info.kind === 'network' && info.attempt < info.maxAttempts) {
    console.warn(line);
    return;
  }
  console.error(line);
}

let inMemorySessionSnapshot: CachedSessionSnapshot | null = null;

async function readNativePreferenceOnly(key: string): Promise<string | null> {
  if (!isNativeCapacitorRuntime()) {
    return null;
  }
  try {
    const res = await Preferences.get({ key });
    if (typeof res?.value === 'string' && res.value.trim()) {
      return res.value;
    }
  } catch (err) {
    console.warn(`[LoomaSession] Preferences.get(${key}) failed:`, err);
  }
  return null;
}

async function writeNativePreferenceOnly(key: string, value: string): Promise<void> {
  if (!isNativeCapacitorRuntime()) {
    return;
  }
  try {
    await Preferences.set({ key, value });
  } catch (err) {
    console.warn(`[LoomaSession] Preferences.set(${key}) failed:`, err);
  }
}

async function removeNativePreferenceOnly(key: string): Promise<void> {
  if (isNativeCapacitorRuntime()) {
    try {
      await Preferences.remove({ key });
    } catch (err) {
      console.warn(`[LoomaSession] Preferences.remove(${key}) failed:`, err);
    }
  }
  purgeLegacyLocalStorageTokens();
}

export async function loadCachedSession(): Promise<CachedSessionSnapshot | null> {
  purgeLegacyLocalStorageTokens();
  if (inMemorySessionSnapshot) {
    return inMemorySessionSnapshot;
  }
  if (!isNativeCapacitorRuntime()) {
    return null;
  }
  try {
    const [rawSession, rawToken] = await Promise.all([
      readNativePreferenceOnly(PREF_SESSION_KEY),
      readNativePreferenceOnly(PREF_TOKEN_KEY),
    ]);
    const parsed = parseCachedSessionSnapshot(rawSession, rawToken);
    if (parsed) {
      inMemorySessionSnapshot = parsed;
      lastTokenForRetry = parsed.token;
    }
    return parsed;
  } catch (err) {
    console.warn('[LoomaSession] Failed loading cached session:', err);
    return null;
  }
}

export async function getCachedAuthToken(): Promise<string | null> {
  if (lastTokenForRetry && lastTokenForRetry.trim()) {
    return lastTokenForRetry.trim();
  }
  const token = await readNativePreferenceOnly(PREF_TOKEN_KEY);
  return token ? token.trim() : null;
}

export async function saveCachedSession(
  snapshot: CachedSessionSnapshot,
  expectedEpoch?: number
): Promise<boolean> {
  if (sessionLifecycle.isSignedOut()) {
    return false;
  }
  const epoch = expectedEpoch ?? sessionLifecycle.captureEpoch();
  if (!sessionLifecycle.isCurrent(epoch)) {
    return false;
  }

  lastTokenForRetry = snapshot.token;
  inMemorySessionSnapshot = snapshot;
  purgeLegacyLocalStorageTokens();

  if (isNativeCapacitorRuntime()) {
    await Promise.all([
      writeNativePreferenceOnly(PREF_TOKEN_KEY, snapshot.token),
      writeNativePreferenceOnly(
        PREF_SESSION_KEY,
        serializeCachedSessionSnapshot(snapshot)
      ),
    ]);
  }

  // If explicit logout occurred while native Preferences writes were in flight,
  // immediately wipe what was just written so the session cannot be resurrected on reload.
  if (!sessionLifecycle.isCurrent(epoch)) {
    lastTokenForRetry = null;
    inMemorySessionSnapshot = null;
    await Promise.all([
      removeNativePreferenceOnly(PREF_TOKEN_KEY),
      removeNativePreferenceOnly(PREF_SESSION_KEY),
    ]);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCAL_SESSION_ACTIVE_KEY, 'false');
      } catch {
        // Ignore storage errors
      }
    }
    return false;
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_SESSION_ACTIVE_KEY, 'true');
    } catch {
      // Ignore storage quota errors
    }
  }
  return true;
}

export async function persistFirebaseUserSession(
  user: User,
  profile?: UserProfile,
  privateSettings?: UserPrivateSettings
): Promise<CachedSessionSnapshot | null> {
  if (!user || !user.emailVerified || sessionLifecycle.isSignedOut()) return null;
  const epoch = sessionLifecycle.captureEpoch();
  try {
    const token = await user.getIdToken();
    if (!sessionLifecycle.isCurrent(epoch)) return null;
    const snapshot: CachedSessionSnapshot = {
      token,
      uid: user.uid,
      email: user.email || '',
      emailVerified: true,
      cachedAtMs: Date.now(),
      ...(profile ? { profile } : {}),
      ...(privateSettings ? { privateSettings } : {}),
    };
    const committed = await saveCachedSession(snapshot, epoch);
    if (!committed || !sessionLifecycle.isCurrent(epoch)) return null;
    return snapshot;
  } catch (err) {
    console.warn('[LoomaSession] Failed persisting Firebase session:', err);
    return null;
  }
}

export async function syncRefreshedTokenToSessionCache(
  user: User
): Promise<string | null> {
  if (!user || !user.emailVerified || sessionLifecycle.isSignedOut()) return null;
  const epoch = sessionLifecycle.captureEpoch();
  try {
    const token = (await user.getIdToken()).trim();
    if (!token || !sessionLifecycle.isCurrent(epoch)) return null;
    const existing = await loadCachedSession();
    if (!sessionLifecycle.isCurrent(epoch)) return null;
    const snapshot: CachedSessionSnapshot = existing && existing.uid === user.uid
      ? {
          ...existing,
          token,
          email: user.email || existing.email,
          cachedAtMs: Date.now(),
        }
      : {
          token,
          uid: user.uid,
          email: user.email || '',
          emailVerified: true,
          cachedAtMs: Date.now(),
        };
    const committed = await saveCachedSession(snapshot, epoch);
    return committed && sessionLifecycle.isCurrent(epoch) ? token : null;
  } catch (err) {
    console.warn('[LoomaSession] Failed syncing refreshed token:', err);
    return null;
  }
}

export async function clearCachedSession(): Promise<void> {
  // Synchronously advance session epoch and mark signed out BEFORE any await
  // so no in-flight persistence or background verification can write back tokens.
  sessionLifecycle.markSignedOut();
  lastTokenForRetry = null;
  inMemorySessionSnapshot = null;
  if (activeVerifyController) {
    activeVerifyController.abort();
    activeVerifyController = null;
  }
  activeVerifyPromise = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_SESSION_ACTIVE_KEY, 'false');
    } catch {
      // Ignore storage errors
    }
  }
  purgeLegacyLocalStorageTokens();
  await Promise.all([
    removeNativePreferenceOnly(PREF_TOKEN_KEY),
    removeNativePreferenceOnly(PREF_SESSION_KEY),
  ]);
  updateStatus({
    status: 'idle',
    errorKind: null,
    statusCode: null,
    message: null,
  });
}

async function resolveCurrentSessionToken(
  explicitToken?: string,
  forceRefresh: boolean = false,
  expectedEpoch?: number
): Promise<string | null> {
  const isStillCurrent = () =>
    !sessionLifecycle.isSignedOut() &&
    (expectedEpoch === undefined || sessionLifecycle.isCurrent(expectedEpoch));

  if (!isStillCurrent()) {
    return null;
  }

  if (!auth.currentUser) {
    await waitForAuthReady(4_000);
  }

  if (!isStillCurrent()) {
    return null;
  }

  try {
    if (auth.currentUser) {
      let tokenPromise: Promise<string | null>;
      if (forceRefresh) {
        tokenPromise = auth.currentUser.getIdToken(true);
      } else {
        const candidate = await Promise.race([
          auth.currentUser.getIdToken(false),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4_000)),
        ]);
        if (!isStillCurrent()) return null;
        if (candidate && candidate.trim() && isJwtExpiredOrExpiring(candidate.trim(), 60)) {
          tokenPromise = auth.currentUser.getIdToken(true);
        } else {
          tokenPromise = Promise.resolve(candidate);
        }
      }

      const freshToken = await Promise.race([
        tokenPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4_000)),
      ]);
      if (!isStillCurrent()) return null;
      if (freshToken && freshToken.trim()) {
        const cleanToken = freshToken.trim();
        lastTokenForRetry = cleanToken;
        if (auth.currentUser?.emailVerified) {
          void syncRefreshedTokenToSessionCache(auth.currentUser);
        } else if (isStillCurrent()) {
          await writeNativePreferenceOnly(PREF_TOKEN_KEY, cleanToken);
        }
        return cleanToken;
      }
    }
  } catch (err) {
    if (!isStillCurrent()) return null;
    const kind = classifySessionError({ error: err });
    if (kind === 'unauthorized') {
      throw new SessionHttpError({
        message: err instanceof Error ? err.message : 'Session expired.',
        status: 401,
        kind: 'unauthorized',
        code: (err as { code?: string })?.code,
      });
    }
    if (forceRefresh) {
      throw new SessionHttpError({
        message: err instanceof Error ? err.message : 'Unable to refresh session.',
        kind,
        code: (err as { code?: string })?.code,
      });
    }
  }

  if (!isStillCurrent()) {
    return null;
  }
  if (explicitToken && explicitToken.trim()) {
    return explicitToken.trim();
  }
  return await getCachedAuthToken();
}

export async function verifySessionInBackground(options?: {
  token?: string;
  force?: boolean;
}): Promise<SessionRetryResult<SessionVerificationPayload>> {
  if (sessionLifecycle.isSignedOut()) {
    return {
      ok: false,
      kind: 'unauthorized',
      status: 401,
      message: 'Session signed out.',
      attempts: 0,
    };
  }
  if (!options?.force && activeVerifyPromise) {
    return activeVerifyPromise;
  }

  if (options?.force && activeVerifyController) {
    activeVerifyController.abort();
    activeVerifyController = null;
    activeVerifyPromise = null;
  }

  const epoch = sessionLifecycle.captureEpoch();
  const controller = new AbortController();
  activeVerifyController = controller;

  const isStillCurrent = () =>
    sessionLifecycle.isCurrent(epoch) && !controller.signal.aborted;

  const url = buildApiUrl('/api/auth/session');

  const run = (async (): Promise<SessionRetryResult<SessionVerificationPayload>> => {
    try {
      let token: string | null = null;
      try {
        token = await resolveCurrentSessionToken(options?.token, false, epoch);
      } catch (tokenErr) {
        if (!isStillCurrent()) {
          return {
            ok: false,
            kind: 'unauthorized',
            status: 401,
            message: 'Session signed out.',
            attempts: 0,
          };
        }
        if (tokenErr instanceof SessionHttpError && tokenErr.kind === 'unauthorized') {
          logSessionRequestFailure({
            url,
            method: 'GET',
            attempt: 1,
            maxAttempts: 1,
            status: 401,
            kind: 'unauthorized',
            message: tokenErr.message,
          });
          updateStatus({
            status: 'unauthorized',
            errorKind: 'unauthorized',
            statusCode: 401,
            message: tokenErr.code || tokenErr.message,
            lastAttemptAtMs: Date.now(),
          });
          return {
            ok: false,
            kind: 'unauthorized',
            status: 401,
            message: tokenErr.message,
            attempts: 1,
          };
        }
      }

      if (!isStillCurrent()) {
        return {
          ok: false,
          kind: 'unauthorized',
          status: 401,
          message: 'Session signed out.',
          attempts: 0,
        };
      }

      if (!token) {
        updateStatus({
          status: 'idle',
          errorKind: null,
          statusCode: null,
          message: null,
        });
        return {
          ok: false,
          kind: 'unauthorized',
          status: 401,
          message: 'No cached session token available.',
          attempts: 1,
        };
      }

      lastTokenForRetry = token;

      // Fast offline short-circuit if network explicitly reports disconnected
      try {
        const net = await Network.getStatus();
        if (!isStillCurrent()) {
          return {
            ok: false,
            kind: 'unauthorized',
            status: 401,
            message: 'Session signed out.',
            attempts: 0,
          };
        }
        if (net && net.connected === false) {
          logSessionRequestFailure({
            url,
            method: 'GET',
            attempt: 1,
            maxAttempts: SESSION_MAX_RETRIES + 1,
            status: 0,
            kind: 'network',
            message: 'Device reports offline network status.',
          });
          updateStatus({
            status: 'offline',
            isOffline: true,
            errorKind: 'network',
            statusCode: 0,
            message: "You're offline. Retrying...",
            lastAttemptAtMs: Date.now(),
          });
          return {
            ok: false,
            kind: 'network',
            status: 0,
            message: 'Device is offline.',
            attempts: 1,
          };
        }
      } catch {
        if (!isStillCurrent()) {
          return {
            ok: false,
            kind: 'unauthorized',
            status: 401,
            message: 'Session signed out.',
            attempts: 0,
          };
        }
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          updateStatus({
            status: 'offline',
            isOffline: true,
            errorKind: 'network',
            statusCode: 0,
            message: "You're offline. Retrying...",
            lastAttemptAtMs: Date.now(),
          });
          return {
            ok: false,
            kind: 'network',
            status: 0,
            message: 'Device is offline.',
            attempts: 1,
          };
        }
      }

      if (!isStillCurrent()) {
        return {
          ok: false,
          kind: 'unauthorized',
          status: 401,
          message: 'Session signed out.',
          attempts: 0,
        };
      }

      updateStatus({
        status: 'verifying',
        isOffline: false,
        errorKind: null,
        statusCode: null,
        lastAttemptAtMs: Date.now(),
      });

      const result = await retrySessionRequest<SessionVerificationPayload>(
        async (attemptSignal) => {
          return await verifySessionAttemptWithRefresh({
            resolveToken: async (forceRefresh) => {
              if (!isStillCurrent()) return null;
              const resolved = await resolveCurrentSessionToken(
                forceRefresh ? undefined : (lastTokenForRetry ?? options?.token ?? token),
                forceRefresh,
                epoch
              );
              if (resolved && isStillCurrent()) {
                lastTokenForRetry = resolved;
              }
              return isStillCurrent() ? resolved : null;
            },
            fetchSession: async (bearerToken) =>
              await fetch(url, {
                method: 'GET',
                signal: attemptSignal,
                headers: {
                  Accept: 'application/json',
                  Authorization: `Bearer ${bearerToken}`,
                },
              }),
            hasActiveAuthUser: () => Boolean(auth.currentUser) && isStillCurrent(),
          });
        },
        {
          url,
          method: 'GET',
          timeoutMs: SESSION_REQUEST_TIMEOUT_MS,
          maxRetries: SESSION_MAX_RETRIES,
          backoffMs: SESSION_BACKOFF_MS,
          signal: controller.signal,
          onAttemptError: (info) => {
            if (!isStillCurrent()) return;
            logSessionRequestFailure(info);
            if (info.kind === 'network') {
              updateStatus({
                status: 'offline',
                isOffline:
                  typeof navigator !== 'undefined' && navigator.onLine === false,
                errorKind: 'network',
                statusCode: info.status ?? null,
                message: "You're offline. Retrying...",
                lastAttemptAtMs: Date.now(),
              });
            }
          },
        }
      );

      if (!isStillCurrent()) {
        return {
          ok: false,
          kind: 'unauthorized',
          status: 401,
          message: 'Session signed out.',
          attempts: result.attempts,
        };
      }

      if (result.ok) {
        updateStatus({
          status: 'verified',
          isOffline: false,
          errorKind: null,
          statusCode: 200,
          message: null,
          lastVerifiedAtMs: Date.now(),
        });
        return result;
      }

      if (result.kind === 'unauthorized') {
        updateStatus({
          status: 'unauthorized',
          isOffline: false,
          errorKind: 'unauthorized',
          statusCode: result.status ?? 401,
          message: result.message,
          lastAttemptAtMs: Date.now(),
        });
      } else if (result.kind === 'server') {
        updateStatus({
          status: 'server_error',
          isOffline: false,
          errorKind: 'server',
          statusCode: result.status ?? 500,
          message: 'Something went wrong',
          lastAttemptAtMs: Date.now(),
        });
      } else {
        updateStatus({
          status: 'offline',
          isOffline: true,
          errorKind: 'network',
          statusCode: result.status ?? null,
          message: "You're offline. Retrying...",
          lastAttemptAtMs: Date.now(),
        });
      }

      return result;
    } catch (unexpected) {
      if (!isStillCurrent()) {
        return {
          ok: false,
          kind: 'unauthorized',
          status: 401,
          message: 'Session signed out.',
          attempts: 0,
        };
      }
      const msg =
        unexpected instanceof Error ? unexpected.message : 'Session check failed.';
      const kind = classifySessionError({ error: unexpected });
      logSessionRequestFailure({
        url,
        method: 'GET',
        attempt: 1,
        maxAttempts: 1,
        kind,
        message: msg,
      });
      updateStatus({
        status: kind === 'unauthorized' ? 'unauthorized' : kind === 'server' ? 'server_error' : 'offline',
        isOffline: kind === 'network',
        errorKind: kind,
        statusCode: kind === 'unauthorized' ? 401 : null,
        message:
          kind === 'server'
            ? 'Something went wrong'
            : kind === 'network'
              ? "You're offline. Retrying..."
              : msg,
        lastAttemptAtMs: Date.now(),
      });
      return {
        ok: false,
        kind,
        message: msg,
        attempts: 1,
      };
    } finally {
      if (activeVerifyController === controller) {
        activeVerifyController = null;
        activeVerifyPromise = null;
      }
    }
  })();

  activeVerifyPromise = run;
  return run;
}

export function startSessionNetworkMonitor(options?: {
  onReconnect?: () => void;
}): () => void {
  if (networkWatchStarted) {
    return () => {};
  }
  networkWatchStarted = true;

  let removed = false;
  let pluginHandle: { remove: () => Promise<void> } | null = null;

  const handleOnline = () => {
    const wasOffline = currentStatus.isOffline || currentStatus.status === 'offline';
    const hasSessionToVerify =
      !sessionLifecycle.isSignedOut() &&
      (lastTokenForRetry !== null || auth.currentUser !== null);
    if (wasOffline && hasSessionToVerify) {
      updateStatus({
        isOffline: false,
        message: "You're offline. Retrying...",
      });
      options?.onReconnect?.();
      if (!activeVerifyPromise) {
        void verifySessionInBackground();
      }
    } else {
      updateStatus({
        isOffline: false,
        ...(currentStatus.status === 'offline' ? { status: 'idle', message: null } : {}),
      });
    }
  };

  const handleOffline = () => {
    const hasSession = !sessionLifecycle.isSignedOut() && Boolean(lastTokenForRetry);
    updateStatus({
      status: hasSession ? 'offline' : currentStatus.status,
      isOffline: true,
      errorKind: hasSession ? 'network' : currentStatus.errorKind,
      message: "You're offline. Retrying...",
    });
  };

  void Network.getStatus()
    .then((status) => {
      if (removed) return;
      if (!status.connected) {
        handleOffline();
      } else if (currentStatus.isOffline) {
        handleOnline();
      }
    })
    .catch(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        handleOffline();
      }
    });

  void Network.addListener('networkStatusChange', (status) => {
    if (removed) return;
    if (status.connected) {
      handleOnline();
    } else {
      handleOffline();
    }
  })
    .then((handle) => {
      if (removed) {
        void handle.remove().catch(() => {});
      } else {
        pluginHandle = handle;
      }
    })
    .catch(() => {
      // Web fallback listeners below still monitor online/offline events
    });

  if (typeof window !== 'undefined') {
    if (window.navigator?.onLine === false) {
      handleOffline();
    }
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
  }

  return () => {
    removed = true;
    networkWatchStarted = false;
    if (pluginHandle) {
      void pluginHandle.remove().catch(() => {});
      pluginHandle = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    }
  };
}

registerLinkPreviewAuthTokenProvider(() => resolveCurrentSessionToken());

