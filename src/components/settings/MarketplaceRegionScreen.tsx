import { useState } from 'react';
import { Check } from 'lucide-react';
import { COUNTRY_OPTIONS } from '../../utils/countries';
import {
  readMarketplacePrefs,
  updateMarketplaceRegionPrefs,
} from '../../utils/marketplacePrefs';
import { SettingsSubScreen } from './SettingsSubScreen';

interface MarketplaceRegionScreenProps {
  uid: string;
  fallbackLocation?: string;
  onBack: () => void;
}

const RADIUS_OPTIONS = [10, 25, 65, 120, 250];

export function MarketplaceRegionScreen({
  uid,
  fallbackLocation = '',
  onBack,
}: MarketplaceRegionScreenProps) {
  const initial = readMarketplacePrefs(uid, fallbackLocation);
  const [country, setCountry] = useState(initial.country);
  const [location, setLocation] = useState(initial.location);
  const [radiusKm, setRadiusKm] = useState(initial.radiusKm);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(null), 2000);
  };

  const handleCountryChange = (nextCountry: string) => {
    setCountry(nextCountry);
    updateMarketplaceRegionPrefs(uid, { country: nextCountry }, fallbackLocation);
    flashSaved('Region updated');
  };

  const handleRadiusChange = (nextRadius: number) => {
    setRadiusKm(nextRadius);
    updateMarketplaceRegionPrefs(uid, { radiusKm: nextRadius }, fallbackLocation);
    flashSaved('Search distance updated');
  };

  const handleLocationBlur = () => {
    const clean = location.trim();
    if (clean !== initial.location) {
      updateMarketplaceRegionPrefs(uid, { location: clean }, fallbackLocation);
      flashSaved('Marketplace area updated');
    }
  };

  return (
    <SettingsSubScreen
      title="Marketplace region"
      onBack={onBack}
      testId="settings-marketplace-region-screen"
    >
      <div className="space-y-5">
        {savedNotice && (
          <div
            role="status"
            className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        )}

        <div>
          <label
            htmlFor="settings-market-country"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Country or region
          </label>
          <select
            id="settings-market-country"
            value={country}
            onChange={(e) => handleCountryChange(e.target.value)}
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
          >
            <option value="ALL">All regions</option>
            {COUNTRY_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.name} ({opt.region})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="settings-market-location"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Local area
          </label>
          <input
            id="settings-market-location"
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            onBlur={handleLocationBlur}
            maxLength={80}
            placeholder="e.g. Accra, Kumasi, Lagos"
            className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
            Nearby search radius
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {RADIUS_OPTIONS.map((km) => {
              const active = radiusKm === km;
              return (
                <button
                  key={km}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleRadiusChange(km)}
                  className={`min-h-[44px] rounded-xl border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  {km} km
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Currency
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            Listing prices and checkout totals are shown in each store&apos;s configured currency so totals always match the seller&apos;s checkout.
          </p>
        </div>
      </div>
    </SettingsSubScreen>
  );
}
