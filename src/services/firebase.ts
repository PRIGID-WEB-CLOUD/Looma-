import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  EmailAuthProvider,
  GoogleAuthProvider,
  OAuthProvider,
  reauthenticateWithCredential,
  signInWithCredential,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload,
  deleteUser,
  updatePassword,
  updateProfile,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  where,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  isFirebaseConfigurationError,
  isTransientFirestoreError,
} from '../utils/firebaseResilience';
import {
  buildMobileAuthBrowserUrl,
  parseMobileAuthCallbackUrl,
  type MobileAuthProvider,
} from '../utils/mobileAuthHandoff';
import {
  buildFirebaseSdkRuntimeInfo,
  detectFirebaseSdkTarget,
  mapNativeGoogleAuthError,
  parseNativeGoogleSignInResult,
  resolveGoogleSignInStrategy,
  type FirebaseSdkRuntimeInfo,
  type FirebaseSdkTarget,
} from '../utils/firebasePlatform';
import { buildApiUrl } from '../utils/sessionLogic';

const app = initializeApp(firebaseConfig);

function createPersistentAuth(): Auth {
  if (typeof window === 'undefined') {
    return getAuth(app);
  }
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

function createFirestoreDb(): Firestore {
  if (typeof window === 'undefined') {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
  try {
    return initializeFirestore(
      app,
      { experimentalAutoDetectLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreDb();
export const auth = createPersistentAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export async function waitForAuthReady(maxWaitMs = 4_000): Promise<User | null> {
  if (auth.currentUser) {
    return auth.currentUser;
  }

  const authWithReady = auth as Auth & {
    authStateReady?: () => Promise<void>;
  };

  if (typeof authWithReady.authStateReady === 'function') {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      await Promise.race([
        authWithReady.authStateReady(),
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, maxWaitMs);
        }),
      ]);
    } catch {
      // Fall through cleanly to currentUser read
    } finally {
      if (timer !== null) {
        clearTimeout(timer);
      }
    }
    return auth.currentUser;
  }

  return await new Promise<User | null>((resolve) => {
    let settled = false;
    const finish = (user: User | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub();
      resolve(user);
    };
    const timer = setTimeout(() => finish(auth.currentUser), maxWaitMs);
    const unsub = onAuthStateChanged(
      auth,
      (user) => finish(user),
      () => finish(auth.currentUser)
    );
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let inFlightConnectionTest: Promise<boolean> | null = null;

export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  if (inFlightConnectionTest) {
    return inFlightConnectionTest;
  }

  const probe = async () => {
    await getDocFromServer(doc(db, 'test', 'connection'));
  };

  inFlightConnectionTest = (async () => {
    try {
      await probe();
      return true;
    } catch (error) {
      if (isFirebaseConfigurationError(error)) {
        console.error('Please check your Firebase configuration.', error);
        return false;
      }
      if (!isTransientFirestoreError(error)) {
        return true;
      }

      // Retry once after brief delay
      try {
        await new Promise((resolve) => setTimeout(resolve, 600));
        await probe();
        return true;
      } catch (retryError) {
        if (isFirebaseConfigurationError(retryError)) {
          console.error('Please check your Firebase configuration.', retryError);
          return false;
        }
        if (!isTransientFirestoreError(retryError)) {
          return true;
        }
        return false;
      }
    } finally {
      inFlightConnectionTest = null;
    }
  })();

  return inFlightConnectionTest;
}

interface LoomaAuthListenerHandle {
  remove: () => Promise<void> | void;
}

interface NativeGoogleSignInPluginResult {
  idToken?: string;
  uid?: string | null;
  email?: string | null;
  displayName?: string | null;
  photoUrl?: string | null;
  sdk?: string;
}

interface NativeFirebaseSdkInfoResult {
  platform?: string;
  sdk?: string;
  nativeFirebaseAuth?: boolean;
  hasWebClientId?: boolean;
  signedInUid?: string | null;
}

interface LoomaAuthNativePlugin {
  openAuthBrowser(options: { url: string }): Promise<void>;
  getPendingCallback(): Promise<{ url?: string | null }>;
  signInWithGoogleNative?: () => Promise<NativeGoogleSignInPluginResult>;
  signOutNative?: () => Promise<{ signedOut?: boolean }>;
  getFirebaseSdkInfo?: () => Promise<NativeFirebaseSdkInfoResult>;
  addListener(
    eventName: 'authCallback',
    listenerFunc: (event: { url?: string }) => void
  ): Promise<LoomaAuthListenerHandle> | LoomaAuthListenerHandle;
}

interface CapacitorWindowBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  isPluginAvailable?: (name: string) => boolean;
  registerPlugin?: <T>(name: string) => T;
  Plugins?: Record<string, unknown>;
}

const MOBILE_AUTH_PENDING_STORAGE_KEY = 'looma_mobile_auth_pending_v1';
let cachedLoomaAuthPlugin: LoomaAuthNativePlugin | null = null;

function getCapacitorBridge(): CapacitorWindowBridge | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorWindowBridge }).Capacitor;
  return cap && typeof cap === 'object' ? cap : null;
}

