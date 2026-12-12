import type { UserPrivateSettings, UserProfile } from '../types/social';

export const DEFAULT_API_BASE_URL = 'https://looma.prigidcollection.workers.dev';
export const SESSION_REQUEST_TIMEOUT_MS = 9_000;
export const SESSION_MAX_RETRIES = 3;
export const SESSION_BACKOFF_MS: readonly number[] = [1_000, 2_000, 4_000];

export type SessionErrorKind = 'unauthorized' | 'network' | 'server';

export type BackgroundSessionState =
  | 'idle'
  | 'verifying'
  | 'verified'
  | 'offline'
  | 'server_error'
  | 'unauthorized';

export interface CachedSessionSnapshot {
  token: string;
  uid: string;
  email: string;
  emailVerified: boolean;
  cachedAtMs: number;
  profile?: UserProfile;
  privateSettings?: UserPrivateSettings;
}

export interface ApiUrlContext {
  origin?: string;
  protocol?: string;
  isNativePlatform?: boolean;
  envBaseUrl?: string;
}

export function normalizeBaseUrl(rawUrl: string | null | undefined): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return '';
  }
}

export function resolveApiBaseUrl(context?: ApiUrlContext): string {
  const envFromImportMeta =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as unknown as { env?: Record<string, unknown> }).env?.VITE_API_BASE_URL ===
      'string'
      ? ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_API_BASE_URL ?? '')
      : '';

  const explicit = normalizeBaseUrl(context?.envBaseUrl ?? envFromImportMeta);
  if (explicit) {
    return explicit;
  }

  let origin = context?.origin;
  let protocol = context?.protocol;
  let isNative = context?.isNativePlatform;

  if (typeof window !== 'undefined') {
    if (origin === undefined) {
      origin = window.location?.origin || '';
    }
    if (protocol === undefined) {
      protocol = window.location?.protocol || '';
    }
    if (isNative === undefined) {
      const cap = (
        window as unknown as {
          Capacitor?: { isNativePlatform?: () => boolean };
        }
      ).Capacitor;
      isNative = Boolean(cap?.isNativePlatform?.());
    }
  }

  const normalizedProto = (protocol || '').toLowerCase();
  if (normalizedProto === 'capacitor:' || normalizedProto === 'ionic:') {
    return DEFAULT_API_BASE_URL;
  }

  if (isNative) {
    const cleanOrigin = normalizeBaseUrl(origin);
    if (cleanOrigin && cleanOrigin === DEFAULT_API_BASE_URL) {
      return '';
    }
    return DEFAULT_API_BASE_URL;
  }

  return '';
}

export function buildApiUrl(path: string, context?: ApiUrlContext): string {
  const trimmed = (path || '').trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const base = resolveApiBaseUrl(context);
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function isValidJwtShape(token: string): boolean {
  const trimmed = (token || '').trim();
  if (!trimmed) return false;
  const parts = trimmed.split('.');
  return parts.length === 3 && parts.every((part) => part.length > 0);
}

export function readJwtExpirationSec(token: string): number | null {
  if (!isValidJwtShape(token)) return null;
  try {
    const payloadSegment = token.trim().split('.')[1] || '';
    const base64 = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const jsonText =
      typeof atob === 'function'
        ? atob(padded)
        : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(jsonText) as { exp?: unknown };
    return typeof payload?.exp === 'number' && Number.isFinite(payload.exp)
      ? payload.exp
      : null;
  } catch {
    return null;
  }
}

export function isJwtExpiredOrExpiring(
  token: string,
  bufferSec: number = 60,
  nowSec: number = Math.floor(Date.now() / 1000)
): boolean {
  const exp = readJwtExpirationSec(token);
  if (exp === null) return false;
  return exp <= nowSec + Math.max(0, bufferSec);
}

export function parseCachedSessionSnapshot(
  raw: string | null | undefined,
  tokenOverride?: string | null
): CachedSessionSnapshot | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CachedSessionSnapshot>;
    const resolvedToken =
      typeof tokenOverride === 'string' && tokenOverride.trim()
        ? tokenOverride.trim()
        : typeof parsed.token === 'string'
          ? parsed.token.trim()
          : '';
    if (!isValidJwtShape(resolvedToken)) return null;
    if (typeof parsed.uid !== 'string' || !parsed.uid.trim()) return null;
    if (parsed.emailVerified !== true) return null;

    return {
      token: resolvedToken,
      uid: parsed.uid.trim(),
      email: typeof parsed.email === 'string' ? parsed.email.trim() : '',
      emailVerified: true,
      cachedAtMs:
        typeof parsed.cachedAtMs === 'number' && Number.isFinite(parsed.cachedAtMs)
          ? parsed.cachedAtMs
          : Date.now(),
      ...(parsed.profile && typeof parsed.profile === 'object'
        ? { profile: parsed.profile }
        : {}),
      ...(parsed.privateSettings && typeof parsed.privateSettings === 'object'
        ? { privateSettings: parsed.privateSettings }
        : {}),
    };
  } catch {
    return null;
  }
}

