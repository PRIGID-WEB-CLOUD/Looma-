import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Cookie,
  FileText,
  Mail,
  Menu,
  Moon,
  Printer,
  Search,
  Shield,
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
import { LoomaLogo } from './LoomaLogo';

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

const QUICK_NAV_DOCS: LegalDocId[] = [
  'terms',
  'privacy',
  'cookies',
  'guidelines',
  'child-safety',
  'business',
  'advertising',
];

function SeverityLabel({ severity }: { severity: CommunityGuidelineCategoryRule['severity'] }) {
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
  return <span className={`text-xs font-semibold ${colorClass}`}>{text}</span>;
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
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [guidelineFilter, setGuidelineFilter] = useState<'all' | 'critical' | 'high' | 'medium'>('all');
  const [expandedGuidelineId, setExpandedGuidelineId] = useState<string | null>('harassment-bullying');

  const activeConfig =
    activeDocId === 'terms'
      ? termsConfig
      : activeDocId === 'privacy'
        ? privacyConfig
        : activeDocId === 'guidelines'
          ? guidelinesConfig
          : null;

  const doc = buildLiveLegalDocument(activeDocId, activeConfig);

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
    setMobileNavOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCopyLink = async () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}${doc.path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const currentDocIndex = ALL_LEGAL_DOC_IDS.indexOf(activeDocId);
  const prevDocId = currentDocIndex > 0 ? ALL_LEGAL_DOC_IDS[currentDocIndex - 1] : null;
  const nextDocId =
    currentDocIndex >= 0 && currentDocIndex < ALL_LEGAL_DOC_IDS.length - 1
      ? ALL_LEGAL_DOC_IDS[currentDocIndex + 1]
      : null;

  const renderSidebarNavigation = () => (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search 22 policies & rules..."
          aria-label="Search Looma legal documents"
          data-testid="legal-search-input"
          className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
      </div>

      {searchResults ? (
        <div className="space-y-1.5" data-testid="legal-search-results">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {searchResults.length} matching {searchResults.length === 1 ? 'document' : 'documents'}
          </p>
          {searchResults.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
              No legal documents matched &ldquo;{searchQuery.trim()}&rdquo;.
            </p>
          ) : (
            <div className="space-y-1">
              {searchResults.map((hit) => {
                const isActive = hit.docId === activeDocId;
                return (
                  <button
                    key={hit.docId}
                    type="button"
                    onClick={() => handleSelectDocument(hit.docId)}
                    className={`w-full text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                      isActive
                        ? 'border-blue-600/40 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <p className="text-xs font-semibold">{hit.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {hit.matchedExcerpt}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <nav aria-label="Legal and policy library" className="space-y-4">
          {LEGAL_CATEGORIES.map((category) => (
            <div key={category.id} className="space-y-1">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {category.label}
              </p>
              <ul className="space-y-0.5">
                {category.docIds.map((id) => {
                  const item = LEGAL_DOCUMENTS[id];
                  const isActive = id === activeDocId;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => handleSelectDocument(id)}
                        className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          isActive
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 font-medium'
                        }`}
                      >
                        <span className="truncate">{item.title}</span>
                        {isActive && (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
  );

  return (
    <div
      data-testid="legal-document-page"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors looma-stage-enter"
    >
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 pt-[var(--looma-safe-top,0px)] border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md print:hidden">
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-4 md:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back</span>
            </button>
            <LoomaLogo />
            <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
              /
            </span>
            <span className="hidden md:inline text-xs font-semibold text-slate-600 dark:text-slate-400 truncate">
              Legal &amp; Trust Center
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              aria-label="Browse all 22 legal documents"
              className="lg:hidden min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {mobileNavOpen ? (
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>Policies ({ALL_LEGAL_DOC_IDS.length})</span>
            </button>

            <button
              type="button"
              onClick={() => openCookiePreferencesModal()}
              className="hidden sm:inline-flex min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Cookie className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cookie Preferences</span>
            </button>

            <button
              type="button"
              onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Horizontal Quick Links Strip */}
        <div className="border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50">
          <div className="max-w-7xl mx-auto px-4 md:px-8 py-2 flex items-center gap-4 overflow-x-auto no-scrollbar">
            {QUICK_NAV_DOCS.map((id) => {
              const item = LEGAL_DOCUMENTS[id];
              const isActive = id === activeDocId;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleSelectDocument(id)}
                  className={`text-xs whitespace-nowrap py-1 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-blue-600 dark:border-blue-400 text-blue-700 dark:text-blue-300 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium'
                  }`}
                >
                  {item.shortTitle}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Mobile Full Policy Directory Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 print:hidden">
          {renderSidebarNavigation()}
        </div>
      )}

      {/* Main Content Grid */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-8 py-6 md:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Desktop Policy Library Sidebar */}
        <aside
          aria-label="Policy directory"
          className="hidden lg:block lg:col-span-3 space-y-5 lg:sticky lg:top-28 print:hidden"
        >
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 max-h-[calc(100vh-8.5rem)] overflow-y-auto">
            {renderSidebarNavigation()}
          </div>
        </aside>

        {/* Primary Legal Document Reading Surface */}
        <article className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-8 space-y-8 min-w-0">
          <header className="pb-6 border-b border-slate-200/80 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{activeCategoryMeta?.label || 'Looma Legal'}</span>
                <span aria-hidden="true"> · </span>
                <span>Version {doc.version}</span>
                <span aria-hidden="true"> · </span>
                <span>Effective {doc.effectiveDate}</span>
              </p>

              <div className="flex items-center gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {doc.title}
            </h1>

            <p className="text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 leading-relaxed max-w-[68ch]">
              {doc.summary}
            </p>

            {doc.jurisdictionNote && (
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1 leading-relaxed max-w-[68ch]">
                <strong className="font-semibold text-slate-700 dark:text-slate-300">
                  Jurisdictional Scope:{' '}
                </strong>
                {doc.jurisdictionNote}
              </p>
            )}
          </header>

          {/* Standard Policy Sections */}
          <div className="space-y-8">
            {doc.sections.map((section) => (
              <section
                key={section.id}
                id={`legal-${section.id}`}
                className="scroll-mt-28 space-y-3"
              >
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  <span className="text-blue-600 dark:text-blue-400 tabular-nums mr-2">
                    {section.number}.
                  </span>
                  {section.title}
                </h2>

                {section.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-300 leading-relaxed max-w-[68ch]"
                  >
                    {paragraph}
                  </p>
                ))}

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="space-y-2 pt-1 max-w-[68ch]">
                    {section.bullets.map((bullet, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed"
                      >
                        <span
                          aria-hidden="true"
                          className="mt-2 w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0"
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
              className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-5 scroll-mt-28"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Category-by-Category Rules ({doc.guidelineCategories.length} Categories)
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                    Every category details what is prohibited, what is permitted, examples of violations, enforcement actions, and applicable exceptions.
                  </p>
                </div>

                <div
                  role="tablist"
                  aria-label="Filter community standards by severity"
                  className="flex items-center gap-1 border border-slate-200 dark:border-slate-800 rounded-xl p-1 bg-slate-50 dark:bg-slate-950 shrink-0 self-start"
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
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                {filteredGuidelines.map((cat) => {
                  const isOpen = expandedGuidelineId === cat.id;
                  return (
                    <div
                      key={cat.id}
                      id={`guideline-cat-${cat.id}`}
                      className="bg-white dark:bg-slate-900"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setExpandedGuidelineId((prev) =>
                            prev === cat.id ? null : cat.id
                          )
                        }
                        className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold tabular-nums text-blue-600 dark:text-blue-400">
                              {cat.number}
                            </span>
                            <span className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white">
                              {cat.title}
                            </span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <SeverityLabel severity={cat.severity} />
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isOpen && (
                        <div className="px-4 sm:px-5 pb-5 pt-1 space-y-4 border-t border-slate-100 dark:border-slate-800/80 text-xs sm:text-sm">
                          <div>
                            <h3 className="font-semibold text-red-700 dark:text-red-400 mb-1.5">
                              What Is Prohibited
                            </h3>
                            <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                              {cat.prohibited.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">
                              What Is Permitted
                            </h3>
                            <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                              {cat.permitted.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="font-semibold text-slate-900 dark:text-slate-200 mb-1.5">
                              Examples of Violations
                            </h3>
                            <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                              {cat.examples.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="font-semibold text-slate-900 dark:text-slate-200 mb-1.5">
                              Enforcement Actions
                            </h3>
                            <ul className="space-y-1.5 text-slate-700 dark:text-slate-300">
                              {cat.enforcementActions.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" aria-hidden="true" />
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>

                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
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

          {/* Previous / Next Document & Auth Return Actions */}
          <footer className="pt-6 border-t border-slate-200/80 dark:border-slate-800 space-y-5 print:hidden">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {prevDocId ? (
                <button
                  type="button"
                  onClick={() => handleSelectDocument(prevDocId)}
                  className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Previous policy
                  </span>
                  <span className="block text-xs font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                    {LEGAL_DOCUMENTS[prevDocId].title}
                  </span>
                </button>
              ) : (
                <div />
              )}
              {nextDocId && (
                <button
                  type="button"
                  onClick={() => handleSelectDocument(nextDocId)}
                  className="text-left sm:text-right p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Next policy
                  </span>
                  <span className="block text-xs font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                    {LEGAL_DOCUMENTS[nextDocId].title}
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => openCookiePreferencesModal()}
                className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer"
              >
                Manage Cookie &amp; Ad Preferences
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {fromAuthSignup && onAcceptAndReturn && (
                  <button
                    type="button"
                    onClick={onAcceptAndReturn}
                    className="min-h-[44px] px-5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {consentAlreadyAccepted
                        ? 'Accepted · Return to Sign Up'
                        : 'Accept & Return to Sign Up'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {fromAuthSignup ? 'Back to Auth' : 'Close'}
                </button>
              </div>
            </div>
          </footer>
        </article>

        {/* Right Table of Contents & Legal Contact Rail */}
        <aside
          aria-label="On this page"
          className="lg:col-span-3 space-y-4 lg:sticky lg:top-28 print:hidden"
        >
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>On This Page</span>
            </div>

            <nav aria-label="Document sections" className="space-y-1">
              {doc.sections.map((section) => (
                <a
                  key={section.id}
                  href={`#legal-${section.id}`}
                  className="block py-1 text-xs text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  <span className="font-semibold tabular-nums text-slate-400 dark:text-slate-500 mr-1.5">
                    {section.number}.
                  </span>
                  <span>{section.title}</span>
                </a>
              ))}
              {doc.guidelineCategories && doc.guidelineCategories.length > 0 && (
                <a
                  href="#legal-community-categories"
                  className="block py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  16 Rule Categories ↓
                </a>
              )}
            </nav>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <span>Legal &amp; Safety Contact</span>
              </div>
              <p className="leading-relaxed">
                For privacy requests, copyright notices, safety escalations, or legal inquiries:
              </p>
              <a
                href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline break-all font-medium"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{LEGAL_CONTACT_EMAIL}</span>
              </a>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
