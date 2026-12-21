import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_LEGAL_DOC_IDS,
  COMMUNITY_GUIDELINE_CATEGORIES,
  LEGAL_CATEGORIES,
  LEGAL_DOCUMENTS,
  TERMS_VERSION,
  appendPolicyAcceptanceHistory,
  buildLiveGuidelinesDocument,
  buildLiveLegalDocument,
  createTermsConsentRecord,
  formatLegalDocumentSectionsAsText,
  getLegalRoutePath,
  hasRequiredAccountConsent,
  isConsentRecordValid,
  needsPolicyReacceptance,
  parseLegalRoute,
  searchLegalDocuments,
  validateAccountCreationConsent,
  validateAgeEligibility,
} from './legalLogic';

test('parseLegalRoute resolves all 22 canonical paths, aliases, and query parameters', () => {
  assert.equal(parseLegalRoute('/terms'), 'terms');
  assert.equal(parseLegalRoute('/terms/'), 'terms');
  assert.equal(parseLegalRoute('/terms-and-conditions'), 'terms');
  assert.equal(parseLegalRoute('/privacy'), 'privacy');
  assert.equal(parseLegalRoute('/privacy-policy'), 'privacy');
  assert.equal(parseLegalRoute('/cookies'), 'cookies');
  assert.equal(parseLegalRoute('/guidelines'), 'guidelines');
  assert.equal(parseLegalRoute('/legal'), 'terms');
  assert.equal(parseLegalRoute('/legal/'), 'terms');
  assert.equal(parseLegalRoute('/legal/child-safety'), 'child-safety');
  assert.equal(parseLegalRoute('/child-safety'), 'child-safety');
  assert.equal(parseLegalRoute('/legal/account-deletion'), 'data-retention');
  assert.equal(parseLegalRoute('/legal/copyright'), 'copyright');
  assert.equal(parseLegalRoute('/legal/business'), 'business');
  assert.equal(parseLegalRoute('/legal/advertising'), 'advertising');
  assert.equal(parseLegalRoute('/legal/data-rights'), 'data-rights');
  assert.equal(parseLegalRoute('/', '?legal=terms'), 'terms');
  assert.equal(parseLegalRoute('/', '?legal=privacy'), 'privacy');
  assert.equal(parseLegalRoute('/', '?legal=cookies'), 'cookies');
  assert.equal(parseLegalRoute('/', '?autostart=1'), null);
  assert.equal(parseLegalRoute('/feed'), null);

  for (const docId of ALL_LEGAL_DOC_IDS) {
    const canonical = getLegalRoutePath(docId);
    assert.equal(parseLegalRoute(canonical), docId);
  }
});

test('getLegalRoutePath maps legal doc IDs to canonical paths', () => {
  assert.equal(getLegalRoutePath('terms'), '/terms');
  assert.equal(getLegalRoutePath('privacy'), '/privacy');
  assert.equal(getLegalRoutePath('cookies'), '/cookies');
  assert.equal(getLegalRoutePath('guidelines'), '/guidelines');
  assert.equal(getLegalRoutePath('child-safety'), '/legal/child-safety');
  assert.equal(getLegalRoutePath('advertising'), '/legal/advertising');
});

test('LEGAL_DOCUMENTS exposes all 22 complete policies, 5 categories, and all 16 Community Standards categories', () => {
  assert.equal(ALL_LEGAL_DOC_IDS.length, 22);
  assert.equal(LEGAL_CATEGORIES.length, 5);
  assert.equal(COMMUNITY_GUIDELINE_CATEGORIES.length, 16);

  for (const docId of ALL_LEGAL_DOC_IDS) {
    const doc = LEGAL_DOCUMENTS[docId];
    assert.ok(doc, `Missing document for ${docId}`);
    assert.ok(doc.sections.length >= 2, `${docId} should have at least 2 sections`);
    assert.ok(doc.summary.length >= 20, `${docId} should have a substantive summary`);
    assert.equal(doc.version, TERMS_VERSION);
  }

  for (const category of COMMUNITY_GUIDELINE_CATEGORIES) {
    assert.ok(category.prohibited.length >= 1);
    assert.ok(category.permitted.length >= 1);
    assert.ok(category.examples.length >= 1);
    assert.ok(category.enforcementActions.length >= 1);
    assert.ok(category.exceptions.length >= 10);
  }
});

