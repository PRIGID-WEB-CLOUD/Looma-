import { BUSINESS_ADS_DOCS } from '../legal/businessAdsDocs';
import { CORE_LEGAL_DOCS } from '../legal/coreLegalDocs';
import { IP_RIGHTS_GOVERNANCE_DOCS } from '../legal/ipRightsGovernanceDocs';
import {
  ALL_LEGAL_DOC_IDS,
  LEGAL_BUNDLE_VERSION,
  LEGAL_CATEGORIES,
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  TERMS_VERSION,
  type AccountConsentState,
  type CommunityGuidelineCategoryRule,
  type ConsentAuthMethod,
  type LegalCategoryId,
  type LegalCategoryMeta,
  type LegalDocId,
  type LegalDocumentContent,
  type LegalSection,
  type PolicyAcceptanceHistoryEntry,
  type PrivacyRequestRecord,
  type PrivacyRequestStatus,
  type PrivacyRequestType,
  type TermsConsentRecord,
} from '../legal/legalTypes';
import {
  COMMUNITY_GUIDELINE_CATEGORIES,
  SAFETY_MODERATION_DOCS,
} from '../legal/safetyModerationDocs';

export {
  ALL_LEGAL_DOC_IDS,
  COMMUNITY_GUIDELINE_CATEGORIES,
  LEGAL_BUNDLE_VERSION,
  LEGAL_CATEGORIES,
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  TERMS_VERSION,
  type AccountConsentState,
  type CommunityGuidelineCategoryRule,
  type ConsentAuthMethod,
  type LegalCategoryId,
  type LegalCategoryMeta,
  type LegalDocId,
  type LegalDocumentContent,
  type LegalSection,
  type PolicyAcceptanceHistoryEntry,
  type PrivacyRequestRecord,
  type PrivacyRequestStatus,
  type PrivacyRequestType,
  type TermsConsentRecord,
};

export const LEGAL_DOCUMENTS: Record<LegalDocId, LegalDocumentContent> = {
  ...CORE_LEGAL_DOCS,
  ...SAFETY_MODERATION_DOCS,
  ...IP_RIGHTS_GOVERNANCE_DOCS,
  ...BUSINESS_ADS_DOCS,
};

const VALID_DOC_ID_SET = new Set<string>(ALL_LEGAL_DOC_IDS);

const LEGAL_PATH_ALIASES: Record<string, LegalDocId> = {
  '/legal': 'terms',
  '/terms': 'terms',
  '/terms-and-conditions': 'terms',
  '/terms-of-service': 'terms',
  '/privacy': 'privacy',
  '/privacy-policy': 'privacy',
  '/cookies': 'cookies',
  '/cookie-policy': 'cookies',
  '/guidelines': 'guidelines',
  '/community-guidelines': 'guidelines',
  '/community-standards': 'guidelines',
  '/legal/community-standards': 'guidelines',
  '/legal/account-deletion': 'data-retention',
  '/account-deletion': 'data-retention',
  '/legal/business-policy': 'business',
  '/legal/advertising-policy': 'advertising',
  '/legal/ads': 'advertising',
  '/child-safety': 'child-safety',
};

export function isLegalDocId(value: string | null | undefined): value is LegalDocId {
  return Boolean(value && VALID_DOC_ID_SET.has(value));
}

export function parseLegalRoute(
  pathname: string,
  search: string = ''
): LegalDocId | null {
  const cleanPath =
    (pathname || '/').trim().toLowerCase().replace(/\/+$/, '') || '/';

  if (cleanPath in LEGAL_PATH_ALIASES) {
    return LEGAL_PATH_ALIASES[cleanPath];
  }

  if (cleanPath.startsWith('/legal/')) {
    const slug = cleanPath.slice('/legal/'.length).split('/')[0]?.trim() || '';
    if (isLegalDocId(slug)) {
      return slug;
    }
    const aliasFromSlug = LEGAL_PATH_ALIASES[`/${slug}`];
    if (aliasFromSlug) return aliasFromSlug;
  }

  if (search) {
    const params = new URLSearchParams(
      search.startsWith('?') ? search : `?${search}`
    );
    const queryDoc = (params.get('legal') || '').trim().toLowerCase();
    if (isLegalDocId(queryDoc)) {
      return queryDoc;
    }
    if (queryDoc && `/${queryDoc}` in LEGAL_PATH_ALIASES) {
      return LEGAL_PATH_ALIASES[`/${queryDoc}`];
    }
  }

  return null;
}

