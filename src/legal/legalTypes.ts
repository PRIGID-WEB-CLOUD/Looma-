export type LegalDocId =
  | 'terms'
  | 'privacy'
  | 'cookies'
  | 'guidelines'
  | 'acceptable-use'
  | 'moderation'
  | 'intellectual-property'
  | 'copyright'
  | 'trademark'
  | 'ugc'
  | 'eligibility'
  | 'suspension'
  | 'appeals'
  | 'data-retention'
  | 'data-rights'
  | 'child-safety'
  | 'online-safety'
  | 'law-enforcement'
  | 'security-disclosure'
  | 'transparency'
  | 'business'
  | 'advertising';

export type LegalCategoryId =
  | 'core'
  | 'safety'
  | 'privacy-rights'
  | 'ip-governance'
  | 'commercial';

export type ConsentAuthMethod = 'email' | 'google' | 'apple';

export const TERMS_VERSION = '2026-12-18';
export const LEGAL_BUNDLE_VERSION = '2026-12-18';
export const LEGAL_EFFECTIVE_DATE = 'December 18, 2026';
export const LEGAL_CONTACT_EMAIL = 'prigidholdings@gmail.com';
export const LEGAL_OPERATOR_PLACEHOLDER =
  '[OPERATOR LEGAL ENTITY NAME — TO BE COMPLETED BY OWNER]';
export const LEGAL_ADDRESS_PLACEHOLDER =
  '[REGISTERED BUSINESS ADDRESS — TO BE COMPLETED BY OWNER]';

export interface LegalSection {
  id: string;
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface CommunityGuidelineCategoryRule {
  id: string;
  number: string;
  title: string;
  severity: 'critical' | 'high' | 'medium';
  prohibited: string[];
  permitted: string[];
  examples: string[];
  enforcementActions: string[];
  exceptions: string;
}

export interface LegalDocumentContent {
  id: LegalDocId;
  category: LegalCategoryId;
  path: string;
  title: string;
  shortTitle: string;
  summary: string;
  effectiveDate: string;
  version: string;
  jurisdictionNote?: string;
  sections: LegalSection[];
  guidelineCategories?: CommunityGuidelineCategoryRule[];
}

export interface LegalCategoryMeta {
  id: LegalCategoryId;
  label: string;
  description: string;
  docIds: LegalDocId[];
}

export const LEGAL_CATEGORIES: LegalCategoryMeta[] = [
  {
    id: 'core',
    label: 'Core Agreements',
    description: 'Terms, eligibility, acceptable use, and user content rights.',
    docIds: ['terms', 'eligibility', 'acceptable-use', 'ugc'],
  },
  {
    id: 'privacy-rights',
    label: 'Privacy & Data Rights',
    description: 'Privacy policy, cookies, retention, deletion, and statutory rights.',
    docIds: ['privacy', 'cookies', 'data-retention', 'data-rights'],
  },
  {
    id: 'safety',
    label: 'Safety & Moderation',
    description: 'Community standards, live audio rules, child safety, enforcement, and appeals.',
    docIds: [
      'guidelines',
      'online-safety',
      'child-safety',
      'moderation',
      'suspension',
      'appeals',
    ],
  },
  {
    id: 'ip-governance',
    label: 'IP, Security & Governance',
    description: 'Copyright, trademarks, law enforcement, security disclosure, and transparency.',
    docIds: [
      'intellectual-property',
      'copyright',
      'trademark',
      'law-enforcement',
      'security-disclosure',
      'transparency',
    ],
  },
  {
    id: 'commercial',
    label: 'Business & Advertising',
    description: 'Separate governance for Looma Business Profiles, Marketplace, and Sponsored Ads.',
    docIds: ['business', 'advertising'],
  },
];

export const ALL_LEGAL_DOC_IDS: LegalDocId[] = LEGAL_CATEGORIES.flatMap(
  (c) => c.docIds
);

export interface AccountConsentState {
  termsAccepted: boolean;
  privacyAccepted: boolean;
  guidelinesAccepted?: boolean;
  ageConfirmed?: boolean;
  dateOfBirth?: string;
}

export interface TermsConsentRecord {
  version: string;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  guidelinesAccepted?: boolean;
  ageConfirmed?: boolean;
  birthYear?: number;
  acceptedAtMs: number;
  authMethod: ConsentAuthMethod;
}

export interface PolicyAcceptanceHistoryEntry {
  id: string;
  version: string;
  documentIds: LegalDocId[];
  termsAccepted: boolean;
  privacyAccepted: boolean;
  guidelinesAccepted: boolean;
  ageConfirmed?: boolean;
  authMethod: ConsentAuthMethod | 'reacceptance';
  acceptedAtMs: number;
}

export type PrivacyRequestType =
  | 'access'
  | 'export'
  | 'correction'
  | 'deletion'
  | 'object_marketing'
  | 'restrict_processing';

export type PrivacyRequestStatus =
  | 'submitted'
  | 'in_review'
  | 'completed'
  | 'rejected';

export interface PrivacyRequestRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  requestType: PrivacyRequestType;
  jurisdiction: string;
  details: string;
  status: PrivacyRequestStatus;
  reviewerUid: string;
  reviewerNote: string;
  createdAtMs: number;
  updatedAtMs: number;
}
