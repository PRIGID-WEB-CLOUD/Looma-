import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCommissionBreakdown,
  createEmptyMonetizationConfig,
  formatBillingIntervalLabel,
  formatBpsToPercentInput,
  formatCommissionBps,
  formatMinorToMajorInput,
  formatMoneyMinor,
  isPlanCheckoutAvailable,
  isValidPaymentReference,
  normalizeCurrencyCode,
  parseMajorPriceToMinor,
  parseMonetizationConfigJson,
  parsePercentToBps,
  resolveEffectiveCommissionBps,
  resolvePlanPriceMinor,
  resolveVerificationFee,
  serializeMonetizationConfigJson,
  SUPPORTED_BILLING_CURRENCIES,
  toPlainMonetizationError,
  validateMonetizationConfigInput,
} from './utils/monetizationLogic.ts';

test('createEmptyMonetizationConfig starts strictly unconfigured with zero fake prices', () => {
  const cfg = createEmptyMonetizationConfig();
  assert.equal(cfg.currency, '');
  assert.equal(cfg.defaultCommissionBps, null);
  assert.equal(cfg.verificationFeeEnabled, false);
  assert.equal(cfg.personalVerificationFeeMinor, null);
  assert.equal(cfg.businessVerificationFeeMinor, null);
  assert.equal(cfg.plans.growth.enabled, false);
  assert.equal(cfg.plans.growth.monthlyPriceMinor, null);
  assert.equal(cfg.plans.enterprise.enabled, false);
  assert.equal(cfg.plans.enterprise.annualPriceMinor, null);
  assert.equal(isPlanCheckoutAvailable(cfg.plans.growth, 'monthly', cfg.currency), false);
});

test('validateMonetizationConfigInput rejects paid flags without currency or fee', () => {
  const base = createEmptyMonetizationConfig();
  const missingCurrency = validateMonetizationConfigInput({
    ...base,
    verificationFeeEnabled: true,
    personalVerificationFeeMinor: 500,
  });
  assert.equal(missingCurrency.valid, false);

  const missingFee = validateMonetizationConfigInput({
    ...base,
    currency: 'USD',
    verificationFeeEnabled: true,
  });
  assert.equal(missingFee.valid, false);

  const maxBps = validateMonetizationConfigInput({
    ...base,
    currency: 'USD',
    defaultCommissionBps: 10000,
  });
  assert.equal(maxBps.valid, true);

  const badBps = validateMonetizationConfigInput({
    ...base,
    currency: 'USD',
    defaultCommissionBps: 10500,
  });
  assert.equal(badBps.valid, false);
});

test('validateMonetizationConfigInput and JSON round-trip preserve configured tiers', () => {
  const base = createEmptyMonetizationConfig();
  const res = validateMonetizationConfigInput({
    ...base,
    currency: 'ghs',
    defaultCommissionBps: 250,
    providerFeeCollection: {
      stripe: true,
      paystack: true,
      flutterwave: false,
      loomapay: false,
    },
    verificationFeeEnabled: true,
    personalVerificationFeeMinor: 2500,
    businessVerificationFeeMinor: 10000,
    verificationBillingMode: 'monthly',
    plans: {
      ...base.plans,
      growth: {
        ...base.plans.growth,
        enabled: true,
        monthlyPriceMinor: 15000,
        annualPriceMinor: 150000,
        maxProducts: 1000,
        maxTeamMembers: 10,
        commissionBps: 150,
        includesVerification: true,
      },
    },
  });
  assert.equal(res.valid, true);
  if (!res.valid) return;

  assert.equal(res.config.currency, 'GHS');
  const roundTrip = parseMonetizationConfigJson(serializeMonetizationConfigJson(res.config));
  assert.equal(roundTrip.currency, 'GHS');
  assert.equal(roundTrip.defaultCommissionBps, 250);
  assert.equal(roundTrip.providerFeeCollection.paystack, true);
  assert.equal(roundTrip.plans.growth.commissionBps, 150);
  assert.equal(roundTrip.plans.growth.includesVerification, true);
  assert.equal(roundTrip.verificationBillingMode, 'monthly');
});