export function getLegalRoutePath(docId: LegalDocId): string {
  return LEGAL_DOCUMENTS[docId].path;
}

export interface AgeEligibilityResult {
  eligible: boolean;
  age: number | null;
  birthYear: number | null;
  requiresRegionalParentalNotice: boolean;
  error: string | null;
}

export function validateAgeEligibility(
  dateOfBirthIso: string | null | undefined,
  referenceDate: Date = new Date()
): AgeEligibilityResult {
  const raw = (dateOfBirthIso || '').trim();
  if (!raw) {
    return {
      eligible: false,
      age: null,
      birthYear: null,
      requiresRegionalParentalNotice: false,
      error: 'Please enter your date of birth to confirm age eligibility.',
    };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) {
    return {
      eligible: false,
      age: null,
      birthYear: null,
      requiresRegionalParentalNotice: false,
      error: 'Enter a valid date of birth (YYYY-MM-DD).',
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return {
      eligible: false,
      age: null,
      birthYear: null,
      requiresRegionalParentalNotice: false,
      error: 'Enter a valid calendar date of birth.',
    };
  }

  const refYear = referenceDate.getUTCFullYear();
  const refMonth = referenceDate.getUTCMonth() + 1;
  const refDay = referenceDate.getUTCDate();

  if (
    year > refYear ||
    (year === refYear && month > refMonth) ||
    (year === refYear && month === refMonth && day > refDay)
  ) {
    return {
      eligible: false,
      age: null,
      birthYear: null,
      requiresRegionalParentalNotice: false,
      error: 'Date of birth cannot be in the future.',
    };
  }

  if (year < refYear - 120) {
    return {
      eligible: false,
      age: null,
      birthYear: null,
      requiresRegionalParentalNotice: false,
      error: 'Please enter a valid date of birth.',
    };
  }

  let age = refYear - year;
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age -= 1;
  }

  if (age < 13) {
    return {
      eligible: false,
      age,
      birthYear: year,
      requiresRegionalParentalNotice: false,
      error:
        'You must be at least 13 years old (or the minimum digital consent age in your country) to create a Looma account.',
    };
  }

  return {
    eligible: true,
    age,
    birthYear: year,
    requiresRegionalParentalNotice: age >= 13 && age < 16,
    error: null,
  };
}

export function hasRequiredAccountConsent(
  consent: AccountConsentState
): boolean {
  if (!consent.termsAccepted || !consent.privacyAccepted) return false;
  if (consent.guidelinesAccepted === false) return false;
  if (consent.ageConfirmed === false) return false;
  if (typeof consent.dateOfBirth === 'string' && consent.dateOfBirth.trim()) {
    return validateAgeEligibility(consent.dateOfBirth).eligible;
  }
  return true;
}

export function validateAccountCreationConsent(params: {
  mode: 'signin' | 'signup';
  authMethod: ConsentAuthMethod;
  consent: AccountConsentState;
}): { allowed: boolean; error: string | null } {
  if (params.mode !== 'signup') {
    return { allowed: true, error: null };
  }

  if (
    typeof params.consent.dateOfBirth === 'string' &&
    params.consent.dateOfBirth.trim()
  ) {
    const ageCheck = validateAgeEligibility(params.consent.dateOfBirth);
    if (!ageCheck.eligible) {
      return {
        allowed: false,
        error: ageCheck.error,
      };
    }
  } else if (params.consent.ageConfirmed === false) {
    return {
      allowed: false,
      error:
        'Please confirm your date of birth and age eligibility before creating your account.',
    };
  }

  if (!params.consent.termsAccepted && !params.consent.privacyAccepted) {
    return {
      allowed: false,
      error:
        'Please tick both the Terms & Conditions and Privacy Policy boxes before creating your account.',
    };
  }

  if (!params.consent.termsAccepted) {
    return {
      allowed: false,
      error: 'Please accept the Terms & Conditions before creating your account.',
    };
  }

  if (!params.consent.privacyAccepted) {
    return {
      allowed: false,
      error: 'Please accept the Privacy Policy before creating your account.',
    };
  }

  if (params.consent.guidelinesAccepted === false) {
    return {
      allowed: false,
      error:
        'Please agree to the Community Standards before creating your account.',
    };
  }

  return { allowed: true, error: null };
}

