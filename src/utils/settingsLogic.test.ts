import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canSubmitAccountDeletion,
  hasUnsavedProfileChanges,
  isBareCountryLocation,
  normalizeHandleDraft,
  normalizeThemePreference,
  resolveEffectiveTheme,
  resolveNotificationSectionState,
  sanitizeCityNeighborhoodLocation,
  validateHandleDraft,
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

  // Country name in saved profile maps cleanly to empty draft without triggering false dirty state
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

  // Actual city edit marks dirty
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

  // Bio edit marks dirty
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
  // If user does not have a password provider, password mode falls back to keyword check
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