export function getFirebaseSdkTarget(): FirebaseSdkTarget {
  return detectFirebaseSdkTarget(getCapacitorBridge());
}

export function isCapacitorNativeApp(): boolean {
  return getFirebaseSdkTarget() !== 'web';
}

function getLoomaAuthPlugin(): LoomaAuthNativePlugin | null {
  if (cachedLoomaAuthPlugin) return cachedLoomaAuthPlugin;
  const cap = getCapacitorBridge();
  if (!cap?.isNativePlatform?.()) return null;

  const existing = cap.Plugins?.LoomaAuth as LoomaAuthNativePlugin | undefined;
  if (
    existing &&
    (typeof existing.signInWithGoogleNative === 'function' ||
      typeof existing.openAuthBrowser === 'function')
  ) {
    cachedLoomaAuthPlugin = existing;
    return cachedLoomaAuthPlugin;
  }

  if (cap.isPluginAvailable?.('LoomaAuth') && typeof cap.registerPlugin === 'function') {
    cachedLoomaAuthPlugin = cap.registerPlugin<LoomaAuthNativePlugin>('LoomaAuth');
    return cachedLoomaAuthPlugin;
  }

  return null;
}

export function getFirebaseSdkRuntimeInfo(): FirebaseSdkRuntimeInfo {
  const cap = getCapacitorBridge();
  const plugin = getLoomaAuthPlugin();
  return buildFirebaseSdkRuntimeInfo({
    capacitor: cap,
    hasLoomaAuthPlugin: Boolean(plugin),
    hasNativeGoogleSignInMethod: Boolean(
      plugin && typeof plugin.signInWithGoogleNative === 'function'
    ),
  });
}

function createMobileAuthNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function savePendingMobileAuthState(state: string, provider: MobileAuthProvider): void {
  try {
    sessionStorage.setItem(
      MOBILE_AUTH_PENDING_STORAGE_KEY,
      JSON.stringify({ state, provider, createdAt: Date.now() })
    );
  } catch {
    // Ignore storage unavailability
  }
}

