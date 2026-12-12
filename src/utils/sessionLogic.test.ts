import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApiUrl,
  classifySessionError,
  createSessionLifecycleGuard,
  DEFAULT_API_BASE_URL,
  isJwtExpiredOrExpiring,
  parseCachedSessionSnapshot,
  resolveApiBaseUrl,
  retrySessionRequest,
  serializeCachedSessionSnapshot,
  SESSION_BACKOFF_MS,
  SESSION_REQUEST_TIMEOUT_MS,
  SessionHttpError,
  shouldForceSignOutOnBackgroundStatus,
  verifySessionAttemptWithRefresh,
} from './sessionLogic';

function makeUnsignedJwtWithExp(expSec: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: 'u1', exp: expSec })).toString('base64url');
  return `${header}.${payload}.signature`;
}

test('resolveApiBaseUrl and buildApiUrl target production Worker URL from Capacitor native origins and keep relative URLs on web', () => {
  assert.equal(
    resolveApiBaseUrl({ origin: 'https://looma.prigidcollection.workers.dev', isNativePlatform: false }),
    ''
  );
  assert.equal(
    resolveApiBaseUrl({ origin: 'https://looma.prigidcollection.workers.dev', isNativePlatform: true }),
    ''
  );
  assert.equal(
    resolveApiBaseUrl({ origin: 'https://localhost', protocol: 'https:', isNativePlatform: true }),
    DEFAULT_API_BASE_URL
  );
  assert.equal(
    resolveApiBaseUrl({ origin: 'capacitor://localhost', protocol: 'capacitor:', isNativePlatform: true }),
    DEFAULT_API_BASE_URL
  );
  assert.equal(
    buildApiUrl('/api/auth/session', { origin: 'https://localhost', protocol: 'https:', isNativePlatform: true }),
    `${DEFAULT_API_BASE_URL}/api/auth/session`
  );
  assert.equal(
    buildApiUrl('/api/auth/session', { origin: 'https://looma.prigidcollection.workers.dev', isNativePlatform: false }),
    '/api/auth/session'
  );
});

test('parseCachedSessionSnapshot validates required token shape, uid, and verified flag cleanly', () => {
  const validSnapshot = {
    token: 'header.payload.signature',
    uid: 'user_123',
    email: 'alex@looma.app',
    emailVerified: true,
    cachedAtMs: 1_760_000_000_000,
    profile: {
      uid: 'user_123',
      displayName: 'Alex Mercer',
      handle: 'alex.m',
      avatarUrl: '',
      bio: '',
      location: '',
      interests: [],
      followersCount: 0,
      followingCount: 0,
      onboardingCompleted: true,
      createdAtMs: 1,
      updatedAtMs: 1,
    },
  };

  const parsed = parseCachedSessionSnapshot(serializeCachedSessionSnapshot(validSnapshot));
  assert.ok(parsed);
  assert.equal(parsed?.uid, 'user_123');
  assert.equal(parsed?.token, 'header.payload.signature');
  assert.equal(parsed?.profile?.displayName, 'Alex Mercer');

  assert.equal(parseCachedSessionSnapshot(null), null);
  assert.equal(parseCachedSessionSnapshot('{bad json'), null);
  assert.equal(
    parseCachedSessionSnapshot(
      JSON.stringify({ ...validSnapshot, token: 'malformed-token' })
    ),
    null
  );
  assert.equal(
    parseCachedSessionSnapshot(
      JSON.stringify({ ...validSnapshot, emailVerified: false })
    ),
    null
  );
});

test('classifySessionError cleanly distinguishes 401/expired, network/timeout, and 5xx server errors', () => {
  assert.equal(classifySessionError({ status: 401 }), 'unauthorized');
  assert.equal(
    classifySessionError({ code: 'auth/user-token-expired' }),
    'unauthorized'
  );
  assert.equal(
    classifySessionError({ error: { code: 'auth/id-token-revoked' } }),
    'unauthorized'
  );
  assert.equal(classifySessionError({ status: 500 }), 'server');
  assert.equal(classifySessionError({ status: 503 }), 'server');
  assert.equal(classifySessionError({ status: 0 }), 'network');
  assert.equal(
    classifySessionError({ error: new DOMException('Aborted', 'AbortError') }),
    'network'
  );
  assert.equal(
    classifySessionError({ error: new TypeError('Failed to fetch') }),
    'network'
  );
});

