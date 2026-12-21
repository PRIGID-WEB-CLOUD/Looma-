export const COOKIE_CONSENT_STORAGE_KEY = 'looma_cookie_consent_v1';
export const COOKIE_CONSENT_VERSION = '2026-12-18';
export const COOKIE_PREFERENCES_MODAL_EVENT = 'looma:open-cookie-preferences';

export interface CookieConsentPreferences {
  necessary: true;
  preferences: boolean;
  adMeasurement: boolean;
  version: string;
  decidedAtMs: number;
}

type ConsentListener = (prefs: CookieConsentPreferences | null) => void;

const listeners = new Set<ConsentListener>();

function isValidPreferences(raw: unknown): raw is CookieConsentPreferences {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as Record<string, unknown>;
  return (
    candidate.necessary === true &&
    typeof candidate.preferences === 'boolean' &&
    typeof candidate.adMeasurement === 'boolean' &&
    typeof candidate.version === 'string' &&
    candidate.version.length > 0 &&
    typeof candidate.decidedAtMs === 'number' &&
    Number.isFinite(candidate.decidedAtMs) &&
    candidate.decidedAtMs > 0
  );
}

export function createCookieConsentPreferences(
  input: {
    preferences: boolean;
    adMeasurement: boolean;
  },
  decidedAtMs: number = Date.now(),
  version: string = COOKIE_CONSENT_VERSION
): CookieConsentPreferences {
  return {
    necessary: true,
    preferences: Boolean(input.preferences),
    adMeasurement: Boolean(input.adMeasurement),
    version,
    decidedAtMs,
  };
}

export function readCookieConsent(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null
): CookieConsentPreferences | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidPreferences(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function needsCookieConsentPrompt(
  prefs: CookieConsentPreferences | null | undefined,
  requiredVersion: string = COOKIE_CONSENT_VERSION
): boolean {
  if (!prefs) return true;
  return prefs.version !== requiredVersion;
}

export function saveCookieConsent(
  input: { preferences: boolean; adMeasurement: boolean },
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null,
  decidedAtMs: number = Date.now()
): CookieConsentPreferences {
  const next = createCookieConsentPreferences(input, decidedAtMs);
  if (storage) {
    try {
      storage.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  if (!next.adMeasurement && typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem('looma_ad_session_id');
    } catch {
      // ignore
    }
  }
  listeners.forEach((listener) => {
    try {
      listener(next);
    } catch {
      // ignore listener errors
    }
  });
  return next;
}

export function hasAdMeasurementConsent(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null
): boolean {
  const prefs = readCookieConsent(storage);
  if (!prefs) return false;
  return prefs.version === COOKIE_CONSENT_VERSION && prefs.adMeasurement === true;
}

export function hasFunctionalPreferencesConsent(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : null
): boolean {
  const prefs = readCookieConsent(storage);
  if (!prefs) return false;
  return prefs.version === COOKIE_CONSENT_VERSION && prefs.preferences === true;
}

export function subscribeCookieConsent(listener: ConsentListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openCookiePreferencesModal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(COOKIE_PREFERENCES_MODAL_EVENT));
}
