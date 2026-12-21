import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Cookie,
  Mail,
  Moon,
  MoreVertical,
  Search,
  Sun,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../types/social';
import { openCookiePreferencesModal } from '../utils/cookieConsentLogic';
import {
  ALL_LEGAL_DOC_IDS,
  buildLiveLegalDocument,
  LEGAL_CATEGORIES,
  LEGAL_CONTACT_EMAIL,
  LEGAL_DOCUMENTS,
  searchLegalDocuments,
  type CommunityGuidelineCategoryRule,
  type LegalConfigInput,
  type LegalDocId,
} from '../utils/legalLogic';

interface LegalDocumentViewProps {
  activeDocId: LegalDocId;
  theme: ThemeMode;
  guidelinesConfig?: LegalConfigInput | null;
  termsConfig?: LegalConfigInput | null;
  privacyConfig?: LegalConfigInput | null;
  fromAuthSignup?: boolean;
  consentAlreadyAccepted?: boolean;
  onSelectDoc: (docId: LegalDocId) => void;
  onSetTheme: (theme: ThemeMode) => void;
  onBack: () => void;
  onAcceptAndReturn?: () => void;
}

function SeverityLabel({
  severity,
}: {
  severity: CommunityGuidelineCategoryRule['severity'];
}) {
  const colorClass =
    severity === 'critical'
      ? 'text-red-700 dark:text-red-400'
      : severity === 'high'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-slate-600 dark:text-slate-400';
  const text =
    severity === 'critical'
      ? 'Zero Tolerance'
      : severity === 'high'
        ? 'High Severity'
        : 'Standard Enforcement';
  return <span className={`text-sm font-semibold ${colorClass}`}>{text}</span>;
}

