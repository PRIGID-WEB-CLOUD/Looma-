import type { ThemeMode, ThemePreference } from '../types/social';
import { COUNTRY_OPTIONS, resolveCountryOption } from './countries';
import { isMeaningfulLocation } from './screensRefactorLogic';

export type NotificationPermissionState =
  | 'default'
  | 'granted'
  | 'denied'
  | 'blocked'
  | 'unsupported';

export type HandleAvailabilityStatus =
  | 'idle'
  | 'unchanged'
  | 'invalid'
  | 'checking'
  | 'available'
  | 'taken';

const COMMON_COUNTRY_ALIASES = new Set<string>([
  'usa',
  'u.s.a.',
  'u.s.',
  'united states of america',
  'america',
  'uk',
  'u.k.',
  'great britain',
  'britain',
  'england',
  'uae',
  'u.a.e.',
  'ivory coast',
  "cote d'ivoire",
  'south korea',
  'republic of korea',
  'dprk',
  'north korea',
  'russia',
  'russian federation',
  'china',
  "people's republic of china",
  'taiwan',
  'vietnam',
  'viet nam',
  'philippines',
  'indonesia',
  'malaysia',
  'thailand',
  'pakistan',
  'bangladesh',
  'sri lanka',
  'nepal',
  'ethiopia',
  'tanzania',
  'uganda',
  'cameroon',
  'zimbabwe',
  'zambia',
  'botswana',
  'namibia',
  'angola',
  'mozambique',
  'algeria',
  'tunisia',
  'libya',
  'sudan',
  'argentina',
  'colombia',
  'chile',
  'peru',
  'venezuela',
  'ecuador',
  'uruguay',
  'paraguay',
  'bolivia',
  'ireland',
  'portugal',
  'belgium',
  'austria',
  'norway',
  'denmark',
  'finland',
  'poland',
  'czechia',
  'czech republic',
  'greece',
  'turkey',
  'türkiye',
  'romania',
  'hungary',
  'ukraine',
  'israel',
  'qatar',
  'kuwait',
  'oman',
  'bahrain',
  'jordan',
  'lebanon',
  'trinidad and tobago',
  'barbados',
  'bahamas',
]);

let cachedRegionNamesLower: Set<string> | null = null;

function getRegionNamesLower(): Set<string> {
  if (cachedRegionNamesLower) return cachedRegionNamesLower;
  const set = new Set<string>(COMMON_COUNTRY_ALIASES);
  for (const country of COUNTRY_OPTIONS) {
    set.add(country.name.toLowerCase());
    set.add(country.code.toLowerCase());
  }
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const displayNames = new Intl.DisplayNames(['en'], { type: 'region' });
      for (let first = 65; first <= 90; first++) {
        for (let second = 65; second <= 90; second++) {
          const code = String.fromCharCode(first, second);
          const resolved = displayNames.of(code);
          if (resolved && resolved.toUpperCase() !== code) {
            set.add(resolved.trim().toLowerCase());
          }
        }
      }
    }
  } catch {
    // Intl.DisplayNames may not be available in all runtimes
  }
  cachedRegionNamesLower = set;
  return set;
}

/**
 * Returns true if the input string represents only a country name or country code
 * (e.g. "Ghana", "United States", "US", "Nigeria") rather than a city or neighborhood
 * (e.g. "Accra", "East Legon, Accra", "Brooklyn, NY").
 */
export function isBareCountryLocation(raw?: string | null): boolean {
  const clean = (raw || '').trim();
  if (!clean) return false;
  // Multi-part entries like "Accra, Ghana" or "Lagos, Nigeria" include a city/neighborhood
  if (clean.includes(',')) return false;
  if (resolveCountryOption(clean)) return true;
  return getRegionNamesLower().has(clean.toLowerCase());
}

/**
 * Maps a raw profile location string into a clean City or Neighborhood value.
 * Strips placeholder values (like "Earth") and bare country names (like "Ghana" or "United States")
 * so the "City or Neighborhood" field never holds a country name.
 */
export function sanitizeCityNeighborhoodLocation(raw?: string | null): string {
  const clean = (raw || '').trim().slice(0, 80);
  if (!clean) return '';
  if (!isMeaningfulLocation(clean)) return '';
  if (isBareCountryLocation(clean)) return '';
  return clean;
}

