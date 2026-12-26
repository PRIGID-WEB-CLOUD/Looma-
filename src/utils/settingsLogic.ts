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

export const APP_VERSION = '1.0';

export type SettingsSubRoute =
  | 'menu'
  | 'profile'
  | 'security'
  | 'blocked-muted'
  | 'appearance'
  | 'notifications'
  | 'media'
  | 'marketplace-region'
  | 'privacy'
  | 'data-rights'
  | 'support'
  | 'report-bug'
  | 'verification'
  | 'clear-cache'
  | 'saved-audio';

const SETTINGS_ROUTE_MAP: Record<Exclude<SettingsSubRoute, 'menu'>, string> = {
  profile: '/settings/profile',
  security: '/settings/security',
  'blocked-muted': '/settings/blocked-muted',
  appearance: '/settings/appearance',
  notifications: '/settings/notifications',
  media: '/settings/media',
  'marketplace-region': '/settings/marketplace-region',
  privacy: '/settings/privacy',
  'data-rights': '/settings/data-rights',
  support: '/settings/support',
  'report-bug': '/settings/report-bug',
  verification: '/settings/verification',
  'clear-cache': '/settings/clear-cache',
  'saved-audio': '/settings/saved-audio',
};

const PATH_TO_SETTINGS_ROUTE: Record<string, SettingsSubRoute> = {
  '/settings': 'menu',
  '/settings/profile': 'profile',
  '/settings/edit-profile': 'profile',
  '/settings/security': 'security',
  '/settings/blocked-muted': 'blocked-muted',
  '/settings/blocked': 'blocked-muted',
  '/settings/appearance': 'appearance',
  '/settings/notifications': 'notifications',
  '/settings/media': 'media',
  '/settings/marketplace-region': 'marketplace-region',
  '/settings/privacy': 'privacy',
  '/settings/data-rights': 'data-rights',
  '/settings/privacy-rights': 'data-rights',
  '/settings/support': 'support',
  '/settings/report-bug': 'report-bug',
  '/settings/verification': 'verification',
  '/settings/clear-cache': 'clear-cache',
  '/settings/saved-audio': 'saved-audio',
};

export function parseSettingsRoute(pathname: string): SettingsSubRoute | null {
  const clean = (pathname || '/').split('?')[0].trim().toLowerCase().replace(/\/+$/, '') || '/';
  return PATH_TO_SETTINGS_ROUTE[clean] ?? null;
}

export function getSettingsRoutePath(route: SettingsSubRoute): string {
  if (route === 'menu') return '/settings';
  return SETTINGS_ROUTE_MAP[route] || '/settings';
}

export type LinkedSignInMethod = 'google' | 'apple' | 'email';

export function formatLinkedSignInMethod(method: LinkedSignInMethod): string {
  if (method === 'google') return 'Google';
  if (method === 'apple') return 'Apple';
  return 'Email';
}

export function normalizeVideoAutoplay(
  value: unknown
): 'wifi' | 'always' | 'never' {
  if (value === 'always' || value === 'never' || value === 'wifi') {
    return value;
  }
  return 'wifi';
}

export function shouldAutoplayVideo(params: {
  dataSaver: boolean;
  videoAutoplay: 'wifi' | 'always' | 'never';
  connectionType?: string | null;
  effectiveType?: string | null;
  systemSaveData?: boolean;
}): boolean {
  if (params.dataSaver || params.systemSaveData) return false;
  if (params.videoAutoplay === 'never') return false;
  if (params.videoAutoplay === 'always') return true;
  // 'wifi': allow on wifi/ethernet/unknown desktop; skip on cellular/slow mobile
  const connType = (params.connectionType || '').toLowerCase();
  if (connType === 'cellular' || connType === 'bluetooth' || connType === 'none') {
    return false;
  }
  const eff = (params.effectiveType || '').toLowerCase();
  if (eff === 'slow-2g' || eff === '2g' || eff === '3g') {
    return false;
  }
  return true;
}

export function validatePasswordChangeInput(params: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): { valid: boolean; error?: string } {
  if (!params.currentPassword.trim()) {
    return { valid: false, error: 'Enter your current password.' };
  }
  if (params.newPassword.length < 8) {
    return {
      valid: false,
      error: 'New password must be at least 8 characters.',
    };
  }
  if (params.newPassword === params.currentPassword) {
    return {
      valid: false,
      error: 'Choose a new password different from your current password.',
    };
  }
  if (params.newPassword !== params.confirmPassword) {
    return { valid: false, error: 'New passwords do not match.' };
  }
  return { valid: true };
}

export function formatClearedCacheSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.max(1, Math.round(bytes))} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

export function canShowVerificationStatusRow(params: {
  isVerified?: boolean;
  requestStatus?: string | null;
}): boolean {
  if (params.isVerified) return false;
  // Show when user can apply, has an active request, or can appeal/resubmit
  if (!params.requestStatus) return true;
  return params.requestStatus !== 'approved';
}