test('validateAgeEligibility blocks under-13, flags 13-15 regional notice, and approves 16+', () => {
  const refDate = new Date('2026-12-18T12:00:00Z');

  const missing = validateAgeEligibility('', refDate);
  assert.equal(missing.eligible, false);

  const invalid = validateAgeEligibility('not-a-date', refDate);
  assert.equal(invalid.eligible, false);

  const under13 = validateAgeEligibility('2015-06-01', refDate);
  assert.equal(under13.eligible, false);
  assert.equal(under13.age, 11);

  const teen14 = validateAgeEligibility('2012-03-10', refDate);
  assert.equal(teen14.eligible, true);
  assert.equal(teen14.age, 14);
  assert.equal(teen14.requiresRegionalParentalNotice, true);

  const adult = validateAgeEligibility('1998-04-22', refDate);
  assert.equal(adult.eligible, true);
  assert.equal(adult.age, 28);
  assert.equal(adult.requiresRegionalParentalNotice, false);
});

test('validateAccountCreationConsent forces both checkboxes during email and OAuth account creation', () => {
  for (const authMethod of ['email', 'google', 'apple'] as const) {
    const neither = validateAccountCreationConsent({
      mode: 'signup',
      authMethod,
      consent: { termsAccepted: false, privacyAccepted: false },
    });
    assert.equal(neither.allowed, false);
    assert.ok(neither.error?.includes('Terms'));

    const missingPrivacy = validateAccountCreationConsent({
      mode: 'signup',
      authMethod,
      consent: { termsAccepted: true, privacyAccepted: false },
    });
    assert.equal(missingPrivacy.allowed, false);
    assert.ok(missingPrivacy.error?.includes('Privacy Policy'));

    const missingTerms = validateAccountCreationConsent({
      mode: 'signup',
      authMethod,
      consent: { termsAccepted: false, privacyAccepted: true },
    });
    assert.equal(missingTerms.allowed, false);
    assert.ok(missingTerms.error?.includes('Terms'));

    const under13Signup = validateAccountCreationConsent({
      mode: 'signup',
      authMethod,
      consent: {
        termsAccepted: true,
        privacyAccepted: true,
        dateOfBirth: '2016-01-01',
      },
    });
    assert.equal(under13Signup.allowed, false);

    const bothChecked = validateAccountCreationConsent({
      mode: 'signup',
      authMethod,
      consent: { termsAccepted: true, privacyAccepted: true },
    });
    assert.equal(bothChecked.allowed, true);
    assert.equal(bothChecked.error, null);
  }
});

test('validateAccountCreationConsent allows returning sign-in without blocking', () => {
  for (const authMethod of ['email', 'google', 'apple'] as const) {
    const res = validateAccountCreationConsent({
      mode: 'signin',
      authMethod,
      consent: { termsAccepted: false, privacyAccepted: false },
    });
    assert.equal(res.allowed, true);
    assert.equal(res.error, null);
  }
});