function readPendingMobileAuthState(): {
  state: string;
  provider: MobileAuthProvider;
  createdAt: number;
} | null {
  try {
    const raw = sessionStorage.getItem(MOBILE_AUTH_PENDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      state?: string;
      provider?: MobileAuthProvider;
      createdAt?: number;
    };
    if (
      typeof parsed.state === 'string' &&
      (parsed.provider === 'google' || parsed.provider === 'apple') &&
      typeof parsed.createdAt === 'number' &&
      Date.now() - parsed.createdAt < 5 * 60_000
    ) {
      return {
        state: parsed.state,
        provider: parsed.provider,
        createdAt: parsed.createdAt,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function clearPendingMobileAuthState(): void {
  try {
    sessionStorage.removeItem(MOBILE_AUTH_PENDING_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function redeemMobileAuthCallbackUrl(
  callbackUrl: string,
  expectedState: string
): Promise<User> {
  const parsed = parseMobileAuthCallbackUrl(callbackUrl);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  if (parsed.state !== expectedState) {
    throw new Error('Authentication state mismatch. Please try signing in again.');
  }

  const exchangeUrl = buildApiUrl('/api/auth/mobile-handoff/exchange');
  const res = await fetch(exchangeUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      handoff: parsed.handoff,
      state: parsed.state,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    provider?: MobileAuthProvider;
    idToken?: string;
    accessToken?: string;
    error?: string;
  };
  if (!res.ok || (!data.idToken && !data.accessToken)) {
    console.error(
      `[LoomaSession] POST ${exchangeUrl} failed (status=${res.status}): ${data.error || 'Unable to verify mobile sign-in credentials.'}`
    );
    throw new Error(data.error || 'Unable to verify mobile sign-in credentials.');
  }

  const credential =
    data.provider === 'apple'
      ? new OAuthProvider('apple.com').credential({
          idToken: data.idToken,
          accessToken: data.accessToken,
        })
      : GoogleAuthProvider.credential(data.idToken ?? null, data.accessToken ?? null);

  const result = await signInWithCredential(auth, credential);
  clearPendingMobileAuthState();
  return result.user;
}

export async function completePendingNativeMobileAuth(): Promise<User | null> {
  const plugin = getLoomaAuthPlugin();
  if (!plugin) return null;

  const pending = await plugin.getPendingCallback().catch(() => null);
  const callbackUrl = pending?.url?.trim();
  if (!callbackUrl) return null;

  const saved = readPendingMobileAuthState();
  if (!saved) return null;

  return redeemMobileAuthCallbackUrl(callbackUrl, saved.state);
}

function withAuthTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function signInWithNativeMobileBrowser(
  provider: MobileAuthProvider
): Promise<User> {
  const plugin = getLoomaAuthPlugin();
  const providerLabel = provider === 'apple' ? 'Apple' : 'Google';
  if (!plugin) {
    throw new Error(
      `Update to the latest Looma Android build to sign in with ${providerLabel}, or sign in with email and password.`
    );
  }

  const state = createMobileAuthNonce();
  savePendingMobileAuthState(state, provider);
  const browserUrl = buildMobileAuthBrowserUrl(window.location.origin, provider, state);

  return new Promise<User>((resolve, reject) => {
    let settled = false;
    let browserOpened = false;
    let leftForeground = false;
    let listenerHandle: LoomaAuthListenerHandle | null = null;
    let returnCancelTimer: ReturnType<typeof setTimeout> | null = null;
    let overallTimeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (returnCancelTimer) {
        clearTimeout(returnCancelTimer);
        returnCancelTimer = null;
      }
      if (overallTimeoutTimer) {
        clearTimeout(overallTimeoutTimer);
        overallTimeoutTimer = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('blur', handleWindowBlur);
        window.removeEventListener('focus', handleWindowFocus);
      }
      if (listenerHandle) {
        void Promise.resolve(listenerHandle.remove()).catch(() => {});
        listenerHandle = null;
      }
    };

    const finishResolve = (user: User) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(user);
    };

    const finishReject = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      clearPendingMobileAuthState();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const scheduleReturnCancel = () => {
      if (settled || !browserOpened) return;
      if (returnCancelTimer) clearTimeout(returnCancelTimer);
      returnCancelTimer = setTimeout(() => {
        if (!settled) {
          finishReject(new Error(`${providerLabel} sign-in was cancelled.`));
        }
      }, 2500);
    };

    const handleWindowBlur = () => {
      leftForeground = true;
    };

    const handleWindowFocus = () => {
      if (!settled && browserOpened && leftForeground) {
        scheduleReturnCancel();
      }
    };

    const handleVisibilityChange = () => {
      if (settled) return;
      if (document.visibilityState !== 'visible') {
        leftForeground = true;
        return;
      }
      scheduleReturnCancel();
    };

    overallTimeoutTimer = setTimeout(() => {
      if (!settled) {
        finishReject(
          new Error(`${providerLabel} sign-in timed out. Please try again.`)
        );
      }
    }, 90_000);

    Promise.resolve(
      plugin.addListener('authCallback', (event) => {
        if (settled || !event?.url) return;
        if (returnCancelTimer) {
          clearTimeout(returnCancelTimer);
          returnCancelTimer = null;
        }
        void redeemMobileAuthCallbackUrl(event.url, state)
          .then(finishResolve)
          .catch(finishReject);
      })
    )
      .then((handle) => {
        if (settled) {
          void Promise.resolve(handle.remove()).catch(() => {});
          return;
        }
        listenerHandle = handle;
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', handleVisibilityChange);
        }
        if (typeof window !== 'undefined') {
          window.addEventListener('blur', handleWindowBlur);
          window.addEventListener('focus', handleWindowFocus);
        }
        return plugin.openAuthBrowser({ url: browserUrl }).then(() => {
          browserOpened = true;
        });
      })
      .catch(finishReject);
  });
}

async function signInWithNativeGoogleSdk(): Promise<User> {
  const plugin = getLoomaAuthPlugin();
  if (!plugin || typeof plugin.signInWithGoogleNative !== 'function') {
    throw new Error(
      'This installed Looma Android build does not include native Google Sign-In yet. Please install the updated Looma Android build.'
    );
  }

  let rawResult: NativeGoogleSignInPluginResult;
  try {
    rawResult = await withAuthTimeout(
      plugin.signInWithGoogleNative(),
      45_000,
      'Google sign-in timed out. Please try again.'
    );
  } catch (err) {
    throw new Error(mapNativeGoogleAuthError(err));
  }

  const parsed = parseNativeGoogleSignInResult(rawResult);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }

  const credential = GoogleAuthProvider.credential(parsed.idToken);
  const result = await withAuthTimeout(
    signInWithCredential(auth, credential),
    30_000,
    'Completing Google sign-in timed out. Please check your connection and try again.'
  );
  clearPendingMobileAuthState();
  return result.user;
}

export async function signInWithGoogle(): Promise<User> {
  const strategy = resolveGoogleSignInStrategy(getFirebaseSdkTarget());
  if (strategy === 'native-sdk') {
    return signInWithNativeGoogleSdk();
  }
  const result = await withAuthTimeout(
    signInWithPopup(auth, googleProvider),
    60_000,
    'Google sign-in timed out. If the sign-in window was closed or blocked, please try again.'
  );
  return result.user;
}

export async function signInWithApple(): Promise<User> {
  if (isCapacitorNativeApp()) {
    return signInWithNativeMobileBrowser('apple');
  }
  const result = await withAuthTimeout(
    signInWithPopup(auth, appleProvider),
    60_000,
    'Apple sign-in timed out. If the sign-in window was closed or blocked, please try again.'
  );
  return result.user;
}

export async function signInWithEmail(email: string, pass: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email, pass);
  return result.user;
}

export async function signUpWithEmail(
  email: string,
  pass: string,
  displayName: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email, pass);
  if (result.user && displayName) {
    await updateProfile(result.user, { displayName });
  }
  if (result.user && !result.user.emailVerified) {
    await sendEmailVerification(result.user).catch((err) => {
      console.warn('Unable to dispatch initial verification email:', err);
    });
  }
  return result.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No active signed-in account found.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await reload(auth.currentUser);
  return auth.currentUser;
}

export async function updateAuthUserProfile(
  displayName?: string,
  photoURL?: string
): Promise<void> {
  if (!auth.currentUser) return;
  const payload: { displayName?: string; photoURL?: string } = {};
  if (typeof displayName === 'string' && displayName.trim()) {
    payload.displayName = displayName.trim().slice(0, 60);
  }
  if (
    typeof photoURL === 'string' &&
    /^https?:\/\//i.test(photoURL.trim()) &&
    photoURL.trim().length <= 1500
  ) {
    payload.photoURL = photoURL.trim();
  }
  if (Object.keys(payload).length === 0) return;
  await updateProfile(auth.currentUser, payload);
}

export function hasPasswordAuthProvider(user: User | null | undefined): boolean {
  if (!user || !Array.isArray(user.providerData)) return false;
  return user.providerData.some((info) => info?.providerId === 'password');
}

export function getLinkedAuthProviders(
  user: User | null | undefined
): ('google' | 'apple' | 'email')[] {
  if (!user || !Array.isArray(user.providerData)) return [];
  const methods: ('google' | 'apple' | 'email')[] = [];
  for (const info of user.providerData) {
    if (!info?.providerId) continue;
    if (info.providerId === 'google.com' && !methods.includes('google')) {
      methods.push('google');
    } else if (info.providerId === 'apple.com' && !methods.includes('apple')) {
      methods.push('apple');
    } else if (info.providerId === 'password' && !methods.includes('email')) {
      methods.push('email');
    }
  }
  return methods;
}

export async function reauthenticateCurrentUserWithPassword(
  password: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('No email/password account is currently signed in.');
  }
  const credential = EmailAuthProvider.credential(user.email, password);
  await reauthenticateWithCredential(user, credential);
}

