import { Hono, type Context, type Next } from 'hono';

export interface Fetcher {
  fetch(input: RequestInfo | URL | Request, init?: RequestInit): Promise<Response>;
}

export interface R2ObjectMetadata {
  key: string;
  size: number;
  etag?: string;
  httpEtag?: string;
  uploaded: Date;
  httpMetadata?: {
    contentType?: string;
    cacheControl?: string;
  };
  customMetadata?: Record<string, string>;
}

export interface R2ObjectBody extends R2ObjectMetadata {
  body?: ReadableStream | null;
}

export interface R2Objects {
  objects: R2ObjectMetadata[];
  truncated?: boolean;
  cursor?: string;
}

export interface R2Bucket {
  head(key: string): Promise<R2ObjectMetadata | null>;
  get(
    key: string,
    options?: { range?: { offset?: number; length?: number } }
  ): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream | string | null | Blob,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    }
  ): Promise<R2ObjectMetadata | unknown>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: { prefix?: string; limit?: number; cursor?: string }): Promise<R2Objects>;
}

import firebaseAppletConfig from '../firebase-applet-config.json' with { type: 'json' };
import {
  FirebaseAuthLookupError,
  InMemoryRateLimiter,
  resolveAllowedCorsOrigin,
  signScopedHmacToken,
  verifyFirebaseIdTokenCrypto,
  verifyScopedHmacToken,
  type VerifiedAuthUser,
} from './utils/authLogic.ts';
import {
  buildCloudflareCallsUrl,
  cleanCallsEnvValue,
  extractCallsErrorMessage,
  formatCallsHeaders,
  isValidCallRoomId,
  isValidCallsSessionId,
  parseCallsConfig,
  parseIceServersConfig,
  parseTurnKeyConfig,
  resolveCallsIceServers,
  validateIceServersConfig,
  validateCallsClosePayload,
  validateCallsRenegotiatePayload,
  validateCallsTracksPayload,
} from './utils/callsLogic.ts';
import {
  buildStorageObjectKey,
  classifyR2BackendError,
  classifyUploadMime,
  isOwnedStorageKey,
  isValidStorageObjectKey,
  normalizeStorageFolder,
  parseHttpRangeHeader,
  parseR2Config,
  resolveConfiguredR2PublicUrl,
  resolveStorageCacheControl,
  resolveStoragePublicUrl,
  sniffMediaSignature,
  type R2Config,
} from './utils/storageLogic.ts';
import {
  buildCommerceUpstreamUrl,
  isBlockedPublicCommercePath,
  isCommerceSellerApiPath,
  parseCommerceConfig,
  requiresVerifiedBuyerAuth,
  resolveCommerceSsoRedirectUrl,
  resolveTenantForwardHeaders,
  sanitizeProxyHeaders,
} from './utils/commerceProxyLogic.ts';
import { resolveCountryOption } from './utils/countries.ts';
import {
  extractLinkMetadataFromHtml,
  fetchSafePublicUrl,
  isSafePublicPreviewUrl,
  type LinkPreviewMetadata,
} from './utils/linkPreviewLogic.ts';
import {
  ACTIVE_PROFILE_ID_HEADER,
  ACTIVE_PROFILE_TYPE_HEADER,
  authorizeActiveProfileHeader,
  type ActiveProfileType,
} from './utils/profileIsolation.ts';
import {
  ensureAutomatedSsoSecretProvisioned,
  loadLocalSecretFile,
} from './services/ssoSecretService.js';
import {
  AD_TOKEN_TTL_SECONDS,
  AdEventReplayGuard,
  buildLoomaPlacementSlots,
  deduplicateAds,
  extractCloudflareCountry,
  inferDeviceCategory,
  parseExcludeIdsParam,
  sanitizeServedAd,
  type AdEventType,
  type LoomaAdEventTokenPayload,
  type ServedAd,
} from './utils/adFeedLogic.ts';
import {
  openMobileAuthHandoff,
  sealMobileAuthHandoff,
} from './utils/mobileAuthHandoff.ts';
import {
  mergeCatalogTracks,
  parseFirestoreMusicTrackDoc,
  queryCatalogTracks,
  resolveBatchTracksForCountry,
  resolveSingleTrackForCountry,
  type FirestoreRestValue,
} from './utils/musicCatalogApiLogic.ts';
import type { MusicTrack } from './types/music.ts';
import {
  isValidPaymentReference,
  parseMonetizationConfigJson,
  resolveVerificationFee,
  serializeMonetizationConfigJson,
  validateMonetizationConfigInput,
  type MonetizationConfig,
} from './utils/monetizationLogic.ts';
import {
  REMOVED_MESSAGE_PLACEHOLDER,
  buildReportedMessageExcerpt,
  classifyAndSanitizeCommsMessage,
  isAllowedPublicAdminStorageKey,
  isCommsAuthorizedRole,
  isPrivateStoragePrefixOrKey,
  isSupportThreadMemberList,
  isValidFirestoreDocId,
  parseOfficialSupportUids,
  sanitizeCommsMessageText,
  validateCommsModerationAction,
  validateCommsReason,
  type RawChatMessageRecord,
} from './utils/commsPrivacyLogic.ts';

export interface WorkerEnv {
  ASSETS?: Fetcher;
  R2_BUCKET?: R2Bucket;
  MUSIC_R2_BUCKET?: R2Bucket;
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_API_KEY?: string;
  FIREBASE_DATABASE_ID?: string;
  ALLOWED_ORIGINS?: string;
  PUBLIC_APP_URL?: string;
  APP_URL?: string;
  LOOMA_APP_URL?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
  R2_PUBLIC_URL?: string;
  CLOUDFLARE_CALLS_APP_ID?: string;
  CLOUDFLARE_CALLS_APP_TOKEN?: string;
  CLOUDFLARE_TURN_KEY_ID?: string;
  CLOUDFLARE_TURN_KEY_TOKEN?: string;
  CALLS_STATE_SECRET?: string;
  TURN_URLS?: string;
  TURN_USERNAME?: string;
  TURN_CREDENTIAL?: string;
  GEMINI_API_KEY?: string;
  COMMERCE_API_URL?: string;
  COMMERCE_SERVICE?: Fetcher;
  COMMERCE_INTERNAL_SSO_SECRET?: string;
  COMMERCE_INTERNAL_SSO_PREVIOUS_SECRET?: string;
  LOOMA_ADS_SERVICE?: Fetcher;
  LOOMA_ADS_URL?: string;
  LOOMA_ADAPTER_KEY?: string;
  GOOGLE_MAPS_API_KEY?: string;
  VITE_GOOGLE_MAPS_API_KEY?: string;
  FCM_SERVICE_ACCOUNT_JSON?: string;
  LOOMA_SUPPORT_UID?: string;
  LOOMA_SUPPORT_NAME?: string;
}

async function fetchCommerceUpstream(
  env: WorkerEnv,
  url: string,
  init?: RequestInit
): Promise<Response> {
  if (env.COMMERCE_SERVICE) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname.endsWith('.workers.dev') || parsed.hostname === 'looma-commerce-api.internal') {
        const req = new Request(url, init);
        return (await env.COMMERCE_SERVICE.fetch(
          req as unknown as Parameters<Fetcher['fetch']>[0]
        )) as unknown as Response;
      }
    } catch {
      // Fall through to standard fetch on invalid URL
    }
  }
  return fetch(url, init);
}

type VerifiedActiveProfileContext = {
  profileType: ActiveProfileType;
  profileId: string;
  explicit: boolean;
  role?: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
};

type AppVariables = {
  authUser: VerifiedAuthUser;
  authToken: string;
  activeProfile: VerifiedActiveProfileContext;
};

interface CallsSessionBindingPayload {
  [key: string]: unknown;
  kind: 'calls-session';
  uid: string;
  callId: string;
  cfSessionId: string;
  exp: number;
}

interface UploadTicketPayload {
  [key: string]: unknown;
  kind: 'r2-upload';
  uid: string;
  key: string;
  contentType: string;
  expectedSize: number;
  maxBytes: number;
  jti: string;
  exp: number;
}

const rateLimiter = new InMemoryRateLimiter();
const adEventReplayGuard = new AdEventReplayGuard(10_000);
const consumedUploadTickets = new Map<string, number>();
const consumedMobileAuthHandoffs = new Map<string, number>();
const recentCallSessionCache = new Map<
  string,
  {
    sessionId: string;
    sessionToken: string;
    iceServers: RTCIceServer[];
    hasTurnConfigured: boolean;
    iceExpiresAtMs: number;
    expiresAtMs: number;
  }
>();

function getFirebaseSettings(env: WorkerEnv) {
  return {
    projectId: (env.FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId || '').trim(),
    apiKey: (env.FIREBASE_API_KEY || firebaseAppletConfig.apiKey || '').trim(),
    databaseId: (
      env.FIREBASE_DATABASE_ID ||
      firebaseAppletConfig.firestoreDatabaseId ||
      '(default)'
    ).trim(),
  };
}

async function deriveHmacSecret(env: WorkerEnv, domain: string): Promise<string> {
  const configured = cleanCallsEnvValue(env.CALLS_STATE_SECRET);
  if (configured) {
    return `${domain}:${configured}`;
  }
  const callsSecret = cleanCallsEnvValue(env.CLOUDFLARE_CALLS_APP_TOKEN);
  const r2Secret = cleanCallsEnvValue(env.R2_SECRET_ACCESS_KEY);
  const seed = `${domain}:${callsSecret}:${r2Secret}:${getFirebaseSettings(env).projectId}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateCryptoTokenHex(byteLen: number = 8): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getRateLimitClientKey(c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>): string {
  const authUser = c.get('authUser');
  if (authUser?.uid) return `uid:${authUser.uid}`;
  const ip =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown-ip';
  return `ip:${ip}`;
}

async function createS3FallbackClient(env: WorkerEnv): Promise<{
  client: import('@aws-sdk/client-s3').S3Client;
  config: R2Config;
  PutObjectCommand: typeof import('@aws-sdk/client-s3').PutObjectCommand;
  GetObjectCommand: typeof import('@aws-sdk/client-s3').GetObjectCommand;
  HeadObjectCommand: typeof import('@aws-sdk/client-s3').HeadObjectCommand;
  ListObjectsV2Command: typeof import('@aws-sdk/client-s3').ListObjectsV2Command;
  DeleteObjectCommand: typeof import('@aws-sdk/client-s3').DeleteObjectCommand;
  getSignedUrl: typeof import('@aws-sdk/s3-request-presigner').getSignedUrl;
} | null> {
  const parsed = parseR2Config(env);
  if (!parsed.configured || !parsed.config) return null;
  const s3Mod = await import('@aws-sdk/client-s3');
  const presignMod = await import('@aws-sdk/s3-request-presigner');
  const client = new s3Mod.S3Client({
    region: 'auto',
    endpoint: parsed.config.endpoint,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
      accessKeyId: parsed.config.accessKeyId,
      secretAccessKey: parsed.config.secretAccessKey,
    },
  });
  return {
    client,
    config: parsed.config,
    PutObjectCommand: s3Mod.PutObjectCommand,
    GetObjectCommand: s3Mod.GetObjectCommand,
    HeadObjectCommand: s3Mod.HeadObjectCommand,
    ListObjectsV2Command: s3Mod.ListObjectsV2Command,
    DeleteObjectCommand: s3Mod.DeleteObjectCommand,
    getSignedUrl: presignMod.getSignedUrl,
  };
}

function extractStringArrayField(
  fields: Record<string, { arrayValue?: { values?: Array<{ stringValue?: string }> } }> | undefined,
  fieldName: string
): string[] {
  const vals = fields?.[fieldName]?.arrayValue?.values;
  if (!Array.isArray(vals)) return [];
  return vals
    .map((entry) => (typeof entry?.stringValue === 'string' ? entry.stringValue : ''))
    .filter(Boolean);
}

async function verifyCallRoomMembership(
  env: WorkerEnv,
  callId: string,
  uid: string,
  idToken: string
): Promise<{ allowed: boolean; status: number; error?: string }> {
  const fb = getFirebaseSettings(env);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fb.projectId
  )}/databases/${encodeURIComponent(fb.databaseId)}/documents/calls/${encodeURIComponent(
    callId
  )}`;

  const fetchRoom = async () =>
    fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

  let res = await fetchRoom();
  if (res.status === 404) {
    // Allow brief Firestore write propagation window before failing closed
    await new Promise((r) => setTimeout(r, 150));
    res = await fetchRoom();
  }

  if (res.status === 403) {
    return {
      allowed: false,
      status: 403,
      error: 'Forbidden: you are not a participant of this call room.',
    };
  }
  if (res.status === 404) {
    return {
      allowed: false,
      status: 404,
      error: 'Call room not found or no longer active.',
    };
  }
  if (!res.ok) {
    return {
      allowed: false,
      status: 502,
      error: `Unable to verify call room membership (HTTP ${res.status}).`,
    };
  }

  const docData = (await res.json()) as {
    fields?: Record<
      string,
      {
        stringValue?: string;
        arrayValue?: { values?: Array<{ stringValue?: string }> };
      }
    >;
  };

  const memberIds = extractStringArrayField(docData.fields, 'memberIds');
  const statusVal = docData.fields?.status?.stringValue || '';

  if (!memberIds.includes(uid)) {
    return {
      allowed: false,
      status: 403,
      error: 'Forbidden: user is not a member of this call room.',
    };
  }
  if (statusVal === 'ended') {
    return {
      allowed: false,
      status: 409,
      error: 'This call room has already ended.',
    };
  }

  return { allowed: true, status: 200 };
}

