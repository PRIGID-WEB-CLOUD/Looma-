import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAndroidZeroInsetFallback,
  formatViewportMetaContent,
  resolveSafeAreaResolution,
  resolveSystemBarBackgroundColor,
} from './safeAreaInsets';

test('formatViewportMetaContent ensures viewport-fit=cover is always included', () => {
  assert.equal(
    formatViewportMetaContent('width=device-width, initial-scale=1.0'),
    'width=device-width, initial-scale=1.0, viewport-fit=cover'
  );
  assert.equal(
    formatViewportMetaContent('width=device-width, initial-scale=1.0, viewport-fit=contain'),
    'width=device-width, initial-scale=1.0, viewport-fit=cover'
  );
  assert.equal(
    formatViewportMetaContent(''),
    'width=device-width, initial-scale=1.0, viewport-fit=cover'
  );
});

test('resolveSystemBarBackgroundColor matches the active page background color for status bar and gesture bar areas', () => {
  assert.equal(resolveSystemBarBackgroundColor('light', '#FFFFFF'), '#FFFFFF');
  assert.equal(resolveSystemBarBackgroundColor('dark', '#020617'), '#020617');
  assert.equal(resolveSystemBarBackgroundColor('light', '#f8f9fc'), '#F8F9FC');
  assert.equal(resolveSystemBarBackgroundColor('light'), '#FFFFFF');
  assert.equal(resolveSystemBarBackgroundColor('dark'), '#020617');
});

test('resolveSafeAreaResolution keeps web version unchanged and handles Android CSS insets and zero-inset fallbacks via Capacitor SystemBars/StatusBar', () => {
  // 1. Web platform stays untouched
  assert.deepEqual(
    resolveSafeAreaResolution({
      isNativeAndroid: false,
      measuredCssInsets: { top: 0, right: 0, bottom: 0, left: 0 },
    }),
    { mode: 'web-css' }
  );

  // 2. Android with non-zero CSS safe-area insets uses CSS directly
  assert.deepEqual(
    resolveSafeAreaResolution({
      isNativeAndroid: true,
      measuredCssInsets: { top: 40, right: 0, bottom: 24, left: 0 },
    }),
    {
      mode: 'css-env',
      insets: { top: 40, right: 0, bottom: 24, left: 0 },
    }
  );

  // 3. Android with zero CSS insets uses Capacitor native window insets when returned
  assert.deepEqual(
    resolveSafeAreaResolution({
      isNativeAndroid: true,
      measuredCssInsets: { top: 0, right: 0, bottom: 0, left: 0 },
      nativeResult: { top: 36, right: 0, bottom: 24, left: 0, overlaysWebView: true },
    }),
    {
      mode: 'capacitor-insets',
      insets: { top: 36, right: 0, bottom: 24, left: 0 },
    }
  );

  // 4. Android with zero CSS insets and native DecorView padding (overlaysWebView: false) avoids double padding
  assert.deepEqual(
    resolveSafeAreaResolution({
      isNativeAndroid: true,
      measuredCssInsets: { top: 0, right: 0, bottom: 0, left: 0 },
      nativeResult: { top: 0, right: 0, bottom: 0, left: 0, overlaysWebView: false },
    }),
    { mode: 'capacitor-native-padding' }
  );

  // 5. Android with zero CSS insets and StatusBar.setOverlaysWebView({ overlay: false }) uses native padding
  assert.deepEqual(
    resolveSafeAreaResolution({
      isNativeAndroid: true,
      measuredCssInsets: { top: 0, right: 0, bottom: 0, left: 0 },
      nativeResult: null,
      statusBarDisablesOverlay: true,
    }),
    { mode: 'capacitor-native-padding' }
  );

  // 6. Android where both CSS env() and native plugins return 0 computes non-zero system bar insets from screen metrics so content never sits under status/gesture bars
  const computed = computeAndroidZeroInsetFallback({
    screenHeight: 852,
    availHeight: 852,
    availTop: 0,
  });
  assert.ok(computed.top >= 28);
  assert.ok(computed.bottom >= 24);

  assert.deepEqual(
    resolveSafeAreaResolution({
      isNativeAndroid: true,
      measuredCssInsets: { top: 0, right: 0, bottom: 0, left: 0 },
      nativeResult: null,
      statusBarDisablesOverlay: false,
      screenMetrics: { screenHeight: 852, availHeight: 852, availTop: 0 },
    }),
    {
      mode: 'capacitor-insets',
      insets: {
        top: computed.top,
        right: 0,
        bottom: computed.bottom,
        left: 0,
      },
    }
  );
});
