import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildApiUrl,
  classifySessionError,
  DEFAULT_API_BASE_URL,
  parseCachedSessionSnapshot,
  resolveApiBaseUrl,
  retrySessionRequest,
  serializeCachedSessionSnapshot,
  SESSION_BACKOFF_MS,
  SESSION_REQUEST_TIMEOUT_MS,
  SessionHttpError,
} from './sessionLogic';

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
