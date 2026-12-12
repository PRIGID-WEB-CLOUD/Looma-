import { Capacitor } from '@capacitor/core';
import { PushNotifications, type Token, type PushNotificationSchema } from '@capacitor/push-notifications';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import {
  checkPermission,
  clearNativeIncomingCallNotification,
  isNativePlatformRuntime,
  openPermissionSettings,
  requestPermission,
  triggerNativeIncomingCallNotification,
} from '../utils/permissions';

export type PushPermissionState =
  | 'default'
  | 'granted'
  | 'denied'
  | 'blocked'
  | 'unsupported';

let cachedNativeNotificationState: PushPermissionState | null = null;
let pushListenersInitialized = false;
let lastRegisteredUid = '';
let lastSavedPushToken = '';

export function getPushPermissionState(): PushPermissionState {
  if (typeof window === 'undefined') {
    return 'unsupported';
  }
  if (isNativePlatformRuntime() && cachedNativeNotificationState) {
    return cachedNativeNotificationState;
  }
  if (!('Notification' in window)) {
    return isNativePlatformRuntime() ? 'default' : 'unsupported';
  }
  if (window.Notification.permission === 'denied') {
    return 'blocked';
  }
  return window.Notification.permission;
}

export async function syncNativePushPermissionState(): Promise<PushPermissionState> {
  if (typeof window === 'undefined') {
    return 'unsupported';
  }
  if (!isNativePlatformRuntime()) {
    return getPushPermissionState();
  }
  try {
    const nativeRes = await checkPermission('notifications');
    if (nativeRes === 'granted') {
      cachedNativeNotificationState = 'granted';
      return 'granted';
    }
    if (nativeRes === 'blocked') {
      cachedNativeNotificationState = 'blocked';
      return 'blocked';
    }
    const status = await PushNotifications.checkPermissions();
    const state: PushPermissionState =
      status.receive === 'granted'
        ? 'granted'
        : status.receive === 'denied'
          ? 'denied'
          : 'default';
    cachedNativeNotificationState = state;
    return state;
  } catch {
    return cachedNativeNotificationState || 'default';
  }
}

export async function requestPushPermission(): Promise<PushPermissionState> {
  if (typeof window === 'undefined') {
    return 'unsupported';
  }

  if (isNativePlatformRuntime()) {
    const res = await requestPermission('notifications');
    const state: PushPermissionState =
      res === 'granted'
        ? 'granted'
        : res === 'blocked'
          ? 'blocked'
          : 'denied';
    cachedNativeNotificationState = state;
    return state;
  }

  if (!('Notification' in window)) {
    return 'unsupported';
  }

  const res = await requestPermission('notifications');
  if (res === 'granted') return 'granted';
  if (res === 'blocked') return 'blocked';
  return 'denied';
}

export async function openNotificationAppSettings(): Promise<boolean> {
  return openPermissionSettings();
}

function makeTokenDocId(token: string): string {
  let hash = 0;
  for (let i = 0; i < token.length; i++) {
    hash = (hash * 31 + token.charCodeAt(i)) | 0;
  }
  const platform =
    typeof Capacitor?.getPlatform === 'function' ? Capacitor.getPlatform() : 'native';
  return `tok_${platform}_${Math.abs(hash).toString(36)}`;
}

async function saveDevicePushToken(uid: string, tokenValue: string): Promise<void> {
  const cleanToken = tokenValue.trim();
  if (!uid || cleanToken.length < 10 || lastSavedPushToken === `${uid}:${cleanToken}`) {
    return;
  }
  const platformRaw =
    typeof Capacitor?.getPlatform === 'function' ? Capacitor.getPlatform() : 'web';
  const platform =
    platformRaw === 'android' || platformRaw === 'ios' ? platformRaw : 'web';
  try {
    const docId = makeTokenDocId(cleanToken);
    await setDoc(doc(db, 'users', uid, 'pushTokens', docId), {
      token: cleanToken,
      platform,
      updatedAt: serverTimestamp(),
    });
    lastSavedPushToken = `${uid}:${cleanToken}`;
  } catch {
    // Non-fatal push token sync failure
  }
}

export async function registerUserPushNotifications(uid: string): Promise<void> {
  if (!uid || typeof window === 'undefined') return;
  if (!isNativePlatformRuntime()) return;

  const perm = await requestPermission('notifications');
  cachedNativeNotificationState =
    perm === 'granted' ? 'granted' : 'denied';
  if (perm !== 'granted') return;

  lastRegisteredUid = uid;

  if (!pushListenersInitialized) {
    pushListenersInitialized = true;
    try {
      await PushNotifications.addListener('registration', (token: Token) => {
        if (lastRegisteredUid && token?.value) {
          void saveDevicePushToken(lastRegisteredUid, token.value);
        }
      });

      await PushNotifications.addListener(
        'pushNotificationReceived',
        (notification: PushNotificationSchema) => {
          const data = (notification.data || {}) as Record<string, unknown>;
          if (data.type === 'call') {
            const callStatus = String(data.status || '');
            if (callStatus === 'ringing') {
              void triggerNativeIncomingCallNotification({
                callId: String(data.callId || ''),
                callerName: String(data.callerName || notification.title || 'Incoming call'),
                callType: data.isAudioOnly === 'true' || data.isAudioOnly === true ? 'Voice call' : 'Video call',
              });
            } else if (
              callStatus === 'cancelled' ||
              callStatus === 'no_answer' ||
              callStatus === 'ended' ||
              callStatus === 'declined'
            ) {
              void clearNativeIncomingCallNotification();
            }
          }
        }
      );
    } catch {
      // Ignore if listener API is unavailable on non-native web runtime
    }
  }

  try {
    await PushNotifications.register();
  } catch {
    // Ignore registration errors when FCM plugin isn't configured in dev/emulator
  }
}

export function dispatchBrowserPush(title: string, body: string): boolean {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    window.Notification.permission !== 'granted'
  ) {
    return false;
  }
  const tag = `looma-${Date.now()}`;
  try {
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready
        .then((registration) =>
          registration.showNotification(title, {
            body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag,
            data: { url: '/' },
          })
        )
        .catch(() => {
          new window.Notification(title, { body, tag, icon: '/pwa-192x192.png' });
        });
      return true;
    }
    new window.Notification(title, { body, tag, icon: '/pwa-192x192.png' });
    return true;
  } catch {
    return false;
  }
}