test('resolveEffectiveCommissionBps enforces precedence: store override > plan tier > default > env > 0', () => {
  const cfg = createEmptyMonetizationConfig();
  cfg.defaultCommissionBps = 300;
  cfg.plans.growth.commissionBps = 175;

  assert.equal(
    resolveEffectiveCommissionBps({
      storePlanTier: 'growth',
      config: cfg,
      envCommissionBps: 500,
      storeOverrideBps: 100,
    }),
    100
  );
  assert.equal(
    resolveEffectiveCommissionBps({
      storePlanTier: 'growth',
      config: cfg,
      envCommissionBps: 500,
    }),
    175
  );
  assert.equal(
    resolveEffectiveCommissionBps({
      storePlanTier: 'starter',
      config: cfg,
      envCommissionBps: 500,
    }),
    300
  );
  assert.equal(
    resolveEffectiveCommissionBps({
      storePlanTier: 'starter',
      config: createEmptyMonetizationConfig(),
      envCommissionBps: 425,
    }),
    425
  );
  assert.equal(
    resolveEffectiveCommissionBps({
      storePlanTier: 'starter',
      config: createEmptyMonetizationConfig(),
    }),
    0
  );
});

test('computeCommissionBreakdown calculates integer minor-unit splits accurately', () => {
  const result = computeCommissionBreakdown({
    grossAmountMinor: 10000,
    commissionBps: 250,
    providerFeeMinor: 320,
  });
  assert.equal(result.loomaCommissionMinor, 250);
  assert.equal(result.providerFeeMinor, 320);
  assert.equal(result.vendorPayableMinor, 9430);
});

test('resolveVerificationFee handles disabled, waived by store plan, and paid quotes', () => {
  const cfg = createEmptyMonetizationConfig();
  assert.equal(
    resolveVerificationFee({ targetType: 'personal', config: cfg }).required,
    false
  );

  cfg.currency = 'USD';
  cfg.verificationFeeEnabled = true;
  cfg.personalVerificationFeeMinor = 800;
  cfg.businessVerificationFeeMinor = 2500;
  cfg.plans.enterprise.includesVerification = true;

  const personal = resolveVerificationFee({ targetType: 'personal', config: cfg });
  assert.equal(personal.required, true);
  assert.equal(personal.configured, true);
  assert.equal(personal.amountMinor, 800);
  assert.equal(personal.currency, 'USD');

  const waived = resolveVerificationFee({
    targetType: 'business',
    storePlanTier: 'enterprise',
    config: cfg,
  });
  assert.equal(waived.required, false);
  assert.equal(waived.waivedByPlan, true);

  const starterBiz = resolveVerificationFee({
    targetType: 'business',
    storePlanTier: 'starter',
    config: cfg,
  });
  assert.equal(starterBiz.required, true);
  assert.equal(starterBiz.amountMinor, 2500);
});

test('formatting and reference validation helpers behave safely', () => {
  assert.equal(normalizeCurrencyCode(' ngn '), 'NGN');
  assert.equal(normalizeCurrencyCode('invalid'), '');
  assert.equal(parseMajorPriceToMinor('19.99'), 1999);
  assert.equal(parseMajorPriceToMinor(''), null);
  assert.equal(formatMinorToMajorInput(1999), '19.99');
  assert.equal(formatCommissionBps(250), '2.50%');
  assert.equal(formatCommissionBps(500), '5%');
  assert.equal(formatCommissionBps(null), 'Not set');
  assert.equal(formatMoneyMinor(null, 'USD'), 'Not configured');
  assert.match(formatMoneyMinor(1250, 'USD'), /12\.50/);
  assert.equal(formatBillingIntervalLabel('annual'), 'per year');
  assert.equal(isValidPaymentReference('ver_personal_abc123_170000'), true);
  assert.equal(isValidPaymentReference('bad ref with spaces'), false);
  assert.equal(
    resolvePlanPriceMinor(createEmptyMonetizationConfig().plans.growth, 'monthly'),
    null
  );
  assert.equal(formatBpsToPercentInput(250), '2.5');
  assert.equal(formatBpsToPercentInput(500), '5');
  assert.equal(formatBpsToPercentInput(null), '');
  assert.deepEqual(parsePercentToBps('2.5'), { valid: true, bps: 250 });
  assert.deepEqual(parsePercentToBps('100'), { valid: true, bps: 10000 });
  assert.deepEqual(parsePercentToBps(''), { valid: true, bps: null });
  assert.equal(parsePercentToBps('-1').valid, false);
  assert.equal(parsePercentToBps('100.1').valid, false);
  assert.ok(SUPPORTED_BILLING_CURRENCIES.some((c) => c.code === 'USD'));
  assert.ok(SUPPORTED_BILLING_CURRENCIES.some((c) => c.code === 'GHS'));
  assert.ok(SUPPORTED_BILLING_CURRENCIES.some((c) => c.code === 'NGN'));
  assert.equal(
    toPlainMonetizationError('Commerce API upstream or internal secret is not configured.'),
    "Commerce sync isn't set up yet. Contact the developer."
  );
  assert.equal(
    toPlainMonetizationError('Saved to Firestore. LOOMA_COMMISSION_BPS missing'),
    "Commerce sync isn't set up yet. Contact the developer."
  );
});