export function createTermsConsentRecord(
  authMethod: ConsentAuthMethod,
  acceptedAtMs: number = Date.now(),
  version: string = TERMS_VERSION,
  options?: {
    birthYear?: number;
    ageConfirmed?: boolean;
  }
): TermsConsentRecord {
  return {
    version,
    termsAccepted: true,
    privacyAccepted: true,
    guidelinesAccepted: true,
    ...(typeof options?.ageConfirmed === 'boolean'
      ? { ageConfirmed: options.ageConfirmed }
      : {}),
    ...(typeof options?.birthYear === 'number' &&
    Number.isFinite(options.birthYear)
      ? { birthYear: options.birthYear }
      : {}),
    acceptedAtMs,
    authMethod,
  };
}

export function isConsentRecordValid(
  record: TermsConsentRecord | null | undefined,
  requiredVersion: string = TERMS_VERSION
): boolean {
  if (!record) return false;
  return (
    record.termsAccepted === true &&
    record.privacyAccepted === true &&
    record.version === requiredVersion &&
    typeof record.acceptedAtMs === 'number' &&
    Number.isFinite(record.acceptedAtMs) &&
    record.acceptedAtMs > 0
  );
}

export function needsPolicyReacceptance(
  record: TermsConsentRecord | null | undefined,
  requiredVersion: string = TERMS_VERSION
): boolean {
  if (!record) return false;
  return !isConsentRecordValid(record, requiredVersion);
}

export function appendPolicyAcceptanceHistory(
  existing: PolicyAcceptanceHistoryEntry[] | null | undefined,
  entry: PolicyAcceptanceHistoryEntry,
  maxEntries: number = 50
): PolicyAcceptanceHistoryEntry[] {
  const list = Array.isArray(existing) ? [...existing] : [];
  const filtered = list.filter(
    (item) =>
      !(
        item.version === entry.version &&
        item.authMethod === entry.authMethod &&
        Math.abs(item.acceptedAtMs - entry.acceptedAtMs) < 5000
      )
  );
  filtered.unshift(entry);
  return filtered.slice(0, Math.max(1, maxEntries));
}

export interface LegalSearchResult {
  docId: LegalDocId;
  title: string;
  shortTitle: string;
  category: LegalCategoryId;
  matchedExcerpt: string;
}

export function searchLegalDocuments(query: string): LegalSearchResult[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) {
    return ALL_LEGAL_DOC_IDS.map((docId) => {
      const doc = LEGAL_DOCUMENTS[docId];
      return {
        docId,
        title: doc.title,
        shortTitle: doc.shortTitle,
        category: doc.category,
        matchedExcerpt: doc.summary,
      };
    });
  }

  const results: LegalSearchResult[] = [];
  for (const docId of ALL_LEGAL_DOC_IDS) {
    const doc = LEGAL_DOCUMENTS[docId];
    if (
      doc.title.toLowerCase().includes(q) ||
      doc.shortTitle.toLowerCase().includes(q) ||
      doc.summary.toLowerCase().includes(q)
    ) {
      results.push({
        docId,
        title: doc.title,
        shortTitle: doc.shortTitle,
        category: doc.category,
        matchedExcerpt: doc.summary,
      });
      continue;
    }

    let excerpt: string | null = null;
    for (const sec of doc.sections) {
      if (sec.title.toLowerCase().includes(q)) {
        excerpt = `${sec.number}. ${sec.title}`;
        break;
      }
      const matchedPara = sec.paragraphs.find((p) =>
        p.toLowerCase().includes(q)
      );
      if (matchedPara) {
        excerpt = matchedPara;
        break;
      }
      const matchedBullet = (sec.bullets || []).find((b) =>
        b.toLowerCase().includes(q)
      );
      if (matchedBullet) {
        excerpt = matchedBullet;
        break;
      }
    }

    if (!excerpt && doc.guidelineCategories) {
      for (const cat of doc.guidelineCategories) {
        if (
          cat.title.toLowerCase().includes(q) ||
          cat.prohibited.some((x) => x.toLowerCase().includes(q)) ||
          cat.examples.some((x) => x.toLowerCase().includes(q))
        ) {
          excerpt = `Community Standard ${cat.number}: ${cat.title}`;
          break;
        }
      }
    }

    if (excerpt) {
      results.push({
        docId,
        title: doc.title,
        shortTitle: doc.shortTitle,
        category: doc.category,
        matchedExcerpt: excerpt,
      });
    }
  }

  return results;
}