export function serializeCachedSessionSnapshot(
  snapshot: CachedSessionSnapshot
): string {
  return JSON.stringify(snapshot);
}

const UNAUTHORIZED_FIREBASE_CODES = new Set([
  'auth/user-token-expired',
  'auth/invalid-user-token',
  'auth/user-disabled',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-credential',
  'auth/user-not-found',
  'auth/token-expired',
]);

export function classifySessionError(input: {
  status?: number;
  code?: string;
  error?: unknown;
}): SessionErrorKind {
  if (input.status === 401) {
    return 'unauthorized';
  }

  if (typeof input.code === 'string') {
    const lowerCode = input.code.toLowerCase();
    if (UNAUTHORIZED_FIREBASE_CODES.has(lowerCode) || lowerCode === 'unauthorized') {
      return 'unauthorized';
    }
  }

  if (
    input.error &&
    typeof input.error === 'object' &&
    'code' in input.error &&
    typeof (input.error as { code?: unknown }).code === 'string'
  ) {
    const errCode = ((input.error as { code: string }).code || '').toLowerCase();
    if (UNAUTHORIZED_FIREBASE_CODES.has(errCode)) {
      return 'unauthorized';
    }
  }

  if (typeof input.status === 'number' && input.status >= 500 && input.status <= 599) {
    return 'server';
  }

  if (typeof input.status === 'number' && input.status === 0) {
    return 'network';
  }

  const msg =
    input.error instanceof Error
      ? input.error.message.toLowerCase()
      : typeof input.error === 'string'
        ? input.error.toLowerCase()
        : '';

  if (
    msg.includes('401') ||
    msg.includes('token has expired') ||
    msg.includes('invalid authentication token') ||
    msg.includes('user-token-expired') ||
    msg.includes('invalid-user-token') ||
    msg.includes('id-token-revoked')
  ) {
    return 'unauthorized';
  }

  return 'network';
}

export class SessionHttpError extends Error {
  readonly status?: number;
  readonly kind: SessionErrorKind;
  readonly code?: string;

  constructor(params: {
    message: string;
    status?: number;
    kind: SessionErrorKind;
    code?: string;
  }) {
    super(params.message);
    this.name = 'SessionHttpError';
    this.status = params.status;
    this.kind = params.kind;
    this.code = params.code;
  }
}

export interface SessionAttemptFailureInfo {
  url: string;
  method: string;
  attempt: number;
  maxAttempts: number;
  status?: number;
  kind: SessionErrorKind;
  message: string;
}

export type SessionRetryResult<T> =
  | {
      ok: true;
      data: T;
      attempts: number;
    }
  | {
      ok: false;
      kind: SessionErrorKind;
      status?: number;
      message: string;
      attempts: number;
    };

export interface RetrySessionRequestOptions {
  url: string;
  method?: string;
  timeoutMs?: number;
  maxRetries?: number;
  backoffMs?: readonly number[];
  signal?: AbortSignal;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  onAttemptError?: (info: SessionAttemptFailureInfo) => void;
}

function defaultAbortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      if (signal && onAbort) {
        signal.removeEventListener('abort', onAbort);
      }
      resolve();
    }, ms);
    const onAbort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

async function runSingleAttemptWithTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  outerSignal?: AbortSignal
): Promise<T> {
  if (outerSignal?.aborted) {
    throw new SessionHttpError({
      message: 'Session request aborted',
      kind: 'network',
      code: 'aborted',
    });
  }

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timedOut = false;

  const onOuterAbort = () => {
    controller.abort();
  };

  if (outerSignal) {
    outerSignal.addEventListener('abort', onOuterAbort, { once: true });
  }

  try {
    return await new Promise<T>((resolve, reject) => {
      let settled = false;
      const done = (fn: () => void) => {
        if (settled) return;
        settled = true;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        fn();
      };

      if (timeoutMs > 0 && Number.isFinite(timeoutMs)) {
        timer = setTimeout(() => {
          timedOut = true;
          controller.abort();
          done(() =>
            reject(
              new SessionHttpError({
                message: `Request timed out after ${timeoutMs}ms`,
                kind: 'network',
                code: 'timeout',
              })
            )
          );
        }, timeoutMs);
      }

      Promise.resolve()
        .then(() => operation(controller.signal))
        .then(
          (value) => done(() => resolve(value)),
          (err) => {
            if (timedOut) {
              done(() =>
                reject(
                  new SessionHttpError({
                    message: `Request timed out after ${timeoutMs}ms`,
                    kind: 'network',
                    code: 'timeout',
                  })
                )
              );
              return;
            }
            done(() => reject(err));
          }
        );
    });
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
    if (outerSignal) {
      outerSignal.removeEventListener('abort', onOuterAbort);
    }
  }
}

export async function retrySessionRequest<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  options: RetrySessionRequestOptions
): Promise<SessionRetryResult<T>> {
  const method = options.method ?? 'GET';
  const timeoutMs = options.timeoutMs ?? SESSION_REQUEST_TIMEOUT_MS;
  const maxRetries = Math.max(0, options.maxRetries ?? SESSION_MAX_RETRIES);
  const maxAttempts = maxRetries + 1;
  const backoffSchedule =
    options.backoffMs && options.backoffMs.length > 0
      ? options.backoffMs
      : SESSION_BACKOFF_MS;
  const sleep = options.sleep ?? defaultAbortableSleep;

  let lastKind: SessionErrorKind = 'network';
  let lastStatus: number | undefined;
  let lastMessage = 'Unable to verify session right now.';

  try {
    for (let attemptIndex = 0; attemptIndex < maxAttempts; attemptIndex += 1) {
      const attempt = attemptIndex + 1;
      try {
        const data = await runSingleAttemptWithTimeout(
          operation,
          timeoutMs,
          options.signal
        );
        return {
          ok: true,
          data,
          attempts: attempt,
        };
      } catch (err) {
        const status =
          err instanceof SessionHttpError
            ? err.status
            : typeof (err as { status?: unknown })?.status === 'number'
              ? (err as { status: number }).status
              : undefined;
        const code =
          err instanceof SessionHttpError
            ? err.code
            : typeof (err as { code?: unknown })?.code === 'string'
              ? (err as { code: string }).code
              : undefined;
        const message =
          err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : 'Network request failed';
        const kind =
          err instanceof SessionHttpError
            ? err.kind
            : classifySessionError({ status, code, error: err });

        lastKind = kind;
        lastStatus = status;
        lastMessage = message;

        options.onAttemptError?.({
          url: options.url,
          method,
          attempt,
          maxAttempts,
          status,
          kind,
          message,
        });

        if (kind === 'unauthorized' || options.signal?.aborted) {
          return {
            ok: false,
            kind,
            status,
            message,
            attempts: attempt,
          };
        }

        if (attemptIndex < maxRetries) {
          const delayMs =
            backoffSchedule[Math.min(attemptIndex, backoffSchedule.length - 1)] ??
            1_000;
          try {
            await sleep(delayMs, options.signal);
          } catch {
            return {
              ok: false,
              kind: 'network',
              status: lastStatus,
              message: 'Session retry interrupted.',
              attempts: attempt,
            };
          }
        }
      }
    }
  } catch (fatalErr) {
    lastMessage =
      fatalErr instanceof Error
        ? fatalErr.message
        : 'Unexpected session check failure.';
    lastKind = classifySessionError({ error: fatalErr });
  }

  return {
    ok: false,
    kind: lastKind,
    status: lastStatus,
    message: lastMessage,
    attempts: maxAttempts,
  };
}

