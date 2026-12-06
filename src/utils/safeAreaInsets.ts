import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import type { ThemeMode } from '../types/social';

export interface SafeAreaInsetsPx {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface NativeSystemBarsResult extends SafeAreaInsetsPx {
  overlaysWebView?: boolean;
  backgroundColor?: string;
}

interface CapacitorStatusBarPlugin {
  setOverlaysWebView(options: { overlay: boolean }): Promise<void>;
  setStyle(options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }): Promise<void>;
  setBackgroundColor?(options: { color: string }): Promise<void>;
  show(): Promise<void>;
}

interface LoomaSystemBarsBridgePlugin {
  configureSystemBars(options: {
    overlaysWebView?: boolean;
    style?: 'DARK' | 'LIGHT' | 'DEFAULT';
    backgroundColor?: string;
  }): Promise<NativeSystemBarsResult>;
}

function getCapacitorPlugin<T>(name: string): T | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      Plugins?: Record<string, T | undefined>;
    };
  }).Capacitor;
  return cap?.Plugins?.[name] || null;
}

export type SafeAreaResolutionAction =
  | { mode: 'web-css' }
  | { mode: 'css-env'; insets: SafeAreaInsetsPx }
  | { mode: 'capacitor-insets'; insets: SafeAreaInsetsPx }
  | { mode: 'capacitor-native-padding' };

export function formatViewportMetaContent(existingContent: string | null | undefined): string {
  const raw = (existingContent || '').trim();
  if (!raw) {
    return 'width=device-width, initial-scale=1.0, viewport-fit=cover';
  }
  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.toLowerCase().startsWith('viewport-fit='));
  parts.push('viewport-fit=cover');
  return parts.join(', ');
}

export function resolveSystemBarBackgroundColor(
  theme: ThemeMode,
  explicitBackgroundColor?: string
): string {
  const cleaned = (explicitBackgroundColor || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return theme === 'dark' ? '#020617' : '#FFFFFF';
}

export function syncDocumentSystemBarBackground(
  backgroundColor: string,
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): void {
  if (!doc) return;
  if (doc.documentElement) {
    doc.documentElement.style.backgroundColor = backgroundColor;
    doc.documentElement.style.setProperty('--looma-system-bar-bg', backgroundColor);
  }
  if (doc.body) {
    doc.body.style.backgroundColor = backgroundColor;
  }
  if (doc.head) {
    let themeMeta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = doc.createElement('meta');
      themeMeta.name = 'theme-color';
      doc.head.appendChild(themeMeta);
    }
    themeMeta.content = backgroundColor;
  }
}

export function computeAndroidZeroInsetFallback(screenMetrics?: {
  screenHeight?: number;
  availHeight?: number;
  availTop?: number;
}): { top: number; bottom: number } {
  const screenHeight =
    screenMetrics?.screenHeight ??
    (typeof window !== 'undefined' && window.screen ? window.screen.height : 852);
  const availHeight =
    screenMetrics?.availHeight ??
    (typeof window !== 'undefined' && window.screen ? window.screen.availHeight : screenHeight);
  const availTop =
    screenMetrics?.availTop ??
    (typeof window !== 'undefined' && window.screen
      ? ((window.screen as unknown as { availTop?: number }).availTop ?? 0)
      : 0);

  const safeScreenH = screenHeight > 0 ? screenHeight : 852;
  const totalDelta = Math.max(0, safeScreenH - (availHeight > 0 ? availHeight : safeScreenH));

  const topFromScreen =
    availTop > 0
      ? Math.round(availTop)
      : Math.round(Math.max(28, Math.min(48, safeScreenH * 0.042)));

  const bottomFromScreen =
    totalDelta > topFromScreen
      ? Math.min(56, Math.max(24, Math.round(totalDelta - topFromScreen)))
      : Math.round(Math.max(24, Math.min(48, safeScreenH * 0.028)));

  return {
    top: topFromScreen,
    bottom: bottomFromScreen,
  };
}

