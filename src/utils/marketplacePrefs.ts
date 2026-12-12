export interface MarketplaceRegionPrefs {
  country: string;
  location: string;
  radiusKm: number;
  recentSearches: string[];
  savedSearches: string[];
  savedListingIds: string[];
}

export const MARKETPLACE_PREFS_EVENT = 'looma:marketplace-prefs-updated';

export function getMarketplacePrefsStorageKey(uid?: string | null): string {
  const uidKey = (uid || '').trim() || 'guest';
  return `looma_marketplace_prefs_v2_${uidKey}`;
}

export function readMarketplacePrefs(
  uid?: string | null,
  fallbackLocation = ''
): MarketplaceRegionPrefs {
  const defaults: MarketplaceRegionPrefs = {
    country: 'ALL',
    location: fallbackLocation,
    radiusKm: 65,
    recentSearches: [],
    savedSearches: [],
    savedListingIds: [],
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(getMarketplacePrefsStorageKey(uid));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<MarketplaceRegionPrefs>;
    return {
      country:
        typeof parsed.country === 'string' && parsed.country.trim()
          ? parsed.country.trim()
          : defaults.country,
      location:
        typeof parsed.location === 'string'
          ? parsed.location
          : defaults.location,
      radiusKm:
        typeof parsed.radiusKm === 'number' &&
        Number.isFinite(parsed.radiusKm) &&
        parsed.radiusKm > 0
          ? parsed.radiusKm
          : defaults.radiusKm,
      recentSearches: Array.isArray(parsed.recentSearches)
        ? parsed.recentSearches.filter((s): s is string => typeof s === 'string')
        : [],
      savedSearches: Array.isArray(parsed.savedSearches)
        ? parsed.savedSearches.filter((s): s is string => typeof s === 'string')
        : [],
      savedListingIds: Array.isArray(parsed.savedListingIds)
        ? parsed.savedListingIds.filter((s): s is string => typeof s === 'string')
        : [],
    };
  } catch {
    return defaults;
  }
}

export function updateMarketplaceRegionPrefs(
  uid: string | null | undefined,
  updates: Partial<Pick<MarketplaceRegionPrefs, 'country' | 'location' | 'radiusKm'>>,
  fallbackLocation = ''
): MarketplaceRegionPrefs {
  const current = readMarketplacePrefs(uid, fallbackLocation);
  const next: MarketplaceRegionPrefs = {
    ...current,
    ...(updates.country !== undefined ? { country: updates.country } : {}),
    ...(updates.location !== undefined ? { location: updates.location } : {}),
    ...(updates.radiusKm !== undefined ? { radiusKm: updates.radiusKm } : {}),
  };
  if (typeof window !== 'undefined') {
    const key = getMarketplacePrefsStorageKey(uid);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(
        new CustomEvent(MARKETPLACE_PREFS_EVENT, {
          detail: { key, prefs: next },
        })
      );
    } catch {
      // Ignore storage write quota errors
    }
  }
  return next;
}