export interface LegalConfigInput {
  version?: string;
  summary?: string;
  rulesText?: string;
  updatedAtMs?: number;
}

export type GuidelinesConfigInput = LegalConfigInput;

export function formatLegalDocumentSectionsAsText(docId: LegalDocId): string {
  const base = LEGAL_DOCUMENTS[docId];
  return base.sections
    .map((sec, idx) => {
      const header = `${idx + 1}. ${sec.title}`;
      const body = sec.paragraphs.join('\n');
      const bulletLines = (sec.bullets || []).map((b) => `- ${b}`).join('\n');
      return [header, body, bulletLines].filter(Boolean).join('\n');
    })
    .join('\n\n');
}

export function buildLiveLegalDocument(
  docId: LegalDocId,
  config?: LegalConfigInput | null
): LegalDocumentContent {
  const base = LEGAL_DOCUMENTS[docId];
  if (!config) return base;

  const trimmedVersion = (config.version || '').trim();
  const rawRules = (config.rulesText || '').trim();

  // Do not let legacy 2026.04 placeholder guidelines docs override the full 2026-12-18 Community Standards.
  if (
    docId === 'guidelines' &&
    (trimmedVersion === '2026.04' ||
      rawRules.includes('Authentic Identity & Attribution: Credit original photography'))
  ) {
    return base;
  }

  // If the config is the unedited canonical default, preserve exact section IDs and structure.
  if (
    (!config.updatedAtMs || config.updatedAtMs === 0) &&
    (!trimmedVersion || trimmedVersion === base.version) &&
    (!rawRules || rawRules === formatLegalDocumentSectionsAsText(docId))
  ) {
    return base;
  }

  const version = trimmedVersion || base.version;
  const summary = (config.summary || '').trim() || base.summary;

  const effectiveDate =
    config.updatedAtMs && config.updatedAtMs > 0
      ? new Date(config.updatedAtMs).toLocaleDateString('en-US', {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
      : base.effectiveDate;

  if (!rawRules) {
    return {
      ...base,
      version,
      summary,
      effectiveDate,
    };
  }

  const blocks = rawRules
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const fallbackLabel =
    docId === 'terms'
      ? 'Clause'
      : docId === 'privacy'
        ? 'Privacy Clause'
        : docId === 'guidelines'
          ? 'Guideline'
          : 'Section';
  const idPrefix = docId === 'guidelines' ? 'guideline' : docId;

  const sections: LegalSection[] = blocks.map((block, index) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const firstLine = lines[0] || `Section ${index + 1}`;
    const hasHeading = lines.length > 1 || /^[0-9]+[.)]\s+/.test(firstLine);
    const title = hasHeading
      ? firstLine.replace(/^[0-9]+[.)]\s*/, '')
      : `${fallbackLabel} ${index + 1}`;
    const bodyLines = hasHeading ? lines.slice(1) : lines;
    const paragraphs: string[] = [];
    const bullets: string[] = [];

    for (const line of bodyLines) {
      if (/^[-*•]\s+/.test(line)) {
        bullets.push(line.replace(/^[-*•]\s+/, '').trim());
      } else {
        paragraphs.push(line);
      }
    }

    if (paragraphs.length === 0 && bullets.length === 0) {
      paragraphs.push(firstLine);
    }

    return {
      id: `${idPrefix}-${index + 1}`,
      number: String(index + 1).padStart(2, '0'),
      title,
      paragraphs,
      ...(bullets.length > 0 ? { bullets } : {}),
    };
  });

  return {
    ...base,
    version,
    summary,
    effectiveDate,
    sections: sections.length > 0 ? sections : base.sections,
  };
}

export function buildLiveGuidelinesDocument(
  config?: GuidelinesConfigInput | null
): LegalDocumentContent {
  return buildLiveLegalDocument('guidelines', config);
}