export function normalizeThemePreference(value: unknown): ThemePreference {
  if (value === 'dark' || value === 'light' || value === 'system') {
    return value;
  }
  return 'system';
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ThemeMode {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  return systemPrefersDark ? 'dark' : 'light';
}

export function normalizeHandleDraft(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function validateHandleDraft(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeHandleDraft(raw);
  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: 'Enter a handle.',
    };
  }
  if (normalized.length < 2 || normalized.length > 32) {
    return {
      valid: false,
      normalized,
      error: 'Handle must be 2–32 characters.',
    };
  }
  if (!/^[a-z0-9_.]+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Use only letters, numbers, dots, or underscores.',
    };
  }
  return { valid: true, normalized };
}

export interface EditableProfileFields {
  displayName: string;
  handle: string;
  location: string;
  bio: string;
  interests: string[];
}

export function hasUnsavedProfileChanges(
  draft: EditableProfileFields,
  saved: EditableProfileFields
): boolean {
  if (draft.displayName.trim() !== saved.displayName.trim()) return true;
  if (normalizeHandleDraft(draft.handle) !== normalizeHandleDraft(saved.handle)) {
    return true;
  }
  if (
    sanitizeCityNeighborhoodLocation(draft.location) !==
    sanitizeCityNeighborhoodLocation(saved.location)
  ) {
    return true;
  }
  if (draft.bio.trim() !== saved.bio.trim()) return true;

  const draftInterests = [...draft.interests].map((s) => s.trim()).filter(Boolean).sort();
  const savedInterests = [...saved.interests].map((s) => s.trim()).filter(Boolean).sort();
  if (draftInterests.length !== savedInterests.length) return true;
  for (let i = 0; i < draftInterests.length; i++) {
    if (draftInterests[i] !== savedInterests[i]) return true;
  }
  return false;
}

export interface NotificationSectionState {
  masterChecked: boolean;
  subTogglesDisabled: boolean;
  showTurnOnBanner: boolean;
  bannerAction: 'open_settings' | 'turn_on' | null;
  bannerTitle: string;
  bannerDescription: string;
  bannerButtonLabel: string;
}

export function resolveNotificationSectionState(params: {
  pushEnabled: boolean;
  permissionState: NotificationPermissionState;
}): NotificationSectionState {
  const { pushEnabled, permissionState } = params;
  const isBlocked = permissionState === 'blocked';
  const isDenied = permissionState === 'denied';
  const isOsBlockedOrDenied = isBlocked || isDenied;

  if (isBlocked) {
    return {
      masterChecked: false,
      subTogglesDisabled: true,
      showTurnOnBanner: true,
      bannerAction: 'open_settings',
      bannerTitle: 'Turn on notifications',
      bannerDescription:
        'Notifications are blocked in your device settings. Open Settings to allow alerts.',
      bannerButtonLabel: 'Open Settings',
    };
  }

  if (isDenied) {
    return {
      masterChecked: false,
      subTogglesDisabled: true,
      showTurnOnBanner: true,
      bannerAction: 'turn_on',
      bannerTitle: 'Turn on notifications',
      bannerDescription:
        'Allow notifications so you do not miss likes, comments, or direct messages.',
      bannerButtonLabel: 'Turn on',
    };
  }

  if (!pushEnabled) {
    return {
      masterChecked: false,
      subTogglesDisabled: true,
      showTurnOnBanner: true,
      bannerAction: 'turn_on',
      bannerTitle: 'Turn on notifications',
      bannerDescription:
        'Notifications are turned off. Enable them to manage likes, comments, and messages.',
      bannerButtonLabel: 'Turn on',
    };
  }

  // Master switch is ON and permission is granted, default, or unsupported (in-app alerts)
  const needsPermissionPrompt = permissionState === 'default';
  return {
    masterChecked: true,
    subTogglesDisabled: isOsBlockedOrDenied,
    showTurnOnBanner: needsPermissionPrompt,
    bannerAction: needsPermissionPrompt ? 'turn_on' : null,
    bannerTitle: 'Turn on notifications',
    bannerDescription:
      'Allow device notifications to get alerts even when the app is closed.',
    bannerButtonLabel: 'Allow',
  };
}

export type DeleteConfirmationMethod = 'keyword' | 'password';

export function canSubmitAccountDeletion(params: {
  method: DeleteConfirmationMethod;
  confirmText: string;
  password: string;
  hasPasswordProvider: boolean;
}): boolean {
  if (params.method === 'password' && params.hasPasswordProvider) {
    return params.password.trim().length >= 6;
  }
  return params.confirmText.trim() === 'DELETE';
}
