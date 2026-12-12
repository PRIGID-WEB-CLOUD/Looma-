import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  canShowVerificationStatusRow,
  canSubmitAccountDeletion,
  formatClearedCacheSize,
  formatLinkedSignInMethod,
  getSettingsRoutePath,
  hasUnsavedProfileChanges,
  isBareCountryLocation,
  normalizeHandleDraft,
  normalizeThemePreference,
  normalizeVideoAutoplay,
  parseSettingsRoute,
  resolveEffectiveTheme,
  resolveNotificationSectionState,
  sanitizeCityNeighborhoodLocation,
  shouldAutoplayVideo,
  validateHandleDraft,
  validatePasswordChangeInput,
} from './settingsLogic.ts';

test('isBareCountryLocation and sanitizeCityNeighborhoodLocation strip country names and placeholders while preserving cities', () => {
  assert.equal(isBareCountryLocation('Ghana'), true);
  assert.equal(isBareCountryLocation('United States'), true);
  assert.equal(isBareCountryLocation('US'), true);
  assert.equal(isBareCountryLocation('Nigeria'), true);
  assert.equal(isBareCountryLocation('United Kingdom'), true);
  assert.equal(isBareCountryLocation('Canada'), true);
  assert.equal(isBareCountryLocation('Accra'), false);
  assert.equal(isBareCountryLocation('East Legon, Accra'), false);
  assert.equal(isBareCountryLocation('Accra, Ghana'), false);
  assert.equal(isBareCountryLocation('Brooklyn, NY'), false);

  assert.equal(sanitizeCityNeighborhoodLocation('Ghana'), '');
  assert.equal(sanitizeCityNeighborhoodLocation('United States'), '');
  assert.equal(sanitizeCityNeighborhoodLocation('Earth'), '');
  assert.equal(sanitizeCityNeighborhoodLocation('Looma Community'), '');
  assert.equal(sanitizeCityNeighborhoodLocation('  '), '');
  assert.equal(sanitizeCityNeighborhoodLocation('San Francisco, CA'), 'San Francisco, CA');
  assert.equal(sanitizeCityNeighborhoodLocation('Osu, Accra'), 'Osu, Accra');
});