export interface SessionVerificationResponsePayload {
  ok: boolean;
  authenticated: boolean;
  uid: string;
  email: string;
  emailVerified: boolean;
}

export async function verifySessionAttemptWithRefresh(params: {
  resolveToken: (forceRefresh: boolean) => Promise<string | null>;
  fetchSession: (token: string) => Promise<{
    ok: boolean;
    status: number;
    json: () => Promise<unknown>;
  }>;
  hasActiveAuthUser: () => boolean;
}): Promise<SessionVerificationResponsePayload> {
  const initialToken = await params.resolveToken(false);
  if (!initialToken || !initialToken.trim()) {
    throw new SessionHttpError({
      message: 'No cached session token available.',
      status: 401,
      kind: 'unauthorized',
    });
  }

  let res = await params.fetchSession(initialToken.trim());

  if (res.status === 401 && params.hasActiveAuthUser()) {
    const refreshedToken = await params.resolveToken(true);
    if (refreshedToken && refreshedToken.trim() && refreshedToken.trim() !== initialToken.trim()) {
      res = await params.fetchSession(refreshedToken.trim());
    }
  }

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

  const data = (await res.json()) as SessionVerificationResponsePayload;
  if (!data || data.authenticated !== true) {
    throw new SessionHttpError({
      message: 'Session verification returned unauthenticated state.',
      status: 401,
      kind: 'unauthorized',
    });
  }

  return data;
}

export interface SessionLifecycleGuard {
  getEpoch: () => number;
  captureEpoch: () => number;
  isCurrent: (epoch: number) => boolean;
  isSignedOut: () => boolean;
  markSignedOut: () => number;
  beginSession: () => number;
}

/**
 * Tracks monotonic session epochs so in-flight async token writes or
 * background session verifications can never resurrect a cleared session
 * after an explicit user logout.
 */
export function createSessionLifecycleGuard(): SessionLifecycleGuard {
  let epoch = 1;
  let signedOut = false;

  return {
    getEpoch: () => epoch,
    captureEpoch: () => epoch,
    isCurrent: (capturedEpoch: number) => !signedOut && capturedEpoch === epoch,
    isSignedOut: () => signedOut,
    markSignedOut: () => {
      signedOut = true;
      epoch += 1;
      return epoch;
    },
    beginSession: () => {
      signedOut = false;
      epoch += 1;
      return epoch;
    },
  };
}

const DEFINITIVE_ACCOUNT_REVOKED_CODES = new Set([
  'auth/user-disabled',
  'auth/user-not-found',
]);

/**
 * Users remain logged in until they explicitly log out themselves.
 * Only definitive Firebase account disablement/deletion should terminate
 * an active session automatically; transient network, 5xx, or stale cached
 * JWT 401 responses must not auto-logout the user.
 */
export function shouldForceSignOutOnBackgroundStatus(input: {
  errorCode?: string | null;
  message?: string | null;
}): boolean {
  const code = (input.errorCode || '').trim().toLowerCase();
  if (code && DEFINITIVE_ACCOUNT_REVOKED_CODES.has(code)) {
    return true;
  }
  const msg = (input.message || '').trim().toLowerCase();
  return (
    msg.includes('auth/user-disabled') ||
    msg.includes('auth/user-not-found')
  );
}