export async function updateCurrentUserPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email || !hasPasswordAuthProvider(user)) {
    throw new Error('Password changes are only available for email accounts.');
  }
  await reauthenticateCurrentUserWithPassword(currentPassword);
  await updatePassword(user, newPassword);
}

export async function checkHandleAvailabilityInFirestore(
  handle: string,
  currentUid: string
): Promise<'available' | 'taken'> {
  const clean = handle.trim().replace(/^@+/, '').toLowerCase();
  if (!clean) return 'taken';
  const q = query(
    collection(db, 'users'),
    where('onboardingCompleted', '==', true),
    where('handle', '==', clean),
    limit(2)
  );
  const snap = await getDocs(q);
  const conflict = snap.docs.some((docSnap) => docSnap.id !== currentUid);
  return conflict ? 'taken' : 'available';
}

export async function deleteCurrentAuthUser(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('No signed-in account to delete.');
  }
  await deleteUser(auth.currentUser);
  const plugin = isCapacitorNativeApp() ? getLoomaAuthPlugin() : null;
  if (plugin && typeof plugin.signOutNative === 'function') {
    await plugin.signOutNative().catch(() => {});
  }
}

export async function signOutAccount(): Promise<void> {
  const plugin = isCapacitorNativeApp() ? getLoomaAuthPlugin() : null;
  await signOut(auth);
  if (plugin && typeof plugin.signOutNative === 'function') {
    await plugin.signOutNative().catch(() => {});
  }
}