test('normalizeThemePreference and resolveEffectiveTheme support light, dark, and system', () => {
  assert.equal(normalizeThemePreference('light'), 'light');
  assert.equal(normalizeThemePreference('dark'), 'dark');
  assert.equal(normalizeThemePreference('system'), 'system');
  assert.equal(normalizeThemePreference('invalid'), 'system');
  assert.equal(normalizeThemePreference(undefined), 'system');

  assert.equal(resolveEffectiveTheme('light', true), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
});

test('normalizeHandleDraft and validateHandleDraft handle @ prefix and enforce format rules', () => {
  assert.equal(normalizeHandleDraft('  @@Maya.Lin  '), 'maya.lin');
  assert.deepEqual(validateHandleDraft('@alex_01'), {
    valid: true,
    normalized: 'alex_01',
  });
  assert.equal(validateHandleDraft('@a').valid, false);
  assert.equal(validateHandleDraft('@bad handle!').valid, false);
  assert.equal(validateHandleDraft('').valid, false);
});

test('hasUnsavedProfileChanges detects only profile field edits and ignores formatting/country placeholders', () => {
  const saved = {
    displayName: 'Alex Rivera',
    handle: 'alex.rivera',
    location: 'Ghana',
    bio: 'Design notes',
    interests: ['Design', 'Photo'],
  };

  assert.equal(
    hasUnsavedProfileChanges(
      {
        displayName: 'Alex Rivera',
        handle: '@Alex.Rivera',
        location: '',
        bio: 'Design notes',
        interests: ['Photo', 'Design'],
      },
      saved
    ),
    false
  );

  assert.equal(
    hasUnsavedProfileChanges(
      {
        ...saved,
        location: 'Accra',
      },
      saved
    ),
    true
  );

  assert.equal(
    hasUnsavedProfileChanges(
      {
        ...saved,
        location: '',
        bio: 'Updated bio',
      },
      saved
    ),
    true
  );
});

test('resolveNotificationSectionState disables sub-toggles when master is off or permission is denied/blocked', () => {
  const blocked = resolveNotificationSectionState({
    pushEnabled: true,
    permissionState: 'blocked',
  });
  assert.equal(blocked.masterChecked, false);
  assert.equal(blocked.subTogglesDisabled, true);
  assert.equal(blocked.showTurnOnBanner, true);
  assert.equal(blocked.bannerAction, 'open_settings');
  assert.equal(blocked.bannerButtonLabel, 'Open Settings');

  const denied = resolveNotificationSectionState({
    pushEnabled: true,
    permissionState: 'denied',
  });
  assert.equal(denied.masterChecked, false);
  assert.equal(denied.subTogglesDisabled, true);
  assert.equal(denied.showTurnOnBanner, true);
  assert.equal(denied.bannerAction, 'turn_on');

  const masterOff = resolveNotificationSectionState({
    pushEnabled: false,
    permissionState: 'granted',
  });
  assert.equal(masterOff.masterChecked, false);
  assert.equal(masterOff.subTogglesDisabled, true);
  assert.equal(masterOff.showTurnOnBanner, true);
  assert.equal(masterOff.bannerAction, 'turn_on');

  const activeGranted = resolveNotificationSectionState({
    pushEnabled: true,
    permissionState: 'granted',
  });
  assert.equal(activeGranted.masterChecked, true);
  assert.equal(activeGranted.subTogglesDisabled, false);
  assert.equal(activeGranted.showTurnOnBanner, false);
  assert.equal(activeGranted.bannerAction, null);
});

test('canSubmitAccountDeletion requires DELETE keyword or valid password when password provider exists', () => {
  assert.equal(
    canSubmitAccountDeletion({
      method: 'keyword',
      confirmText: 'delete',
      password: '',
      hasPasswordProvider: false,
    }),
    false
  );
  assert.equal(
    canSubmitAccountDeletion({
      method: 'keyword',
      confirmText: 'DELETE',
      password: '',
      hasPasswordProvider: false,
    }),
    true
  );
  assert.equal(
    canSubmitAccountDeletion({
      method: 'password',
      confirmText: '',
      password: '123',
      hasPasswordProvider: true,
    }),
    false
  );
  assert.equal(
    canSubmitAccountDeletion({
      method: 'password',
      confirmText: '',
      password: 'secret-password',
      hasPasswordProvider: true,
    }),
    true
  );
  assert.equal(
    canSubmitAccountDeletion({
      method: 'password',
      confirmText: '',
      password: 'secret-password',
      hasPasswordProvider: false,
    }),
    false
  );
});

test('parseSettingsRoute and getSettingsRoutePath map all Settings sub-screens cleanly', () => {
  assert.equal(parseSettingsRoute('/settings'), 'menu');
  assert.equal(parseSettingsRoute('/settings/'), 'menu');
  assert.equal(parseSettingsRoute('/settings/profile'), 'profile');
  assert.equal(parseSettingsRoute('/settings/edit-profile'), 'profile');
  assert.equal(parseSettingsRoute('/settings/security'), 'security');
  assert.equal(parseSettingsRoute('/settings/blocked-muted'), 'blocked-muted');
  assert.equal(parseSettingsRoute('/settings/appearance'), 'appearance');
  assert.equal(parseSettingsRoute('/settings/notifications'), 'notifications');
  assert.equal(parseSettingsRoute('/settings/media'), 'media');
  assert.equal(parseSettingsRoute('/settings/marketplace-region'), 'marketplace-region');
  assert.equal(parseSettingsRoute('/settings/privacy'), 'privacy');
  assert.equal(parseSettingsRoute('/settings/support'), 'support');
  assert.equal(parseSettingsRoute('/settings/report-bug'), 'report-bug');
  assert.equal(parseSettingsRoute('/settings/verification'), 'verification');
  assert.equal(parseSettingsRoute('/settings/clear-cache'), 'clear-cache');
  assert.equal(parseSettingsRoute('/settings/unknown-route'), null);
  assert.equal(parseSettingsRoute('/profile'), null);

  assert.equal(getSettingsRoutePath('menu'), '/settings');
  assert.equal(getSettingsRoutePath('profile'), '/settings/profile');
  assert.equal(getSettingsRoutePath('media'), '/settings/media');
  assert.equal(getSettingsRoutePath('clear-cache'), '/settings/clear-cache');
});

test('normalizeVideoAutoplay and shouldAutoplayVideo respect data saver and network type', () => {
  assert.equal(normalizeVideoAutoplay('wifi'), 'wifi');
  assert.equal(normalizeVideoAutoplay('always'), 'always');
  assert.equal(normalizeVideoAutoplay('never'), 'never');
  assert.equal(normalizeVideoAutoplay('invalid'), 'wifi');

  assert.equal(shouldAutoplayVideo({ videoAutoplay: 'never', dataSaver: false }), false);
  assert.equal(shouldAutoplayVideo({ videoAutoplay: 'always', dataSaver: true }), false);
  assert.equal(
    shouldAutoplayVideo({ videoAutoplay: 'always', dataSaver: false, connectionType: 'cellular' }),
    true
  );
  assert.equal(
    shouldAutoplayVideo({ videoAutoplay: 'wifi', dataSaver: false, connectionType: 'cellular' }),
    false
  );
  assert.equal(
    shouldAutoplayVideo({ videoAutoplay: 'wifi', dataSaver: false, connectionType: 'wifi' }),
    true
  );
  assert.equal(
    shouldAutoplayVideo({ videoAutoplay: 'wifi', dataSaver: false, effectiveType: '2g' }),
    false
  );
  assert.equal(
    shouldAutoplayVideo({ videoAutoplay: 'wifi', dataSaver: false, effectiveType: '4g' }),
    true
  );
});

test('validatePasswordChangeInput checks current password, length, confirmation, and difference', () => {
  assert.equal(
    validatePasswordChangeInput({ currentPassword: '', newPassword: 'NewPassword123', confirmPassword: 'NewPassword123' }).valid,
    false
  );
  assert.equal(
    validatePasswordChangeInput({ currentPassword: 'oldpassword', newPassword: 'short', confirmPassword: 'short' }).valid,
    false
  );
  assert.equal(
    validatePasswordChangeInput({ currentPassword: 'oldpassword', newPassword: 'NewPassword123', confirmPassword: 'Mismatch123' }).valid,
    false
  );
  assert.equal(
    validatePasswordChangeInput({ currentPassword: 'samepassword', newPassword: 'samepassword', confirmPassword: 'samepassword' }).valid,
    false
  );
  assert.equal(
    validatePasswordChangeInput({ currentPassword: 'oldpassword', newPassword: 'NewPassword123', confirmPassword: 'NewPassword123' }).valid,
    true
  );
});

test('formatLinkedSignInMethod, formatClearedCacheSize, canShowVerificationStatusRow, and APP_VERSION', () => {
  assert.equal(formatLinkedSignInMethod('google'), 'Google');
  assert.equal(formatLinkedSignInMethod('apple'), 'Apple');
  assert.equal(formatLinkedSignInMethod('email'), 'Email');

  assert.equal(formatClearedCacheSize(0), '0 KB');
  assert.equal(formatClearedCacheSize(512), '512 B');
  assert.equal(formatClearedCacheSize(2048), '2.0 KB');
  assert.equal(formatClearedCacheSize(1_572_864), '1.5 MB');

  assert.equal(canShowVerificationStatusRow({ isVerified: false, requestStatus: null }), true);
  assert.equal(canShowVerificationStatusRow({ isVerified: true, requestStatus: 'approved' }), false);
  assert.equal(canShowVerificationStatusRow({ isVerified: false, requestStatus: 'rejected' }), true);
  assert.equal(canShowVerificationStatusRow({ isVerified: false, requestStatus: 'more_info_required' }), true);
  assert.equal(canShowVerificationStatusRow({ isVerified: false, requestStatus: 'pending' }), true);
  assert.equal(APP_VERSION, '1.0');
});