test('retrySessionRequest enforces 8-10s default timeout, retries 3 times with 1s/2s/4s backoff, and stops immediately on 401', async () => {
  assert.ok(SESSION_REQUEST_TIMEOUT_MS >= 8_000 && SESSION_REQUEST_TIMEOUT_MS <= 10_000);
  assert.deepEqual(SESSION_BACKOFF_MS, [1_000, 2_000, 4_000]);

  const recordedDelays: number[] = [];
  const loggedAttempts: number[] = [];
  let callCount = 0;

  // 1. Fails 4 times (initial + 3 retries) with 5xx server error -> uses 1s, 2s, 4s delays
  const serverFail = await retrySessionRequest(
    async () => {
      callCount += 1;
      throw new SessionHttpError({
        status: 502,
        kind: 'server',
        message: 'Bad Gateway',
      });
    },
    {
      url: 'https://looma.prigidcollection.workers.dev/api/auth/session',
      timeoutMs: 100,
      maxRetries: 3,
      backoffMs: SESSION_BACKOFF_MS,
      sleep: async (ms) => {
        recordedDelays.push(ms);
      },
      onAttemptError: (info) => {
        loggedAttempts.push(info.attempt);
      },
    }
  );

  assert.equal(callCount, 4);
  assert.deepEqual(recordedDelays, [1_000, 2_000, 4_000]);
  assert.deepEqual(loggedAttempts, [1, 2, 3, 4]);
  assert.equal(serverFail.ok, false);
  if (!serverFail.ok) {
    assert.equal(serverFail.kind, 'server');
    assert.equal(serverFail.status, 502);
  }

  // 2. Stops immediately without retrying on 401 unauthorized
  let unauthCalls = 0;
  const unauthRes = await retrySessionRequest(
    async () => {
      unauthCalls += 1;
      throw new SessionHttpError({
        status: 401,
        kind: 'unauthorized',
        message: 'Authentication token has expired.',
      });
    },
    {
      url: 'https://looma.prigidcollection.workers.dev/api/auth/session',
      timeoutMs: 100,
      maxRetries: 3,
      sleep: async () => {
        throw new Error('Should not sleep on 401');
      },
    }
  );
  assert.equal(unauthCalls, 1);
  assert.equal(unauthRes.ok, false);
  if (!unauthRes.ok) {
    assert.equal(unauthRes.kind, 'unauthorized');
    assert.equal(unauthRes.status, 401);
  }

  // 3. Aborts hanging requests with timeout rather than hanging forever
  let timeoutCalls = 0;
  const timedOut = await retrySessionRequest(
    async (signal) => {
      timeoutCalls += 1;
      await new Promise<void>((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
          once: true,
        });
      });
      return 'never';
    },
    {
      url: 'https://looma.prigidcollection.workers.dev/api/auth/session',
      timeoutMs: 20,
      maxRetries: 1,
      sleep: async () => {},
    }
  );
  assert.equal(timeoutCalls, 2);
  assert.equal(timedOut.ok, false);
  if (!timedOut.ok) {
    assert.equal(timedOut.kind, 'network');
  }
});

test('isJwtExpiredOrExpiring accurately detects expired and near-expiry JWTs', () => {
  const nowSec = 1_760_000_000;
  const expired = makeUnsignedJwtWithExp(nowSec - 120);
  const nearExpiry = makeUnsignedJwtWithExp(nowSec + 30);
  const fresh = makeUnsignedJwtWithExp(nowSec + 1800);

  assert.equal(isJwtExpiredOrExpiring(expired, 60, nowSec), true);
  assert.equal(isJwtExpiredOrExpiring(nearExpiry, 60, nowSec), true);
  assert.equal(isJwtExpiredOrExpiring(fresh, 60, nowSec), false);
});

