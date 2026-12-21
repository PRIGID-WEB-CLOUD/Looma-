import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  COOKIE_CONSENT_VERSION,
  hasAdMeasurementConsent,
  needsCookieConsentPrompt,
  readCookieConsent,
  saveCookieConsent,
} from './cookieConsentLogic';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    store,
    storage: {
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
    },
  };
}

test('cookieConsentLogic defaults to ad measurement opt-out and requires prompt when unset', () => {
  const { storage } = createMemoryStorage();
  const prefs = readCookieConsent(storage);
  assert.equal(prefs, null);
  assert.equal(hasAdMeasurementConsent(storage), false);
  assert.equal(needsCookieConsentPrompt(prefs), true);
});

test('saveCookieConsent persists granular preferences and controls hasAdMeasurementConsent', () => {
  const { store, storage } = createMemoryStorage();

  const essentialOnly = saveCookieConsent(
    { preferences: false, adMeasurement: false },
    storage,
    1766000000000
  );
  assert.equal(essentialOnly.necessary, true);
  assert.equal(essentialOnly.preferences, false);
  assert.equal(essentialOnly.adMeasurement, false);
  assert.equal(essentialOnly.version, COOKIE_CONSENT_VERSION);
  assert.equal(hasAdMeasurementConsent(storage), false);
  assert.equal(needsCookieConsentPrompt(readCookieConsent(storage)), false);
  assert.ok(store.has(COOKIE_CONSENT_STORAGE_KEY));

  const optedIn = saveCookieConsent(
    { preferences: true, adMeasurement: true },
    storage,
    1766000005000
  );
  assert.equal(optedIn.adMeasurement, true);
  assert.equal(hasAdMeasurementConsent(storage), true);
});

test('needsCookieConsentPrompt re-prompts when stored consent version is outdated', () => {
  const { store, storage } = createMemoryStorage();
  store.set(
    COOKIE_CONSENT_STORAGE_KEY,
    JSON.stringify({
      version: '2024-01-01',
      necessary: true,
      preferences: true,
      adMeasurement: true,
      decidedAtMs: 1700000000000,
    })
  );
  const stored = readCookieConsent(storage);
  assert.equal(needsCookieConsentPrompt(stored), true);
  assert.equal(hasAdMeasurementConsent(storage), false);
});
