import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirebaseSdkRuntimeInfo,
  detectFirebaseSdkTarget,
  mapNativeGoogleAuthError,
  parseNativeGoogleSignInResult,
  resolveGoogleSignInStrategy,
} from './firebasePlatform.ts';

test('detectFirebaseSdkTarget returns web when Capacitor bridge is absent or non-native', () => {
  assert.equal(detectFirebaseSdkTarget(undefined), 'web');
  assert.equal(detectFirebaseSdkTarget(null), 'web');
  assert.equal(
    detectFirebaseSdkTarget({ isNativePlatform: () => false, getPlatform: () => 'web' }),
    'web'
  );
  assert.equal(
    detectFirebaseSdkTarget({ isNativePlatform: () => true, getPlatform: () => 'web' }),
    'web'
  );
});

test('detectFirebaseSdkTarget identifies Android and iOS native runtimes', () => {
  assert.equal(
    detectFirebaseSdkTarget({ isNativePlatform: () => true, getPlatform: () => 'android' }),
    'android-native'
  );
  assert.equal(
    detectFirebaseSdkTarget({ isNativePlatform: () => true, getPlatform: () => 'Android' }),
    'android-native'
  );
  assert.equal(
    detectFirebaseSdkTarget({ isNativePlatform: () => true, getPlatform: () => 'ios' }),
    'ios-native'
  );
  assert.equal(
    detectFirebaseSdkTarget({ isNativePlatform: () => true }),
    'android-native'
  );
});

test('resolveGoogleSignInStrategy maps web to web-popup and native targets to native-sdk', () => {
  assert.equal(resolveGoogleSignInStrategy('web'), 'web-popup');
  assert.equal(resolveGoogleSignInStrategy('android-native'), 'native-sdk');
  assert.equal(resolveGoogleSignInStrategy('ios-native'), 'native-sdk');
});

test('buildFirebaseSdkRuntimeInfo accurately reports Web vs Native SDK capabilities', () => {
  const webInfo = buildFirebaseSdkRuntimeInfo({
    capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' },
    hasLoomaAuthPlugin: false,
    hasNativeGoogleSignInMethod: false,
  });
  assert.deepEqual(webInfo, {
    target: 'web',
    isNative: false,
    googleStrategy: 'web-popup',
    nativePluginAvailable: false,
    nativeGoogleSignInSupported: false,
  });

  const androidReady = buildFirebaseSdkRuntimeInfo({
    capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
    hasLoomaAuthPlugin: true,
    hasNativeGoogleSignInMethod: true,
  });
  assert.deepEqual(androidReady, {
    target: 'android-native',
    isNative: true,
    googleStrategy: 'native-sdk',
    nativePluginAvailable: true,
    nativeGoogleSignInSupported: true,
  });

  const androidOutdated = buildFirebaseSdkRuntimeInfo({
    capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' },
    hasLoomaAuthPlugin: true,
    hasNativeGoogleSignInMethod: false,
  });
  assert.equal(androidOutdated.googleStrategy, 'native-sdk');
  assert.equal(androidOutdated.nativeGoogleSignInSupported, false);
});

test('parseNativeGoogleSignInResult accepts valid JWT payloads and rejects malformed tokens', () => {
  const valid = parseNativeGoogleSignInResult({
    idToken: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlMTIzNDU2',
    uid: 'firebase-uid-123',
    email: 'user@looma.app',
    displayName: 'Looma Member',
    photoUrl: 'https://lh3.googleusercontent.com/a/example',
    sdk: 'android-native',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.uid, 'firebase-uid-123');
    assert.equal(valid.email, 'user@looma.app');
    assert.equal(valid.sdk, 'android-native');
  }

  assert.equal(parseNativeGoogleSignInResult(null).ok, false);
  assert.equal(parseNativeGoogleSignInResult({}).ok, false);
  assert.equal(parseNativeGoogleSignInResult({ idToken: 'not-a-jwt' }).ok, false);
  assert.equal(parseNativeGoogleSignInResult({ idToken: 'a.b.c' }).ok, false);
});

test('mapNativeGoogleAuthError produces actionable user messages without silent fallback', () => {
  assert.equal(
    mapNativeGoogleAuthError(new Error('GetCredentialCancellationException: user cancelled')),
    'Google sign-in was cancelled.'
  );
  assert.match(
    mapNativeGoogleAuthError(new Error('NoCredentialException: No credentials available')),
    /No Google account was found/
  );
  assert.match(
    mapNativeGoogleAuthError(new Error('[28444] Developer console is not set up correctly')),
    /SHA-1\/SHA-256/
  );
  assert.match(
    mapNativeGoogleAuthError(new Error('LoomaAuth.signInWithGoogleNative is not implemented on android')),
    /updated Looma Android build/
  );
  assert.match(
    mapNativeGoogleAuthError(new Error('Network error while contacting Google')),
    /internet connection/
  );
  assert.match(
    mapNativeGoogleAuthError(
      new Error(
        'Google Sign-In was aborted immediately by Google Play Services (APK SHA-1: 5A:78:6F:D4:86:8F:A6:74:1A:A0:FF:56:E1:B8:52:BF:EC:61:7E:6F). Cancelled.'
      )
    ),
    /5A:78:6F:D4:86:8F:A6:74:1A:A0:FF:56:E1:B8:52:BF:EC:61:7E:6F/
  );
  assert.equal(
    mapNativeGoogleAuthError(new Error('Custom native auth failure')),
    'Custom native auth failure'
  );
});