export function resolveSafeAreaResolution(params: {
  isNativeAndroid: boolean;
  measuredCssInsets: SafeAreaInsetsPx;
  nativeResult?: NativeSystemBarsResult | null;
  statusBarDisablesOverlay?: boolean;
  screenMetrics?: {
    screenHeight?: number;
    availHeight?: number;
    availTop?: number;
  };
}): SafeAreaResolutionAction {
  if (!params.isNativeAndroid) {
    return { mode: 'web-css' };
  }

  const { measuredCssInsets, nativeResult } = params;
  if (measuredCssInsets.top > 0 && measuredCssInsets.bottom > 0) {
    return { mode: 'css-env', insets: measuredCssInsets };
  }

  if (nativeResult && nativeResult.overlaysWebView === false) {
    return { mode: 'capacitor-native-padding' };
  }

  if (params.statusBarDisablesOverlay) {
    return { mode: 'capacitor-native-padding' };
  }

  const resolvedTop = Math.max(
    0,
    Math.round(measuredCssInsets.top || nativeResult?.top || 0)
  );
  const resolvedRight = Math.max(
    0,
    Math.round(measuredCssInsets.right || nativeResult?.right || 0)
  );
  const resolvedBottom = Math.max(
    0,
    Math.round(measuredCssInsets.bottom || nativeResult?.bottom || 0)
  );
  const resolvedLeft = Math.max(
    0,
    Math.round(measuredCssInsets.left || nativeResult?.left || 0)
  );

  const screenInsets = computeAndroidZeroInsetFallback(params.screenMetrics);

  return {
    mode: 'capacitor-insets',
    insets: {
      top: resolvedTop > 0 ? resolvedTop : screenInsets.top,
      right: resolvedRight,
      bottom: resolvedBottom > 0 ? resolvedBottom : screenInsets.bottom,
      left: resolvedLeft,
    },
  };
}

export function ensureViewportFitCoverMeta(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): void {
  if (!doc || !doc.head) return;

  let meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) {
    meta = doc.createElement('meta');
    meta.name = 'viewport';
    meta.content = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
    doc.head.prepend(meta);
    return;
  }

  if (!meta.content.includes('viewport-fit=cover')) {
    meta.content = formatViewportMetaContent(meta.content);
  }
}

export function measureDomSafeAreaInsets(
  doc: Document | undefined = typeof document !== 'undefined' ? document : undefined
): SafeAreaInsetsPx {
  if (!doc || !doc.body || typeof window === 'undefined') {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }

  const probe = doc.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.position = 'fixed';
  probe.style.top = '0';
  probe.style.left = '0';
  probe.style.width = '0';
  probe.style.height = '0';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.paddingTop = 'max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))';
  probe.style.paddingRight = 'max(env(safe-area-inset-right, 0px), var(--safe-area-inset-right, 0px))';
  probe.style.paddingBottom = 'max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px))';
  probe.style.paddingLeft = 'max(env(safe-area-inset-left, 0px), var(--safe-area-inset-left, 0px))';

  doc.body.appendChild(probe);
  const computed = window.getComputedStyle(probe);
  const top = Number.parseFloat(computed.paddingTop || '0') || 0;
  const right = Number.parseFloat(computed.paddingRight || '0') || 0;
  const bottom = Number.parseFloat(computed.paddingBottom || '0') || 0;
  const left = Number.parseFloat(computed.paddingLeft || '0') || 0;
  probe.remove();

  return {
    top: Math.max(0, Math.round(top)),
    right: Math.max(0, Math.round(right)),
    bottom: Math.max(0, Math.round(bottom)),
    left: Math.max(0, Math.round(left)),
  };
}

function applyRootSafeAreaCssVars(insets: SafeAreaInsetsPx): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const style = document.documentElement.style;
  style.setProperty('--safe-area-inset-top', `${insets.top}px`);
  style.setProperty('--safe-area-inset-right', `${insets.right}px`);
  style.setProperty('--safe-area-inset-bottom', `${insets.bottom}px`);
  style.setProperty('--safe-area-inset-left', `${insets.left}px`);
}