export function LegalDocumentView({
  activeDocId,
  theme,
  guidelinesConfig,
  termsConfig,
  privacyConfig,
  fromAuthSignup = false,
  consentAlreadyAccepted = false,
  onSelectDoc,
  onSetTheme,
  onBack,
  onAcceptAndReturn,
}: LegalDocumentViewProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [allPoliciesOpen, setAllPoliciesOpen] = useState(false);
  const [jumpToSectionOpen, setJumpToSectionOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [guidelineFilter, setGuidelineFilter] = useState<
    'all' | 'critical' | 'high' | 'medium'
  >('all');
  const [expandedGuidelineId, setExpandedGuidelineId] = useState<string | null>(
    'harassment-bullying'
  );
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  const activeConfig =
    activeDocId === 'terms'
      ? termsConfig
      : activeDocId === 'privacy'
        ? privacyConfig
        : activeDocId === 'guidelines'
          ? guidelinesConfig
          : null;

  const doc = buildLiveLegalDocument(activeDocId, activeConfig);

  useEffect(() => {
    setJumpToSectionOpen(false);
    setMenuOpen(false);
  }, [activeDocId]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        menuContainerRef.current &&
        event.target instanceof Node &&
        !menuContainerRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!allPoliciesOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAllPoliciesOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [allPoliciesOpen]);

  const searchResults = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return null;
    return searchLegalDocuments(trimmed);
  }, [searchQuery]);

  const filteredGuidelines = useMemo(() => {
    const list = doc.guidelineCategories || [];
    if (guidelineFilter === 'all') return list;
    return list.filter((item) => item.severity === guidelineFilter);
  }, [doc.guidelineCategories, guidelineFilter]);

  const activeCategoryMeta = useMemo(
    () => LEGAL_CATEGORIES.find((c) => c.id === doc.category),
    [doc.category]
  );

  const handleSelectDocument = (docId: LegalDocId) => {
    onSelectDoc(docId);
    setAllPoliciesOpen(false);
    setSearchQuery('');
    setJumpToSectionOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleJumpToSection = (elementId: string) => {
    setJumpToSectionOpen(false);
    if (typeof document !== 'undefined') {
      const target = document.getElementById(elementId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const currentDocIndex = ALL_LEGAL_DOC_IDS.indexOf(activeDocId);
  const prevDocId =
    currentDocIndex > 0 ? ALL_LEGAL_DOC_IDS[currentDocIndex - 1] : null;
  const nextDocId =
    currentDocIndex >= 0 && currentDocIndex < ALL_LEGAL_DOC_IDS.length - 1
      ? ALL_LEGAL_DOC_IDS[currentDocIndex + 1]
      : null;

  return (
    <div
      data-testid="legal-document-page"
      className="min-h-[100dvh] bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors"
    >
      {/* Single Slim Sticky Header */}
      <header
        data-testid="legal-slim-header"
        className="sticky top-0 z-30 pt-[var(--looma-safe-top,0px)] border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md print:hidden"
      >
        <div className="max-w-3xl mx-auto h-14 px-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            data-testid="legal-back-button"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <span
            data-testid="legal-header-title"
            className="flex-1 min-w-0 font-display text-base font-semibold text-slate-900 dark:text-white truncate"
          >
            {doc.title}
          </span>

          <div ref={menuContainerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="More options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              data-testid="legal-overflow-menu-button"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-5 h-5" aria-hidden="true" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                data-testid="legal-overflow-menu"
                className="absolute right-0 mt-1.5 w-56 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg py-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="legal-menu-cookies"
                  onClick={() => {
                    setMenuOpen(false);
                    openCookiePreferencesModal();
                  }}
                  className="w-full min-h-[44px] px-4 text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-3 cursor-pointer"
                >
                  <Cookie className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span>Cookie Preferences</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="legal-menu-theme"
                  onClick={() => {
                    setMenuOpen(false);
                    onSetTheme(theme === 'dark' ? 'light' : 'dark');
                  }}
                  className="w-full min-h-[44px] px-4 text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-3 cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <Moon className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Full-Width Reading Surface (16px horizontal padding, no card border) */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-6 pb-[calc(2.5rem+var(--looma-safe-bottom,0px))]">
        <article className="space-y-6 min-w-0">
          {/* Document Title & Metadata */}
          <header className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{activeCategoryMeta?.label || 'Looma Legal'}</span>
              <span aria-hidden="true"> · </span>
              <span>Version {doc.version}</span>
              <span aria-hidden="true"> · </span>
              <span>Effective {doc.effectiveDate}</span>
            </p>

            <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 dark:text-white leading-tight text-balance">
              {doc.title}
            </h1>

            {/* All policies row directly under the title */}
            <div className="pt-1 print:hidden">
              <button
                type="button"
                data-testid="legal-all-policies-row"
                onClick={() => setAllPoliciesOpen(true)}
                className="w-full min-h-[48px] py-3 border-y border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-left text-[16px] leading-[1.6] font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
              >
                <span>All policies</span>
                <ChevronRight
                  className="w-5 h-5 text-slate-400 shrink-0"
                  aria-hidden="true"
                />
              </button>

              {/* Collapsed Jump to section row at top */}
              <div className="border-b border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  data-testid="legal-jump-to-section-row"
                  aria-expanded={jumpToSectionOpen}
                  aria-controls="legal-jump-to-section-list"
                  onClick={() => setJumpToSectionOpen((prev) => !prev)}
                  className="w-full min-h-[48px] py-3 flex items-center justify-between gap-3 text-left text-[16px] leading-[1.6] font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  <span>Jump to section</span>
                  <ChevronDown
                    className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                      jumpToSectionOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {jumpToSectionOpen && (
                  <nav
                    id="legal-jump-to-section-list"
                    aria-label="Document sections"
                    className="pb-3 space-y-1"
                  >
                    {doc.sections.map((section) => (
                      <a
                        key={section.id}
                        href={`#legal-${section.id}`}
                        onClick={(event) => {
                          event.preventDefault();
                          handleJumpToSection(`legal-${section.id}`);
                        }}
                        className="min-h-[44px] py-2 flex items-baseline gap-2.5 text-[16px] leading-[1.6] text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                      >
                        <span className="font-semibold tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                          {section.number}.
                        </span>
                        <span>{section.title}</span>
                      </a>
                    ))}
                    {doc.guidelineCategories && doc.guidelineCategories.length > 0 && (
                      <a
                        href="#legal-community-categories"
                        onClick={(event) => {
                          event.preventDefault();
                          handleJumpToSection('legal-community-categories');
                        }}
                        className="min-h-[44px] py-2 flex items-center text-[16px] leading-[1.6] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Category-by-Category Rules ({doc.guidelineCategories.length})
                      </a>
                    )}
                  </nav>
                )}
              </div>
            </div>

            <p className="pt-2 text-[16px] leading-[1.6] text-slate-600 dark:text-slate-300">
              {doc.summary}
            </p>

            {doc.jurisdictionNote && (
              <p className="text-[16px] leading-[1.6] text-slate-600 dark:text-slate-400">
                <strong className="font-semibold text-slate-900 dark:text-slate-200">
                  Jurisdictional Scope:{' '}
                </strong>
                {doc.jurisdictionNote}
              </p>
            )}
          </header>

          {/* Standard Policy Sections */}
          <div className="space-y-8 pt-2">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={`legal-${section.id}`}
                className="scroll-mt-20 space-y-3"
              >
                <h2 className="font-display text-[20px] leading-[1.35] font-bold text-slate-900 dark:text-white">
                  <span className="text-blue-600 dark:text-blue-400 tabular-nums mr-2">
                    {section.number}.
                  </span>
                  {section.title}
                </h2>

                {section.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="text-[16px] leading-[1.6] text-slate-700 dark:text-slate-300"
                  >
                    {paragraph}
                  </p>
                ))}

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="space-y-2.5 pt-1">
                    {section.bullets.map((bullet, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-3 text-[16px] leading-[1.6] text-slate-700 dark:text-slate-300"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-[10px] w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0"
                        />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>

          {/* 16 Structured Community Standards Categories (when viewing Community Standards) */}
          {doc.guidelineCategories && doc.guidelineCategories.length > 0 && (
            <section
              id="legal-community-categories"
              data-testid="community-standards-categories"
              className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-5 scroll-mt-20"
            >
              <div className="space-y-3">
                <h2 className="font-display text-[20px] leading-[1.35] font-bold text-slate-900 dark:text-white">
                  Category-by-Category Rules ({doc.guidelineCategories.length} Categories)
                </h2>
                <p className="text-[16px] leading-[1.6] text-slate-600 dark:text-slate-300">
                  Every category details what is prohibited, what is permitted, examples of violations, enforcement actions, and applicable exceptions.
                </p>

                <div
                  role="tablist"
                  aria-label="Filter community standards by severity"
                  className="inline-flex flex-wrap items-center gap-1 border border-slate-200 dark:border-slate-800 rounded-xl p-1 bg-slate-50 dark:bg-slate-900"
                >
                  {(
                    [
                      { id: 'all', label: 'All (16)' },
                      { id: 'critical', label: 'Zero Tolerance' },
                      { id: 'high', label: 'High' },
                      { id: 'medium', label: 'Standard' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={guidelineFilter === tab.id}
                      onClick={() => setGuidelineFilter(tab.id)}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        guidelineFilter === tab.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                {filteredGuidelines.map((cat) => {
                  const isOpen = expandedGuidelineId === cat.id;
                  return (
                    <div key={cat.id} id={`guideline-cat-${cat.id}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setExpandedGuidelineId((prev) =>
                            prev === cat.id ? null : cat.id
                          )
                        }
                        className="w-full min-h-[52px] py-4 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold tabular-nums text-blue-600 dark:text-blue-400">
                              {cat.number}
                            </span>
                            <span className="text-[16px] leading-[1.4] font-bold text-slate-900 dark:text-white">
                              {cat.title}
                            </span>
                            <span
                              aria-hidden="true"
                              className="text-slate-300 dark:text-slate-700"
                            >
                              ·
                            </span>
                            <SeverityLabel severity={cat.severity} />
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div className="pb-5 pt-1 space-y-5 text-[16px] leading-[1.6]">
                          <div>
                            <h3 className="font-semibold text-red-700 dark:text-red-400 mb-2">
                              What Is Prohibited
                            </h3>
                            <ul className="space-y-2 text-slate-700 dark:text-slate-300">
                              {cat.prohibited.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-3">
                                  <span
                                    className="mt-[10px] w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
                              What Is Permitted
                            </h3>
                            <ul className="space-y-2 text-slate-700 dark:text-slate-300">
                              {cat.permitted.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-3">
                                  <span
                                    className="mt-[10px] w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="font-semibold text-slate-900 dark:text-slate-200 mb-2">
                              Examples of Violations
                            </h3>
                            <ul className="space-y-2 text-slate-600 dark:text-slate-400">
                              {cat.examples.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-3">
                                  <span
                                    className="mt-[10px] w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="font-semibold text-slate-900 dark:text-slate-200 mb-2">
                              Enforcement Actions
                            </h3>
                            <ul className="space-y-2 text-slate-700 dark:text-slate-300">
                              {cat.enforcementActions.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-3">
                                  <span
                                    className="mt-[10px] w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                            <p className="text-slate-600 dark:text-slate-400">
                              <strong className="font-semibold text-slate-900 dark:text-slate-200">
                                Exceptions &amp; Context:{' '}
                              </strong>
                              {cat.exceptions}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Footer: Stacked Prev/Next buttons, normal-size Cookie link, single Legal & Safety Contact at bottom */}
          <footer
            data-testid="legal-document-footer"
            className="pt-8 mt-4 border-t border-slate-200 dark:border-slate-800 space-y-6 print:hidden"
          >
            {fromAuthSignup && onAcceptAndReturn && (
              <button
                type="button"
                onClick={onAcceptAndReturn}
                className="w-full min-h-[48px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Check className="w-5 h-5" aria-hidden="true" />
                <span>
                  {consentAlreadyAccepted
                    ? 'Accepted · Return to Sign Up'
                    : 'Accept & Return to Sign Up'}
                </span>
              </button>
            )}

            <div className="flex flex-col gap-3">
              {prevDocId && (
                <button
                  type="button"
                  data-testid="legal-prev-policy"
                  onClick={() => handleSelectDocument(prevDocId)}
                  className="w-full min-h-[56px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-left transition-colors cursor-pointer"
                >
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                    Previous policy
                  </span>
                  <span className="block text-[16px] leading-[1.4] font-semibold text-slate-900 dark:text-white mt-0.5">
                    {LEGAL_DOCUMENTS[prevDocId].title}
                  </span>
                </button>
              )}

              {nextDocId && (
                <button
                  type="button"
                  data-testid="legal-next-policy"
                  onClick={() => handleSelectDocument(nextDocId)}
                  className="w-full min-h-[56px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-left transition-colors cursor-pointer"
                >
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                    Next policy
                  </span>
                  <span className="block text-[16px] leading-[1.4] font-semibold text-slate-900 dark:text-white mt-0.5">
                    {LEGAL_DOCUMENTS[nextDocId].title}
                  </span>
                </button>
              )}
            </div>

            <div>
              <button
                type="button"
                data-testid="legal-manage-cookies-link"
                onClick={() => openCookiePreferencesModal()}
                className="min-h-[44px] inline-flex items-center text-[16px] leading-[1.6] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Manage Cookie &amp; Ad Preferences
              </button>
            </div>

            <div
              data-testid="legal-safety-contact"
              className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-2"
            >
              <h2 className="font-display text-[16px] font-semibold text-slate-900 dark:text-white">
                Legal &amp; Safety Contact
              </h2>
              <p className="text-[16px] leading-[1.6] text-slate-600 dark:text-slate-400">
                For privacy requests, copyright notices, safety escalations, or legal inquiries:
              </p>
              <a
                href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                className="min-h-[44px] inline-flex items-center gap-2 text-[16px] leading-[1.6] text-blue-600 dark:text-blue-400 hover:underline break-all font-medium"
              >
                <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{LEGAL_CONTACT_EMAIL}</span>
              </a>
            </div>
          </footer>
        </article>
      </main>

      {/* Full-Screen All Policies Modal */}
      {allPoliciesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="All policies"
          data-testid="legal-all-policies-dialog"
          className="fixed inset-0 z-[60] bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col print:hidden"
        >
          <div className="pt-[var(--looma-safe-top,0px)] border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shrink-0">
            <div className="max-w-3xl mx-auto h-14 px-2 flex items-center justify-between gap-2">
              <span className="pl-2 font-display text-lg font-bold text-slate-900 dark:text-white">
                All policies
              </span>
              <button
                type="button"
                onClick={() => setAllPoliciesOpen(false)}
                aria-label="Close all policies"
                data-testid="legal-all-policies-close"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="max-w-3xl mx-auto px-4 pt-4 pb-[calc(2rem+var(--looma-safe-bottom,0px))] space-y-6">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${ALL_LEGAL_DOC_IDS.length} policies...`}
                  aria-label="Search Looma legal documents"
                  data-testid="legal-search-input"
                  className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[16px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {searchResults ? (
                <div className="space-y-2" data-testid="legal-search-results">
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                    {searchResults.length} matching{' '}
                    {searchResults.length === 1 ? 'policy' : 'policies'}
                  </p>
                  {searchResults.length === 0 ? (
                    <p className="text-[16px] leading-[1.6] text-slate-500 dark:text-slate-400 py-4">
                      No policies matched &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {searchResults.map((hit) => {
                        const isActive = hit.docId === activeDocId;
                        return (
                          <button
                            key={hit.docId}
                            type="button"
                            aria-current={isActive ? 'page' : undefined}
                            onClick={() => handleSelectDocument(hit.docId)}
                            className={`w-full min-h-[52px] text-left px-4 py-3 rounded-xl transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                              isActive
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-[16px] font-semibold leading-snug">
                                {hit.title}
                              </p>
                              <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                                {hit.matchedExcerpt}
                              </p>
                            </div>
                            {isActive && (
                              <Check
                                className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <nav aria-label="All Looma policies" className="space-y-6">
                  {LEGAL_CATEGORIES.map((category) => (
                    <div key={category.id} className="space-y-1.5">
                      <p className="px-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {category.label}
                      </p>
                      <ul className="space-y-1">
                        {category.docIds.map((id) => {
                          const item = LEGAL_DOCUMENTS[id];
                          const isActive = id === activeDocId;
                          return (
                            <li key={id}>
                              <button
                                type="button"
                                aria-current={isActive ? 'page' : undefined}
                                onClick={() => handleSelectDocument(id)}
                                className={`w-full min-h-[48px] text-left px-3.5 py-2.5 rounded-xl text-[16px] leading-[1.4] transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                                  isActive
                                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold'
                                    : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 font-medium'
                                }`}
                              >
                                <span>{item.title}</span>
                                {isActive && (
                                  <Check
                                    className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </nav>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