test('hasRequiredAccountConsent, consent records, re-acceptance detection, and history append work accurately', () => {
  assert.equal(
    hasRequiredAccountConsent({ termsAccepted: true, privacyAccepted: true }),
    true
  );
  assert.equal(
    hasRequiredAccountConsent({ termsAccepted: true, privacyAccepted: false }),
    false
  );

  const record = createTermsConsentRecord('google', 1763240000000);
  assert.equal(isConsentRecordValid(record), true);
  assert.equal(needsPolicyReacceptance(record, TERMS_VERSION), false);
  assert.equal(needsPolicyReacceptance({ ...record, version: '2026-01-01' }, TERMS_VERSION), true);
  assert.equal(needsPolicyReacceptance(null, TERMS_VERSION), false);
  assert.equal(
    isConsentRecordValid({ ...record, termsAccepted: false }),
    false
  );
  assert.equal(
    isConsentRecordValid({ ...record, version: '2020-01-01' }),
    false
  );
  assert.equal(isConsentRecordValid(null), false);

  const entry1 = {
    id: 'pol_1',
    version: '2026-06-01',
    documentIds: ['terms', 'privacy'] as Array<'terms' | 'privacy'>,
    termsAccepted: true,
    privacyAccepted: true,
    guidelinesAccepted: true,
    authMethod: 'email' as const,
    acceptedAtMs: 1000,
  };
  const entry2 = {
    id: 'pol_2',
    version: TERMS_VERSION,
    documentIds: ['terms', 'privacy', 'cookies'] as Array<'terms' | 'privacy' | 'cookies'>,
    termsAccepted: true,
    privacyAccepted: true,
    guidelinesAccepted: true,
    authMethod: 'email' as const,
    acceptedAtMs: 2000,
  };
  const hist = appendPolicyAcceptanceHistory([entry1], entry2);
  assert.equal(hist.length, 2);
  assert.equal(hist[0].id, 'pol_2');
});

test('searchLegalDocuments locates relevant policies across Ghana Act 843, DMCA, and Live Audio', () => {
  const ghanaResults = searchLegalDocuments('Act 843');
  assert.ok(ghanaResults.some((d) => d.docId === 'privacy'));

  const dmcaResults = searchLegalDocuments('DMCA');
  assert.ok(dmcaResults.some((d) => d.docId === 'copyright'));

  const liveAudioResults = searchLegalDocuments('Live Audio');
  assert.ok(liveAudioResults.some((d) => d.docId === 'online-safety'));
});

test('buildLiveGuidelinesDocument and buildLiveLegalDocument parse dynamic rules blocks across terms and privacy', () => {
  const fallback = buildLiveGuidelinesDocument(null);
  assert.equal(fallback.version, LEGAL_DOCUMENTS.guidelines.version);

  const dynamicDoc = buildLiveGuidelinesDocument({
    version: '2026.2',
    summary: 'Updated studio community expectations.',
    rulesText:
      '1. Original Work Only\nShare authentic architecture and photography.\n- Credit collaborators\n\n2. Zero Spam\nNo automated promotions.',
    updatedAtMs: 1763240000000,
  });

  assert.equal(dynamicDoc.version, '2026.2');
  assert.equal(dynamicDoc.summary, 'Updated studio community expectations.');
  assert.equal(dynamicDoc.sections.length, 2);
  assert.equal(dynamicDoc.sections[0].title, 'Original Work Only');
  assert.deepEqual(dynamicDoc.sections[0].bullets, ['Credit collaborators']);
  assert.equal(dynamicDoc.sections[1].title, 'Zero Spam');

  const termsText = formatLegalDocumentSectionsAsText('terms');
  assert.ok(termsText.includes('Acceptance of Terms & Eligibility'));

  const liveTerms = buildLiveLegalDocument('terms', {
    version: '2026-12-01',
    summary: 'Updated commercial licensing and messaging rules.',
    rulesText:
      '1. Account Eligibility\nVerified email required.\n\n2. Data Ownership\nCreators retain copyright.',
    updatedAtMs: 1764547200000,
  });
  assert.equal(liveTerms.id, 'terms');
  assert.equal(liveTerms.version, '2026-12-01');
  assert.equal(liveTerms.sections[0].id, 'terms-1');
  assert.equal(liveTerms.sections[1].title, 'Data Ownership');

  const livePrivacy = buildLiveLegalDocument('privacy', {
    version: '2026-12-05',
    summary: 'Updated Cloudflare R2 and telemetry retention schedule.',
    rulesText: '1. Media Isolation\nUploaded objects remain scoped by UID.',
    updatedAtMs: 1764892800000,
  });
  assert.equal(livePrivacy.id, 'privacy');
  assert.equal(livePrivacy.sections[0].id, 'privacy-1');
});