test('verifySessionAttemptWithRefresh silently refreshes expired token on 401 when auth user exists and keeps session alive', async () => {
  const sentTokens: string[] = [];
  const verified = await verifySessionAttemptWithRefresh({
    resolveToken: async (forceRefresh) =>
      forceRefresh ? 'fresh.jwt.token' : 'stale.jwt.token',
    hasActiveAuthUser: () => true,
    fetchSession: async (token) => {
      sentTokens.push(token);
      if (token === 'stale.jwt.token') {
        return {
          ok: false,
          status: 401,
          json: async () => ({ error: 'Authentication token has expired.' }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          authenticated: true,
          uid: 'user_123',
          email: 'alex@looma.app',
          emailVerified: true,
        }),
      };
    },
  });

  assert.deepEqual(sentTokens, ['stale.jwt.token', 'fresh.jwt.token']);
  assert.equal(verified.authenticated, true);
  assert.equal(verified.uid, 'user_123');
});

test('verifySessionAttemptWithRefresh fails with unauthorized only when refresh is rejected or no active auth user exists, and preserves session on 503', async () => {
  await assert.rejects(
    verifySessionAttemptWithRefresh({
      resolveToken: async () => 'stale.jwt.token',
      hasActiveAuthUser: () => false,
      fetchSession: async () => ({
        ok: false,
        status: 401,
        json: async () => ({ error: 'Authentication token has expired.' }),
      }),
    }),
    (err: unknown) => err instanceof SessionHttpError && err.kind === 'unauthorized'
  );

  await assert.rejects(
    verifySessionAttemptWithRefresh({
      resolveToken: async (forceRefresh) =>
        forceRefresh ? 'fresh.jwt.token' : 'stale.jwt.token',
      hasActiveAuthUser: () => true,
      fetchSession: async () => ({
        ok: false,
        status: 503,
        json: async () => ({ error: 'Firebase account verification temporarily unavailable.' }),
      }),
    }),
    (err: unknown) => err instanceof SessionHttpError && err.kind === 'server' && err.status === 503
  );
});

test('createSessionLifecycleGuard prevents in-flight writes from committing after explicit logout and allows fresh sign-in afterwards', () => {
  const guard = createSessionLifecycleGuard();
  assert.equal(guard.isSignedOut(), false);

  const inFlightEpoch = guard.captureEpoch();
  assert.equal(guard.isCurrent(inFlightEpoch), true);

  // User clicks Log Out while token persistence is in flight
  const loggedOutEpoch = guard.markSignedOut();
  assert.equal(guard.isSignedOut(), true);
  assert.notEqual(loggedOutEpoch, inFlightEpoch);
  assert.equal(guard.isCurrent(inFlightEpoch), false);
  assert.equal(guard.isCurrent(loggedOutEpoch), false);

  // User signs back in later -> new epoch is valid, old epoch remains invalid
  const freshSessionEpoch = guard.beginSession();
  assert.equal(guard.isSignedOut(), false);
  assert.equal(guard.isCurrent(inFlightEpoch), false);
  assert.equal(guard.isCurrent(loggedOutEpoch), false);
  assert.equal(guard.isCurrent(freshSessionEpoch), true);
});

test('shouldForceSignOutOnBackgroundStatus keeps users signed in across transient 401/network errors and only forces sign-out on disabled/deleted accounts', () => {
  assert.equal(
    shouldForceSignOutOnBackgroundStatus({ message: 'Authentication token has expired.' }),
    false
  );
  assert.equal(
    shouldForceSignOutOnBackgroundStatus({ errorCode: 'auth/user-token-expired' }),
    false
  );
  assert.equal(
    shouldForceSignOutOnBackgroundStatus({ message: "You're offline. Retrying..." }),
    false
  );
  assert.equal(
    shouldForceSignOutOnBackgroundStatus({ errorCode: 'auth/user-disabled' }),
    true
  );
  assert.equal(
    shouldForceSignOutOnBackgroundStatus({ message: 'Firebase: auth/user-not-found' }),
    true
  );
});

