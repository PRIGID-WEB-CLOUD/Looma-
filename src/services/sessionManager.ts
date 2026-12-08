import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import type { User } from 'firebase/auth';
import type { UserPrivateSettings, UserProfile } from '../types/social';
import { auth } from './firebase';
import {
  buildApiUrl,
  classifySessionError,
  parseCachedSessionSnapshot,
  retrySessionRequest,
  serializeCachedSessionSnapshot,
  SESSION_BACKOFF_MS,
  SESSION_MAX_RETRIES,
  SESSION_REQUEST_TIMEOUT_MS,
  SessionHttpError,
  type BackgroundSessionState,
  type CachedSessionSnapshot,
  type SessionErrorKind,
  type SessionRetryResult,
} from '../utils/sessionLogic';

const PREF_SESSION_KEY = 'looma_cached_session_v1';
const PREF_TOKEN_KEY = 'looma_auth_token_v1';
const LOCAL_SESSION_ACTIVE_KEY = 'looma_session_active_v1';

export interface SessionVerificationPayload {
  ok: boolean;
  authenticated: boolean;
  uid: string;
  email: string;
  emailVerified: boolean;
}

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
let activeVerifyPromise: Promise<SessionRetryResult<SessionVerificationPayload>> | null =
  null;
let activeVerifyController: AbortController | null = null;
let networkWatchStarted = false;
let lastTokenForRetry: string | null = null;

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
  console.error(
    `[LoomaSession] ${info.method} ${info.url} failed (attempt ${info.attempt}/${info.maxAttempts}, status=${statusLabel}, kind=${info.kind}): ${info.message}`
  );
}

async function readPreferenceSafe(key: string): Promise<string | null> {
  try {
    const res = await Preferences.get({ key });
    if (typeof res?.value === 'string' && res.value.trim()) {
      return res.value;
    }
  } catch (err) {
    console.warn(`[LoomaSession] Preferences.get(${key}) failed:`, err);
  }

  if (typeof window !== 'undefined') {
    try {
      const localVal = window.localStorage.getItem(key);
      if (localVal && localVal.trim()) {
        return localVal;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return null;
}

async function writePreferenceSafe(key: string, value: string): Promise<void> {
  try {
    await Preferences.set({ key, value });
  } catch (err) {
    console.warn(`[LoomaSession] Preferences.set(${key}) failed:`, err);
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore quota errors cleanly
    }
  }
}

async function removePreferenceSafe(key: string): Promise<void> {
  try {
    await Preferences.remove({ key });
  } catch (err) {
    console.warn(`[LoomaSession] Preferences.remove(${key}) failed:`, err);
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }
}

export async function loadCachedSession(): Promise<CachedSessionSnapshot | null> {
  try {
    const [rawSession, rawToken] = await Promise.all([
      readPreferenceSafe(PREF_SESSION_KEY),
      readPreferenceSafe(PREF_TOKEN_KEY),
    ]);
    return parseCachedSessionSnapshot(rawSession, rawToken);
  } catch (err) {
    console.warn('[LoomaSession] Failed loading cached session:', err);
    return null;
  }
}

export async function getCachedAuthToken(): Promise<string | null> {
  const token = await readPreferenceSafe(PREF_TOKEN_KEY);
  return token ? token.trim() : null;
}

export async function saveCachedSession(
  snapshot: CachedSessionSnapshot
): Promise<void> {
  lastTokenForRetry = snapshot.token;
  await Promise.all([
    writePreferenceSafe(PREF_TOKEN_KEY, snapshot.token),
    writePreferenceSafe(
      PREF_SESSION_KEY,
      serializeCachedSessionSnapshot(snapshot)
    ),
  ]);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_SESSION_ACTIVE_KEY, 'true');
    } catch {
      // Ignore storage quota errors
    }
  }
}

export async function persistFirebaseUserSession(
  user: User,
  profile?: UserProfile,
  privateSettings?: UserPrivateSettings
): Promise<CachedSessionSnapshot | null> {
  if (!user || !user.emailVerified) return null;
  try {
    const token = await user.getIdToken();
    const snapshot: CachedSessionSnapshot = {
      token,
      uid: user.uid,
      email: user.email || '',
      emailVerified: true,
      cachedAtMs: Date.now(),
      ...(profile ? { profile } : {}),
      ...(privateSettings ? { privateSettings } : {}),
    };
    await saveCachedSession(snapshot);
    return snapshot;
  } catch (err) {
    console.warn('[LoomaSession] Failed persisting Firebase session:', err);
    return null;
  }
}

