import { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import {
  COOKIE_PREFERENCES_MODAL_EVENT,
  needsCookieConsentPrompt,
  readCookieConsent,
  saveCookieConsent,
  subscribeCookieConsent,
  type CookieConsentPreferences,
} from '../utils/cookieConsentLogic';
import type { LegalDocId } from '../utils/legalLogic';

interface CookieConsentBannerProps {
  onOpenLegal?: (docId: LegalDocId) => void;
}

export function CookieConsentBanner({ onOpenLegal }: CookieConsentBannerProps) {
  const [storedPrefs, setStoredPrefs] = useState<CookieConsentPreferences | null>(() =>
    readCookieConsent()
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [prefFunctional, setPrefFunctional] = useState<boolean>(
    () => readCookieConsent()?.preferences ?? true
  );
  const [prefAdMeasurement, setPrefAdMeasurement] = useState<boolean>(
    () => readCookieConsent()?.adMeasurement ?? false
  );

  useEffect(() => {
    const unsub = subscribeCookieConsent((next) => {
      setStoredPrefs(next);
      if (next) {
        setPrefFunctional(next.preferences);
        setPrefAdMeasurement(next.adMeasurement);
      }
    });

    const handleOpenModal = () => {
      const latest = readCookieConsent();
      setPrefFunctional(latest ? latest.preferences : true);
      setPrefAdMeasurement(latest ? latest.adMeasurement : false);
      setModalOpen(true);
    };

    window.addEventListener(COOKIE_PREFERENCES_MODAL_EVENT, handleOpenModal);
    return () => {
      unsub();
      window.removeEventListener(COOKIE_PREFERENCES_MODAL_EVENT, handleOpenModal);
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const showBanner = needsCookieConsentPrompt(storedPrefs) && !modalOpen;

  const handleAcceptAll = () => {
    const next = saveCookieConsent({ preferences: true, adMeasurement: true });
    setStoredPrefs(next);
    setModalOpen(false);
  };

  const handleEssentialOnly = () => {
    const next = saveCookieConsent({ preferences: false, adMeasurement: false });
    setStoredPrefs(next);
    setModalOpen(false);
  };

  const handleSaveCustom = () => {
    const next = saveCookieConsent({
      preferences: prefFunctional,
      adMeasurement: prefAdMeasurement,
    });
    setStoredPrefs(next);
    setModalOpen(false);
  };

  const openCookiePolicy = () => {
    setModalOpen(false);
    if (onOpenLegal) {
      onOpenLegal('cookies');
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/cookies');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <>
      {showBanner && (
        <aside
          role="region"
          aria-label="Cookie and storage consent"
          data-testid="cookie-consent-banner"
          className="fixed bottom-[calc(0.75rem+var(--looma-safe-bottom,0px))] left-3 right-3 sm:left-auto sm:right-5 sm:max-w-lg z-40 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl p-3 sm:p-4 text-slate-900 dark:text-slate-100"
        >
          <div className="flex items-start gap-2.5 sm:gap-3">
            <Cookie
              className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-2 sm:space-y-2.5">
              <p className="text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Looma uses strictly necessary storage for login and security, plus optional storage for UI preferences and sponsored ad frequency measurement.{' '}
                <button
                  type="button"
                  onClick={openCookiePolicy}
                  className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Cookie Policy
                </button>
              </p>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  data-testid="cookie-accept-all"
                  onClick={handleAcceptAll}
                  className="min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  data-testid="cookie-essential-only"
                  onClick={handleEssentialOnly}
                  className="min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  Essential Only
                </button>
                <button
                  type="button"
                  data-testid="cookie-customize-btn"
                  onClick={() => setModalOpen(true)}
                  className="min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 rounded-xl text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Customize</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-preferences-title"
          data-testid="cookie-preferences-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
          className="fixed inset-0 z-[70] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
            <header className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h2
                  id="cookie-preferences-title"
                  className="font-display text-base font-bold"
                >
                  Cookie &amp; Ad Preferences
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close cookie preferences"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </header>

            <div className="p-5 space-y-4 text-xs sm:text-sm">
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Choose how Looma uses browser storage and sponsored ad measurement. You can change these choices anytime in Settings or the Legal Center.
              </p>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {/* Strictly Necessary */}
                <div className="p-3.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white text-xs sm:text-sm">
                      Strictly Necessary
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Required for Firebase sign-in sessions, CSRF/security checks, and storing your consent choice.
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap pt-0.5">
                    Always on
                  </span>
                </div>

                {/* Functional Preferences */}
                <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white text-xs sm:text-sm">
                      Functional Preferences
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Remembers dark/light theme and interface layout preferences on this device.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefFunctional}
                    onChange={(e) => setPrefFunctional(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 accent-blue-600 shrink-0 cursor-pointer"
                  />
                </label>

                {/* Sponsored Ad Measurement */}
                <label className="p-3.5 flex items-start justify-between gap-3 cursor-pointer">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white text-xs sm:text-sm">
                      Sponsored Ad Measurement
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Allows a temporary session ID and impression/click reporting to avoid showing duplicate ads. When off, only non-tracked contextual ads are requested without session IDs or IP forwarding.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="cookie-toggle-ads"
                    checked={prefAdMeasurement}
                    onChange={(e) => setPrefAdMeasurement(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 accent-blue-600 shrink-0 cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={openCookiePolicy}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Read full Cookie Policy
                </button>
              </div>
            </div>

            <footer className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleEssentialOnly}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                Essential Only
              </button>
              <button
                type="button"
                data-testid="cookie-save-preferences"
                onClick={handleSaveCustom}
                className="min-h-[38px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Save Preferences
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