function isCapacitorAndroid(): boolean {
  try {
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      return true;
    }
  } catch {
    // Fall through to Android WebView userAgent inspection
  }

  if (typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string') {
    const ua = navigator.userAgent;
    if (/Android/i.test(ua) && (/;\s*wv\)/i.test(ua) || /Capacitor/i.test(ua))) {
      return true;
    }
  }

  return false;
}

export async function syncSystemBarsAndSafeArea(
  theme: ThemeMode,
  explicitBackgroundColor?: string
): Promise<SafeAreaResolutionAction> {
  ensureViewportFitCoverMeta();
  const resolvedBgColor = resolveSystemBarBackgroundColor(theme, explicitBackgroundColor);
  syncDocumentSystemBarBackground(resolvedBgColor);

  const isNativeAndroid = isCapacitorAndroid();
  if (!isNativeAndroid) {
    return { mode: 'web-css' };
  }

  // In Capacitor, 'DARK' style renders light-colored status/nav icons for dark backgrounds,
  // and 'LIGHT' style renders dark-colored status/nav icons for light backgrounds.
  const barStyle = theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light;

  try {
    await SystemBars.show();
    await SystemBars.setStyle({ style: barStyle });
  } catch {
    // Built-in SystemBars plugin call is best-effort
  }

  const initialMeasured = measureDomSafeAreaInsets();

  const loomaAuthPlugin = getCapacitorPlugin<LoomaSystemBarsBridgePlugin>('LoomaAuth');
  let nativeResult: NativeSystemBarsResult | null = null;
  if (loomaAuthPlugin && typeof loomaAuthPlugin.configureSystemBars === 'function') {
    try {
      nativeResult = await loomaAuthPlugin.configureSystemBars({
        style: barStyle,
        backgroundColor: resolvedBgColor,
      });
    } catch {
      nativeResult = null;
    }
  }

  const statusBarPlugin = getCapacitorPlugin<CapacitorStatusBarPlugin>('StatusBar');
  if (statusBarPlugin && typeof statusBarPlugin.setBackgroundColor === 'function') {
    try {
      await statusBarPlugin.setBackgroundColor({ color: resolvedBgColor });
    } catch {
      // Ignore if setBackgroundColor is unsupported
    }
  }

  if (initialMeasured.top > 0 && initialMeasured.bottom > 0) {
    return { mode: 'css-env', insets: initialMeasured };
  }

  const postBridgeMeasured = measureDomSafeAreaInsets();

  let statusBarDisablesOverlay = false;
  if (
    postBridgeMeasured.top === 0 &&
    postBridgeMeasured.bottom === 0 &&
    (!nativeResult || (nativeResult.top === 0 && nativeResult.bottom === 0 && nativeResult.overlaysWebView !== false)) &&
    statusBarPlugin &&
    typeof statusBarPlugin.setOverlaysWebView === 'function'
  ) {
    try {
      await statusBarPlugin.show();
      await statusBarPlugin.setStyle({ style: barStyle });
      await statusBarPlugin.setOverlaysWebView({ overlay: false });
      statusBarDisablesOverlay = true;
    } catch {
      statusBarDisablesOverlay = false;
    }
  }

  const effectiveMeasured: SafeAreaInsetsPx = {
    top: Math.max(initialMeasured.top, postBridgeMeasured.top),
    right: Math.max(initialMeasured.right, postBridgeMeasured.right),
    bottom: Math.max(initialMeasured.bottom, postBridgeMeasured.bottom),
    left: Math.max(initialMeasured.left, postBridgeMeasured.left),
  };

  const resolution = resolveSafeAreaResolution({
    isNativeAndroid,
    measuredCssInsets: effectiveMeasured,
    nativeResult,
    statusBarDisablesOverlay,
  });

  if (resolution.mode === 'capacitor-insets') {
    applyRootSafeAreaCssVars(resolution.insets);
  } else if (resolution.mode === 'capacitor-native-padding') {
    applyRootSafeAreaCssVars({ top: 0, right: 0, bottom: 0, left: 0 });
  }

  return resolution;
}