export async function clearCachedSession(): Promise<void> {
  lastTokenForRetry = null;
  if (activeVerifyController) {
    activeVerifyController.abort();
    activeVerifyController = null;
  }
  activeVerifyPromise = null;
  await Promise.all([
    removePreferenceSafe(PREF_TOKEN_KEY),
    removePreferenceSafe(PREF_SESSION_KEY),
  ]);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_SESSION_ACTIVE_KEY, 'false');
    } catch {
      // Ignore storage errors
    }
  }
  updateStatus({
    status: 'idle',
    errorKind: null,
    statusCode: null,
    message: null,
  });
}

async function resolveCurrentSessionToken(explicitToken?: string): Promise<string | null> {
  if (explicitToken && explicitToken.trim()) {
    return explicitToken.trim();
  }
  try {
    if (auth.currentUser) {
      const freshToken = await Promise.race([
        auth.currentUser.getIdToken(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 4_000)),
      ]);
      if (freshToken && freshToken.trim()) {
        await writePreferenceSafe(PREF_TOKEN_KEY, freshToken.trim());
        return freshToken.trim();
      }
    }
  } catch (err) {
    const kind = classifySessionError({ error: err });
    if (kind === 'unauthorized') {
      throw new SessionHttpError({
        message: err instanceof Error ? err.message : 'Session expired.',
        status: 401,
        kind: 'unauthorized',
        code: (err as { code?: string })?.code,
      });
    }
  }

  return await getCachedAuthToken();
}

export async function verifySessionInBackground(options?: {
  token?: string;
  force?: boolean;
}): Promise<SessionRetryResult<SessionVerificationPayload>> {
  if (!options?.force && activeVerifyPromise) {
    return activeVerifyPromise;
  }

  if (options?.force && activeVerifyController) {
    activeVerifyController.abort();
    activeVerifyController = null;
    activeVerifyPromise = null;
  }

  const controller = new AbortController();
  activeVerifyController = controller;

  const url = buildApiUrl('/api/auth/session');

  const run = (async (): Promise<SessionRetryResult<SessionVerificationPayload>> => {
    try {
      let token: string | null = null;
      try {
        token = await resolveCurrentSessionToken(options?.token);
      } catch (tokenErr) {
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
            message: tokenErr.message,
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

      updateStatus({
        status: 'verifying',
        isOffline: false,
        errorKind: null,
        statusCode: null,
        lastAttemptAtMs: Date.now(),
      });

      const result = await retrySessionRequest<SessionVerificationPayload>(
        async (attemptSignal) => {
          const activeToken =
            (await resolveCurrentSessionToken(lastTokenForRetry ?? undefined)) || token;
          const res = await fetch(url, {
            method: 'GET',
            signal: attemptSignal,
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${activeToken}`,
            },
          });

          if (!res.ok) {
            let errText = `HTTP ${res.status}`;
            try {
              const payload = (await res.json()) as { error?: string };
              if (payload?.error) errText = payload.error;
            } catch {
              // Ignore non-JSON error body
            }
            const kind = classifySessionError({ status: res.status, error: errText });
            throw new SessionHttpError({
              message: errText,
              status: res.status,
              kind,
            });
          }

          const data = (await res.json()) as SessionVerificationPayload;
          if (!data || data.authenticated !== true) {
            throw new SessionHttpError({
              message: 'Session verification returned unauthenticated state.',
              status: 401,
              kind: 'unauthorized',
            });
          }
          return data;
        },
        {
          url,
          method: 'GET',
          timeoutMs: SESSION_REQUEST_TIMEOUT_MS,
          maxRetries: SESSION_MAX_RETRIES,
          backoffMs: SESSION_BACKOFF_MS,
          signal: controller.signal,
          onAttemptError: (info) => {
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
    if (wasOffline) {
      updateStatus({
        isOffline: false,
        message: "You're offline. Retrying...",
      });
      options?.onReconnect?.();
      void verifySessionInBackground({ force: true });
    } else {
      updateStatus({ isOffline: false });
    }
  };

  const handleOffline = () => {
    updateStatus({
      status: lastTokenForRetry ? 'offline' : currentStatus.status,
      isOffline: true,
      errorKind: lastTokenForRetry ? 'network' : currentStatus.errorKind,
      message: "You're offline. Retrying...",
    });
  };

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