async function verifyPodcastRoomMembership(
  env: WorkerEnv,
  roomId: string,
  uid: string,
  idToken: string
): Promise<{ allowed: boolean; status: number; error?: string }> {
  const fb = getFirebaseSettings(env);
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    fb.projectId
  )}/databases/${encodeURIComponent(fb.databaseId)}/documents/podcastRooms/${encodeURIComponent(
    roomId
  )}`;

  const fetchDoc = async (url: string) =>
    fetch(url, {
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });

  let roomRes = await fetchDoc(baseDocUrl);
  if (roomRes.status === 404) {
    await new Promise((r) => setTimeout(r, 150));
    roomRes = await fetchDoc(baseDocUrl);
  }

  if (roomRes.status === 403) {
    return {
      allowed: false,
      status: 403,
      error: 'Forbidden: you do not have access to this live audio room.',
    };
  }
  if (roomRes.status === 404) {
    return {
      allowed: false,
      status: 404,
      error: 'Live audio room not found or already ended.',
    };
  }
  if (!roomRes.ok) {
    return {
      allowed: false,
      status: 502,
      error: `Unable to verify live audio room (HTTP ${roomRes.status}).`,
    };
  }

  const roomData = (await roomRes.json()) as {
    fields?: Record<string, { stringValue?: string }>;
  };
  const statusVal = roomData.fields?.status?.stringValue || '';
  const hostUid = roomData.fields?.hostUid?.stringValue || '';

  if (statusVal !== 'live') {
    return {
      allowed: false,
      status: 409,
      error: 'This live audio room has already ended.',
    };
  }

  if (hostUid === uid) {
    return { allowed: true, status: 200 };
  }

  const participantUrl = `${baseDocUrl}/participants/${encodeURIComponent(uid)}`;
  let partRes = await fetchDoc(participantUrl);
  if (partRes.status === 404) {
    await new Promise((r) => setTimeout(r, 150));
    partRes = await fetchDoc(participantUrl);
  }
  if (partRes.status === 403 || partRes.status === 404) {
    return {
      allowed: false,
      status: 403,
      error: 'Join this live audio room before connecting audio.',
    };
  }
  if (!partRes.ok) {
    return {
      allowed: false,
      status: 502,
      error: `Unable to verify room participant status (HTTP ${partRes.status}).`,
    };
  }

  const partData = (await partRes.json()) as {
    fields?: Record<string, { stringValue?: string }>;
  };
  const partState = partData.fields?.state?.stringValue || '';
  if (partState !== 'joined') {
    return {
      allowed: false,
      status: 403,
      error: 'Participant is not actively joined in this live audio room.',
    };
  }

  return { allowed: true, status: 200 };
}

async function readUpstreamJson(cfRes: Response): Promise<Record<string, unknown>> {
  const rawText = await cfRes.text();
  if (!rawText.trim()) return {};
  try {
    const parsed = JSON.parse(rawText) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { raw: parsed };
  } catch {
    return { error: rawText.slice(0, 300) };
  }
}

export function createWorkerApp() {
  const app = new Hono<{ Bindings: WorkerEnv; Variables: AppVariables }>();

  // Security headers + strict CORS allowlist for /api/*
  app.use('/api/*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('X-Frame-Options', 'SAMEORIGIN');

    const reqOrigin = c.req.header('origin');
    const env = c.env || {};
    const configuredOrigins = [
      cleanCallsEnvValue(env.ALLOWED_ORIGINS),
      cleanCallsEnvValue(env.PUBLIC_APP_URL),
      cleanCallsEnvValue(env.APP_URL),
    ]
      .filter(Boolean)
      .join(',');

    const allowedOrigin = resolveAllowedCorsOrigin(
      reqOrigin,
      c.req.url,
      configuredOrigins
    );

    if (allowedOrigin) {
      c.header('Access-Control-Allow-Origin', allowedOrigin);
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header('Vary', 'Origin');
      c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      c.header(
        'Access-Control-Allow-Headers',
        'Authorization, Content-Type, X-Content-Type, X-Filename, X-Folder, X-Kind, X-Call-Session-Token, X-Idempotency-Key, X-Store-Id, X-Publishable-Key, X-Api-Key, X-Active-Profile-Id, X-Active-Profile-Type'
      );
    } else if (reqOrigin) {
      if (c.req.method === 'OPTIONS') {
        return c.json({ error: 'CORS origin denied.' }, 403);
      }
    }

    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204);
    }

    await next();
  });

  const validateAndAttachActiveProfile = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>,
    authUser: VerifiedAuthUser,
    authToken: string,
    requireExplicitHeader: boolean = false
  ): Promise<{ ok: true; profile: VerifiedActiveProfileContext } | { ok: false; response: Response }> => {
    const rawId = (c.req.header('x-active-profile-id') || '').trim();
    const rawType = (c.req.header('x-active-profile-type') || '').trim().toLowerCase();

    if (!rawId) {
      const baseRes = authorizeActiveProfileHeader({
        headerProfileId: '',
        headerProfileType: rawType,
        authenticatedUid: authUser.uid,
        requireExplicitHeader,
      });
      if (!baseRes.ok) {
        return { ok: false, response: c.json({ code: baseRes.code, error: baseRes.error }, baseRes.status) };
      }
      const profile: VerifiedActiveProfileContext = {
        profileType: baseRes.profileType,
        profileId: baseRes.profileId,
        explicit: baseRes.explicit,
      };
      c.set('activeProfile', profile);
      return { ok: true, profile };
    }

    const needsBusinessLookup =
      rawType === 'business' || (!rawType && rawId !== authUser.uid);

    if (needsBusinessLookup) {
      const membership = await verifyBusinessMembershipServer(
        c.env,
        rawId,
        authUser.uid,
        authToken
      );
      const authRes = authorizeActiveProfileHeader({
        headerProfileId: rawId,
        headerProfileType: rawType,
        authenticatedUid: authUser.uid,
        requireExplicitHeader,
        hasBusinessAccess: membership.ok,
      });
      if (!authRes.ok) {
        return {
          ok: false,
          response: c.json({ code: authRes.code, error: authRes.error }, authRes.status),
        };
      }
      const profile: VerifiedActiveProfileContext = {
        profileType: 'business',
        profileId: authRes.profileId,
        explicit: true,
        role: membership.ok ? membership.role : undefined,
      };
      c.set('activeProfile', profile);
      return { ok: true, profile };
    }

    const personalRes = authorizeActiveProfileHeader({
      headerProfileId: rawId,
      headerProfileType: rawType,
      authenticatedUid: authUser.uid,
      requireExplicitHeader,
    });
    if (!personalRes.ok) {
      return {
        ok: false,
        response: c.json({ code: personalRes.code, error: personalRes.error }, personalRes.status),
      };
    }
    const profile: VerifiedActiveProfileContext = {
      profileType: personalRes.profileType,
      profileId: personalRes.profileId,
      explicit: personalRes.explicit,
    };
    c.set('activeProfile', profile);
    return { ok: true, profile };
  };

  // Reusable Cryptographic Firebase Auth Middleware
  const requireVerifiedAuth = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>,
    next: Next
  ) => {
    const header = c.req.header('authorization') || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return c.json(
        { error: 'Authentication required. Sign in with a verified account.' },
        401
      );
    }

    const token = match[1].trim();
    const fb = getFirebaseSettings(c.env);
    let verified: VerifiedAuthUser;
    try {
      verified = await verifyFirebaseIdTokenCrypto(token, {
        expectedProjectId: fb.projectId,
        firebaseApiKey: fb.apiKey,
        requireVerifiedEmail: true,
        checkAccountActive: Boolean(fb.apiKey),
      });
    } catch (err) {
      if (err instanceof FirebaseAuthLookupError) {
        return c.json(
          { error: err.message },
          503
        );
      }
      return c.json(
        {
          error:
            err instanceof Error ? err.message : 'Unauthorized authentication token.',
        },
        401
      );
    }

    c.set('authUser', verified);
    c.set('authToken', token);

    const profileCheck = await validateAndAttachActiveProfile(c, verified, token, false);
    if (!profileCheck.ok) {
      return profileCheck.response;
    }

    await next();
  };

  app.get('/api/auth/session', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    c.header('Cache-Control', 'no-store');
    return c.json({
      ok: true,
      authenticated: true,
      uid: authUser.uid,
      email: authUser.email,
      emailVerified: authUser.emailVerified,
    });
  });

  app.get('/api/profile/context', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const explicitCheck = await validateAndAttachActiveProfile(c, authUser, authToken, true);
    if (!explicitCheck.ok) {
      return explicitCheck.response;
    }

    const active = explicitCheck.profile;
    if (active.profileType === 'business') {
      const membership = await verifyBusinessMembershipServer(
        c.env,
        active.profileId,
        authUser.uid,
        authToken
      );
      if (!membership.ok) {
        return c.json({ error: membership.error }, membership.status as 403);
      }
      return c.json({
        ok: true,
        profileType: 'business',
        profileId: active.profileId,
        role: membership.role,
        businessProfile: membership.bp,
      });
    }

    return c.json({
      ok: true,
      profileType: 'personal',
      profileId: authUser.uid,
    });
  });

  // --- Mobile Native App Auth Handoff Endpoints (AES-256-GCM Sealed, Short-Lived) ---
  app.post('/api/auth/mobile-handoff/create', async (c) => {
    c.header('Cache-Control', 'no-store');
    const rate = rateLimiter.check(`mobile-auth-create:${getRateLimitClientKey(c)}`, 20, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Too many sign-in attempts. Please wait a moment.' }, 429);
    }

    const header = c.req.header('authorization') || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return c.json({ error: 'Authentication token required.' }, 401);
    }

    const fb = getFirebaseSettings(c.env);
    try {
      await verifyFirebaseIdTokenCrypto(match[1].trim(), {
        expectedProjectId: fb.projectId,
        firebaseApiKey: fb.apiKey,
        requireVerifiedEmail: false,
        checkAccountActive: Boolean(fb.apiKey),
      });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Invalid authentication token.' },
        401
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      provider?: unknown;
      state?: unknown;
      idToken?: unknown;
      accessToken?: unknown;
    };

    try {
      const secret = await deriveHmacSecret(c.env, 'mobile-auth-handoff');
      const sealed = await sealMobileAuthHandoff(
        {
          provider: body.provider,
          state: body.state,
          idToken: body.idToken,
          accessToken: body.accessToken,
        },
        secret
      );
      return c.json({
        ok: true,
        handoff: sealed.handoff,
        expiresIn: sealed.expiresIn,
      });
    } catch (err) {
      return c.json(
        { error: err instanceof Error ? err.message : 'Invalid mobile auth handoff payload.' },
        400
      );
    }
  });

  app.post('/api/auth/mobile-handoff/exchange', async (c) => {
    c.header('Cache-Control', 'no-store');
    const rate = rateLimiter.check(`mobile-auth-exchange:${getRateLimitClientKey(c)}`, 20, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Too many sign-in attempts. Please wait a moment.' }, 429);
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      handoff?: unknown;
      state?: unknown;
    };

    const secret = await deriveHmacSecret(c.env, 'mobile-auth-handoff');
    const opened = await openMobileAuthHandoff(body.handoff, body.state, secret);
    if (!opened.ok) {
      return c.json({ error: opened.error }, 403);
    }

    const nowMs = Date.now();
    for (const [jti, expMs] of consumedMobileAuthHandoffs.entries()) {
      if (expMs <= nowMs) {
        consumedMobileAuthHandoffs.delete(jti);
      }
    }
    if (consumedMobileAuthHandoffs.has(opened.jti)) {
      return c.json({ error: 'Mobile sign-in handoff has already been used.' }, 409);
    }
    consumedMobileAuthHandoffs.set(opened.jti, nowMs + 180_000);

    return c.json({
      ok: true,
      provider: opened.provider,
      ...(opened.idToken ? { idToken: opened.idToken } : {}),
      ...(opened.accessToken ? { accessToken: opened.accessToken } : {}),
    });
  });

  // --- Storage Endpoints ---
  app.get('/api/storage/status', async (c) => {
    const hasNativeBinding = Boolean(c.env.R2_BUCKET);
    const s3Parsed = parseR2Config(c.env);
    const configured = hasNativeBinding || s3Parsed.configured;
    const publicUrl = resolveStoragePublicUrl(
      'probe',
      resolveConfiguredR2PublicUrl(c.env)
    );

    return c.json({
      provider: 'cloudflare-r2',
      configured,
      mode: hasNativeBinding ? 'r2-binding' : s3Parsed.configured ? 's3-api' : 'unconfigured',
      publicUrlConfigured: !publicUrl.startsWith('/api/storage/file/'),
    });
  });

  const handleStorageUpload = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>
  ) => {
    const authUser = c.get('authUser');
    const rate = rateLimiter.check(`upload:${authUser.uid}`, 30, 60_000);
    if (!rate.allowed) {
      return c.json(
        { error: 'Upload rate limit exceeded. Please wait a moment and retry.' },
        429
      );
    }

    const rawFilenameHeader = c.req.header('x-filename') || '';
    let filename = '';
    try {
      filename = rawFilenameHeader ? decodeURIComponent(rawFilenameHeader) : '';
    } catch {
      filename = rawFilenameHeader;
    }

    const folder = normalizeStorageFolder(c.req.header('x-folder'));
    const rawContentType =
      c.req.header('x-content-type') ||
      c.req.header('content-type') ||
      'application/octet-stream';

    const classified = classifyUploadMime(rawContentType, filename);
    if (
      !classified.valid ||
      !classified.kind ||
      !classified.contentType ||
      !classified.extension ||
      !classified.maxBytes
    ) {
      return c.json({ error: classified.error || 'Unsupported file type.' }, 400);
    }

    const declaredLength = Number(c.req.header('content-length') || '0');
    if (declaredLength > classified.maxBytes) {
      const maxMb = Math.round(classified.maxBytes / (1024 * 1024));
      return c.json(
        { error: `File exceeds the ${maxMb} MB limit for ${classified.kind} uploads.` },
        413
      );
    }

    const buf = new Uint8Array(await c.req.arrayBuffer());
    if (buf.byteLength === 0) {
      return c.json({ error: 'Upload payload is empty.' }, 400);
    }
    if (buf.byteLength > classified.maxBytes) {
      const maxMb = Math.round(classified.maxBytes / (1024 * 1024));
      return c.json(
        { error: `File exceeds the ${maxMb} MB limit for ${classified.kind} uploads.` },
        413
      );
    }

    const sigCheck = sniffMediaSignature(
      buf,
      classified.kind,
      classified.contentType
    );
    if (!sigCheck.valid) {
      return c.json(
        { error: sigCheck.reason || 'Uploaded file failed signature validation.' },
        400
      );
    }

    const key = buildStorageObjectKey(
      authUser.uid,
      folder,
      classified.extension,
      Date.now(),
      generateCryptoTokenHex(8)
    );
    const activeProfile = c.get('activeProfile') || {
      profileType: 'personal' as const,
      profileId: authUser.uid,
      explicit: false,
    };
    const cacheControl = resolveStorageCacheControl(folder);
    const publicBase = resolveConfiguredR2PublicUrl(c.env);

    if (c.env.R2_BUCKET) {
      try {
        const existing = await c.env.R2_BUCKET.head(key);
        if (existing) {
          return c.json({ error: 'Object key conflict; please retry upload.' }, 409);
        }
        await c.env.R2_BUCKET.put(key, buf, {
          httpMetadata: {
            contentType: classified.contentType,
            cacheControl,
          },
          customMetadata: {
            uploader_uid: authUser.uid,
            media_kind: classified.kind,
            active_profile_id: activeProfile.profileId,
            active_profile_type: activeProfile.profileType,
          },
        });
        const url = resolveStoragePublicUrl(key, publicBase);
        return c.json(
          {
            ok: true,
            provider: 'cloudflare-r2',
            key,
            url,
            kind: classified.kind,
            contentType: classified.contentType,
            size: buf.byteLength,
          },
          201
        );
      } catch (err) {
        const info = classifyR2BackendError(err);
        console.warn(`[worker/storage/upload] ${info.code}: ${info.message}`);
        return c.json({ code: info.code, error: info.message }, info.status as 502);
      }
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json(
        {
          code: 'R2_NOT_CONFIGURED',
          error: 'Cloudflare R2 storage is not configured on this runtime.',
        },
        503
      );
    }

    try {
      await s3.client.send(
        new s3.PutObjectCommand({
          Bucket: s3.config.bucketName,
          Key: key,
          Body: buf,
          ContentType: classified.contentType,
          ContentLength: buf.byteLength,
          CacheControl: cacheControl,
          Metadata: {
            uploader_uid: authUser.uid,
            media_kind: classified.kind,
            active_profile_id: activeProfile.profileId,
            active_profile_type: activeProfile.profileType,
          },
        })
      );
      const url = resolveStoragePublicUrl(key, s3.config.publicUrl);
      return c.json(
        {
          ok: true,
          provider: 'cloudflare-r2',
          key,
          url,
          kind: classified.kind,
          contentType: classified.contentType,
          size: buf.byteLength,
        },
        201
      );
    } catch (err) {
      const info = classifyR2BackendError(err);
      console.warn(`[s3/storage/upload] ${info.code}: ${info.message}`);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  };

  app.post('/api/storage/upload', requireVerifiedAuth, handleStorageUpload);
  app.put('/api/storage/upload', requireVerifiedAuth, handleStorageUpload);

  app.post('/api/storage/presign', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const rate = rateLimiter.check(`presign:${authUser.uid}`, 30, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Presign rate limit exceeded.' }, 429);
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json(
        {
          code: 'USE_DIRECT_UPLOAD',
          directUploadUrl: '/api/storage/upload',
          error: 'Presigned URLs require S3 API keys; use direct /api/storage/upload.',
        },
        409
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      filename?: string;
      contentType?: string;
      size?: number;
      folder?: string;
    };

    const classified = classifyUploadMime(body.contentType || '', body.filename || '');
    if (
      !classified.valid ||
      !classified.kind ||
      !classified.contentType ||
      !classified.extension ||
      !classified.maxBytes
    ) {
      return c.json({ error: classified.error || 'Unsupported file type.' }, 400);
    }

    if (
      typeof body.size !== 'number' ||
      !Number.isFinite(body.size) ||
      body.size <= 0
    ) {
      return c.json({ error: 'Exact non-zero file size is required.' }, 400);
    }
    if (body.size > classified.maxBytes) {
      const maxMb = Math.round(classified.maxBytes / (1024 * 1024));
      return c.json(
        { error: `File exceeds the ${maxMb} MB limit for ${classified.kind} uploads.` },
        413
      );
    }

    const folder = normalizeStorageFolder(body.folder);
    const key = buildStorageObjectKey(
      authUser.uid,
      folder,
      classified.extension,
      Date.now(),
      generateCryptoTokenHex(8)
    );
    const cacheControl = resolveStorageCacheControl(folder);
    const jti = generateCryptoTokenHex(12);
    const expiresIn = 120;

    try {
      const cmd = new s3.PutObjectCommand({
        Bucket: s3.config.bucketName,
        Key: key,
        ContentType: classified.contentType,
        ContentLength: Math.floor(body.size),
        CacheControl: cacheControl,
      });
      const uploadUrl = await s3.getSignedUrl(s3.client, cmd, { expiresIn });
      const hmacSecret = await deriveHmacSecret(c.env, 'r2-upload');
      const completeToken = await signScopedHmacToken<UploadTicketPayload>(
        {
          kind: 'r2-upload',
          uid: authUser.uid,
          key,
          contentType: classified.contentType,
          expectedSize: Math.floor(body.size),
          maxBytes: classified.maxBytes,
          jti,
          exp: Math.floor(Date.now() / 1000) + expiresIn + 60,
        },
        hmacSecret
      );

      return c.json({
        ok: true,
        provider: 'cloudflare-r2',
        key,
        uploadUrl,
        completeToken,
        publicUrl: resolveStoragePublicUrl(key, s3.config.publicUrl),
        expiresIn,
      });
    } catch (err) {
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  app.post('/api/storage/complete', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const body = (await c.req.json().catch(() => ({}))) as {
      completeToken?: string;
    };
    if (!body.completeToken || typeof body.completeToken !== 'string') {
      return c.json({ error: 'Missing completeToken.' }, 400);
    }

    const hmacSecret = await deriveHmacSecret(c.env, 'r2-upload');
    const ticket = await verifyScopedHmacToken<UploadTicketPayload>(
      body.completeToken,
      hmacSecret
    );
    if (!ticket || ticket.kind !== 'r2-upload' || ticket.uid !== authUser.uid) {
      return c.json({ error: 'Invalid or expired upload completion token.' }, 403);
    }
    if (consumedUploadTickets.has(ticket.jti)) {
      return c.json({ error: 'Upload ticket has already been consumed.' }, 409);
    }
    consumedUploadTickets.set(ticket.jti, Date.now() + 600_000);

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json({ error: 'Storage backend unavailable.' }, 503);
    }

    try {
      const head = await s3.client.send(
        new s3.HeadObjectCommand({ Bucket: s3.config.bucketName, Key: ticket.key })
      );
      const actualSize = Number(head.ContentLength || 0);
      if (actualSize <= 0 || actualSize > ticket.maxBytes || actualSize !== ticket.expectedSize) {
        await s3.client.send(
          new s3.DeleteObjectCommand({ Bucket: s3.config.bucketName, Key: ticket.key })
        ).catch(() => {});
        return c.json({ error: 'Uploaded object size validation failed.' }, 400);
      }

      const sliceObj = await s3.client.send(
        new s3.GetObjectCommand({
          Bucket: s3.config.bucketName,
          Key: ticket.key,
          Range: 'bytes=0-255',
        })
      );
      const headBytes = sliceObj.Body
        ? new Uint8Array(await sliceObj.Body.transformToByteArray())
        : new Uint8Array(0);
      const classified = classifyUploadMime(ticket.contentType, ticket.key);
      if (
        !classified.valid ||
        !classified.kind ||
        !sniffMediaSignature(headBytes, classified.kind, ticket.contentType).valid
      ) {
        await s3.client.send(
          new s3.DeleteObjectCommand({ Bucket: s3.config.bucketName, Key: ticket.key })
        ).catch(() => {});
        return c.json({ error: 'Uploaded object failed file signature check.' }, 400);
      }

      return c.json({
        ok: true,
        key: ticket.key,
        url: resolveStoragePublicUrl(ticket.key, s3.config.publicUrl),
        size: actualSize,
        contentType: ticket.contentType,
      });
    } catch (err) {
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  const handleGetStorageFile = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>
  ) => {
    const pathname = new URL(c.req.url).pathname;
    let rawKey = '';
    if (pathname.startsWith('/api/storage/file/')) {
      rawKey = decodeURIComponent(pathname.slice('/api/storage/file/'.length));
    } else {
      rawKey = c.req.query('key') || '';
    }

    if (!isValidStorageObjectKey(rawKey)) {
      return c.json({ error: 'Invalid storage object key.' }, 400);
    }

    const rangeHeader = c.req.header('range');
    const cacheControl = resolveStorageCacheControl(rawKey);

    if (c.env.R2_BUCKET) {
      try {
        const head = await c.env.R2_BUCKET.head(rawKey);
        if (!head) {
          return c.json({ error: 'Media object not found.' }, 404);
        }

        const parsedRange = parseHttpRangeHeader(rangeHeader, head.size);
        if (parsedRange.kind === 'invalid') {
          return new Response(null, {
            status: 416,
            headers: {
              'Content-Range': `bytes */${head.size}`,
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }

        const r2Obj =
          parsedRange.kind === 'valid'
            ? await c.env.R2_BUCKET.get(rawKey, {
                range: {
                  offset: parsedRange.start,
                  length: parsedRange.length,
                },
              })
            : await c.env.R2_BUCKET.get(rawKey);

        if (!r2Obj || !r2Obj.body) {
          return c.json({ error: 'Media object not found.' }, 404);
        }

        const headers = new Headers();
        const rawMime = (r2Obj.httpMetadata?.contentType || 'application/octet-stream').split(';')[0].trim().toLowerCase();
        const isSafeInlineMedia =
          rawMime === 'image/jpeg' ||
          rawMime === 'image/png' ||
          rawMime === 'image/webp' ||
          rawMime === 'image/gif' ||
          rawMime === 'image/avif' ||
          rawMime.startsWith('video/') ||
          rawMime.startsWith('audio/');
        headers.set('Content-Type', isSafeInlineMedia ? rawMime : 'application/octet-stream');
        if (!isSafeInlineMedia) {
          headers.set('Content-Disposition', 'attachment');
        }
        headers.set('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'none'; script-src 'none'");
        headers.set('Accept-Ranges', 'bytes');
        headers.set('Cache-Control', cacheControl);
        headers.set('X-Content-Type-Options', 'nosniff');
        if (r2Obj.httpEtag) {
          headers.set('ETag', r2Obj.httpEtag);
        }

        if (parsedRange.kind === 'valid') {
          headers.set('Content-Range', parsedRange.contentRange);
          headers.set('Content-Length', String(parsedRange.length));
          return new Response(r2Obj.body as unknown as ReadableStream, {
            status: 206,
            headers,
          });
        }

        headers.set('Content-Length', String(r2Obj.size));
        return new Response(r2Obj.body as unknown as ReadableStream, {
          status: 200,
          headers,
        });
      } catch (err) {
        const info = classifyR2BackendError(err);
        return c.json({ code: info.code, error: info.message }, info.status as 502);
      }
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json(
        { code: 'R2_NOT_CONFIGURED', error: 'Cloudflare R2 storage is not configured.' },
        503
      );
    }

    try {
      const head = await s3.client.send(
        new s3.HeadObjectCommand({ Bucket: s3.config.bucketName, Key: rawKey })
      );
      const totalSize = Number(head.ContentLength || 0);
      const parsedRange = parseHttpRangeHeader(rangeHeader, totalSize);
      if (parsedRange.kind === 'invalid') {
        return new Response(null, {
          status: 416,
          headers: {
            'Content-Range': `bytes */${totalSize}`,
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }

      const obj = await s3.client.send(
        new s3.GetObjectCommand({
          Bucket: s3.config.bucketName,
          Key: rawKey,
          Range:
            parsedRange.kind === 'valid'
              ? `bytes=${parsedRange.start}-${parsedRange.end}`
              : undefined,
        })
      );
      if (!obj.Body) {
        return c.json({ error: 'Media object not found.' }, 404);
      }

      const headers = new Headers();
      if (obj.ContentType) headers.set('Content-Type', obj.ContentType);
      if (typeof obj.ContentLength === 'number') {
        headers.set('Content-Length', String(obj.ContentLength));
      }
      if (obj.ContentRange) headers.set('Content-Range', obj.ContentRange);
      if (obj.ETag) headers.set('ETag', obj.ETag);
      headers.set('Accept-Ranges', 'bytes');
      headers.set('Cache-Control', cacheControl);
      headers.set('X-Content-Type-Options', 'nosniff');

      const stream = obj.Body.transformToWebStream();
      return new Response(stream, {
        status: obj.ContentRange ? 206 : 200,
        headers,
      });
    } catch (err) {
      const name =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: string }).name)
          : '';
      if (name === 'NoSuchKey' || name === 'NotFound') {
        return c.json({ error: 'Media object not found.' }, 404);
      }
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  };

  app.get('/api/storage/file', handleGetStorageFile);
  app.get('/api/storage/file/*', handleGetStorageFile);

  app.get('/api/storage/list', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const activeProfile = c.get('activeProfile');
    const prefix = `uploads/${authUser.uid}/`;
    const publicBase = resolveConfiguredR2PublicUrl(c.env);

    if (c.env.R2_BUCKET) {
      try {
        const listed = await c.env.R2_BUCKET.list({ prefix, limit: 50 });
        const filteredObjects = listed.objects.filter((item) => {
          if (!activeProfile?.explicit) return true;
          const taggedProfile = item.customMetadata?.active_profile_id;
          if (!taggedProfile) {
            return activeProfile.profileType === 'personal';
          }
          return taggedProfile === activeProfile.profileId;
        });
        return c.json({
          ok: true,
          provider: 'cloudflare-r2',
          items: filteredObjects.map((item) => ({
            key: item.key,
            url: resolveStoragePublicUrl(item.key, publicBase),
            size: item.size,
            lastModified: item.uploaded.toISOString(),
          })),
        });
      } catch (err) {
        const info = classifyR2BackendError(err);
        return c.json({ code: info.code, error: info.message }, info.status as 502);
      }
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json({ code: 'R2_NOT_CONFIGURED', error: 'R2 storage not configured.' }, 503);
    }

    try {
      const listed = await s3.client.send(
        new s3.ListObjectsV2Command({
          Bucket: s3.config.bucketName,
          Prefix: prefix,
          MaxKeys: 50,
        })
      );
      return c.json({
        ok: true,
        provider: 'cloudflare-r2',
        items: (listed.Contents || [])
          .filter((item): item is typeof item & { Key: string } => Boolean(item.Key))
          .map((item) => ({
            key: item.Key,
            url: resolveStoragePublicUrl(item.Key, s3.config.publicUrl),
            size: Number(item.Size || 0),
            lastModified: item.LastModified?.toISOString() || null,
          })),
      });
    } catch (err) {
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  app.delete('/api/storage/file', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const body = (await c.req.json().catch(() => ({}))) as { key?: unknown };
    const key =
      (c.req.query('key') || (typeof body.key === 'string' ? body.key : '')).trim();

    if (!isValidStorageObjectKey(key)) {
      return c.json({ error: 'Invalid storage object key.' }, 400);
    }
    if (!isOwnedStorageKey(authUser.uid, key)) {
      return c.json({ error: 'Forbidden: you can only delete your own files.' }, 403);
    }

    if (c.env.R2_BUCKET) {
      try {
        const existing = await c.env.R2_BUCKET.head(key);
        if (!existing) {
          return c.json({ error: 'Media object not found.' }, 404);
        }
        await c.env.R2_BUCKET.delete(key);
        return c.json({ ok: true, deletedKey: key });
      } catch (err) {
        const info = classifyR2BackendError(err);
        return c.json({ code: info.code, error: info.message }, info.status as 502);
      }
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json({ code: 'R2_NOT_CONFIGURED', error: 'R2 storage not configured.' }, 503);
    }

    try {
      await s3.client.send(
        new s3.HeadObjectCommand({ Bucket: s3.config.bucketName, Key: key })
      );
      await s3.client.send(
        new s3.DeleteObjectCommand({ Bucket: s3.config.bucketName, Key: key })
      );
      return c.json({ ok: true, deletedKey: key });
    } catch (err) {
      const name =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: string }).name)
          : '';
      if (name === 'NoSuchKey' || name === 'NotFound') {
        return c.json({ error: 'Media object not found.' }, 404);
      }
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  app.delete('/api/storage/purge-user', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const prefix = `uploads/${authUser.uid}/`;
    let deletedCount = 0;

    if (c.env.R2_BUCKET) {
      try {
        let cursor: string | undefined;
        let guard = 0;
        do {
          guard += 1;
          const listed = await c.env.R2_BUCKET.list({
            prefix,
            limit: 200,
            ...(cursor ? { cursor } : {}),
          });
          const keys = listed.objects
            .map((obj) => obj.key)
            .filter((k) => isOwnedStorageKey(authUser.uid, k));
          if (keys.length > 0) {
            await c.env.R2_BUCKET.delete(keys);
            deletedCount += keys.length;
          }
          cursor = listed.truncated ? listed.cursor : undefined;
        } while (cursor && guard < 25);

        return c.json({ ok: true, deletedCount });
      } catch (err) {
        const info = classifyR2BackendError(err);
        return c.json({ code: info.code, error: info.message }, info.status as 502);
      }
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json({ ok: true, deletedCount: 0 });
    }

    try {
      let continuationToken: string | undefined;
      let guard = 0;
      do {
        guard += 1;
        const listed = await s3.client.send(
          new s3.ListObjectsV2Command({
            Bucket: s3.config.bucketName,
            Prefix: prefix,
            MaxKeys: 200,
            ...(continuationToken ? { ContinuationToken: continuationToken } : {}),
          })
        );
        const keys = (listed.Contents || [])
          .map((item) => item.Key)
          .filter((k): k is string => Boolean(k && isOwnedStorageKey(authUser.uid, k)));
        for (const key of keys) {
          await s3.client.send(
            new s3.DeleteObjectCommand({ Bucket: s3.config.bucketName, Key: key })
          );
          deletedCount += 1;
        }
        continuationToken = listed.IsTruncated ? listed.NextContinuationToken : undefined;
      } while (continuationToken && guard < 25);

      return c.json({ ok: true, deletedCount });
    } catch (err) {
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  // --- Administrator Cloudflare R2 Storage Governance Endpoints ---
  const ADMIN_ALLOWLIST_EMAILS = new Set([
    'prigidwebcloud@gmail.com',
    'prigidholdings@gmail.com',
    'pocketmoofficial@gmail.com',
  ]);

  const VALID_ADMIN_ROLES = new Set(['staff', 'super_admin', 'moderator', 'support', 'analyst']);
  const STAFF_ADMIN_ROLES = new Set(['staff', 'super_admin']);

  const fetchVerifiedAdminRole = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>
  ): Promise<{ role: string | null; isAllowlisted: boolean; hasAdminDoc: boolean }> => {
    const authUser = c.get('authUser');
    if (!authUser || !authUser.emailVerified) {
      return { role: null, isAllowlisted: false, hasAdminDoc: false };
    }
    const email = (authUser.email || '').trim().toLowerCase();
    const isAllowlisted = ADMIN_ALLOWLIST_EMAILS.has(email);

    const fb = getFirebaseSettings(c.env);
    const token = c.get('authToken');
    if (!fb.projectId || !token) {
      return { role: isAllowlisted ? 'staff' : null, isAllowlisted, hasAdminDoc: false };
    }

    try {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fb.projectId
      )}/databases/${encodeURIComponent(fb.databaseId)}/documents/admins/${encodeURIComponent(
        authUser.uid
      )}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) {
        return { role: isAllowlisted ? 'staff' : null, isAllowlisted, hasAdminDoc: false };
      }
      const docData = (await res.json().catch(() => null)) as {
        fields?: { role?: { stringValue?: string } };
      } | null;
      const role = (docData?.fields?.role?.stringValue || '').trim().toLowerCase();
      if (!VALID_ADMIN_ROLES.has(role)) {
        return { role: isAllowlisted ? 'staff' : null, isAllowlisted, hasAdminDoc: false };
      }
      return { role, isAllowlisted, hasAdminDoc: true };
    } catch {
      return { role: isAllowlisted ? 'staff' : null, isAllowlisted, hasAdminDoc: false };
    }
  };

  const verifyAdminRequest = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>,
    requiredScope: 'any' | 'staff' | 'comms' = 'any'
  ): Promise<boolean> => {
    const authUser = c.get('authUser');
    if (!authUser || !authUser.emailVerified) return false;

    const info = await fetchVerifiedAdminRole(c);
    if (requiredScope === 'comms') {
      // Strict least-privilege: only explicit moderator or support roles may access comms endpoints.
      return info.hasAdminDoc && isCommsAuthorizedRole(info.role);
    }
    if (info.isAllowlisted) {
      return true;
    }
    if (!info.hasAdminDoc || !info.role) return false;
    if (requiredScope === 'staff') {
      return STAFF_ADMIN_ROLES.has(info.role);
    }
    return true;
  };

  const parseR2KeySegments = (key: string) => {
    const parts = key.split('/').filter(Boolean);
    return {
      ownerUid: parts[0] === 'uploads' && parts[1] ? parts[1] : 'unknown',
      folder: parts[0] === 'uploads' && parts[2] ? parts[2] : 'root',
    };
  };

  app.get('/api/admin/storage/list', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'any');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: administrator access required.' }, 403);
    }

    const rawPrefix = (c.req.query('prefix') || 'uploads/').trim();
    if (rawPrefix.includes('..') || rawPrefix.includes('\\') || /[\0-\x1f\x7f]/.test(rawPrefix)) {
      return c.json({ error: 'Invalid storage prefix.' }, 400);
    }
    if (rawPrefix !== 'all' && rawPrefix && isPrivateStoragePrefixOrKey(rawPrefix)) {
      return c.json({ error: 'Private chat and voice media cannot be listed by administrators.' }, 403);
    }
    const normalizedPrefix = rawPrefix === 'all' || !rawPrefix ? 'uploads/' : rawPrefix.replace(/^\/+/, '');
    if (!normalizedPrefix.startsWith('uploads/')) {
      return c.json({ error: 'Storage listing prefix must remain within uploads/.' }, 400);
    }
    const prefix = normalizedPrefix;
    const publicBase = resolveConfiguredR2PublicUrl(c.env);

    if (c.env.R2_BUCKET) {
      try {
        const listed = await c.env.R2_BUCKET.list({
          prefix: prefix || undefined,
          limit: 200,
        });
        const items = listed.objects
          .filter((item) => isAllowedPublicAdminStorageKey(item.key))
          .map((item) => {
            const meta = parseR2KeySegments(item.key);
            return {
              key: item.key,
              url: resolveStoragePublicUrl(item.key, publicBase),
              size: item.size,
              ownerUid: meta.ownerUid,
              folder: meta.folder,
              lastModified: item.uploaded.toISOString(),
            };
          });
        const totalBytes = items.reduce((sum, i) => sum + i.size, 0);
        return c.json({
          ok: true,
          provider: 'cloudflare-r2',
          items,
          totalCount: items.length,
          totalBytes,
        });
      } catch (err) {
        const info = classifyR2BackendError(err);
        return c.json({ code: info.code, error: info.message }, info.status as 502);
      }
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json(
        { code: 'R2_NOT_CONFIGURED', error: 'R2 storage not configured.' },
        503
      );
    }

    try {
      const listed = await s3.client.send(
        new s3.ListObjectsV2Command({
          Bucket: s3.config.bucketName,
          Prefix: prefix || undefined,
          MaxKeys: 200,
        })
      );
      const items = (listed.Contents || [])
        .filter((item): item is typeof item & { Key: string } => Boolean(item.Key))
        .filter((item) => isAllowedPublicAdminStorageKey(item.Key))
        .map((item) => {
          const meta = parseR2KeySegments(item.Key);
          return {
            key: item.Key,
            url: resolveStoragePublicUrl(item.Key, s3.config.publicUrl),
            size: Number(item.Size || 0),
            ownerUid: meta.ownerUid,
            folder: meta.folder,
            lastModified: item.LastModified?.toISOString() || null,
          };
        });
      const totalBytes = items.reduce((sum, i) => sum + i.size, 0);
      return c.json({
        ok: true,
        provider: 'cloudflare-r2',
        items,
        totalCount: items.length,
        totalBytes,
      });
    } catch (err) {
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  app.delete('/api/admin/storage/file', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'staff');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: staff administrator access required.' }, 403);
    }

    const body = (await c.req.json().catch(() => ({}))) as { key?: unknown };
    const key = (
      c.req.query('key') || (typeof body.key === 'string' ? body.key : '')
    ).trim();

    if (isPrivateStoragePrefixOrKey(key)) {
      return c.json({ error: 'Forbidden: private chat and voice media cannot be deleted by administrators.' }, 403);
    }
    if (!isValidStorageObjectKey(key)) {
      return c.json({ error: 'Invalid storage object key.' }, 400);
    }

    if (c.env.R2_BUCKET) {
      try {
        const existing = await c.env.R2_BUCKET.head(key);
        if (!existing) {
          return c.json({ error: 'Media object not found.' }, 404);
        }
        await c.env.R2_BUCKET.delete(key);
        return c.json({ ok: true, deletedKey: key });
      } catch (err) {
        const info = classifyR2BackendError(err);
        return c.json({ code: info.code, error: info.message }, info.status as 502);
      }
    }

    const s3 = await createS3FallbackClient(c.env);
    if (!s3) {
      return c.json(
        { code: 'R2_NOT_CONFIGURED', error: 'R2 storage not configured.' },
        503
      );
    }

    try {
      await s3.client.send(
        new s3.HeadObjectCommand({ Bucket: s3.config.bucketName, Key: key })
      );
      await s3.client.send(
        new s3.DeleteObjectCommand({ Bucket: s3.config.bucketName, Key: key })
      );
      return c.json({ ok: true, deletedKey: key });
    } catch (err) {
      const name =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: string }).name)
          : '';
      if (name === 'NoSuchKey' || name === 'NotFound') {
        return c.json({ error: 'Media object not found.' }, 404);
      }
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  // --- Privacy-Enforced Admin Communications & Support Endpoints ---
  type FsValue = {
    stringValue?: string;
    integerValue?: string;
    booleanValue?: boolean;
    timestampValue?: string;
    arrayValue?: { values?: FsValue[] };
  };
  type FsDoc = {
    name?: string;
    fields?: Record<string, FsValue>;
  };

  const fsDocIdFromName = (name: string | undefined): string => {
    if (!name) return '';
    const idx = name.lastIndexOf('/');
    return idx >= 0 ? name.slice(idx + 1) : name;
  };

  const fsStr = (fields: Record<string, FsValue> | undefined, key: string): string =>
    typeof fields?.[key]?.stringValue === 'string' ? fields[key].stringValue! : '';

  const fsBool = (fields: Record<string, FsValue> | undefined, key: string): boolean =>
    Boolean(fields?.[key]?.booleanValue);

  const fsTimeMs = (fields: Record<string, FsValue> | undefined, msKey: string, tsKey?: string): number => {
    const intRaw = fields?.[msKey]?.integerValue;
    if (typeof intRaw === 'string' && intRaw) {
      const parsed = Number(intRaw);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (tsKey && typeof fields?.[tsKey]?.timestampValue === 'string') {
      const parsed = Date.parse(fields[tsKey].timestampValue!);
      if (Number.isFinite(parsed)) return parsed;
    }
    return 0;
  };

  const fsStrArr = (fields: Record<string, FsValue> | undefined, key: string): string[] => {
    const vals = fields?.[key]?.arrayValue?.values;
    if (!Array.isArray(vals)) return [];
    return vals
      .map((entry) => (typeof entry?.stringValue === 'string' ? entry.stringValue : ''))
      .filter(Boolean);
  };

  const getCommsFirestoreContext = async (env: WorkerEnv) => {
    const serviceAccountJson = (env.FCM_SERVICE_ACCOUNT_JSON || '').trim();
    if (!serviceAccountJson) {
      return { ok: false as const, status: 503, error: 'Server Firestore credentials are not configured.' };
    }
    const saToken = await getGoogleOAuthTokenForFcm(serviceAccountJson);
    if (!saToken) {
      return { ok: false as const, status: 503, error: 'Unable to obtain server Firestore credential.' };
    }
    const fb = getFirebaseSettings(env);
    const docsBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents`;
    return { ok: true as const, saToken, docsBase };
  };

  const writeCommsAuditLog = async (
    docsBase: string,
    saToken: string,
    entry: {
      actorUid: string;
      actorEmail: string;
      action: string;
      targetType: string;
      targetId: string;
      summary: string;
      reason: string;
    }
  ): Promise<boolean> => {
    const nowMs = Date.now();
    const id = `audit_${nowMs}_${generateCryptoTokenHex(4)}`;
    const nowIso = new Date(nowMs).toISOString();
    const url = `${docsBase}/adminAuditLogs/${encodeURIComponent(id)}`;
    const res = await fetch(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${saToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          id: { stringValue: id },
          actorUid: { stringValue: entry.actorUid.slice(0, 128) },
          actorEmail: { stringValue: entry.actorEmail.slice(0, 200) },
          action: { stringValue: entry.action.slice(0, 64) },
          targetType: { stringValue: entry.targetType.slice(0, 40) },
          targetId: { stringValue: entry.targetId.slice(0, 128) },
          summary: { stringValue: entry.summary.slice(0, 300) },
          reason: { stringValue: entry.reason.slice(0, 300) },
          createdAtMs: { integerValue: String(nowMs) },
          createdAt: { timestampValue: nowIso },
        },
      }),
    });
    return res.ok;
  };

  const requireCommsAccess = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>
  ): Promise<{ ok: true; role: string; uid: string; email: string } | { ok: false; response: Response }> => {
    const authUser = c.get('authUser');
    if (!authUser || !authUser.emailVerified) {
      return {
        ok: false,
        response: c.json({ error: 'Forbidden: verified moderator or support role required.' }, 403),
      };
    }
    const info = await fetchVerifiedAdminRole(c);
    if (!info.hasAdminDoc || !isCommsAuthorizedRole(info.role)) {
      return {
        ok: false,
        response: c.json(
          { error: 'Forbidden: only moderator and support roles can access Chats, Calls & Media.' },
          403
        ),
      };
    }
    return {
      ok: true,
      role: info.role,
      uid: authUser.uid,
      email: authUser.email || authUser.uid,
    };
  };

  app.get('/api/admin/comms/access', requireVerifiedAuth, async (c) => {
    const guard = await requireCommsAccess(c);
    if (!guard.ok) return guard.response;
    const supportUids = parseOfficialSupportUids(c.env.LOOMA_SUPPORT_UID);
    const supportName = (c.env.LOOMA_SUPPORT_NAME || 'Looma Administration').trim().slice(0, 60) || 'Looma Administration';
    return c.json({
      ok: true,
      role: guard.role,
      supportConfigured: supportUids.length > 0,
      supportName,
    });
  });

  app.get('/api/admin/comms/reports', requireVerifiedAuth, async (c) => {
    const guard = await requireCommsAccess(c);
    if (!guard.ok) return guard.response;

    const ctx = await getCommsFirestoreContext(c.env);
    if (!ctx.ok) return c.json({ error: ctx.error }, ctx.status as 503);

    const queryRes = await fetch(`${ctx.docsBase}:runQuery`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ctx.saToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'reports' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'targetType' },
              op: 'IN',
              value: {
                arrayValue: {
                  values: [{ stringValue: 'chat' }, { stringValue: 'message' }],
                },
              },
            },
          },
          limit: 100,
        },
      }),
    });
    if (!queryRes.ok) {
      return c.json({ error: 'Unable to load reported conversations.' }, 502);
    }
    const rows = (await queryRes.json().catch(() => [])) as Array<{ document?: FsDoc }>;
    const reports = rows
      .map((row) => row.document)
      .filter((d): d is FsDoc => Boolean(d?.fields))
      .map((d) => {
        const f = d.fields!;
        const id = fsStr(f, 'id') || fsDocIdFromName(d.name);
        const targetType = fsStr(f, 'targetType');
        const reportedMessageIds = fsStrArr(f, 'reportedMessageIds');
        return {
          id,
          targetType,
          targetId: fsStr(f, 'targetId'),
          chatId: fsStr(f, 'chatId') || (targetType === 'chat' ? fsStr(f, 'targetId') : ''),
          reportedMessageIds,
          targetAuthorUid: fsStr(f, 'targetAuthorUid'),
          reporterUid: fsStr(f, 'reporterUid'),
          reporterName: fsStr(f, 'reporterName') || 'Member',
          category: fsStr(f, 'category') || 'other',
          severity: fsStr(f, 'severity') || 'medium',
          reason: fsStr(f, 'reason'),
          status: fsStr(f, 'status') || 'open',
          resolutionAction: fsStr(f, 'resolutionAction'),
          reviewedBy: fsStr(f, 'reviewedBy'),
          reviewedAtMs: fsTimeMs(f, 'reviewedAtMs'),
          createdAtMs: fsTimeMs(f, 'createdAtMs', 'createdAt'),
          updatedAtMs: fsTimeMs(f, 'updatedAtMs', 'updatedAt'),
          hasMessageScope: reportedMessageIds.length > 0 || targetType === 'message',
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    return c.json({ ok: true, reports });
  });

  app.get('/api/admin/comms/reports/:reportId', requireVerifiedAuth, async (c) => {
    const guard = await requireCommsAccess(c);
    if (!guard.ok) return guard.response;

    const reportId = (c.req.param('reportId') || '').trim();
    if (!isValidFirestoreDocId(reportId)) {
      return c.json({ error: 'Invalid report ID.' }, 400);
    }
    const reasonCheck = validateCommsReason(c.req.query('reason'));
    if (!reasonCheck.ok) {
      return c.json({ error: reasonCheck.error }, 400);
    }

    const ctx = await getCommsFirestoreContext(c.env);
    if (!ctx.ok) return c.json({ error: ctx.error }, ctx.status as 503);

    const reportRes = await fetch(`${ctx.docsBase}/reports/${encodeURIComponent(reportId)}`, {
      headers: { Authorization: `Bearer ${ctx.saToken}` },
    });
    if (reportRes.status === 404) {
      return c.json({ error: 'Report not found.' }, 404);
    }
    if (!reportRes.ok) {
      return c.json({ error: 'Unable to fetch report.' }, 502);
    }
    const reportDoc = (await reportRes.json()) as FsDoc;
    const rf = reportDoc.fields || {};
    const targetType = fsStr(rf, 'targetType');
    if (targetType !== 'chat' && targetType !== 'message') {
      return c.json({ error: 'This endpoint only serves chat and message reports.' }, 400);
    }

    const reporterUid = fsStr(rf, 'reporterUid');
    const chatId = fsStr(rf, 'chatId') || (targetType === 'chat' ? fsStr(rf, 'targetId') : '');
    const explicitMessageIds = fsStrArr(rf, 'reportedMessageIds');
    const reportedMessageIds =
      explicitMessageIds.length > 0
        ? explicitMessageIds
        : targetType === 'message' && isValidFirestoreDocId(fsStr(rf, 'targetId'))
          ? [fsStr(rf, 'targetId')]
          : [];

    if (!chatId || !isValidFirestoreDocId(chatId)) {
      await writeCommsAuditLog(ctx.docsBase, ctx.saToken, {
        actorUid: guard.uid,
        actorEmail: guard.email,
        action: 'comms.report.view',
        targetType: 'report',
        targetId: reportId,
        summary: `Viewed metadata for report ${reportId} (no chat context).`,
        reason: reasonCheck.reason,
      });
      return c.json({
        ok: true,
        report: {
          id: reportId,
          targetType,
          targetId: fsStr(rf, 'targetId'),
          chatId: '',
          reportedMessageIds,
          targetAuthorUid: fsStr(rf, 'targetAuthorUid'),
          reporterUid,
          reporterName: fsStr(rf, 'reporterName') || 'Member',
          category: fsStr(rf, 'category') || 'other',
          severity: fsStr(rf, 'severity') || 'medium',
          reason: fsStr(rf, 'reason'),
          status: fsStr(rf, 'status') || 'open',
          resolutionAction: fsStr(rf, 'resolutionAction'),
          reviewedBy: fsStr(rf, 'reviewedBy'),
          reviewedAtMs: fsTimeMs(rf, 'reviewedAtMs'),
          createdAtMs: fsTimeMs(rf, 'createdAtMs', 'createdAt'),
          updatedAtMs: fsTimeMs(rf, 'updatedAtMs', 'updatedAt'),
        },
        legacyThreadOnly: true,
        participantVerified: false,
        excerpt: [],
      });
    }

    const chatRes = await fetch(`${ctx.docsBase}/chats/${encodeURIComponent(chatId)}`, {
      headers: { Authorization: `Bearer ${ctx.saToken}` },
    });
    if (!chatRes.ok) {
      return c.json({ error: 'Reported conversation is unavailable.' }, 404);
    }
    const chatDoc = (await chatRes.json()) as FsDoc;
    const memberIds = fsStrArr(chatDoc.fields, 'memberIds');
    if (!memberIds.includes(reporterUid)) {
      return c.json(
        { error: 'Forbidden: reporter is not a participant of the referenced conversation.' },
        403
      );
    }

    // Legacy thread-level reports without specific message IDs never expose the entire private chat.
    let excerpt: ReturnType<typeof buildReportedMessageExcerpt> = [];
    const legacyThreadOnly = reportedMessageIds.length === 0;
    if (!legacyThreadOnly) {
      const msgsRes = await fetch(
        `${ctx.docsBase}/chats/${encodeURIComponent(chatId)}/messages?pageSize=200`,
        {
          headers: { Authorization: `Bearer ${ctx.saToken}` },
        }
      );
      if (msgsRes.ok) {
        const msgsPayload = (await msgsRes.json().catch(() => ({}))) as { documents?: FsDoc[] };
        const rawMessages: RawChatMessageRecord[] = (msgsPayload.documents || [])
          .filter((d) => Boolean(d.fields))
          .map((d) => {
            const mf = d.fields!;
            return {
              id: fsStr(mf, 'id') || fsDocIdFromName(d.name),
              senderId: fsStr(mf, 'senderId'),
              senderName: fsStr(mf, 'senderName') || 'Member',
              text: fsStr(mf, 'text'),
              createdAtMs: fsTimeMs(mf, 'createdAtMs', 'createdAt'),
              removedByModeration: fsBool(mf, 'removedByModeration'),
            };
          });
        excerpt = buildReportedMessageExcerpt(rawMessages, reportedMessageIds, 2);
      }
    }

    await writeCommsAuditLog(ctx.docsBase, ctx.saToken, {
      actorUid: guard.uid,
      actorEmail: guard.email,
      action: 'comms.report.view',
      targetType: 'report',
      targetId: reportId,
      summary: legacyThreadOnly
        ? `Viewed metadata only for legacy report ${reportId}.`
        : `Viewed ${excerpt.length} excerpt message(s) for report ${reportId}.`,
      reason: reasonCheck.reason,
    });

    return c.json({
      ok: true,
      report: {
        id: reportId,
        targetType,
        targetId: fsStr(rf, 'targetId'),
        chatId,
        reportedMessageIds,
        targetAuthorUid: fsStr(rf, 'targetAuthorUid'),
        reporterUid,
        reporterName: fsStr(rf, 'reporterName') || 'Member',
        category: fsStr(rf, 'category') || 'other',
        severity: fsStr(rf, 'severity') || 'medium',
        reason: fsStr(rf, 'reason'),
        status: fsStr(rf, 'status') || 'open',
        resolutionAction: fsStr(rf, 'resolutionAction'),
        reviewedBy: fsStr(rf, 'reviewedBy'),
        reviewedAtMs: fsTimeMs(rf, 'reviewedAtMs'),
        createdAtMs: fsTimeMs(rf, 'createdAtMs', 'createdAt'),
        updatedAtMs: fsTimeMs(rf, 'updatedAtMs', 'updatedAt'),
      },
      legacyThreadOnly,
      participantVerified: true,
      participantCount: memberIds.length,
      excerpt,
    });
  });

  app.post('/api/admin/comms/reports/:reportId/action', requireVerifiedAuth, async (c) => {
    const guard = await requireCommsAccess(c);
    if (!guard.ok) return guard.response;

    const reportId = (c.req.param('reportId') || '').trim();
    if (!isValidFirestoreDocId(reportId)) {
      return c.json({ error: 'Invalid report ID.' }, 400);
    }

    const body = await c.req.json().catch(() => null);
    const parsed = validateCommsModerationAction(body);
    if (!parsed.ok) {
      return c.json({ error: parsed.error }, 400);
    }
    const { action, reason, targetMessageId, targetUid } = parsed.value;

    const ctx = await getCommsFirestoreContext(c.env);
    if (!ctx.ok) return c.json({ error: ctx.error }, ctx.status as 503);

    const reportRes = await fetch(`${ctx.docsBase}/reports/${encodeURIComponent(reportId)}`, {
      headers: { Authorization: `Bearer ${ctx.saToken}` },
    });
    if (reportRes.status === 404) {
      return c.json({ error: 'Report not found.' }, 404);
    }
    if (!reportRes.ok) {
      return c.json({ error: 'Unable to fetch report.' }, 502);
    }
    const reportDoc = (await reportRes.json()) as FsDoc;
    const rf = reportDoc.fields || {};
    const targetType = fsStr(rf, 'targetType');
    if (targetType !== 'chat' && targetType !== 'message') {
      return c.json({ error: 'This endpoint only moderates chat and message reports.' }, 400);
    }

    const reporterUid = fsStr(rf, 'reporterUid');
    const chatId = fsStr(rf, 'chatId') || (targetType === 'chat' ? fsStr(rf, 'targetId') : '');
    const explicitMessageIds = fsStrArr(rf, 'reportedMessageIds');
    const allowedMessageIds = new Set(
      explicitMessageIds.length > 0
        ? explicitMessageIds
        : targetType === 'message' && isValidFirestoreDocId(fsStr(rf, 'targetId'))
          ? [fsStr(rf, 'targetId')]
          : []
    );

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let resolutionAction = '';
    let nextReportStatus: 'resolved' | 'dismissed' = 'resolved';

    if (action === 'dismiss') {
      nextReportStatus = 'dismissed';
      resolutionAction = `Dismissed: ${reason}`.slice(0, 120);
    } else if (action === 'remove-message') {
      if (!chatId || !isValidFirestoreDocId(chatId)) {
        return c.json({ error: 'Report does not reference a valid conversation.' }, 400);
      }
      if (!targetMessageId || !allowedMessageIds.has(targetMessageId)) {
        return c.json(
          { error: 'Forbidden: only specifically reported messages can be removed.' },
          403
        );
      }
      const chatRes = await fetch(`${ctx.docsBase}/chats/${encodeURIComponent(chatId)}`, {
        headers: { Authorization: `Bearer ${ctx.saToken}` },
      });
      if (!chatRes.ok) return c.json({ error: 'Referenced conversation not found.' }, 404);
      const chatDoc = (await chatRes.json()) as FsDoc;
      if (!fsStrArr(chatDoc.fields, 'memberIds').includes(reporterUid)) {
        return c.json({ error: 'Forbidden: reporter is not a participant.' }, 403);
      }
      // Soft-redact content instead of hard-deleting threads or records.
      const patchMsgRes = await fetch(
        `${ctx.docsBase}/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(
          targetMessageId
        )}?updateMask.fieldPaths=text&updateMask.fieldPaths=removedByModeration&updateMask.fieldPaths=removedAtMs&updateMask.fieldPaths=removedBy`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${ctx.saToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fields: {
              text: { stringValue: REMOVED_MESSAGE_PLACEHOLDER },
              removedByModeration: { booleanValue: true },
              removedAtMs: { integerValue: String(nowMs) },
              removedBy: { stringValue: guard.uid },
            },
          }),
        }
      );
      if (!patchMsgRes.ok) {
        return c.json({ error: 'Unable to remove reported message.' }, 502);
      }
      resolutionAction = `Removed reported message ${targetMessageId}`.slice(0, 120);
    } else if (action === 'warn' || action === 'suspend') {
      if (!targetUid || !isValidFirestoreDocId(targetUid)) {
        return c.json({ error: 'A valid target user ID is required.' }, 400);
      }
      if (targetUid === guard.uid) {
        return c.json({ error: 'You cannot take moderation action against your own account.' }, 400);
      }
      if (!chatId || !isValidFirestoreDocId(chatId)) {
        return c.json({ error: 'Report does not reference a valid conversation.' }, 400);
      }
      const chatRes = await fetch(`${ctx.docsBase}/chats/${encodeURIComponent(chatId)}`, {
        headers: { Authorization: `Bearer ${ctx.saToken}` },
      });
      if (!chatRes.ok) return c.json({ error: 'Referenced conversation not found.' }, 404);
      const chatDoc = (await chatRes.json()) as FsDoc;
      const memberIds = fsStrArr(chatDoc.fields, 'memberIds');
      if (!memberIds.includes(reporterUid) || !memberIds.includes(targetUid)) {
        return c.json({ error: 'Forbidden: target user must be a participant of the reported conversation.' }, 403);
      }

      if (action === 'warn') {
        const notifId = `warn_${nowMs}_${generateCryptoTokenHex(4)}`;
        const warnRes = await fetch(
          `${ctx.docsBase}/users/${encodeURIComponent(targetUid)}/notifications/${encodeURIComponent(notifId)}`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${ctx.saToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              fields: {
                id: { stringValue: notifId },
                recipientId: { stringValue: targetUid },
                actorId: { stringValue: guard.uid },
                actorName: { stringValue: 'Looma Moderation' },
                actorAvatar: { stringValue: '' },
                type: { stringValue: 'system' },
                title: { stringValue: 'Community Guidelines Warning' },
                body: { stringValue: reason.slice(0, 240) },
                targetPostId: { stringValue: '' },
                read: { booleanValue: false },
                createdAt: { timestampValue: nowIso },
              },
            }),
          }
        );
        if (!warnRes.ok) {
          return c.json({ error: 'Unable to send moderation warning.' }, 502);
        }
        resolutionAction = `Warned participant ${targetUid}`.slice(0, 120);
      } else {
        const modRes = await fetch(
          `${ctx.docsBase}/userModeration/${encodeURIComponent(targetUid)}`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${ctx.saToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              fields: {
                uid: { stringValue: targetUid },
                status: { stringValue: 'suspended' },
                reason: { stringValue: reason.slice(0, 400) },
                updatedBy: { stringValue: guard.uid },
                updatedAt: { timestampValue: nowIso },
              },
            }),
          }
        );
        if (!modRes.ok) {
          return c.json({ error: 'Unable to suspend participant.' }, 502);
        }
        resolutionAction = `Suspended participant ${targetUid}`.slice(0, 120);
      }
    }

    const updateReportRes = await fetch(
      `${ctx.docsBase}/reports/${encodeURIComponent(
        reportId
      )}?updateMask.fieldPaths=status&updateMask.fieldPaths=resolutionAction&updateMask.fieldPaths=reviewedBy&updateMask.fieldPaths=reviewedAtMs&updateMask.fieldPaths=updatedAt`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${ctx.saToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            status: { stringValue: nextReportStatus },
            resolutionAction: { stringValue: resolutionAction },
            reviewedBy: { stringValue: guard.uid },
            reviewedAtMs: { integerValue: String(nowMs) },
            updatedAt: { timestampValue: nowIso },
          },
        }),
      }
    );
    if (!updateReportRes.ok) {
      return c.json({ error: 'Unable to update report resolution.' }, 502);
    }

    await writeCommsAuditLog(ctx.docsBase, ctx.saToken, {
      actorUid: guard.uid,
      actorEmail: guard.email,
      action: `comms.report.${action}`,
      targetType: 'report',
      targetId: reportId,
      summary: resolutionAction,
      reason,
    });

    return c.json({
      ok: true,
      reportId,
      action,
      status: nextReportStatus,
      resolutionAction,
    });
  });

  app.get('/api/admin/comms/support-threads', requireVerifiedAuth, async (c) => {
    const guard = await requireCommsAccess(c);
    if (!guard.ok) return guard.response;

    const supportUids = parseOfficialSupportUids(c.env.LOOMA_SUPPORT_UID);
    if (supportUids.length === 0) {
      return c.json({
        ok: true,
        configured: false,
        threads: [],
        message: 'Set LOOMA_SUPPORT_UID to enable Looma Administration support threads.',
      });
    }

    const ctx = await getCommsFirestoreContext(c.env);
    if (!ctx.ok) return c.json({ error: ctx.error }, ctx.status as 503);

    const primarySupportUid = supportUids[0];
    const queryRes = await fetch(`${ctx.docsBase}:runQuery`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ctx.saToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'chats' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'memberIds' },
              op: 'ARRAY_CONTAINS',
              value: { stringValue: primarySupportUid },
            },
          },
          limit: 60,
        },
      }),
    });
    if (!queryRes.ok) {
      return c.json({ error: 'Unable to load support threads.' }, 502);
    }

    const rows = (await queryRes.json().catch(() => [])) as Array<{ document?: FsDoc }>;
    const threads = rows
      .map((row) => row.document)
      .filter((d): d is FsDoc => Boolean(d?.fields))
      .filter((d) => isSupportThreadMemberList(fsStrArr(d.fields, 'memberIds'), supportUids))
      .map((d) => {
        const f = d.fields!;
        return {
          id: fsStr(f, 'id') || fsDocIdFromName(d.name),
          title: fsStr(f, 'title') || 'Support Thread',
          isGroup: fsBool(f, 'isGroup'),
          memberIds: fsStrArr(f, 'memberIds'),
          lastMessagePreview: sanitizeCommsMessageText(fsStr(f, 'lastMessageText')),
          updatedAtMs: fsTimeMs(f, 'updatedAtMs', 'updatedAt'),
          createdAtMs: fsTimeMs(f, 'createdAtMs', 'createdAt'),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    return c.json({ ok: true, configured: true, threads });
  });

  app.get('/api/admin/comms/support-threads/:chatId/messages', requireVerifiedAuth, async (c) => {
    const guard = await requireCommsAccess(c);
    if (!guard.ok) return guard.response;

    const chatId = (c.req.param('chatId') || '').trim();
    if (!isValidFirestoreDocId(chatId)) {
      return c.json({ error: 'Invalid thread ID.' }, 400);
    }
    const reasonCheck = validateCommsReason(c.req.query('reason'));
    if (!reasonCheck.ok) {
      return c.json({ error: reasonCheck.error }, 400);
    }
    const supportUids = parseOfficialSupportUids(c.env.LOOMA_SUPPORT_UID);
    if (supportUids.length === 0) {
      return c.json({ error: 'Support thread account is not configured.' }, 404);
    }

    const ctx = await getCommsFirestoreContext(c.env);
    if (!ctx.ok) return c.json({ error: ctx.error }, ctx.status as 503);

    const chatRes = await fetch(`${ctx.docsBase}/chats/${encodeURIComponent(chatId)}`, {
      headers: { Authorization: `Bearer ${ctx.saToken}` },
    });
    if (chatRes.status === 404) {
      return c.json({ error: 'Support thread not found.' }, 404);
    }
    if (!chatRes.ok) {
      return c.json({ error: 'Unable to load support thread.' }, 502);
    }
    const chatDoc = (await chatRes.json()) as FsDoc;
    const memberIds = fsStrArr(chatDoc.fields, 'memberIds');
    if (!isSupportThreadMemberList(memberIds, supportUids)) {
      return c.json(
        { error: 'Forbidden: private user conversations cannot be viewed.' },
        403
      );
    }

    const msgsRes = await fetch(
      `${ctx.docsBase}/chats/${encodeURIComponent(chatId)}/messages?pageSize=200`,
      {
        headers: { Authorization: `Bearer ${ctx.saToken}` },
      }
    );
    if (!msgsRes.ok) {
      return c.json({ error: 'Unable to load support thread messages.' }, 502);
    }
    const msgsPayload = (await msgsRes.json().catch(() => ({}))) as { documents?: FsDoc[] };
    const messages = (msgsPayload.documents || [])
      .filter((d) => Boolean(d.fields))
      .map((d) => {
        const mf = d.fields!;
        const sanitized = classifyAndSanitizeCommsMessage(
          fsStr(mf, 'text'),
          fsBool(mf, 'removedByModeration')
        );
        const senderId = fsStr(mf, 'senderId');
        return {
          id: fsStr(mf, 'id') || fsDocIdFromName(d.name),
          senderId,
          senderName: fsStr(mf, 'senderName') || 'Member',
          isSupportAgent: supportUids.includes(senderId),
          text: sanitized.text,
          messageKind: sanitized.messageKind,
          removedByModeration: sanitized.removedByModeration,
          createdAtMs: fsTimeMs(mf, 'createdAtMs', 'createdAt'),
        };
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);

    await writeCommsAuditLog(ctx.docsBase, ctx.saToken, {
      actorUid: guard.uid,
      actorEmail: guard.email,
      action: 'comms.support.view',
      targetType: 'support_chat',
      targetId: chatId,
      summary: `Viewed support thread ${chatId} (${messages.length} messages).`,
      reason: reasonCheck.reason,
    });

    return c.json({
      ok: true,
      thread: {
        id: chatId,
        title: fsStr(chatDoc.fields, 'title') || 'Support Thread',
        memberIds,
      },
      messages,
    });
  });

  app.post('/api/admin/comms/support-threads/:chatId/messages', requireVerifiedAuth, async (c) => {
    const guard = await requireCommsAccess(c);
    if (!guard.ok) return guard.response;

    const chatId = (c.req.param('chatId') || '').trim();
    if (!isValidFirestoreDocId(chatId)) {
      return c.json({ error: 'Invalid thread ID.' }, 400);
    }
    const body = (await c.req.json().catch(() => null)) as { text?: unknown; reason?: unknown } | null;
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (text.length < 1 || text.length > 1000) {
      return c.json({ error: 'Reply text must be between 1 and 1000 characters.' }, 400);
    }
    const reasonCheck = validateCommsReason(body?.reason);
    if (!reasonCheck.ok) {
      return c.json({ error: reasonCheck.error }, 400);
    }
    const supportUids = parseOfficialSupportUids(c.env.LOOMA_SUPPORT_UID);
    if (supportUids.length === 0) {
      return c.json({ error: 'Support thread account is not configured.' }, 404);
    }
    const supportSenderUid = supportUids[0];
    const supportSenderName =
      (c.env.LOOMA_SUPPORT_NAME || 'Looma Administration').trim().slice(0, 60) || 'Looma Administration';

    const ctx = await getCommsFirestoreContext(c.env);
    if (!ctx.ok) return c.json({ error: ctx.error }, ctx.status as 503);

    const chatRes = await fetch(`${ctx.docsBase}/chats/${encodeURIComponent(chatId)}`, {
      headers: { Authorization: `Bearer ${ctx.saToken}` },
    });
    if (chatRes.status === 404) {
      return c.json({ error: 'Support thread not found.' }, 404);
    }
    if (!chatRes.ok) {
      return c.json({ error: 'Unable to load support thread.' }, 502);
    }
    const chatDoc = (await chatRes.json()) as FsDoc;
    const memberIds = fsStrArr(chatDoc.fields, 'memberIds');
    if (!isSupportThreadMemberList(memberIds, supportUids)) {
      return c.json(
        { error: 'Forbidden: replies are only allowed in Looma Administration support threads.' },
        403
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const messageId = `sup_${nowMs}_${generateCryptoTokenHex(4)}`;
    const sanitizedPreview = sanitizeCommsMessageText(text).slice(0, 120);

    const createMsgRes = await fetch(
      `${ctx.docsBase}/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${ctx.saToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            id: { stringValue: messageId },
            chatId: { stringValue: chatId },
            senderId: { stringValue: supportSenderUid },
            senderName: { stringValue: supportSenderName },
            senderAvatar: { stringValue: '' },
            text: { stringValue: text },
            memberIds: { arrayValue: { values: memberIds.map((m) => ({ stringValue: m })) } },
            createdAt: { timestampValue: nowIso },
          },
        }),
      }
    );
    if (!createMsgRes.ok) {
      return c.json({ error: 'Unable to send support reply.' }, 502);
    }

    await fetch(
      `${ctx.docsBase}/chats/${encodeURIComponent(
        chatId
      )}?updateMask.fieldPaths=lastMessageText&updateMask.fieldPaths=lastMessageSenderId&updateMask.fieldPaths=updatedAt`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${ctx.saToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            lastMessageText: { stringValue: sanitizedPreview },
            lastMessageSenderId: { stringValue: supportSenderUid },
            updatedAt: { timestampValue: nowIso },
          },
        }),
      }
    );

    await writeCommsAuditLog(ctx.docsBase, ctx.saToken, {
      actorUid: guard.uid,
      actorEmail: guard.email,
      action: 'comms.support.reply',
      targetType: 'support_chat',
      targetId: chatId,
      summary: `Replied as ${supportSenderName} in support thread ${chatId}.`,
      reason: reasonCheck.reason,
    });

    return c.json({
      ok: true,
      message: {
        id: messageId,
        senderId: supportSenderUid,
        senderName: supportSenderName,
        isSupportAgent: true,
        text: sanitizeCommsMessageText(text),
        messageKind: 'text',
        removedByModeration: false,
        createdAtMs: nowMs,
      },
    });
  });

  // --- Cloudflare Calls / WebRTC SFU Endpoints (Protected & Scoped) ---
  app.get('/api/calls/status', (c) => {
    const parsed = parseCallsConfig(c.env);
    const turnKeyStatus = parseTurnKeyConfig(c.env);
    const staticIce = parseIceServersConfig(c.env);
    return c.json({
      provider: 'cloudflare-calls',
      configured: parsed.configured,
      hasTurnConfigured: turnKeyStatus.configured || staticIce.hasTurnConfigured,
    });
  });

  app.get('/api/calls/ice-servers', requireVerifiedAuth, async (c) => {
    try {
      const ice = await resolveCallsIceServers({ env: c.env });
      return c.json({
        iceServers: ice.iceServers,
        hasTurnConfigured: ice.hasTurnConfigured,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to generate TURN ICE server credentials.';
      console.error('Failed to resolve ICE servers:', message);
      return c.json({ error: message }, 502);
    }
  });

  app.post('/api/calls/sessions/new', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const rate = rateLimiter.check(`calls:new:${authUser.uid}`, 20, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Call session creation rate limit exceeded.' }, 429);
    }

    const parsed = parseCallsConfig(c.env);
    if (!parsed.configured || !parsed.config) {
      return c.json(
        {
          error:
            'Cloudflare Calls is not configured. Configure CLOUDFLARE_CALLS_APP_ID and CLOUDFLARE_CALLS_APP_TOKEN.',
        },
        503
      );
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      callId?: unknown;
      idempotencyKey?: unknown;
      roomType?: unknown;
    };
    const callId = typeof body.callId === 'string' ? body.callId.trim() : '';
    if (!isValidCallRoomId(callId)) {
      return c.json({ error: 'Valid callId is required to create a call session.' }, 400);
    }

    const roomType = body.roomType === 'podcast' ? 'podcast' : 'call';
    const membership =
      roomType === 'podcast'
        ? await verifyPodcastRoomMembership(c.env, callId, authUser.uid, authToken)
        : await verifyCallRoomMembership(c.env, callId, authUser.uid, authToken);
    if (!membership.allowed) {
      return c.json(
        { error: membership.error || 'Forbidden.' },
        membership.status as 403
      );
    }

    const idemSuffix =
      typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
        ? body.idempotencyKey.trim().slice(0, 64)
        : '';
    const dedupeKey = `${authUser.uid}:${callId}:${idemSuffix}`;
    const existing = recentCallSessionCache.get(dedupeKey);
    const nowMs = Date.now();

    if (idemSuffix && existing && existing.expiresAtMs > nowMs) {
      const cachedIceCheck = validateIceServersConfig(existing.iceServers);
      if (existing.iceExpiresAtMs > nowMs && cachedIceCheck.valid) {
        return c.json(
          {
            sessionId: existing.sessionId,
            sessionToken: existing.sessionToken,
            callId,
            iceServers: cachedIceCheck.iceServers,
            hasTurnConfigured: existing.hasTurnConfigured,
          },
          200
        );
      }

      try {
        const refreshedIce = await resolveCallsIceServers({ env: c.env });
        recentCallSessionCache.set(dedupeKey, {
          ...existing,
          iceServers: refreshedIce.iceServers,
          hasTurnConfigured: refreshedIce.hasTurnConfigured,
          iceExpiresAtMs: Date.now() + 30_000,
        });
        return c.json(
          {
            sessionId: existing.sessionId,
            sessionToken: existing.sessionToken,
            callId,
            iceServers: refreshedIce.iceServers,
            hasTurnConfigured: refreshedIce.hasTurnConfigured,
          },
          200
        );
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Failed to generate TURN ICE server credentials.';
        console.error('Failed to refresh TURN credentials for cached call session:', message);
        return c.json({ error: message }, 502);
      }
    }

    let ice: { iceServers: RTCIceServer[]; hasTurnConfigured: boolean };
    try {
      ice = await resolveCallsIceServers({ env: c.env });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to generate TURN ICE server credentials.';
      console.error('Failed to resolve TURN credentials for new call session:', message);
      return c.json({ error: message }, 502);
    }

    try {
      const cfUrl = buildCloudflareCallsUrl(parsed.config.appId, 'sessions/new');
      const cfRes = await fetch(cfUrl, {
        method: 'POST',
        headers: formatCallsHeaders(parsed.config.appToken),
      });

      const data = await readUpstreamJson(cfRes);
      if (!cfRes.ok || typeof data.sessionId !== 'string') {
        const message = extractCallsErrorMessage(data, cfRes.status);
        return c.json({ ...data, error: message }, (cfRes.status || 502) as 502);
      }

      const secret = await deriveHmacSecret(c.env, 'calls-session');
      const sessionToken = await signScopedHmacToken<CallsSessionBindingPayload>(
        {
          kind: 'calls-session',
          uid: authUser.uid,
          callId,
          cfSessionId: data.sessionId,
          exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        },
        secret
      );

      if (idemSuffix) {
        const cacheUntil = Date.now() + 30_000;
        recentCallSessionCache.set(dedupeKey, {
          sessionId: data.sessionId,
          sessionToken,
          iceServers: ice.iceServers,
          hasTurnConfigured: ice.hasTurnConfigured,
          iceExpiresAtMs: cacheUntil,
          expiresAtMs: cacheUntil,
        });
      }

      return c.json(
        {
          ...data,
          sessionToken,
          callId,
          iceServers: ice.iceServers,
          hasTurnConfigured: ice.hasTurnConfigured,
        },
        201
      );
    } catch (err) {
      console.error('Failed to create Cloudflare Calls session:', err);
      return c.json({ error: 'Failed to create Cloudflare Calls session.' }, 502);
    }
  });

  const verifyCallsSessionBinding = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>,
    sessionId: string
  ): Promise<{ ok: true; payload: CallsSessionBindingPayload } | { ok: false; response: Response }> => {
    const authUser = c.get('authUser');
    if (!isValidCallsSessionId(sessionId)) {
      return {
        ok: false,
        response: c.json({ error: 'Invalid sessionId.' }, 400),
      };
    }

    const sessionToken =
      c.req.header('x-call-session-token') || c.req.query('sessionToken') || '';
    if (!sessionToken) {
      return {
        ok: false,
        response: c.json({ error: 'Missing X-Call-Session-Token header.' }, 403),
      };
    }

    const secret = await deriveHmacSecret(c.env, 'calls-session');
    const verified = await verifyScopedHmacToken<CallsSessionBindingPayload>(
      sessionToken,
      secret
    );
    if (
      !verified ||
      verified.kind !== 'calls-session' ||
      verified.uid !== authUser.uid ||
      verified.cfSessionId !== sessionId
    ) {
      return {
        ok: false,
        response: c.json(
          { error: 'Forbidden: sessionId does not belong to your authenticated call session.' },
          403
        ),
      };
    }

    return { ok: true, payload: verified };
  };

  app.get('/api/calls/sessions/:sessionId', requireVerifiedAuth, async (c) => {
    const sessionId = (c.req.param('sessionId') || '').trim();
    const binding = await verifyCallsSessionBinding(c, sessionId);
    if (!binding.ok) return binding.response;

    const parsed = parseCallsConfig(c.env);
    if (!parsed.configured || !parsed.config) {
      return c.json({ error: 'Cloudflare Calls is not configured.' }, 503);
    }

    try {
      const cfUrl = buildCloudflareCallsUrl(
        parsed.config.appId,
        `sessions/${encodeURIComponent(sessionId)}`
      );
      const cfRes = await fetch(cfUrl, {
        method: 'GET',
        headers: formatCallsHeaders(parsed.config.appToken),
      });
      const data = await readUpstreamJson(cfRes);
      if (!cfRes.ok) {
        return c.json(
          { ...data, error: extractCallsErrorMessage(data, cfRes.status) },
          cfRes.status as 400
        );
      }
      return c.json(data, cfRes.status as 200);
    } catch {
      return c.json({ error: 'Failed to query Cloudflare Calls session.' }, 502);
    }
  });

  app.post('/api/calls/sessions/:sessionId/tracks/new', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const rate = rateLimiter.check(`calls:signal:${authUser.uid}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Calls signaling rate limit exceeded.' }, 429);
    }

    const sessionId = (c.req.param('sessionId') || '').trim();
    const binding = await verifyCallsSessionBinding(c, sessionId);
    if (!binding.ok) return binding.response;

    const parsed = parseCallsConfig(c.env);
    if (!parsed.configured || !parsed.config) {
      return c.json({ error: 'Cloudflare Calls is not configured.' }, 503);
    }

    const body = await c.req.json().catch(() => null);
    const check = validateCallsTracksPayload(body);
    if (!check.valid) {
      return c.json({ error: check.error || 'Invalid track payload.' }, 400);
    }

    try {
      const cfUrl = buildCloudflareCallsUrl(
        parsed.config.appId,
        `sessions/${encodeURIComponent(sessionId)}/tracks/new`
      );
      const cfRes = await fetch(cfUrl, {
        method: 'POST',
        headers: formatCallsHeaders(parsed.config.appToken),
        body: JSON.stringify(body),
      });
      const data = await readUpstreamJson(cfRes);
      if (!cfRes.ok) {
        return c.json(
          { ...data, error: extractCallsErrorMessage(data, cfRes.status) },
          cfRes.status as 400
        );
      }
      return c.json(data, cfRes.status as 200);
    } catch {
      return c.json({ error: 'Failed to negotiate tracks with Cloudflare Calls.' }, 502);
    }
  });

  app.put('/api/calls/sessions/:sessionId/renegotiate', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const rate = rateLimiter.check(`calls:signal:${authUser.uid}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Calls signaling rate limit exceeded.' }, 429);
    }

    const sessionId = (c.req.param('sessionId') || '').trim();
    const binding = await verifyCallsSessionBinding(c, sessionId);
    if (!binding.ok) return binding.response;

    const parsed = parseCallsConfig(c.env);
    if (!parsed.configured || !parsed.config) {
      return c.json({ error: 'Cloudflare Calls is not configured.' }, 503);
    }

    const body = await c.req.json().catch(() => null);
    const check = validateCallsRenegotiatePayload(body);
    if (!check.valid) {
      return c.json({ error: check.error || 'Invalid renegotiation payload.' }, 400);
    }

    try {
      const cfUrl = buildCloudflareCallsUrl(
        parsed.config.appId,
        `sessions/${encodeURIComponent(sessionId)}/renegotiate`
      );
      const cfRes = await fetch(cfUrl, {
        method: 'PUT',
        headers: formatCallsHeaders(parsed.config.appToken),
        body: JSON.stringify(body),
      });
      const data = await readUpstreamJson(cfRes);
      if (!cfRes.ok) {
        return c.json(
          { ...data, error: extractCallsErrorMessage(data, cfRes.status) },
          cfRes.status as 400
        );
      }
      return c.json(data, cfRes.status as 200);
    } catch {
      return c.json({ error: 'Failed to renegotiate Cloudflare Calls session.' }, 502);
    }
  });

  app.put('/api/calls/sessions/:sessionId/tracks/close', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const rate = rateLimiter.check(`calls:signal:${authUser.uid}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Calls signaling rate limit exceeded.' }, 429);
    }

    const sessionId = (c.req.param('sessionId') || '').trim();
    const binding = await verifyCallsSessionBinding(c, sessionId);
    if (!binding.ok) return binding.response;

    const parsed = parseCallsConfig(c.env);
    if (!parsed.configured || !parsed.config) {
      return c.json({ error: 'Cloudflare Calls is not configured.' }, 503);
    }

    const body = await c.req.json().catch(() => null);
    const check = validateCallsClosePayload(body);
    if (!check.valid) {
      return c.json({ error: check.error || 'Invalid tracks close payload.' }, 400);
    }

    try {
      const cfUrl = buildCloudflareCallsUrl(
        parsed.config.appId,
        `sessions/${encodeURIComponent(sessionId)}/tracks/close`
      );
      const cfRes = await fetch(cfUrl, {
        method: 'PUT',
        headers: formatCallsHeaders(parsed.config.appToken),
        body: JSON.stringify(body),
      });
      const data = await readUpstreamJson(cfRes);
      if (!cfRes.ok) {
        return c.json(
          { ...data, error: extractCallsErrorMessage(data, cfRes.status) },
          cfRes.status as 400
        );
      }
      return c.json(data, cfRes.status as 200);
    } catch {
      return c.json({ error: 'Failed to close tracks on Cloudflare Calls.' }, 502);
    }
  });

  async function getGoogleOAuthTokenForFcm(serviceAccountJson: string): Promise<string | null> {
    try {
      const parsed = JSON.parse(serviceAccountJson) as {
        client_email?: string;
        private_key?: string;
        token_uri?: string;
      };
      if (!parsed.client_email || !parsed.private_key) return null;
      const pem = parsed.private_key
        .replace(/-----BEGIN PRIVATE KEY-----/g, '')
        .replace(/-----END PRIVATE KEY-----/g, '')
        .replace(/\s+/g, '');
      const binaryDer = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
      const key = await crypto.subtle.importKey(
        'pkcs8',
        binaryDer.buffer,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const nowSec = Math.floor(Date.now() / 1000);
      const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      const claim = btoa(
        JSON.stringify({
          iss: parsed.client_email,
          scope:
            'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore',
          aud: parsed.token_uri || 'https://oauth2.googleapis.com/token',
          exp: nowSec + 3600,
          iat: nowSec,
        })
      )
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      const signingInput = new TextEncoder().encode(`${header}.${claim}`);
      const sigBuffer = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, signingInput);
      const sigBytes = new Uint8Array(sigBuffer);
      let sigStr = '';
      for (const b of sigBytes) sigStr += String.fromCharCode(b);
      const sigB64 = btoa(sigStr)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      const jwt = `${header}.${claim}.${sigB64}`;

      const tokenRes = await fetch(parsed.token_uri || 'https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(
          jwt
        )}`,
      });
      if (!tokenRes.ok) return null;
      const tokenData = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
      return tokenData.access_token || null;
    } catch {
      return null;
    }
  }

  app.post('/api/calls/notify', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const rate = rateLimiter.check(`calls:notify:${authUser.uid}`, 40, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Call notify rate limit exceeded.' }, 429);
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      callId?: string;
      status?: string;
      callerName?: string;
      isAudioOnly?: boolean;
      recipientIds?: string[];
    };

    const callId = typeof body.callId === 'string' ? body.callId.trim() : '';
    const status = typeof body.status === 'string' ? body.status.trim() : 'ringing';
    if (!isValidCallRoomId(callId)) {
      return c.json({ error: 'Valid callId is required.' }, 400);
    }

    const membership = await verifyCallRoomMembership(
      c.env,
      callId,
      authUser.uid,
      authToken
    );
    if (!membership.allowed) {
      return c.json({ error: membership.error || 'Forbidden.' }, 403);
    }

    const serviceAccountJson = (c.env.FCM_SERVICE_ACCOUNT_JSON || '').trim();
    if (!serviceAccountJson) {
      return c.json({ ok: true, delivered: 0, mode: 'firestore-realtime' });
    }

    const accessToken = await getGoogleOAuthTokenForFcm(serviceAccountJson);
    if (!accessToken) {
      return c.json({ ok: true, delivered: 0, mode: 'firestore-realtime' });
    }

    const fb = getFirebaseSettings(c.env);
    const recipients = Array.isArray(body.recipientIds)
      ? body.recipientIds.filter((id) => typeof id === 'string' && id && id !== authUser.uid).slice(0, 10)
      : [];

    let delivered = 0;
    const callerName = (body.callerName || 'Looma Caller').trim().slice(0, 60);
    const callKind = body.isAudioOnly ? 'Voice call' : 'Video call';

    for (const recipientUid of recipients) {
      const tokensUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fb.projectId
      )}/databases/${encodeURIComponent(fb.databaseId)}/documents/users/${encodeURIComponent(
        recipientUid
      )}/pushTokens`;
      const tokensRes = await fetch(tokensUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      }).catch(() => null);
      if (!tokensRes || !tokensRes.ok) continue;

      const tokensJson = (await tokensRes.json().catch(() => ({}))) as {
        documents?: Array<{ fields?: { token?: { stringValue?: string } } }>;
      };
      const docs = Array.isArray(tokensJson.documents) ? tokensJson.documents : [];
      for (const d of docs) {
        const token = d.fields?.token?.stringValue;
        if (!token) continue;
        const fcmRes = await fetch(
          `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(
            fb.projectId
          )}/messages:send`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token,
                data: {
                  type: 'call',
                  callId,
                  roomId: callId,
                  callerId: authUser.uid,
                  callerName,
                  status,
                  isAudioOnly: body.isAudioOnly ? 'true' : 'false',
                },
                android: {
                  priority: 'HIGH',
                  ttl: '35s',
                  ...(status === 'ringing'
                    ? {
                        notification: {
                          channel_id: 'looma_incoming_calls_high',
                          title: callerName,
                          body: `Incoming ${callKind} on Looma`,
                          sound: 'default',
                        },
                      }
                    : {}),
                },
                ...(status === 'ringing'
                  ? {
                      notification: {
                        title: callerName,
                        body: `Incoming ${callKind} on Looma`,
                      },
                    }
                  : {}),
              },
            }),
          }
        ).catch(() => null);
        if (fcmRes?.ok) {
          delivered += 1;
        }
      }
    }

    return c.json({ ok: true, delivered, mode: 'fcm-high-priority' });
  });

  // --- Marketplace & Ecommerce Reverse Proxy + Merchant SSO Endpoints ---
  type FirestoreDocFields = Record<string, { stringValue?: string; booleanValue?: boolean }>;

  async function readFirestoreDoc(
    env: WorkerEnv,
    collectionPath: string,
    docId: string,
    bearerToken: string
  ): Promise<{ ok: true; fields: FirestoreDocFields } | { ok: false; status: number }> {
    const fb = getFirebaseSettings(env);
    if (!fb.projectId) return { ok: false, status: 500 };
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents/${collectionPath}/${encodeURIComponent(
      docId
    )}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${bearerToken}` },
    });
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const json = (await res.json().catch(() => ({}))) as { fields?: FirestoreDocFields };
    return { ok: true, fields: json.fields || {} };
  }

  async function commitBusinessStoreLink(
    env: WorkerEnv,
    bpId: string,
    storeId: string,
    storeSlug: string,
    bearerToken: string
  ): Promise<boolean> {
    const fb = getFirebaseSettings(env);
    if (!fb.projectId) return false;
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents:commit`;
    const docName = `projects/${fb.projectId}/databases/${fb.databaseId}/documents/businessProfiles/${bpId}`;
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerToken}`,
      },
      body: JSON.stringify({
        writes: [
          {
            update: {
              name: docName,
              fields: {
                commerceStoreId: { stringValue: storeId },
                commerceStoreSlug: { stringValue: storeSlug },
              },
            },
            updateMask: {
              fieldPaths: ['commerceStoreId', 'commerceStoreSlug'],
            },
            updateTransforms: [
              {
                fieldPath: 'updatedAt',
                setToServerValue: 'REQUEST_TIME',
              },
            ],
          },
        ],
      }),
    });
    return res.ok;
  }

  function resolveCountryFromLocation(rawLocation: string): { country: string; countryCode: string } {
    const clean = rawLocation.trim();
    if (!clean) return { country: '', countryCode: '' };
    const direct = resolveCountryOption(clean);
    if (direct) return { country: direct.name, countryCode: direct.code };
    const parts = clean.split(/[,/|]+/).map((p) => p.trim()).filter(Boolean).reverse();
    for (const part of parts) {
      const match = resolveCountryOption(part);
      if (match) return { country: match.name, countryCode: match.code };
    }
    return { country: '', countryCode: '' };
  }

  async function verifyBusinessMembershipServer(
    env: WorkerEnv,
    bpId: string,
    uid: string,
    bearerToken: string
  ): Promise<
    | {
        ok: true;
        role: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
        bp: {
          slug: string;
          displayName: string;
          currency: string;
          ownerUid: string;
          commerceStoreId: string;
          commerceStoreSlug: string;
          bio: string;
          location: string;
          country: string;
          countryCode: string;
          logoUrl: string;
          bannerUrl: string;
          category: string;
        };
      }
    | { ok: false; status: number; error: string }
  > {
    const bpDoc = await readFirestoreDoc(env, 'businessProfiles', bpId, bearerToken);
    if (!bpDoc.ok) {
      return {
        ok: false,
        status: bpDoc.status === 404 ? 404 : 403,
        error:
          bpDoc.status === 404
            ? 'Business Profile not found.'
            : 'Forbidden: unable to read Business Profile.',
      };
    }

    const bpFields = bpDoc.fields;
    const bpStatus = bpFields.status?.stringValue || 'ACTIVE';
    if (bpStatus !== 'ACTIVE') {
      return {
        ok: false,
        status: 403,
        error: 'Business Profile is not active.',
      };
    }

    const ownerUid = bpFields.ownerUid?.stringValue || '';
    const membershipDoc = await readFirestoreDoc(
      env,
      'businessMemberships',
      `${bpId}_${uid}`,
      bearerToken
    );

    let role: 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER' | null = null;
    if (membershipDoc.ok) {
      const mStatus = (membershipDoc.fields.status?.stringValue || '').toUpperCase();
      const mRole = (membershipDoc.fields.role?.stringValue || '').toUpperCase();
      if (
        mStatus === 'ACTIVE' &&
        (mRole === 'OWNER' || mRole === 'ADMIN' || mRole === 'EDITOR' || mRole === 'VIEWER')
      ) {
        role = mRole;
      }
    } else if (ownerUid && ownerUid === uid) {
      role = 'OWNER';
    }

    if (!role) {
      return {
        ok: false,
        status: 403,
        error: 'Forbidden: you do not have an active role on this Business Profile.',
      };
    }

    const rawLocation = bpFields.location?.stringValue || '';
    const parsedCountry = resolveCountryFromLocation(rawLocation);

    return {
      ok: true,
      role,
      bp: {
        slug: bpFields.slug?.stringValue || bpId,
        displayName: bpFields.displayName?.stringValue || 'Looma Business',
        currency: bpFields.currency?.stringValue || 'USD',
        ownerUid,
        commerceStoreId: bpFields.commerceStoreId?.stringValue || '',
        commerceStoreSlug: bpFields.commerceStoreSlug?.stringValue || '',
        bio: bpFields.bio?.stringValue || '',
        location: rawLocation,
        country: parsedCountry.country,
        countryCode: parsedCountry.countryCode,
        logoUrl: bpFields.logoUrl?.stringValue || '',
        bannerUrl: bpFields.bannerUrl?.stringValue || '',
        category: bpFields.category?.stringValue || 'General',
      },
    };
  }

  app.get('/api/commerce/status', (c) => {
    const cfg = parseCommerceConfig(c.env);
    return c.json({
      configured: Boolean(cfg.apiUrl),
      upstreamConfigured: Boolean(cfg.apiUrl),
      adminDashboardUrl: cfg.adminDashboardUrl || null,
      ssoConfigured: Boolean(cfg.apiUrl && cfg.internalSsoSecret),
    });
  });

  app.get('/api/maps/config', (c) => {
    const apiKey = (
      c.env.VITE_GOOGLE_MAPS_API_KEY ||
      c.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    return c.json(
      {
        configured: Boolean(apiKey),
        apiKey,
      },
      200,
      {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      }
    );
  });

  app.post('/api/business-profiles/:bpId/provision-store', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const activeProfile = c.get('activeProfile');
    const bpId = (c.req.param('bpId') || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(bpId)) {
      return c.json({ error: 'Invalid Business Profile ID.' }, 400);
    }

    if (
      activeProfile?.explicit &&
      (activeProfile.profileType !== 'business' || activeProfile.profileId !== bpId)
    ) {
      return c.json(
        {
          code: 'ACTIVE_PROFILE_MISMATCH',
          error: 'Forbidden: active profile ID does not match target business profile.',
        },
        403
      );
    }

    const verifiedMembership = await verifyBusinessMembershipServer(
      c.env,
      bpId,
      authUser.uid,
      authToken
    );
    if (!verifiedMembership.ok) {
      return c.json({ error: verifiedMembership.error }, verifiedMembership.status as 403);
    }

    const isDeveloperAdmin = await verifyAdminRequest(c);
    if (!isDeveloperAdmin) {
      return c.json(
        {
          code: 'DEVELOPER_STORE_ONLY',
          error: 'Store creation is restricted to developer administrators.',
        },
        403
      );
    }

    if (verifiedMembership.bp.commerceStoreId) {
      return c.json({
        ok: true,
        storeId: verifiedMembership.bp.commerceStoreId,
        storeSlug: verifiedMembership.bp.commerceStoreSlug,
        alreadyProvisioned: true,
      });
    }

    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json(
        {
          code: 'COMMERCE_SSO_UNCONFIGURED',
          error: 'Commerce store provisioning requires COMMERCE_API_URL and COMMERCE_INTERNAL_SSO_SECRET.',
        },
        503
      );
    }

    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/stores/provision`,
        {
          method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Looma-Internal-Secret': cfg.internalSsoSecret,
        },
        body: JSON.stringify({
          businessProfileId: bpId,
          ownerFirebaseUid: verifiedMembership.bp.ownerUid || authUser.uid,
          ownerEmail: authUser.email || '',
          ownerName: verifiedMembership.bp.displayName || authUser.email || 'Merchant',
          slug: verifiedMembership.bp.slug,
          name: verifiedMembership.bp.displayName,
          currency: verifiedMembership.bp.currency || 'USD',
          tagline: verifiedMembership.bp.bio,
          location: verifiedMembership.bp.location,
          country: verifiedMembership.bp.country,
          countryCode: verifiedMembership.bp.countryCode,
          logoUrl: verifiedMembership.bp.logoUrl,
          bannerUrl: verifiedMembership.bp.bannerUrl,
          category: verifiedMembership.bp.category,
        }),
      });
      const data = (await upstream.json().catch(() => ({}))) as {
        storeId?: string;
        storeSlug?: string;
        alreadyProvisioned?: boolean;
        error?: string;
      };
      if (!upstream.ok || !data.storeId) {
        return c.json(
          {
            error: data.error || 'Failed to provision Commerce store upstream.',
          },
          (upstream.status >= 400 ? upstream.status : 502) as 502
        );
      }

      const linked = await commitBusinessStoreLink(
        c.env,
        bpId,
        data.storeId,
        data.storeSlug || verifiedMembership.bp.slug,
        authToken
      );
      if (!linked) {
        console.warn('[worker/provision-store] Failed to link commerceStoreId back to Firestore:', bpId);
      }

      return c.json(
        {
          ok: true,
          storeId: data.storeId,
          storeSlug: data.storeSlug || verifiedMembership.bp.slug,
          alreadyProvisioned: Boolean(data.alreadyProvisioned),
        },
        201
      );
    } catch (err) {
      console.error('[worker/provision-store] Upstream provisioning failed:', err);
      return c.json(
        { error: 'Unable to reach Commerce API to provision store.' },
        502
      );
    }
  });

  app.post('/api/business-profiles/:bpId/sync-store', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const activeProfile = c.get('activeProfile');
    const bpId = (c.req.param('bpId') || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(bpId)) {
      return c.json({ error: 'Invalid Business Profile ID.' }, 400);
    }

    if (
      activeProfile?.explicit &&
      (activeProfile.profileType !== 'business' || activeProfile.profileId !== bpId)
    ) {
      return c.json(
        {
          code: 'ACTIVE_PROFILE_MISMATCH',
          error: 'Forbidden: active profile ID does not match target business profile.',
        },
        403
      );
    }

    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json({ ok: true, skipped: true });
    }

    const verifiedMembership = await verifyBusinessMembershipServer(
      c.env,
      bpId,
      authUser.uid,
      authToken
    );
    if (!verifiedMembership.ok) {
      return c.json({ error: verifiedMembership.error }, verifiedMembership.status as 403);
    }

    if (verifiedMembership.role !== 'OWNER' && verifiedMembership.role !== 'ADMIN') {
      return c.json(
        { error: 'Only Business Profile owners or admins can sync Commerce store metadata.' },
        403
      );
    }

    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/stores/sync`,
        {
          method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Looma-Internal-Secret': cfg.internalSsoSecret,
        },
        body: JSON.stringify({
          businessProfileId: bpId,
          storeId: verifiedMembership.bp.commerceStoreId || undefined,
          ownerFirebaseUid: verifiedMembership.bp.ownerUid || authUser.uid,
          slug: verifiedMembership.bp.slug,
          name: verifiedMembership.bp.displayName,
          currency: verifiedMembership.bp.currency || 'USD',
          tagline: verifiedMembership.bp.bio,
          location: verifiedMembership.bp.location,
          country: verifiedMembership.bp.country,
          countryCode: verifiedMembership.bp.countryCode,
          logoUrl: verifiedMembership.bp.logoUrl,
          bannerUrl: verifiedMembership.bp.bannerUrl,
          category: verifiedMembership.bp.category,
        }),
      });
      const data = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
      if (!upstream.ok) {
        return c.json({ ok: false, skipped: upstream.status === 404, ...data });
      }
      if (
        typeof data.storeId === 'string' &&
        data.storeId &&
        data.storeId !== verifiedMembership.bp.commerceStoreId
      ) {
        await commitBusinessStoreLink(
          c.env,
          bpId,
          data.storeId,
          typeof data.storeSlug === 'string' && data.storeSlug
            ? data.storeSlug
            : verifiedMembership.bp.slug,
          authToken
        );
      }
      return c.json({ ok: true, ...data });
    } catch {
      return c.json({ ok: false, error: 'Unable to reach Commerce store sync service.' }, 502);
    }
  });

  app.post('/api/commerce/sso/authorize', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const activeProfile = c.get('activeProfile');
    const rate = rateLimiter.check(`sso_auth:${authUser.uid}`, 30, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Too many SSO authorization attempts. Please wait a moment.' }, 429);
    }

    const body = (await c.req.json().catch(() => ({}))) as { businessProfileId?: unknown };
    const bpId = typeof body.businessProfileId === 'string' ? body.businessProfileId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(bpId)) {
      return c.json({ error: 'Valid businessProfileId is required.' }, 400);
    }

    if (
      activeProfile?.explicit &&
      (activeProfile.profileType !== 'business' || activeProfile.profileId !== bpId)
    ) {
      return c.json(
        {
          code: 'ACTIVE_PROFILE_MISMATCH',
          error: 'Forbidden: active profile ID does not match target business profile.',
        },
        403
      );
    }

    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret || !resolveCommerceSsoRedirectUrl(cfg, 'probe')) {
      return c.json(
        {
          code: 'COMMERCE_SSO_UNCONFIGURED',
          error: 'Commerce SSO requires COMMERCE_API_URL, COMMERCE_INTERNAL_SSO_SECRET, and a valid Commerce dashboard URL.',
        },
        503
      );
    }

    const verifiedMembership = await verifyBusinessMembershipServer(
      c.env,
      bpId,
      authUser.uid,
      authToken
    );
    if (!verifiedMembership.ok) {
      return c.json({ error: verifiedMembership.error }, verifiedMembership.status as 403);
    }

    const storeId = verifiedMembership.bp.commerceStoreId;
    const storeSlug = verifiedMembership.bp.commerceStoreSlug;

    if (!storeId) {
      return c.json(
        {
          code: 'STORE_CREATION_RESTRICTED',
          error: 'Stores must be manually created by a developer administrator.',
        },
        403
      );
    }

    try {
      const issueRes = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/sso/issue-code`,
        {
          method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Looma-Internal-Secret': cfg.internalSsoSecret,
        },
        body: JSON.stringify({
          businessProfileId: bpId,
          firebaseUid: authUser.uid,
          email: authUser.email || '',
          displayName: (authUser.email || '').split('@')[0] || verifiedMembership.bp.displayName,
          role: verifiedMembership.role,
        }),
      });

      const issueData = (await issueRes.json().catch(() => ({}))) as {
        code?: string;
        storeId?: string;
        storeSlug?: string;
        error?: string;
      };
      if (!issueRes.ok || !issueData.code) {
        return c.json(
          {
            code: 'COMMERCE_SSO_UPSTREAM_DENIED',
            error: issueData.error || 'Commerce API denied SSO authorization code.',
          },
          (issueRes.status >= 400 ? issueRes.status : 502) as 502
        );
      }

      const redirectUrl = resolveCommerceSsoRedirectUrl(cfg, issueData.code);
      if (!redirectUrl) {
        return c.json(
          {
            code: 'COMMERCE_SSO_UNCONFIGURED',
            error: 'Commerce Seller Portal dashboard URL is invalid or unconfigured.',
          },
          503
        );
      }

      return c.json({
        ok: true,
        storeId: issueData.storeId || storeId,
        storeSlug: issueData.storeSlug || storeSlug,
        redirectUrl,
      });
    } catch (err) {
      console.error('[worker/commerce/sso/authorize] Upstream error:', err);
      return c.json(
        {
          code: 'COMMERCE_SSO_UPSTREAM_UNREACHABLE',
          error: 'Unable to reach Commerce SSO authorization service.',
        },
        502
      );
    }
  });

  app.post('/api/commerce/sso/revoke', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const activeProfile = c.get('activeProfile');
    const body = (await c.req.json().catch(() => ({}))) as {
      businessProfileId?: unknown;
      firebaseUid?: unknown;
      email?: unknown;
      nextRole?: unknown;
      removeMember?: unknown;
    };

    const bpId = typeof body.businessProfileId === 'string' ? body.businessProfileId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(bpId)) {
      return c.json({ error: 'Valid businessProfileId is required.' }, 400);
    }

    if (
      activeProfile?.explicit &&
      (activeProfile.profileType !== 'business' || activeProfile.profileId !== bpId)
    ) {
      return c.json(
        {
          code: 'ACTIVE_PROFILE_MISMATCH',
          error: 'Forbidden: active profile ID does not match target business profile.',
        },
        403
      );
    }

    const verifiedMembership = await verifyBusinessMembershipServer(
      c.env,
      bpId,
      authUser.uid,
      authToken
    );
    if (!verifiedMembership.ok) {
      return c.json({ error: verifiedMembership.error }, verifiedMembership.status as 403);
    }

    if (verifiedMembership.role !== 'OWNER' && verifiedMembership.role !== 'ADMIN') {
      return c.json(
        { error: 'Only Business Profile owners or admins can revoke merchant sessions.' },
        403
      );
    }

    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json({ ok: true, revoked: 0, skipped: true });
    }

    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/sessions/revoke`,
        {
          method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Looma-Internal-Secret': cfg.internalSsoSecret,
        },
        body: JSON.stringify({
          businessProfileId: bpId,
          ...(typeof body.firebaseUid === 'string' && body.firebaseUid
            ? { firebaseUid: body.firebaseUid.trim() }
            : {}),
          ...(typeof body.email === 'string' && body.email
            ? { email: body.email.trim().toLowerCase() }
            : {}),
          ...(typeof body.nextRole === 'string' &&
          ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'].includes(body.nextRole.toUpperCase())
            ? { nextRole: body.nextRole.toUpperCase() }
            : {}),
          ...(typeof body.removeMember === 'boolean' ? { removeMember: body.removeMember } : {}),
        }),
      });
      const data = await upstream.json().catch(() => ({ ok: upstream.ok }));
      return c.json(data, upstream.status as 200);
    } catch (err) {
      console.error('[worker/commerce/sso/revoke] Upstream error:', err);
      return c.json({ error: 'Unable to reach Commerce session revocation service.' }, 502);
    }
  });

  // Admin-only automated internal SSO secret status and zero-downtime rotation
  app.get('/api/admin/commerce/sso/status', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'any');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: administrator access required.' }, 403);
    }
    const cfg = parseCommerceConfig(c.env);
    const local = loadLocalSecretFile();
    const hasSecret = Boolean(cfg.internalSsoSecret || local?.primary);
    const keyCount =
      cfg.validSsoSecrets && cfg.validSsoSecrets.length > 0
        ? cfg.validSsoSecrets.length
        : local?.validSecrets?.length || (hasSecret ? 1 : 0);
    return c.json({
      ok: true,
      configured: hasSecret,
      ssoStatus: hasSecret ? 'configured' : 'unprovisioned',
      keyCount,
      hasCloudflareApi: Boolean(
        (c.env as Record<string, unknown>).CLOUDFLARE_API_TOKEN ||
          process.env.CLOUDFLARE_API_TOKEN
      ),
      hasStoragePersisted: Boolean(local),
    });
  });

  app.post('/api/admin/commerce/sso/rotate', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'staff');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: staff administrator access required.' }, 403);
    }
    const result = await ensureAutomatedSsoSecretProvisioned({ forceRotate: true });
    return c.json({
      ok: result.status !== 'failed',
      status: result.status,
      rotated: result.rotated,
      keyCount: result.keyCount,
      cloudflareSynced: result.cloudflareSynced,
      message: result.message,
      error: result.error,
    });
  });

  app.get('/api/admin/commerce/orders', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'any');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: administrator access required.' }, 403);
    }
    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json({ error: 'Commerce API upstream or internal secret is not configured.' }, 503);
    }
    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/admin/orders`,
        {
          method: 'GET',
          headers: {
            'X-Looma-Internal-Secret': cfg.internalSsoSecret,
          },
        }
      );
      const data = await upstream.json().catch(() => ({ error: 'Invalid response from Commerce API.' }));
      return c.json(data, upstream.status as 200);
    } catch {
      return c.json({ error: 'Unable to reach Commerce API admin orders endpoint.' }, 502);
    }
  });

  app.delete('/api/admin/commerce/orders/:id', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'staff');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: staff administrator access required.' }, 403);
    }
    const orderId = (c.req.param('id') || '').trim();
    if (!orderId) {
      return c.json({ error: 'Order ID is required.' }, 400);
    }
    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json({ error: 'Commerce API upstream or internal secret is not configured.' }, 503);
    }
    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/admin/orders/${encodeURIComponent(orderId)}`,
        {
          method: 'DELETE',
          headers: {
            'X-Looma-Internal-Secret': cfg.internalSsoSecret,
          },
        }
      );
      const data = await upstream.json().catch(() => ({ error: 'Invalid response from Commerce API.' }));
      return c.json(data, upstream.status as 200);
    } catch {
      return c.json({ error: 'Unable to delete upstream Postgres order.' }, 502);
    }
  });

  app.post('/api/admin/commerce/cleanup', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'staff');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: staff administrator access required.' }, 403);
    }
    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json({ error: 'Commerce API upstream or internal secret is not configured.' }, 503);
    }
    const body = await c.req.json().catch(() => ({}));
    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/admin/cleanup`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Looma-Internal-Secret': cfg.internalSsoSecret,
          },
          body: JSON.stringify(body),
        }
      );
      const data = await upstream.json().catch(() => ({ error: 'Invalid response from Commerce API.' }));
      return c.json(data, upstream.status as 200);
    } catch {
      return c.json({ error: 'Unable to run Commerce cleanup.' }, 502);
    }
  });

  // --- Platform Monetization & Badge Verification Billing ---
  const loadFirestoreMonetizationConfig = async (
    env: WorkerEnv,
    bearerToken?: string
  ): Promise<MonetizationConfig> => {
    const fb = getFirebaseSettings(env);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents/adminConfig/monetization`;
    const headers: Record<string, string> = {};
    if (bearerToken) {
      headers.Authorization = `Bearer ${bearerToken}`;
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      return parseMonetizationConfigJson('');
    }
    const doc = (await res.json().catch(() => ({}))) as {
      fields?: { monetizationConfigJson?: { stringValue?: string } };
    };
    return parseMonetizationConfigJson(doc.fields?.monetizationConfigJson?.stringValue || '');
  };

  app.get('/api/monetization/config', async (c) => {
    try {
      const config = await loadFirestoreMonetizationConfig(c.env);
      const cfg = parseCommerceConfig(c.env);
      return c.json({
        config,
        commerceConfigured: Boolean(cfg.apiUrl && cfg.internalSsoSecret),
      });
    } catch {
      return c.json({ error: 'Failed to load monetization configuration.' }, 502);
    }
  });

  app.get('/api/admin/monetization/ledger-summary', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'any');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: administrator access required.' }, 403);
    }
    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json(
        {
          error: "Commerce sync isn't set up yet. Contact the developer.",
          code: 'COMMERCE_PROXY_UNCONFIGURED',
        },
        503
      );
    }
    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/admin/monetization/ledger-summary`,
        {
          method: 'GET',
          headers: {
            'X-Looma-Internal-Secret': cfg.internalSsoSecret,
          },
        }
      );
      const data = await upstream.json().catch(() => ({
        error: "Commerce sync isn't set up yet. Contact the developer.",
      }));
      return c.json(data, upstream.status as 200);
    } catch {
      return c.json({ error: "Commerce sync isn't set up yet. Contact the developer." }, 502);
    }
  });

  app.post('/api/admin/monetization/sync', requireVerifiedAuth, async (c) => {
    const isAdmin = await verifyAdminRequest(c, 'staff');
    if (!isAdmin) {
      return c.json({ error: 'Forbidden: staff administrator access required.' }, 403);
    }
    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json(
        {
          error: "Commerce sync isn't set up yet. Contact the developer.",
          code: 'COMMERCE_PROXY_UNCONFIGURED',
        },
        503
      );
    }
    const body = (await c.req.json().catch(() => ({}))) as {
      config?: unknown;
      storeId?: string;
      commissionBpsOverride?: number | null;
    };
    const validated = validateMonetizationConfigInput(body.config);
    if (!validated.valid) {
      return c.json({ error: validated.error }, 400);
    }
    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/admin/monetization/config`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Looma-Internal-Secret': cfg.internalSsoSecret,
          },
          body: JSON.stringify({
            ...(body.storeId ? { storeId: body.storeId } : {}),
            ...(body.commissionBpsOverride !== undefined
              ? { commissionBpsOverride: body.commissionBpsOverride }
              : {}),
            config: JSON.parse(serializeMonetizationConfigJson(validated.config)),
          }),
        }
      );
      const data = await upstream.json().catch(() => ({
        error: "Commerce sync isn't set up yet. Contact the developer.",
      }));
      return c.json(data, upstream.status as 200);
    } catch {
      return c.json({ error: "Commerce sync isn't set up yet. Contact the developer." }, 502);
    }
  });

  app.post('/api/monetization/verification/checkout', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const body = (await c.req.json().catch(() => ({}))) as {
      targetType?: string;
      businessProfileId?: string;
      storePlanTier?: string;
      provider?: string;
      callbackUrl?: string;
      cancelUrl?: string;
    };

    const targetType: 'personal' | 'business' =
      body.targetType === 'business' ? 'business' : 'personal';
    const businessProfileId =
      typeof body.businessProfileId === 'string' ? body.businessProfileId.trim() : '';

    if (targetType === 'business' && !/^[a-zA-Z0-9_-]{1,128}$/.test(businessProfileId)) {
      return c.json({ error: 'A valid businessProfileId is required.' }, 400);
    }
    if (targetType === 'business') {
      const membership = await verifyBusinessMembershipServer(
        c.env,
        businessProfileId,
        authUser.uid,
        authToken
      );
      if (!membership.ok) {
        return c.json({ error: membership.error }, membership.status as 403);
      }
    }

    const config = await loadFirestoreMonetizationConfig(c.env, authToken);
    const quote = resolveVerificationFee({
      targetType,
      storePlanTier: body.storePlanTier || null,
      config,
    });
    if (!quote.required) {
      return c.json({
        required: false,
        waivedByPlan: quote.waivedByPlan,
        reason: quote.reason,
      });
    }
    if (!quote.configured || !quote.amountMinor || !quote.currency) {
      return c.json(
        {
          error: quote.reason || 'Verification fee pricing is not configured yet.',
          code: 'VERIFICATION_FEE_NOT_CONFIGURED',
        },
        503
      );
    }

    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json(
        {
          error: 'Commerce billing service is not configured yet.',
          code: 'PLATFORM_BILLING_NOT_CONFIGURED',
        },
        503
      );
    }

    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/monetization/verification/checkout`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Looma-Internal-Secret': cfg.internalSsoSecret,
          },
          body: JSON.stringify({
            uid: authUser.uid,
            email: authUser.email || undefined,
            customerName: authUser.email || 'Looma Member',
            targetType,
            businessProfileId: businessProfileId || undefined,
            amountMinor: quote.amountMinor,
            currency: quote.currency,
            billingMode: quote.billingMode,
            provider:
              body.provider === 'stripe' ||
              body.provider === 'paystack' ||
              body.provider === 'flutterwave' ||
              body.provider === 'loomapay'
                ? body.provider
                : undefined,
            callbackUrl: typeof body.callbackUrl === 'string' ? body.callbackUrl : undefined,
            cancelUrl: typeof body.cancelUrl === 'string' ? body.cancelUrl : undefined,
          }),
        }
      );
      const data = await upstream.json().catch(() => ({ error: 'Invalid response from Commerce billing API.' }));
      return c.json(data, upstream.status as 200);
    } catch {
      return c.json({ error: 'Unable to initialize badge verification checkout.' }, 502);
    }
  });

  app.post('/api/monetization/verification/verify', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const body = (await c.req.json().catch(() => ({}))) as {
      reference?: string;
      requestId?: string;
    };
    const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : '';

    if (!isValidPaymentReference(reference)) {
      return c.json({ error: 'A valid payment reference is required.' }, 400);
    }
    if (requestId && !/^[a-zA-Z0-9_-]{1,128}$/.test(requestId)) {
      return c.json({ error: 'Invalid verification request ID.' }, 400);
    }

    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl || !cfg.internalSsoSecret) {
      return c.json(
        {
          error: 'Commerce billing service is not configured yet.',
          code: 'PLATFORM_BILLING_NOT_CONFIGURED',
        },
        503
      );
    }

    try {
      const upstream = await fetchCommerceUpstream(
        c.env,
        `${cfg.apiUrl}/api/internal/monetization/verification/verify`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Looma-Internal-Secret': cfg.internalSsoSecret,
          },
          body: JSON.stringify({
            reference,
            uid: authUser.uid,
          }),
        }
      );
      const data = (await upstream.json().catch(() => ({}))) as {
        success?: boolean;
        reference?: string;
        provider?: string;
        amountMinor?: number;
        currency?: string;
        billingMode?: string;
        paidAtMs?: number;
        error?: string;
      };
      if (!upstream.ok || !data.success) {
        return c.json(
          { error: data.error || 'Payment verification failed.' },
          upstream.status as 402
        );
      }

      let firestoreUpdated = false;
      if (requestId) {
        const serviceAccountJson = (c.env.FCM_SERVICE_ACCOUNT_JSON || '').trim();
        if (!serviceAccountJson) {
          return c.json(
            {
              error: 'Payment verified, but server Firestore write credentials (FCM_SERVICE_ACCOUNT_JSON) are not configured to stamp paymentStatus.',
              code: 'FIRESTORE_ADMIN_UNCONFIGURED',
              verified: data,
            },
            503
          );
        }
        const saToken = await getGoogleOAuthTokenForFcm(serviceAccountJson);
        if (!saToken) {
          return c.json(
            {
              error: 'Unable to mint server Firestore credential to record verified payment.',
              verified: data,
            },
            503
          );
        }
        const fb = getFirebaseSettings(c.env);
        const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          fb.projectId
        )}/databases/${encodeURIComponent(
          fb.databaseId
        )}/documents/verificationRequests/${encodeURIComponent(requestId)}`;

        const existingRes = await fetch(docUrl, {
          headers: { Authorization: `Bearer ${saToken}` },
        });
        if (!existingRes.ok) {
          return c.json({ error: 'Verification request document not found.' }, 404);
        }
        const existingDoc = (await existingRes.json()) as {
          fields?: { uid?: { stringValue?: string } };
        };
        if (existingDoc.fields?.uid?.stringValue !== authUser.uid) {
          return c.json({ error: 'Forbidden: verification request belongs to another account.' }, 403);
        }

        const mask = [
          'paymentRequired',
          'paymentStatus',
          'paymentReference',
          'paymentProvider',
          'paymentAmountMinor',
          'paymentCurrency',
          'billingMode',
          'paidAtMs',
        ]
          .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
          .join('&');

        const patchRes = await fetch(`${docUrl}?${mask}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${saToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fields: {
              paymentRequired: { booleanValue: true },
              paymentStatus: { stringValue: 'paid' },
              paymentReference: { stringValue: String(data.reference || reference) },
              paymentProvider: { stringValue: String(data.provider || 'stripe') },
              paymentAmountMinor: { integerValue: String(Math.round(data.amountMinor || 0)) },
              paymentCurrency: { stringValue: String(data.currency || '').toUpperCase() },
              billingMode: {
                stringValue:
                  data.billingMode === 'monthly' || data.billingMode === 'annual'
                    ? data.billingMode
                    : 'one_time',
              },
              paidAtMs: { integerValue: String(Math.round(data.paidAtMs || Date.now())) },
            },
          }),
        });
        if (!patchRes.ok) {
          return c.json({ error: 'Failed to record verified payment on request document.' }, 502);
        }
        firestoreUpdated = true;
      }

      return c.json({
        success: true,
        firestoreUpdated,
        ...data,
      });
    } catch {
      return c.json({ error: 'Unable to verify badge verification payment.' }, 502);
    }
  });

  interface CachedIdempotentResponse {
    status: number;
    contentType: string;
    bodyText: string;
    expiresAtMs: number;
  }
  const orderIdempotencyInFlight = new Map<string, Promise<CachedIdempotentResponse>>();
  const orderIdempotencyCache = new Map<string, CachedIdempotentResponse>();

  const forwardCommerceRequest = async (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>,
    mountPrefix: '/api/marketplace' | '/api/commerce' | '/api/commerce/admin' | '/api',
    options?: { attachAdminIdentity?: boolean; stripStoreOverride?: boolean }
  ): Promise<Response> => {
    const cfg = parseCommerceConfig(c.env);
    if (!cfg.apiUrl) {
      return c.json(
        {
          code: 'COMMERCE_PROXY_UNCONFIGURED',
          error:
            'External Commerce API URL (COMMERCE_API_URL) is not configured. Using Looma Marketplace Firestore mode.',
        },
        503
      );
    }

    const upstreamUrl = buildCommerceUpstreamUrl(cfg.apiUrl, mountPrefix, c.req.url, {
      stripStoreQuery: options?.stripStoreOverride,
    });
    const cleanReqHeaders = sanitizeProxyHeaders(c.req.raw.headers, {
      stripStoreOverride: options?.stripStoreOverride,
    });

    const forwardHeaders = new Headers();
    const tenantHeaders = resolveTenantForwardHeaders({
      reqHeaders: cleanReqHeaders,
      requestUrl: c.req.url,
      omitStoreHeaders: options?.stripStoreOverride,
    });
    for (const [key, value] of Object.entries(tenantHeaders)) {
      forwardHeaders.set(key, value);
    }
    try {
      const parsedReqProto = new URL(c.req.url).protocol.replace(':', '');
      const incomingProto = cleanReqHeaders.get('x-forwarded-proto') || parsedReqProto;
      if (incomingProto) {
        forwardHeaders.set('X-Forwarded-Proto', incomingProto);
      }
    } catch {
      // Ignore invalid URL proto extraction
    }

    const forwardHeaderAllowlist = [
      'content-type',
      'accept',
      'cookie',
      'x-seller-token',
      'x-seller-session-token',
      'x-idempotency-key',
      'stripe-signature',
      'x-paystack-signature',
      'verif-hash',
      'x-looma-signature',
      'x-looma-signature-256',
      'x-webhook-signature',
      'x-looma-event',
      'x-looma-timestamp',
      'looma-account',
      'x-looma-account',
    ];
    for (const headerName of forwardHeaderAllowlist) {
      const val = cleanReqHeaders.get(headerName);
      if (val) {
        forwardHeaders.set(headerName, val);
      }
    }

    const authToken = c.get('authToken');
    const authUser = c.get('authUser');
    const activeProfile = c.get('activeProfile');
    if (authToken) {
      forwardHeaders.set('Authorization', `Bearer ${authToken}`);
    } else {
      const incomingAuth = cleanReqHeaders.get('authorization');
      if (incomingAuth) {
        forwardHeaders.set('Authorization', incomingAuth);
      }
    }

    forwardHeaders.delete(ACTIVE_PROFILE_ID_HEADER);
    forwardHeaders.delete(ACTIVE_PROFILE_TYPE_HEADER);
    if (activeProfile) {
      forwardHeaders.set(ACTIVE_PROFILE_ID_HEADER, activeProfile.profileId);
      forwardHeaders.set(ACTIVE_PROFILE_TYPE_HEADER, activeProfile.profileType);
    }

    if (options?.attachAdminIdentity && authUser) {
      forwardHeaders.set('X-Looma-Verified-Uid', authUser.uid);
      if (authUser.email) {
        forwardHeaders.set('X-Looma-Verified-Email', authUser.email);
      }
    }

    const method = c.req.method.toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const bodyBuffer = hasBody ? await c.req.arrayBuffer() : undefined;

    const reqPathname = new URL(c.req.url).pathname;
    if (
      method === 'POST' &&
      (reqPathname === '/api/payments/outbox/retry' ||
        reqPathname === '/api/commerce/payments/outbox/retry')
    ) {
      try {
        const metaRes = await fetch(
          'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
          {
            headers: { 'Metadata-Flavor': 'Google' },
            signal: AbortSignal.timeout(1200),
          }
        );
        if (metaRes.ok) {
          const metaData = (await metaRes.json()) as { access_token?: string };
          if (metaData.access_token) {
            forwardHeaders.set('X-Looma-Firestore-Token', metaData.access_token);
          }
        }
      } catch {
        // Not running in a GCP metadata environment
      }
    }
    const rawIdempotencyKey = (cleanReqHeaders.get('x-idempotency-key') || '').trim();
    const isOrderMutationPath =
      method === 'POST' &&
      rawIdempotencyKey.length >= 6 &&
      (reqPathname === '/api/marketplace/orders/offline' ||
        reqPathname === '/api/commerce/payments/initialize');
    const idempotencyScopeKey = isOrderMutationPath
      ? `${authUser?.uid || 'anon'}:${reqPathname}:${rawIdempotencyKey}`
      : '';

    if (idempotencyScopeKey) {
      const now = Date.now();
      for (const [k, entry] of orderIdempotencyCache.entries()) {
        if (entry.expiresAtMs <= now) orderIdempotencyCache.delete(k);
      }
      const cached = orderIdempotencyCache.get(idempotencyScopeKey);
      if (cached && cached.expiresAtMs > now) {
        return new Response(cached.bodyText, {
          status: cached.status,
          headers: {
            'Content-Type': cached.contentType,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'no-store',
            'X-Idempotent-Replay': 'true',
          },
        });
      }
      const pending = orderIdempotencyInFlight.get(idempotencyScopeKey);
      if (pending) {
        const resolved = await pending;
        return new Response(resolved.bodyText, {
          status: resolved.status,
          headers: {
            'Content-Type': resolved.contentType,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'no-store',
            'X-Idempotent-Replay': 'true',
          },
        });
      }
    }

    if (idempotencyScopeKey) {
      const execPromise = (async (): Promise<CachedIdempotentResponse> => {
        const upstreamRes = await fetchCommerceUpstream(c.env, upstreamUrl, {
          method,
          headers: forwardHeaders,
          body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
          redirect: 'manual',
        });
        const rawBodyText = await upstreamRes.text();
        if (upstreamRes.status >= 500) {
          console.error(
            `[worker/commerce/proxy] Upstream ${upstreamRes.status} on ${reqPathname}:`,
            rawBodyText.slice(0, 500)
          );
          const safeStatus =
            upstreamRes.status === 503 || upstreamRes.status === 504
              ? upstreamRes.status
              : 502;
          return {
            status: safeStatus,
            contentType: 'application/json; charset=utf-8',
            bodyText: JSON.stringify({
              code: 'COMMERCE_UPSTREAM_ERROR',
              error: 'Marketplace service is temporarily unavailable. Please try again shortly.',
            }),
            expiresAtMs: Date.now() + 60_000,
          };
        }
        const contentType = upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8';
        const record: CachedIdempotentResponse = {
          status: upstreamRes.status,
          contentType,
          bodyText: rawBodyText,
          expiresAtMs: Date.now() + 5 * 60_000,
        };
        if (upstreamRes.ok) {
          orderIdempotencyCache.set(idempotencyScopeKey, record);
        }
        return record;
      })();

      orderIdempotencyInFlight.set(idempotencyScopeKey, execPromise);
      try {
        const result = await execPromise;
        return new Response(result.bodyText, {
          status: result.status,
          headers: {
            'Content-Type': result.contentType,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': 'no-store',
          },
        });
      } catch (err) {
        console.error('[worker/commerce/proxy] Upstream idempotent request failed:', err);
        return c.json(
          {
            code: 'COMMERCE_UPSTREAM_UNREACHABLE',
            error: 'Unable to reach the configured Commerce API upstream server.',
          },
          502
        );
      } finally {
        orderIdempotencyInFlight.delete(idempotencyScopeKey);
      }
    }

    try {
      const upstreamRes = await fetchCommerceUpstream(c.env, upstreamUrl, {
        method,
        headers: forwardHeaders,
        body: bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
        redirect: 'manual',
      });

      const responseHeaders = new Headers();
      const upstreamType = upstreamRes.headers.get('content-type');
      if (upstreamType) {
        responseHeaders.set('Content-Type', upstreamType);
      }
      const upstreamLocation = upstreamRes.headers.get('location');
      if (upstreamLocation) {
        responseHeaders.set('Location', upstreamLocation);
      }
      const upstreamCookies =
        typeof (upstreamRes.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie === 'function'
          ? (upstreamRes.headers as Headers & { getSetCookie: () => string[] }).getSetCookie()
          : [];
      if (upstreamCookies.length > 0) {
        for (const cookieVal of upstreamCookies) {
          responseHeaders.append('Set-Cookie', cookieVal);
        }
      } else {
        const singleSetCookie = upstreamRes.headers.get('set-cookie');
        if (singleSetCookie) {
          responseHeaders.append('Set-Cookie', singleSetCookie);
        }
      }

      responseHeaders.set('X-Content-Type-Options', 'nosniff');
      responseHeaders.set('Cache-Control', 'no-store');

      if (upstreamRes.status >= 500) {
        const rawErrBody = await upstreamRes.text().catch(() => '');
        console.error(
          `[worker/commerce/proxy] Upstream ${upstreamRes.status} on ${reqPathname}:`,
          rawErrBody.slice(0, 500)
        );
        const safeStatus =
          upstreamRes.status === 503 || upstreamRes.status === 504
            ? upstreamRes.status
            : 502;
        return c.json(
          {
            code: 'COMMERCE_UPSTREAM_ERROR',
            error: 'Marketplace service is temporarily unavailable. Please try again shortly.',
          },
          safeStatus
        );
      }

      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers: responseHeaders,
      });
    } catch (err) {
      console.error('[worker/commerce/proxy] Upstream request failed:', err);
      return c.json(
        {
          code: 'COMMERCE_UPSTREAM_UNREACHABLE',
          error: 'Unable to reach the configured Commerce API upstream server.',
        },
        502
      );
    }
  };

  app.all('/api/marketplace/*', async (c) => {
    const rateKey = getRateLimitClientKey(c);
    const rate = rateLimiter.check(`marketplace:${rateKey}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Marketplace rate limit exceeded.' }, 429);
    }
    const isProtectedOrderRoute = c.req.path.startsWith('/api/marketplace/orders/');
    const hasAuthHeader = Boolean(c.req.header('authorization'));
    if (
      isProtectedOrderRoute ||
      hasAuthHeader ||
      (c.req.method !== 'GET' && c.req.method !== 'HEAD')
    ) {
      return requireVerifiedAuth(c, async () => {
        return;
      }).then((maybeDenied) => {
        if (maybeDenied instanceof Response) return maybeDenied;
        const activeProfile = c.get('activeProfile');
        if (
          c.req.path === '/api/marketplace/orders/selling' &&
          activeProfile?.explicit &&
          activeProfile.profileType === 'personal'
        ) {
          return c.json(
            {
              code: 'BUSINESS_PROFILE_REQUIRED',
              error: 'Seller orders require switching to an active Business Profile.',
            },
            403
          );
        }
        if (
          c.req.path === '/api/marketplace/orders/mine' &&
          activeProfile?.explicit &&
          activeProfile.profileType === 'business'
        ) {
          return c.json(
            {
              code: 'PERSONAL_PROFILE_REQUIRED',
              error: 'Personal buyer orders cannot be loaded in Business mode.',
            },
            403
          );
        }
        return forwardCommerceRequest(c, '/api/marketplace');
      });
    }
    return forwardCommerceRequest(c, '/api/marketplace');
  });

  app.all('/api/uploads/*', async (c) => {
    const proxied = await forwardCommerceRequest(c, '/api');
    const safeHeaders = new Headers(proxied.headers);
    const rawMime = (safeHeaders.get('content-type') || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    const isSafeInlineUpload =
      rawMime === 'image/jpeg' ||
      rawMime === 'image/png' ||
      rawMime === 'image/webp' ||
      rawMime === 'image/gif' ||
      rawMime === 'image/avif' ||
      rawMime === 'video/mp4' ||
      rawMime === 'video/quicktime';
    safeHeaders.set('X-Content-Type-Options', 'nosniff');
    safeHeaders.set('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'none'; script-src 'none'");
    if (!isSafeInlineUpload) {
      safeHeaders.set('Content-Type', 'application/octet-stream');
      safeHeaders.set('Content-Disposition', 'attachment');
    }
    return new Response(proxied.body, {
      status: proxied.status,
      headers: safeHeaders,
    });
  });

  app.all('/api/commerce/admin/*', async (c) => {
    const rate = rateLimiter.check(`commerce_admin:${getRateLimitClientKey(c)}`, 180, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Commerce admin rate limit exceeded.' }, 429);
    }
    return forwardCommerceRequest(c, '/api/commerce/admin', {
      stripStoreOverride: true,
    });
  });

  app.all('/api/commerce/*', async (c) => {
    const subpath = c.req.path.replace(/^\/api\/commerce/, '') || '/';
    if (isBlockedPublicCommercePath(subpath)) {
      return c.json(
        {
          error:
            'Forbidden: administrative commerce endpoints must be accessed via the authenticated Merchant Portal.',
        },
        403
      );
    }

    const hasAuthHeader = Boolean(c.req.header('authorization'));
    const hasProfileHeader = Boolean(c.req.header('x-active-profile-id'));
    if (
      requiresVerifiedBuyerAuth(c.req.method, subpath) ||
      (hasAuthHeader && hasProfileHeader)
    ) {
      let authorized = false;
      const maybeDenied = await requireVerifiedAuth(c, async () => {
        authorized = true;
      });
      if (!authorized) {
        return (
          maybeDenied ||
          c.json({ error: 'Authentication required for commerce actions.' }, 401)
        );
      }
    }

    const rate = rateLimiter.check(`commerce:${getRateLimitClientKey(c)}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Commerce API rate limit exceeded.' }, 429);
    }

    return forwardCommerceRequest(c, '/api/commerce');
  });

  // --- Looma Advertising Publisher Proxy Routes (Cloudflare Worker + Service Binding) ---
  app.get('/api/feed/ad', async (c) => {
    const clientIp =
      c.req.header('cf-connecting-ip') ||
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown-ip';
    const rate = rateLimiter.check(`ad_serve:${clientIp}`, 90, 60_000);
    if (!rate.allowed) {
      return c.json({ filled: false, ads: [] });
    }

    const adapterKey = cleanCallsEnvValue(c.env.LOOMA_ADAPTER_KEY);
    if (!c.env.LOOMA_ADS_SERVICE || !adapterKey) {
      return c.json({ filled: false, ads: [] });
    }

    // Never trust country from query string; read strictly from Cloudflare request.cf.country
    const rawReq = c.req.raw as Request & { cf?: { country?: unknown } };
    const country = extractCloudflareCountry(rawReq.cf?.country);
    const userAgent = (c.req.header('user-agent') || 'LoomaApp/1.0').slice(0, 512);
    const rawCategory = (c.req.query('category') || 'general').trim();
    const category = /^[a-zA-Z0-9_-]{1,50}$/.test(rawCategory) ? rawCategory : 'general';
    const deviceCategory = inferDeviceCategory(c.req.query('deviceCategory'), userAgent);

    const parsedLimit = Number(c.req.query('limit') || '1');
    const limit = Number.isFinite(parsedLimit)
      ? Math.max(1, Math.min(5, Math.floor(parsedLimit)))
      : 1;
    const parsedOffset = Number(c.req.query('offset') || '0');
    const offset = Number.isFinite(parsedOffset)
      ? Math.max(0, Math.min(100, Math.floor(parsedOffset)))
      : 0;
    const excludedIds = parseExcludeIdsParam(c.req.query('excludeIds'));
    const consentParam = (c.req.query('consent') || '').trim().toLowerCase();
    const consentGranted = consentParam === '1' || consentParam === 'true';
    const rawSessionId = (c.req.query('sessionId') || '').trim();
    const sessionId =
      consentGranted && rawSessionId && /^[a-zA-Z0-9_.:-]{4,120}$/.test(rawSessionId)
        ? rawSessionId
        : undefined;

    const upstreamLimit = Math.min(5, limit + Math.min(2, excludedIds.size));
    const slots = buildLoomaPlacementSlots(upstreamLimit, offset);

    try {
      const upstreamReq = new Request('https://looma-ads.internal/api/v1/looma/feed/ads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Looma-Adapter-Key': adapterKey,
          'User-Agent': userAgent,
          ...(consentGranted && clientIp !== 'unknown-ip'
            ? {
                'CF-Connecting-IP': clientIp,
                'X-Forwarded-For': clientIp,
              }
            : {}),
        },
        body: JSON.stringify({
          slots,
          country,
          language: 'en',
          deviceCategory,
          os: deviceCategory === 'mobile' ? 'MobileWeb' : 'Web',
          browser: 'LoomaWeb',
          feedCategory: category,
          consentGranted,
          ...(sessionId ? { sessionId } : {}),
        }),
        signal: AbortSignal.timeout(7000),
      });

      const upstreamRes = (await c.env.LOOMA_ADS_SERVICE.fetch(
        upstreamReq as unknown as Parameters<Fetcher['fetch']>[0]
      )) as unknown as Response;

      if (!upstreamRes.ok) {
        return c.json({ filled: false, ads: [] });
      }

      const payload = (await upstreamRes.json()) as {
        decisions?: unknown[];
        ads?: unknown[];
      };
      const rawItems = Array.isArray(payload?.decisions)
        ? payload.decisions.filter(
            (d): d is Record<string, unknown> =>
              Boolean(d && typeof d === 'object' && (d as Record<string, unknown>).filled !== false)
          )
        : Array.isArray(payload?.ads)
          ? payload.ads
          : [];

      const adsBaseUrl = cleanCallsEnvValue(c.env.LOOMA_ADS_URL);
      const sanitized: ServedAd[] = [];
      for (const item of rawItems) {
        const clean = sanitizeServedAd(item, { mediaBaseUrl: adsBaseUrl });
        if (clean) {
          sanitized.push(clean);
        }
      }

      const uniqueAds = deduplicateAds(sanitized, excludedIds).slice(0, limit);
      if (uniqueAds.length === 0) {
        return c.json({ filled: false, ads: [] });
      }

      const edgeSecret = await deriveHmacSecret(c.env, 'looma-ad-event');
      const nowSec = Math.floor(Date.now() / 1000);
      const exp = nowSec + AD_TOKEN_TTL_SECONDS;

      const wrapToken = async (
        eventType: AdEventType,
        upstreamToken: string | undefined,
        requestId: string,
        campaignId: string
      ): Promise<string | undefined> => {
        if (!upstreamToken) return undefined;
        const claims: LoomaAdEventTokenPayload = {
          kind: 'looma-ad-event',
          eventType,
          jti: generateCryptoTokenHex(12),
          requestId,
          campaignId,
          upstreamToken,
          exp,
        };
        return signScopedHmacToken(claims, edgeSecret);
      };

      const signedAds = await Promise.all(
        uniqueAds.map(async (ad) => {
          if (!ad.tracking) return ad;
          const [impressionToken, clickToken, videoToken, conversionToken] =
            await Promise.all([
              wrapToken('view', ad.tracking.impressionToken, ad.requestId, ad.campaignId),
              wrapToken('click', ad.tracking.clickToken, ad.requestId, ad.campaignId),
              wrapToken('video_complete', ad.tracking.videoToken, ad.requestId, ad.campaignId),
              wrapToken('conversion', ad.tracking.conversionToken, ad.requestId, ad.campaignId),
            ]);
          return {
            ...ad,
            tracking: {
              impressionToken: impressionToken || '',
              clickToken: clickToken || '',
              ...(videoToken ? { videoToken } : {}),
              ...(conversionToken ? { conversionToken } : {}),
            },
          };
        })
      );

      return c.json({
        filled: signedAds.length > 0,
        ads: signedAds,
      });
    } catch {
      return c.json({ filled: false, ads: [] });
    }
  });

  app.post('/api/feed/ad/event', async (c) => {
    const clientIp =
      c.req.header('cf-connecting-ip') ||
      c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown-ip';
    const burst = rateLimiter.check(`ad_event_burst:${clientIp}`, 8, 5_000);
    const sustained = rateLimiter.check(`ad_event_ip:${clientIp}`, 30, 60_000);
    if (!burst.allowed || !sustained.allowed) {
      return c.json(
        { recorded: false, error: 'Too many ad event requests. Please slow down.' },
        429
      );
    }

    const adapterKey = cleanCallsEnvValue(c.env.LOOMA_ADAPTER_KEY);
    if (!c.env.LOOMA_ADS_SERVICE || !adapterKey) {
      return c.json({ recorded: false, error: 'Ad tracking service unavailable.' }, 503);
    }

    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ recorded: false, error: 'Invalid JSON request payload.' }, 400);
    }

    const eventType = typeof body.type === 'string' ? body.type.trim() : '';
    const validEventTypes: AdEventType[] = ['view', 'click', 'conversion', 'video_complete'];
    if (!validEventTypes.includes(eventType as AdEventType)) {
      return c.json({ recorded: false, error: 'Unsupported ad event type.' }, 400);
    }
    const typedEvent = eventType as AdEventType;

    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!token || token.length > 8192) {
      return c.json({ recorded: false, error: 'Signed ad event token is required.' }, 400);
    }

    const edgeSecret = await deriveHmacSecret(c.env, 'looma-ad-event');
    const claims = await verifyScopedHmacToken<LoomaAdEventTokenPayload>(token, edgeSecret);
    if (!claims) {
      return c.json({ recorded: false, error: 'Invalid or expired ad event token.' }, 401);
    }

    if (
      claims.kind !== 'looma-ad-event' ||
      claims.eventType !== typedEvent ||
      !claims.jti ||
      !claims.requestId ||
      !claims.upstreamToken
    ) {
      return c.json({ recorded: false, error: 'Ad event token claim mismatch.' }, 401);
    }

    if (typeof body.requestId === 'string' && body.requestId.trim() && body.requestId.trim() !== claims.requestId) {
      return c.json({ recorded: false, error: 'Ad event requestId mismatch.' }, 400);
    }

    const consumeCheck = adEventReplayGuard.tryConsume(
      typedEvent,
      claims.jti,
      claims.requestId,
      claims.exp * 1000
    );
    if (!consumeCheck.accepted) {
      return c.json(
        { recorded: false, duplicate: true, error: 'Ad event token has already been used.' },
        409
      );
    }

    const userAgent = (c.req.header('user-agent') || 'LoomaApp/1.0').slice(0, 512);
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.slice(0, 120) : undefined;
    const watchedMs = Number.isFinite(Number(body.watchedMs)) ? Math.max(0, Math.round(Number(body.watchedMs))) : undefined;

    let upstreamPath: string;
    let upstreamPayload: Record<string, unknown>;
    switch (typedEvent) {
      case 'view':
        upstreamPath = '/api/v1/ad/impression';
        upstreamPayload = {
          impressionToken: claims.upstreamToken,
          viewable: true,
          ...(sessionId ? { sessionId } : {}),
        };
        break;
      case 'click':
        upstreamPath = '/api/v1/ad/click';
        upstreamPayload = {
          clickToken: claims.upstreamToken,
          ...(sessionId ? { sessionId } : {}),
        };
        break;
      case 'conversion':
        upstreamPath = '/api/v1/ad/conversion';
        upstreamPayload = {
          conversionToken: claims.upstreamToken,
          ...(sessionId ? { sessionId } : {}),
        };
        break;
      case 'video_complete':
        upstreamPath = '/api/v1/ad/video-event';
        upstreamPayload = {
          videoToken: claims.upstreamToken,
          eventName: 'complete',
          ...(watchedMs !== undefined ? { watchedMs } : {}),
        };
        break;
    }

    try {
      const upstreamReq = new Request(`https://looma-ads.internal${upstreamPath}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Looma-Adapter-Key': adapterKey,
          'User-Agent': userAgent,
          ...(clientIp !== 'unknown-ip'
            ? {
                'CF-Connecting-IP': clientIp,
                'X-Forwarded-For': clientIp,
              }
            : {}),
        },
        body: JSON.stringify(upstreamPayload),
        signal: AbortSignal.timeout(5000),
      });

      const upstreamRes = (await c.env.LOOMA_ADS_SERVICE.fetch(
        upstreamReq as unknown as Parameters<Fetcher['fetch']>[0]
      )) as unknown as Response;

      let upstreamData: Record<string, unknown> = {};
      try {
        upstreamData = (await upstreamRes.json()) as Record<string, unknown>;
      } catch {
        upstreamData = {};
      }

      if (!upstreamRes.ok) {
        return c.json(
          {
            recorded: false,
            error:
              typeof upstreamData.error === 'string'
                ? upstreamData.error
                : 'Upstream ad event rejected.',
          },
          upstreamRes.status >= 400 && upstreamRes.status < 500
            ? (upstreamRes.status as 400 | 401 | 403 | 404 | 409 | 429)
            : 502
        );
      }

      if (upstreamData.duplicate === true) {
        return c.json(
          { recorded: false, duplicate: true, error: 'Duplicate ad event rejected upstream.' },
          409
        );
      }

      return c.json({
        recorded: upstreamData.recorded !== false,
        duplicate: false,
      });
    } catch {
      return c.json({ recorded: false, error: 'Ad event delivery timed out.' }, 504);
    }
  });

  // Server-side link metadata preview extractor for text + link posts
  const linkPreviewCache = new Map<string, { expiresAt: number; data: LinkPreviewMetadata }>();

  app.get('/api/link-preview', requireVerifiedAuth, async (c) => {
    const rate = rateLimiter.check(`link_preview:${getRateLimitClientKey(c)}`, 60, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Link preview rate limit exceeded.' }, 429);
    }

    const rawUrl = (c.req.query('url') || '').trim();
    const safety = isSafePublicPreviewUrl(rawUrl);
    if (!safety.valid || !safety.parsed) {
      return c.json({ error: safety.reason || 'Invalid or unsafe URL.' }, 400);
    }

    const canonicalUrl = safety.parsed.href;
    const cached = linkPreviewCache.get(canonicalUrl);
    if (cached && cached.expiresAt > Date.now()) {
      return c.json({ ok: true, preview: cached.data });
    }

    const saveCache = (data: LinkPreviewMetadata) => {
      if (linkPreviewCache.size >= 250) {
        const firstKey = linkPreviewCache.keys().next().value;
        if (firstKey) linkPreviewCache.delete(firstKey);
      }
      linkPreviewCache.set(canonicalUrl, {
        expiresAt: Date.now() + 15 * 60_000,
        data,
      });
    };

    try {
      const safeFetch = await fetchSafePublicUrl(canonicalUrl, {
        maxRedirects: 3,
        signal: AbortSignal.timeout(5000),
        headers: {
          Accept: 'text/html,application/xhtml+xml,image/*,video/*;q=0.8,*/*;q=0.5',
          'User-Agent': 'Mozilla/5.0 (compatible; LoomaLinkPreview/1.0)',
        },
      });
      if (!safeFetch.ok) {
        return c.json({ error: safeFetch.reason }, safeFetch.status as 400);
      }

      const upstream = safeFetch.response;
      const finalUrl = safeFetch.finalUrl || canonicalUrl;

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const parsedFinalUrl = new URL(finalUrl);
      const cleanHostname = parsedFinalUrl.hostname.replace(/^www\./, '');
      if (contentType.startsWith('image/')) {
        const preview: LinkPreviewMetadata = {
          url: canonicalUrl,
          finalUrl,
          hostname: cleanHostname,
          siteName: cleanHostname,
          title: cleanHostname,
          description: '',
          imageUrl: finalUrl,
          videoUrl: '',
          mediaKind: 'image',
        };
        saveCache(preview);
        return c.json({ ok: true, preview });
      }
      if (contentType.startsWith('video/')) {
        const preview: LinkPreviewMetadata = {
          url: canonicalUrl,
          finalUrl,
          hostname: cleanHostname,
          siteName: cleanHostname,
          title: cleanHostname,
          description: '',
          imageUrl: '',
          videoUrl: finalUrl,
          mediaKind: 'video',
        };
        saveCache(preview);
        return c.json({ ok: true, preview });
      }

      if (!upstream.ok || (!contentType.includes('html') && !contentType.includes('xhtml'))) {
        return c.json({ error: 'Upstream URL did not return link preview metadata.' }, 502);
      }

      const reader = upstream.body?.getReader();
      let html = '';
      if (reader) {
        const decoder = new TextDecoder();
        let totalBytes = 0;
        const maxBytes = 256 * 1024;
        while (totalBytes < maxBytes) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          totalBytes += value.byteLength;
          html += decoder.decode(value, { stream: true });
          if (/<\/head>/i.test(html)) break;
        }
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
      } else {
        html = (await upstream.text()).slice(0, 256 * 1024);
      }

      const extracted = extractLinkMetadataFromHtml(html, finalUrl);
      const preview: LinkPreviewMetadata = {
        ...extracted,
        url: canonicalUrl,
        finalUrl,
      };
      saveCache(preview);
      return c.json({ ok: true, preview });
    } catch {
      return c.json({ error: 'Unable to fetch link preview metadata.' }, 502);
    }
  });

  // =========================================================================
  // Music Catalog API (Firestore-backed, Cloudflare geo-filtered)
  // =========================================================================
  const MUSIC_CATALOG_CACHE_TTL_MS = 25_000;
  let cachedApprovedTracks: { at: number; byId: Map<string, MusicTrack> } | null = null;

  const getVisitorCountry = (
    c: Context<{ Bindings: WorkerEnv; Variables: AppVariables }>
  ): string => {
    const rawReq = c.req.raw as Request & { cf?: { country?: unknown } };
    return extractCloudflareCountry(rawReq.cf?.country) || '';
  };

  const loadApprovedMusicMap = async (
    env: WorkerEnv
  ): Promise<Map<string, MusicTrack>> => {
    const now = Date.now();
    if (cachedApprovedTracks && now - cachedApprovedTracks.at < MUSIC_CATALOG_CACHE_TTL_MS) {
      return cachedApprovedTracks.byId;
    }

    const fb = getFirebaseSettings(env);
    const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents:runQuery`;

    const firestoreTracks: MusicTrack[] = [];
    try {
      const res = await fetch(runQueryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'musicTracks' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'approved' },
              },
            },
            limit: 200,
          },
        }),
      });
      if (res.ok) {
        const rows = (await res.json()) as Array<{
          document?: {
            name?: string;
            fields?: Record<string, FirestoreRestValue>;
          };
        }>;
        if (Array.isArray(rows)) {
          for (const row of rows) {
            if (!row.document?.fields) continue;
            const parsed = parseFirestoreMusicTrackDoc(
              row.document.name || '',
              row.document.fields
            );
            if (parsed) firestoreTracks.push(parsed);
          }
        }
      }
    } catch {
      // Return empty catalog if Firestore REST request fails transiently
    }

    const merged = mergeCatalogTracks(firestoreTracks, []);
    cachedApprovedTracks = { at: now, byId: merged };
    return merged;
  };

  const fetchSingleMusicTrackFromFirestore = async (
    env: WorkerEnv,
    trackId: string
  ): Promise<MusicTrack | null> => {
    const fb = getFirebaseSettings(env);
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(
      fb.databaseId
    )}/documents/musicTracks/${encodeURIComponent(trackId)}`;

    try {
      const res = await fetch(docUrl, { method: 'GET' });
      if (res.status === 404 || res.status === 403) {
        // 403 from public unauthenticated read means track is NOT approved (pending/rejected/removed)
        if (res.status === 403) {
          return {
            id: trackId,
            title: '',
            artist: '',
            genre: 'Afrobeats',
            durationSeconds: 1,
            coverUrl: '',
            audioUrl: '',
            playCount: 0,
            status: 'removed',
            createdAtMs: 0,
            updatedAtMs: 0,
          };
        }
        return null;
      }
      if (!res.ok) return null;
      const body = (await res.json()) as {
        name?: string;
        fields?: Record<string, FirestoreRestValue>;
      };
      return parseFirestoreMusicTrackDoc(body.name || trackId, body.fields);
    } catch {
      return null;
    }
  };

  // --- Dedicated Music Cloud Storage (looma-music-media R2 Bucket) ---
  const MUSIC_STORAGE_BUCKET_NAME = 'looma-music-media';
  const MAX_MUSIC_AUDIO_BYTES = 50 * 1024 * 1024;
  const MAX_MUSIC_COVER_BYTES = 10 * 1024 * 1024;
  const ALLOWED_MUSIC_AUDIO_TYPES = new Map<string, string>([
    ['audio/mpeg', 'mp3'],
    ['audio/mp3', 'mp3'],
    ['audio/wav', 'wav'],
    ['audio/x-wav', 'wav'],
    ['audio/wave', 'wav'],
    ['audio/mp4', 'm4a'],
    ['audio/x-m4a', 'm4a'],
    ['audio/m4a', 'm4a'],
    ['audio/aac', 'aac'],
    ['audio/ogg', 'ogg'],
    ['audio/flac', 'flac'],
    ['audio/webm', 'webm'],
  ]);
  const ALLOWED_MUSIC_COVER_TYPES = new Map<string, string>([
    ['image/jpeg', 'jpg'],
    ['image/jpg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ]);

  const inferMusicExtensionMime = (filename: string, kind: 'audio' | 'cover'): string => {
    const ext = filename.toLowerCase().split('.').pop() || '';
    if (kind === 'cover') {
      if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
      if (ext === 'png') return 'image/png';
      if (ext === 'webp') return 'image/webp';
      return '';
    }
    if (ext === 'mp3') return 'audio/mpeg';
    if (ext === 'wav') return 'audio/wav';
    if (ext === 'm4a' || ext === 'mp4') return 'audio/mp4';
    if (ext === 'aac') return 'audio/aac';
    if (ext === 'ogg') return 'audio/ogg';
    if (ext === 'flac') return 'audio/flac';
    if (ext === 'webm') return 'audio/webm';
    return '';
  };

  const isValidMusicStorageKey = (key: string): boolean => {
    if (!key || key.length > 260) return false;
    if (!key.startsWith('music/')) return false;
    if (key.includes('..') || key.includes('\\') || key.includes('\0')) return false;
    return /^music\/[a-zA-Z0-9_-]{1,128}\/(audio|cover)\/[a-zA-Z0-9._-]{1,120}$/.test(key);
  };

  app.get('/api/music/storage/status', (c) => {
    const bound = Boolean(c.env.MUSIC_R2_BUCKET);
    return c.json({
      provider: 'cloudflare-r2',
      bucket: MUSIC_STORAGE_BUCKET_NAME,
      bound,
      maxAudioBytes: MAX_MUSIC_AUDIO_BYTES,
      maxCoverBytes: MAX_MUSIC_COVER_BYTES,
    });
  });

  app.post('/api/music/storage/upload', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const rate = rateLimiter.check(`music_upload:${authUser.uid}`, 30, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Music upload rate limit exceeded. Try again shortly.' }, 429);
    }

    if (!c.env.MUSIC_R2_BUCKET) {
      return c.json(
        {
          code: 'MUSIC_R2_NOT_BOUND',
          error: 'Music cloud storage bucket (looma-music-media) is not bound on this Worker.',
        },
        503
      );
    }

    const kindHeader = (c.req.header('x-kind') || '').trim().toLowerCase();
    const kind: 'audio' | 'cover' = kindHeader === 'cover' ? 'cover' : 'audio';
    const rawFilename = (() => {
      try {
        return decodeURIComponent(c.req.header('x-filename') || '');
      } catch {
        return '';
      }
    })();
    const rawMime = (
      c.req.header('x-content-type') ||
      c.req.header('content-type') ||
      ''
    )
      .split(';')[0]
      .trim()
      .toLowerCase();
    const effectiveMime =
      rawMime && rawMime !== 'application/octet-stream'
        ? rawMime
        : inferMusicExtensionMime(rawFilename, kind);

    const ext =
      kind === 'cover'
        ? ALLOWED_MUSIC_COVER_TYPES.get(effectiveMime)
        : ALLOWED_MUSIC_AUDIO_TYPES.get(effectiveMime);
    if (!ext) {
      return c.json(
        {
          error:
            kind === 'cover'
              ? 'Unsupported cover art format. Use JPG, PNG, or WebP.'
              : 'Unsupported audio format. Use MP3, WAV, M4A, AAC, OGG, FLAC, or WebM.',
        },
        415
      );
    }

    const maxBytes = kind === 'cover' ? MAX_MUSIC_COVER_BYTES : MAX_MUSIC_AUDIO_BYTES;
    const declaredLength = Number(c.req.header('content-length') || 0);
    if (declaredLength > maxBytes) {
      return c.json(
        {
          error:
            kind === 'cover'
              ? 'Cover art must be 10 MB or smaller.'
              : 'Audio file must be 50 MB or smaller.',
        },
        413
      );
    }

    const payload = await c.req.arrayBuffer();
    if (!payload.byteLength) {
      return c.json({ error: 'Uploaded file is empty.' }, 400);
    }
    if (payload.byteLength > maxBytes) {
      return c.json(
        {
          error:
            kind === 'cover'
              ? 'Cover art must be 10 MB or smaller.'
              : 'Audio file must be 50 MB or smaller.',
        },
        413
      );
    }

    const normalizedMime =
      effectiveMime === 'audio/mp3'
        ? 'audio/mpeg'
        : effectiveMime === 'audio/x-wav' || effectiveMime === 'audio/wave'
          ? 'audio/wav'
          : effectiveMime === 'audio/x-m4a' || effectiveMime === 'audio/m4a'
            ? 'audio/mp4'
            : effectiveMime === 'image/jpg'
              ? 'image/jpeg'
              : effectiveMime;

    const safeUid = authUser.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100) || 'creator';
    const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const key = `music/${safeUid}/${kind}/${Date.now()}-${rand}.${ext}`;

    try {
      await c.env.MUSIC_R2_BUCKET.put(key, payload, {
        httpMetadata: {
          contentType: normalizedMime,
          cacheControl: 'public, max-age=31536000, immutable',
        },
        customMetadata: {
          uploadedBy: safeUid,
          kind,
          bucket: MUSIC_STORAGE_BUCKET_NAME,
        },
      });
    } catch (err) {
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }

    const publicBase = (c.env.PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
    const filePath = `/api/music/storage/file/${key}`;
    const url = publicBase ? `${publicBase}${filePath}` : filePath;

    return c.json(
      {
        bucket: MUSIC_STORAGE_BUCKET_NAME,
        key,
        url,
        contentType: normalizedMime,
        size: payload.byteLength,
        kind,
      },
      201
    );
  });

  app.get('/api/music/storage/file/*', async (c) => {
    if (!c.env.MUSIC_R2_BUCKET) {
      return c.json({ error: 'Music cloud storage is not configured.' }, 503);
    }

    const pathname = new URL(c.req.url).pathname;
    const prefix = '/api/music/storage/file/';
    const rawKey = pathname.startsWith(prefix)
      ? decodeURIComponent(pathname.slice(prefix.length))
      : '';

    if (!isValidMusicStorageKey(rawKey)) {
      return c.json({ error: 'Invalid music storage object key.' }, 400);
    }

    try {
      const head = await c.env.MUSIC_R2_BUCKET.head(rawKey);
      if (!head) {
        return c.json({ error: 'Music media object not found.' }, 404);
      }

      const rangeHeader = c.req.header('range') || '';
      const parsedRange = parseHttpRangeHeader(rangeHeader, head.size);
      if (parsedRange.kind === 'invalid') {
        return new Response(null, {
          status: 416,
          headers: {
            'Content-Range': `bytes */${head.size}`,
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }

      const r2Obj =
        parsedRange.kind === 'valid'
          ? await c.env.MUSIC_R2_BUCKET.get(rawKey, {
              range: {
                offset: parsedRange.start,
                length: parsedRange.length,
              },
            })
          : await c.env.MUSIC_R2_BUCKET.get(rawKey);

      if (!r2Obj || !r2Obj.body) {
        return c.json({ error: 'Music media object not found.' }, 404);
      }

      const rawMime = (r2Obj.httpMetadata?.contentType || 'application/octet-stream')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const safeInline =
        rawMime.startsWith('audio/') ||
        rawMime === 'image/jpeg' ||
        rawMime === 'image/png' ||
        rawMime === 'image/webp';

      const headers = new Headers();
      headers.set('Content-Type', safeInline ? rawMime : 'application/octet-stream');
      if (!safeInline) headers.set('Content-Disposition', 'attachment');
      headers.set('Content-Security-Policy', "sandbox; default-src 'none'");
      headers.set('Accept-Ranges', 'bytes');
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      headers.set('X-Content-Type-Options', 'nosniff');
      if (r2Obj.httpEtag) headers.set('ETag', r2Obj.httpEtag);

      if (parsedRange.kind === 'valid') {
        headers.set('Content-Range', parsedRange.contentRange);
        headers.set('Content-Length', String(parsedRange.length));
        return new Response(r2Obj.body as unknown as ReadableStream, {
          status: 206,
          headers,
        });
      }

      headers.set('Content-Length', String(r2Obj.size));
      return new Response(r2Obj.body as unknown as ReadableStream, {
        status: 200,
        headers,
      });
    } catch (err) {
      const info = classifyR2BackendError(err);
      return c.json({ code: info.code, error: info.message }, info.status as 502);
    }
  });

  app.get('/api/music/tracks', async (c) => {
    const rate = rateLimiter.check(`music_search:${getRateLimitClientKey(c)}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Music search rate limit exceeded.' }, 429);
    }

    const countryCode = getVisitorCountry(c);
    const map = await loadApprovedMusicMap(c.env);
    const allTracks = Array.from(map.values());
    const tracks = queryCatalogTracks(allTracks, {
      query: c.req.query('q') || '',
      genre: c.req.query('genre') || 'All',
      mood: c.req.query('mood') || 'All',
      albumId: c.req.query('albumId') || '',
      artistId: c.req.query('artistId') || '',
      limit: Number(c.req.query('limit')) || 40,
      countryCode,
    });

    return c.json({
      tracks,
      country: countryCode || null,
      total: tracks.length,
    });
  });

  app.get('/api/music/trending', async (c) => {
    const rate = rateLimiter.check(`music_trending:${getRateLimitClientKey(c)}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Music trending rate limit exceeded.' }, 429);
    }

    const countryCode = getVisitorCountry(c);
    const map = await loadApprovedMusicMap(c.env);
    const allTracks = Array.from(map.values());
    const tracks = queryCatalogTracks(allTracks, {
      query: c.req.query('q') || '',
      genre: c.req.query('genre') || 'All',
      trending: true,
      limit: Number(c.req.query('limit')) || 25,
      countryCode,
    });

    return c.json({
      tracks,
      country: countryCode || null,
      total: tracks.length,
    });
  });

  app.get('/api/music/tracks/:trackId', async (c) => {
    const rate = rateLimiter.check(`music_get:${getRateLimitClientKey(c)}`, 180, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Music lookup rate limit exceeded.' }, 429);
    }

    const trackId = (c.req.param('trackId') || '').trim();
    if (!trackId || !/^[a-zA-Z0-9_-]{1,128}$/.test(trackId)) {
      return c.json({ error: 'Invalid track ID.' }, 400);
    }

    const countryCode = getVisitorCountry(c);
    const map = await loadApprovedMusicMap(c.env);
    let track = map.get(trackId);
    if (!track) {
      const fetched = await fetchSingleMusicTrackFromFirestore(c.env, trackId);
      if (fetched) track = fetched;
    }

    const resolved = resolveSingleTrackForCountry(track, trackId, countryCode);
    return c.json({
      track: resolved,
      country: countryCode || null,
    });
  });

  app.get('/api/music/tracks/:trackId/posts', requireVerifiedAuth, async (c) => {
    const rate = rateLimiter.check(`music_posts:${getRateLimitClientKey(c)}`, 120, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Posts-by-audio rate limit exceeded.' }, 429);
    }

    const trackId = (c.req.param('trackId') || '').trim();
    if (!trackId || !/^[a-zA-Z0-9_-]{1,128}$/.test(trackId)) {
      return c.json({ error: 'Invalid track ID.' }, 400);
    }

    const authHeader = c.req.header('Authorization') || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearerToken) {
      return c.json({ error: 'Authentication required.' }, 401);
    }

    const maxLimit = Math.min(400, Math.max(12, Number(c.req.query('limit')) || 120));
    const fb = getFirebaseSettings(c.env);
    const runQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents:runQuery`;

    const strVal = (fields: Record<string, FirestoreRestValue>, key: string): string =>
      fields[key]?.stringValue || '';
    const numVal = (fields: Record<string, FirestoreRestValue>, key: string): number => {
      const f = fields[key];
      if (!f) return 0;
      if (f.integerValue !== undefined) return Number(f.integerValue) || 0;
      if (f.doubleValue !== undefined) return Number(f.doubleValue) || 0;
      return 0;
    };
    const tsMs = (fields: Record<string, FirestoreRestValue>, key: string, fallbackKey: string): number => {
      const raw = fields[key]?.timestampValue;
      if (raw) {
        const parsed = Date.parse(raw);
        if (Number.isFinite(parsed)) return parsed;
      }
      return numVal(fields, fallbackKey);
    };

    const parseRows = (
      rows: Array<{ document?: { name?: string; fields?: Record<string, FirestoreRestValue> } }>,
      strictFilter: boolean
    ) => {
      const items: Array<Record<string, unknown>> = [];
      for (const row of rows) {
        const fields = row.document?.fields;
        if (!fields) continue;
        const refFields = fields.musicRef?.mapValue?.fields;
        const legacyFields = fields.musicTrack?.mapValue?.fields;
        const matchedId =
          refFields?.trackId?.stringValue || legacyFields?.trackId?.stringValue || '';
        if (strictFilter && matchedId !== trackId) continue;

        const docId = (row.document?.name || '').split('/').pop() || '';
        const clipStartSeconds = Math.max(
          0,
          Number(
            refFields?.clipStartSeconds?.integerValue ??
              refFields?.clipStartSeconds?.doubleValue ??
              legacyFields?.clipStartSeconds?.integerValue ??
              legacyFields?.clipStartSeconds?.doubleValue ??
              0
          ) || 0
        );
        const fallbackDur =
          Number(
            legacyFields?.clipDurationSeconds?.integerValue ??
              legacyFields?.clipDurationSeconds?.doubleValue ??
              30
          ) || 30;
        const rawEnd =
          refFields?.clipEndSeconds?.integerValue ?? refFields?.clipEndSeconds?.doubleValue;
        const clipEndSeconds =
          rawEnd !== undefined
            ? Math.max(clipStartSeconds + 1, Number(rawEnd) || clipStartSeconds + fallbackDur)
            : clipStartSeconds + fallbackDur;

        const hasViews =
          fields.viewsCount?.integerValue !== undefined ||
          fields.viewsCount?.doubleValue !== undefined;

        items.push({
          id: strVal(fields, 'id') || docId,
          authorId: strVal(fields, 'authorId'),
          authorType: strVal(fields, 'authorType') === 'business' ? 'business' : 'personal',
          authorName: strVal(fields, 'authorName') || 'Looma member',
          authorHandle: strVal(fields, 'authorHandle'),
          authorAvatar: strVal(fields, 'authorAvatar'),
          authorVerified: Boolean(fields.authorVerified?.booleanValue),
          caption: strVal(fields, 'caption'),
          imageUrl: strVal(fields, 'imageUrl'),
          ...(strVal(fields, 'videoUrl') ? { videoUrl: strVal(fields, 'videoUrl') } : {}),
          ...(strVal(fields, 'audioUrl') ? { audioUrl: strVal(fields, 'audioUrl') } : {}),
          ...(strVal(fields, 'linkUrl') ? { linkUrl: strVal(fields, 'linkUrl') } : {}),
          ...(strVal(fields, 'mediaTitle') ? { mediaTitle: strVal(fields, 'mediaTitle') } : {}),
          musicRef: {
            trackId,
            clipStartSeconds,
            clipEndSeconds,
          },
          category: strVal(fields, 'category') || '',
          likesCount: Math.max(0, numVal(fields, 'likesCount')),
          commentsCount: Math.max(0, numVal(fields, 'commentsCount')),
          ...(hasViews ? { viewsCount: Math.max(0, Math.round(numVal(fields, 'viewsCount'))) } : {}),
          createdAtMs: tsMs(fields, 'createdAt', 'createdAtMs'),
          updatedAtMs: tsMs(fields, 'updatedAt', 'updatedAtMs'),
        });
      }
      return items.sort(
        (a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0)
      );
    };

    try {
      const indexedRes = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'posts' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'musicRef.trackId' },
                op: 'EQUAL',
                value: { stringValue: trackId },
              },
            },
            limit: maxLimit,
          },
        }),
      });

      if (indexedRes.ok) {
        const rows = (await indexedRes.json()) as Array<{
          document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
        }>;
        const posts = Array.isArray(rows) ? parseRows(rows, true) : [];
        return c.json({ posts, total: posts.length, indexed: true });
      }

      // Fallback when field index on musicRef.trackId isn't available yet
      const fallbackRes = await fetch(runQueryUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'posts' }],
            limit: 250,
          },
        }),
      });

      if (!fallbackRes.ok) {
        return c.json({ error: 'Unable to load posts for this audio.' }, 502);
      }
      const rows = (await fallbackRes.json()) as Array<{
        document?: { name?: string; fields?: Record<string, FirestoreRestValue> };
      }>;
      const posts = Array.isArray(rows) ? parseRows(rows, true) : [];
      return c.json({ posts, total: posts.length, indexed: false });
    } catch {
      return c.json({ error: 'Unable to load posts for this audio.' }, 502);
    }
  });

  app.post('/api/music/resolve', async (c) => {
    const rate = rateLimiter.check(`music_resolve:${getRateLimitClientKey(c)}`, 180, 60_000);
    if (!rate.allowed) {
      return c.json({ error: 'Music resolve rate limit exceeded.' }, 429);
    }

    let body: { trackIds?: unknown } = {};
    try {
      body = (await c.req.json()) as { trackIds?: unknown };
    } catch {
      return c.json({ error: 'Invalid JSON body.' }, 400);
    }

    const rawIds = Array.isArray(body.trackIds) ? body.trackIds : [];
    const trackIds = Array.from(
      new Set(
        rawIds
          .map((id) => String(id || '').trim())
          .filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id))
      )
    ).slice(0, 50);

    if (trackIds.length === 0) {
      return c.json({ tracks: {}, country: getVisitorCountry(c) || null });
    }

    const countryCode = getVisitorCountry(c);
    const map = await loadApprovedMusicMap(c.env);
    const workingMap = new Map(map);

    // Fetch any unknown IDs directly to detect pending/removed status accurately
    const unknownIds = trackIds.filter((id) => !workingMap.has(id)).slice(0, 15);
    if (unknownIds.length > 0) {
      const fetched = await Promise.all(
        unknownIds.map((id) => fetchSingleMusicTrackFromFirestore(c.env, id))
      );
      for (const item of fetched) {
        if (item) workingMap.set(item.id, item);
      }
    }

    const resolved = resolveBatchTracksForCountry(trackIds, workingMap, countryCode);
    return c.json({
      tracks: resolved,
      country: countryCode || null,
    });
  });

  const parseRestNumber = (val: FirestoreRestValue | undefined, fallback = 0): number => {
    if (typeof val?.doubleValue === 'number' && Number.isFinite(val.doubleValue)) {
      return val.doubleValue;
    }
    if (typeof val?.integerValue === 'string') {
      const n = Number(val.integerValue);
      if (Number.isFinite(n)) return n;
    }
    return fallback;
  };

  let cachedMonetizationConfig: {
    expiresAt: number;
    data: {
      minListenSeconds: number;
      maxPaidPlaysPerUserPerDay: number;
      maxPaidUsesPerUserPerDay: number;
      maxPaidUsesPerTrackPerMonth: number;
      blockSelfPlays: boolean;
      requireVerifiedAccount: boolean;
    };
  } | null = null;

  app.post('/api/music/tracks/:trackId/event', requireVerifiedAuth, async (c) => {
    const authUser = c.get('authUser');
    const authToken = c.get('authToken');
    const ipRate = rateLimiter.check(`music_event:${getRateLimitClientKey(c)}`, 90, 60_000);
    const uidRate = rateLimiter.check(`music_event_uid:${authUser.uid}`, 40, 60_000);
    if (!ipRate.allowed || !uidRate.allowed) {
      return c.json({ ok: false, error: 'Music event rate limit exceeded.' }, 429);
    }

    const trackId = (c.req.param('trackId') || '').trim();
    if (!trackId || !/^[a-zA-Z0-9_-]{1,128}$/.test(trackId)) {
      return c.json({ ok: false, error: 'Invalid track ID.' }, 400);
    }

    let body: { type?: unknown; listenedSeconds?: unknown; clipDurationSeconds?: unknown } = {};
    try {
      body = (await c.req.json()) as {
        type?: unknown;
        listenedSeconds?: unknown;
        clipDurationSeconds?: unknown;
      };
    } catch {
      return c.json({ ok: false, error: 'Invalid JSON body.' }, 400);
    }

    const eventType = body.type === 'use' ? 'use' : body.type === 'play' ? 'play' : null;
    if (!eventType) {
      return c.json({ ok: false, error: 'Invalid event type. Expected "play" or "use".' }, 400);
    }

    if (!authUser.uid || !authToken) {
      return c.json({ ok: true, qualified: false, skipped: 'unauthenticated' });
    }

    const fb = getFirebaseSettings(c.env);
    const docsBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fb.projectId
    )}/databases/${encodeURIComponent(fb.databaseId)}/documents`;
    const docPathPrefix = `projects/${fb.projectId}/databases/${fb.databaseId}/documents`;
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };

    const nowMs = Date.now();
    const nowDate = new Date(nowMs);
    const dayKey = `${nowDate.getUTCFullYear()}${String(nowDate.getUTCMonth() + 1).padStart(
      2,
      '0'
    )}${String(nowDate.getUTCDate()).padStart(2, '0')}`;
    const monthKey = dayKey.slice(0, 6);

    // Load server-controlled monetization limits (cached 60s)
    if (!cachedMonetizationConfig || cachedMonetizationConfig.expiresAt < nowMs) {
      const defaults = {
        minListenSeconds: 30,
        maxPaidPlaysPerUserPerDay: 50,
        maxPaidUsesPerUserPerDay: 5,
        maxPaidUsesPerTrackPerMonth: 100,
        blockSelfPlays: true,
        requireVerifiedAccount: true,
      };
      try {
        const cfgRes = await fetch(`${docsBase}/musicMonetizationConfig/default`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (cfgRes.ok) {
          const cfgDoc = (await cfgRes.json()) as {
            fields?: Record<string, FirestoreRestValue>;
          };
          const f = cfgDoc.fields || {};
          cachedMonetizationConfig = {
            expiresAt: nowMs + 60_000,
            data: {
              minListenSeconds: Math.max(
                10,
                Math.min(180, Math.round(parseRestNumber(f.minListenSeconds, 30)))
              ),
              maxPaidPlaysPerUserPerDay: Math.max(
                1,
                Math.min(200, Math.round(parseRestNumber(f.maxPaidPlaysPerUserPerDay, 50)))
              ),
              maxPaidUsesPerUserPerDay: Math.max(
                1,
                Math.min(20, Math.round(parseRestNumber(f.maxPaidUsesPerUserPerDay, 5)))
              ),
              maxPaidUsesPerTrackPerMonth: Math.max(
                0,
                Math.min(5000, Math.round(parseRestNumber(f.maxPaidUsesPerTrackPerMonth, 100)))
              ),
              blockSelfPlays: f.blockSelfPlays?.booleanValue !== false,
              requireVerifiedAccount: f.requireVerifiedAccount?.booleanValue !== false,
            },
          };
        } else {
          cachedMonetizationConfig = { expiresAt: nowMs + 30_000, data: defaults };
        }
      } catch {
        cachedMonetizationConfig = { expiresAt: nowMs + 15_000, data: defaults };
      }
    }
    const policy = cachedMonetizationConfig.data;

    try {
      // 1. Verify track exists, is approved, and read duration/owner
      const trackRes = await fetch(`${docsBase}/musicTracks/${encodeURIComponent(trackId)}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (trackRes.status === 404) {
        return c.json({ ok: true, qualified: false, skipped: 'not_found' });
      }
      if (!trackRes.ok) {
        return c.json({ ok: true, qualified: false, skipped: 'track_unavailable' });
      }
      const trackDoc = (await trackRes.json()) as {
        fields?: Record<string, FirestoreRestValue>;
      };
      const tf = trackDoc.fields || {};
      const status = tf.status?.stringValue || (tf.isLegacy?.booleanValue ? 'approved' : 'pending');
      if (status !== 'approved' && !tf.isLegacy?.booleanValue) {
        return c.json({ ok: true, qualified: false, skipped: 'track_not_approved' });
      }
      const trackOwnerUid = tf.uploadedBy?.stringValue || '';
      const trackDuration = Math.max(1, parseRestNumber(tf.durationSeconds, 120));

      // 2. Block self-plays and self-bonuses from earning royalties
      if (policy.blockSelfPlays && trackOwnerUid && trackOwnerUid === authUser.uid) {
        return c.json({ ok: true, qualified: false, skipped: 'self_play' });
      }

      // 3. Verify listen duration for play events (30s for full tracks/clips; 80% for shorter clips)
      const listenedSeconds = Math.max(0, Math.round(Number(body.listenedSeconds) || 0));
      const clipDuration =
        typeof body.clipDurationSeconds === 'number' && Number.isFinite(body.clipDurationSeconds)
          ? Math.max(1, Math.round(body.clipDurationSeconds))
          : 0;
      const effectiveDuration =
        clipDuration > 0 ? Math.min(trackDuration, clipDuration) : trackDuration;
      const requiredSeconds =
        effectiveDuration >= policy.minListenSeconds
          ? policy.minListenSeconds
          : Math.max(1, Math.min(effectiveDuration, Math.ceil(effectiveDuration * 0.8)));

      if (eventType === 'play' && listenedSeconds < requiredSeconds) {
        return c.json({
          ok: true,
          qualified: false,
          skipped: 'listen_too_short',
          requiredSeconds,
        });
      }

      // 4. Check deterministic per-user/track/UTC-day receipt + daily user cap + monthly track cap
      const receiptId =
        eventType === 'use'
          ? `${authUser.uid}_${trackId}_${dayKey}_use`
          : `${authUser.uid}_${trackId}_${dayKey}`;
      const statId = `${authUser.uid}_${dayKey}`;
      const monthId = `${trackId}_${monthKey}`;

      const [receiptCheckRes, statCheckRes, monthCheckRes] = await Promise.all([
        fetch(`${docsBase}/musicDailyPlayReceipts/${encodeURIComponent(receiptId)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${docsBase}/musicDailyUserStats/${encodeURIComponent(statId)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${docsBase}/musicTrackMonths/${encodeURIComponent(monthId)}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);

      if (receiptCheckRes.ok) {
        return c.json({
          ok: true,
          qualified: false,
          skipped: eventType === 'use' ? 'daily_use_limit' : 'daily_track_limit',
        });
      }

      let currentPlaysToday = 0;
      let currentUsesToday = 0;
      if (statCheckRes.ok) {
        const sd = (await statCheckRes.json()) as { fields?: Record<string, FirestoreRestValue> };
        currentPlaysToday = Math.max(0, Math.round(parseRestNumber(sd.fields?.paidPlaysCount, 0)));
        currentUsesToday = Math.max(0, Math.round(parseRestNumber(sd.fields?.paidUsesCount, 0)));
      }
      if (eventType === 'play' && currentPlaysToday >= policy.maxPaidPlaysPerUserPerDay) {
        return c.json({ ok: true, qualified: false, skipped: 'daily_user_limit' });
      }
      if (eventType === 'use' && currentUsesToday >= policy.maxPaidUsesPerUserPerDay) {
        return c.json({ ok: true, qualified: false, skipped: 'daily_user_use_limit' });
      }

      let currentMonthUses = 0;
      if (monthCheckRes.ok) {
        const md = (await monthCheckRes.json()) as { fields?: Record<string, FirestoreRestValue> };
        currentMonthUses = Math.max(0, Math.round(parseRestNumber(md.fields?.qualifiedUses, 0)));
      }
      if (
        eventType === 'use' &&
        policy.maxPaidUsesPerTrackPerMonth > 0 &&
        currentMonthUses >= policy.maxPaidUsesPerTrackPerMonth
      ) {
        return c.json({ ok: true, qualified: false, skipped: 'monthly_track_use_cap' });
      }

      // 5. Atomic commit: immutable receipt + daily user stat + monthly track rollup + track counter
      const isPlay = eventType === 'play';
      const trackField = isPlay ? 'playCount' : 'useCount';
      const qualField = isPlay ? 'qualifiedPlayCount' : 'qualifiedUseCount';
      const statField = isPlay ? 'paidPlaysCount' : 'paidUsesCount';
      const monthField = isPlay ? 'qualifiedPlays' : 'qualifiedUses';

      const commitRes = await fetch(`${docsBase}:commit`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: `${docPathPrefix}/musicDailyPlayReceipts/${receiptId}`,
                fields: {
                  id: { stringValue: receiptId },
                  uid: { stringValue: authUser.uid },
                  trackId: { stringValue: trackId },
                  trackOwnerUid: { stringValue: trackOwnerUid },
                  kind: { stringValue: eventType },
                  dayKey: { stringValue: dayKey },
                  monthKey: { stringValue: monthKey },
                  listenedSeconds: { integerValue: String(isPlay ? listenedSeconds : 0) },
                },
              },
              updateTransforms: [
                {
                  fieldPath: 'createdAt',
                  setToServerValue: 'REQUEST_TIME',
                },
              ],
              currentDocument: { exists: false },
            },
            {
              update: {
                name: `${docPathPrefix}/musicDailyUserStats/${statId}`,
                fields: {
                  id: { stringValue: statId },
                  uid: { stringValue: authUser.uid },
                  dayKey: { stringValue: dayKey },
                  paidPlaysCount: { integerValue: String(currentPlaysToday + (isPlay ? 1 : 0)) },
                  paidUsesCount: { integerValue: String(currentUsesToday + (isPlay ? 0 : 1)) },
                  updatedAtMs: { integerValue: String(nowMs) },
                },
              },
              updateMask: {
                fieldPaths: ['id', 'uid', 'dayKey', 'paidPlaysCount', 'paidUsesCount', 'updatedAtMs'],
              },
            },
            {
              update: {
                name: `${docPathPrefix}/musicTrackMonths/${monthId}`,
                fields: {
                  id: { stringValue: monthId },
                  trackId: { stringValue: trackId },
                  ownerUid: { stringValue: trackOwnerUid },
                  monthKey: { stringValue: monthKey },
                  updatedAtMs: { integerValue: String(nowMs) },
                },
              },
              updateTransforms: [
                {
                  fieldPath: monthField,
                  increment: { integerValue: '1' },
                },
              ],
              updateMask: {
                fieldPaths: ['id', 'trackId', 'ownerUid', 'monthKey', 'updatedAtMs'],
              },
            },
            {
              update: {
                name: `${docPathPrefix}/musicTracks/${trackId}`,
                fields: {
                  lastQualifiedAtMs: { integerValue: String(nowMs) },
                },
              },
              updateTransforms: [
                {
                  fieldPath: trackField,
                  increment: { integerValue: '1' },
                },
                {
                  fieldPath: qualField,
                  increment: { integerValue: '1' },
                },
              ],
              updateMask: {
                fieldPaths: ['lastQualifiedAtMs'],
              },
            },
          ],
        }),
      });

      if (commitRes.ok) {
        cachedApprovedTracks = null;
        return c.json({
          ok: true,
          qualified: true,
          eventType,
          trackId,
          dayKey,
          statField,
        });
      }

      // 409 / ALREADY_EXISTS means a concurrent duplicate lost the race cleanly
      const errText = await commitRes.text().catch(() => '');
      if (commitRes.status === 409 || errText.includes('ALREADY_EXISTS')) {
        return c.json({ ok: true, qualified: false, skipped: 'daily_track_limit' });
      }
      return c.json({ ok: true, qualified: false, skipped: 'rejected' });
    } catch {
      return c.json({ ok: false, qualified: false, error: 'Unable to record music event.' }, 502);
    }
  });

  // Forward Commerce Seller Portal (/seller/) API traffic directly to Commerce API upstream
  app.all('/api/*', async (c, next) => {
    if (isCommerceSellerApiPath(c.req.path)) {
      const rate = rateLimiter.check(`seller_api:${getRateLimitClientKey(c)}`, 240, 60_000);
      if (!rate.allowed) {
        return c.json({ error: 'Seller API rate limit exceeded.' }, 429);
      }
      return forwardCommerceRequest(c, '/api', {
        stripStoreOverride: true,
      });
    }
    await next();
  });

  // Always return clean JSON 404 for unknown /api/* paths
  app.all('/api/*', (c) => {
    const ipKey = getRateLimitClientKey(c);
    void ipKey;
    return c.json(
      { error: `API route not found: ${c.req.method} ${c.req.path}` },
      404
    );
  });

  // Static Assets / SPA Fallback in Cloudflare Workers runtime
  app.all('*', async (c) => {
    if (c.env.ASSETS) {
      const url = new URL(c.req.url);
      const pathname = url.pathname;

      const fetchSingleAsset = async (assetPath: string): Promise<Response> => {
        const assetMethod = c.req.method === 'HEAD' ? 'HEAD' : 'GET';
        const res = (await c.env.ASSETS!.fetch(
          new Request(new URL(assetPath, url.origin), {
            method: assetMethod,
            headers: c.req.raw.headers,
          }) as unknown as Parameters<Fetcher['fetch']>[0]
        )) as unknown as Response;

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location');
          if (location) {
            const redirected = new URL(location, url.origin);
            if (redirected.origin === url.origin && redirected.pathname !== assetPath) {
              return (await c.env.ASSETS!.fetch(
                new Request(redirected.toString(), {
                  method: assetMethod,
                  headers: c.req.raw.headers,
                }) as unknown as Parameters<Fetcher['fetch']>[0]
              )) as unknown as Response;
            }
          }
        }
        return res;
      };

      const attachPermissionsPolicy = (response: Response): Response => {
        const contentType = (response.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('text/html')) {
          return response;
        }
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        headers.set('Pragma', 'no-cache');
        headers.set('Expires', '0');
        headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
        headers.set('X-Frame-Options', 'SAMEORIGIN');
        headers.set(
          'Permissions-Policy',
          'camera=(self), microphone=(self), geolocation=(self), display-capture=(self), autoplay=(self)'
        );
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      };

      const fetchAssetHtml = async (assetPath: string): Promise<Response> => {
        const primary = await fetchSingleAsset(assetPath);
        if (primary.ok || assetPath === '/index.html' || assetPath.startsWith('/seller')) {
          return attachPermissionsPolicy(primary);
        }
        return attachPermissionsPolicy(await fetchSingleAsset('/index.html'));
      };

      const isStaticAssetFile = (p: string): boolean =>
        /\.[a-z0-9]{1,10}$/i.test(p) && !/\.html?$/i.test(p);

      // Redirect /admin, /seller, or /landingpage directory without trailing slash to preserve relative asset resolution
      if (pathname === '/admin') {
        return c.redirect(`/admin/${url.search}`, 301);
      }
      if (pathname === '/admin/' || (pathname.startsWith('/admin/') && !isStaticAssetFile(pathname))) {
        return fetchAssetHtml('/admin/index.html');
      }
      if (pathname === '/seller') {
        return c.redirect(`/seller/${url.search}`, 301);
      }
      if (pathname === '/seller/' || (pathname.startsWith('/seller/') && !isStaticAssetFile(pathname))) {
        return fetchAssetHtml('/seller/index.html');
      }
      if (pathname === '/landingpage' || pathname === '/landing') {
        return c.redirect(`/landingpage/${url.search}`, 301);
      }
      if (
        pathname === '/landingpage/' ||
        ((pathname.startsWith('/landingpage/') || pathname.startsWith('/landing/')) &&
          !isStaticAssetFile(pathname))
      ) {
        return fetchAssetHtml('/landingpage/index.html');
      }
      if (pathname === '/music') {
        return c.redirect(`/music/${url.search}`, 301);
      }
      if (pathname === '/music/' || (pathname.startsWith('/music/') && !isStaticAssetFile(pathname))) {
        return fetchAssetHtml('/music/index.html');
      }

      const res = (await c.env.ASSETS.fetch(
        c.req.raw as unknown as Parameters<Fetcher['fetch']>[0]
      )) as unknown as Response;
      if (res.status === 404) {
        if (pathname.startsWith('/admin')) {
          return fetchAssetHtml('/admin/index.html');
        }
        if (pathname.startsWith('/seller')) {
          return fetchAssetHtml('/seller/index.html');
        }
        if (pathname.startsWith('/landingpage') || pathname.startsWith('/landing')) {
          return fetchAssetHtml('/landingpage/index.html');
        }
        if (pathname.startsWith('/music')) {
          return fetchAssetHtml('/music/index.html');
        }
      }
      return attachPermissionsPolicy(res);
    }
    return c.text('Not found', 404);
  });

  return app;
}

const workerApp = createWorkerApp();

export default {
  fetch: workerApp.fetch,
  scheduled: async () => {},
};
