import { useState, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera } from '@capacitor/camera';
import { Geolocation } from '@capacitor/geolocation';
import { PushNotifications } from '@capacitor/push-notifications';
import { VoiceRecorder } from 'capacitor-voice-recorder';

export type PermissionType =
  | 'camera'
  | 'microphone'
  | 'location'
  | 'notifications'
  | 'media';

export type PermissionResult = 'granted' | 'denied' | 'blocked';

export interface NativeDeviceMediaItem {
  id: string;
  uri: string;
  kind: 'image' | 'video';
  mimeType: string;
  name: string;
  size: number;
  dateModifiedMs: number;
  width: number;
  height: number;
  durationMs: number;
  thumbnailDataUrl: string;
}

interface LoomaAuthNativePlugin {
  checkPermissionsState?: () => Promise<Record<string, string>>;
  ensurePermissions?: (options: {
    permissions: PermissionType[];
  }) => Promise<Record<string, string>>;
  openAppSettings?: () => Promise<void>;
  getDeviceMedia?: (options: {
    filter: 'all' | 'photos' | 'videos';
    limit?: number;
    offset?: number;
  }) => Promise<{
    granted: boolean;
    status: string;
    items: NativeDeviceMediaItem[];
    hasMore: boolean;
  }>;
  readMediaUriBase64?: (options: { uri: string }) => Promise<{ base64: string }>;
  showIncomingCallNotification?: (options: {
    callId: string;
    callerName: string;
    callType: string;
  }) => Promise<void>;
  cancelIncomingCallNotification?: () => Promise<void>;
}

interface CapacitorBridgeWindow {
  isNativePlatform?: () => boolean;
  isPluginAvailable?: (name: string) => boolean;
  registerPlugin?: <T>(name: string) => T;
  Plugins?: Record<string, unknown>;
}

const WEB_ATTEMPTED_STORAGE_KEY = 'looma_permission_attempted_v1';

function readAttemptedMap(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(WEB_ATTEMPTED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function markPermissionAttempted(type: PermissionType): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readAttemptedMap();
    current[type] = true;
    window.localStorage.setItem(WEB_ATTEMPTED_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage write error
  }
}

function wasPermissionAttempted(type: PermissionType): boolean {
  return Boolean(readAttemptedMap()[type]);
}

export function isNativePlatformRuntime(): boolean {
  try {
    if (typeof Capacitor?.isNativePlatform === 'function' && Capacitor.isNativePlatform()) {
      return true;
    }
  } catch {
    // Fall back to window bridge check
  }
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: CapacitorBridgeWindow }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

export function getLoomaAuthNativePlugin(): LoomaAuthNativePlugin | null {
  if (!isNativePlatformRuntime() || typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorBridgeWindow }).Capacitor;
  const existing = cap?.Plugins?.LoomaAuth as LoomaAuthNativePlugin | undefined;
  if (existing && typeof existing === 'object') {
    return existing;
  }
  if (cap?.isPluginAvailable?.('LoomaAuth') && typeof cap.registerPlugin === 'function') {
    return cap.registerPlugin<LoomaAuthNativePlugin>('LoomaAuth');
  }
  return null;
}

export function normalizePluginPermissionState(
  rawState: string | boolean | undefined | null,
  afterRequest: boolean,
  type: PermissionType
): PermissionResult {
  if (rawState === true) return 'granted';
  if (rawState === false) {
    return afterRequest || wasPermissionAttempted(type) ? 'denied' : 'denied';
  }
  const normalized = String(rawState || '').trim().toLowerCase();
  if (normalized === 'granted' || normalized === 'limited') {
    return 'granted';
  }
  if (normalized === 'blocked' || normalized === 'denied-permanently') {
    return 'blocked';
  }
  if (normalized === 'prompt-with-rationale') {
    return 'denied';
  }
  if (normalized === 'denied') {
    if (afterRequest && wasPermissionAttempted(type)) {
      return 'blocked';
    }
    return 'denied';
  }
  return 'denied';
}

async function queryWebPermissionAPI(name: string): Promise<PermissionState | null> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return null;
  }
  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    return status.state;
  } catch {
    return null;
  }
}

export async function checkPermission(type: PermissionType): Promise<PermissionResult> {
  if (isNativePlatformRuntime()) {
    const loomaPlugin = getLoomaAuthNativePlugin();
    if (loomaPlugin?.checkPermissionsState) {
      try {
        const states = await loomaPlugin.checkPermissionsState();
        const val = states?.[type];
        if (val === 'granted' || val === 'denied' || val === 'blocked') {
          return val;
        }
      } catch {
        // Fall through to official Capacitor plugin check
      }
    }

    try {
      if (type === 'camera') {
        const res = await Camera.checkPermissions();
        return normalizePluginPermissionState(res.camera, false, 'camera');
      }
      if (type === 'media') {
        const res = await Camera.checkPermissions();
        return normalizePluginPermissionState(res.photos, false, 'media');
      }
      if (type === 'microphone') {
        const res = await VoiceRecorder.hasAudioRecordingPermission();
        return res.value ? 'granted' : 'denied';
      }
      if (type === 'location') {
        const res = await Geolocation.checkPermissions();
        const state = res.location === 'granted' ? 'granted' : res.coarseLocation;
        return normalizePluginPermissionState(state, false, 'location');
      }
      if (type === 'notifications') {
        const res = await PushNotifications.checkPermissions();
        return normalizePluginPermissionState(res.receive, false, 'notifications');
      }
    } catch {
      return 'denied';
    }
  }

  // Web fallback
  if (type === 'media') {
    return 'granted';
  }
  if (type === 'notifications') {
    if (typeof Notification === 'undefined') return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'blocked';
    return 'denied';
  }
  if (type === 'camera' || type === 'microphone') {
    const state = await queryWebPermissionAPI(type);
    if (state === 'granted') return 'granted';
    if (state === 'denied') return 'blocked';
    return 'denied';
  }
  if (type === 'location') {
    const state = await queryWebPermissionAPI('geolocation');
    if (state === 'granted') return 'granted';
    if (state === 'denied') return 'blocked';
    return 'denied';
  }
  return 'denied';
}

export async function requestPermission(type: PermissionType): Promise<PermissionResult> {
  if (isNativePlatformRuntime()) {
    const hadPriorAttempt = wasPermissionAttempted(type);
    markPermissionAttempted(type);

    try {
      if (type === 'camera') {
        const res = await Camera.requestPermissions({ permissions: ['camera'] });
        if (res.camera === 'granted' || res.camera === 'limited') return 'granted';
      } else if (type === 'media') {
        const res = await Camera.requestPermissions({ permissions: ['photos'] });
        if (res.photos === 'granted' || res.photos === 'limited') return 'granted';
      } else if (type === 'microphone') {
        const res = await VoiceRecorder.requestAudioRecordingPermission();
        if (res.value) return 'granted';
      } else if (type === 'location') {
        const res = await Geolocation.requestPermissions();
        if (res.location === 'granted' || res.coarseLocation === 'granted') {
          return 'granted';
        }
      } else if (type === 'notifications') {
        const res = await PushNotifications.requestPermissions();
        if (res.receive === 'granted') return 'granted';
      }
    } catch {
      // Fall through to LoomaAuth native plugin to evaluate exact rationale/blocked state
    }

    const loomaPlugin = getLoomaAuthNativePlugin();
    if (loomaPlugin?.ensurePermissions) {
      try {
        const states = await loomaPlugin.ensurePermissions({ permissions: [type] });
        const raw = String(states?.[type] || '').toLowerCase();
        if (raw === 'granted') return 'granted';
        if (raw === 'blocked') return 'blocked';
        return hadPriorAttempt ? 'blocked' : 'denied';
      } catch {
        return hadPriorAttempt ? 'blocked' : 'denied';
      }
    }

    return hadPriorAttempt ? 'blocked' : 'denied';
  }

  // Web fallback
  markPermissionAttempted(type);

  if (type === 'media') {
    return 'granted';
  }

  if (type === 'notifications') {
    if (typeof Notification === 'undefined') return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'blocked';
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') return 'granted';
      if (result === 'denied') return 'blocked';
      return 'denied';
    } catch {
      return 'denied';
    }
  }

  if (type === 'camera' || type === 'microphone') {
    const preState = await queryWebPermissionAPI(type);
    if (preState === 'denied') return 'blocked';
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'denied';
    }
    try {
      const constraints =
        type === 'camera' ? { video: true, audio: false } : { audio: true, video: false };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return 'granted';
    } catch (err) {
      const postState = await queryWebPermissionAPI(type);
      if (postState === 'denied') return 'blocked';
      const errName =
        err && typeof err === 'object' && 'name' in err
          ? String((err as { name?: unknown }).name || '')
          : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        return 'denied';
      }
      return 'denied';
    }
  }

  if (type === 'location') {
    const preState = await queryWebPermissionAPI('geolocation');
    if (preState === 'denied') return 'blocked';
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return 'denied';
    }
    return new Promise<PermissionResult>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => resolve('granted'),
        async (err) => {
          const postState = await queryWebPermissionAPI('geolocation');
          if (postState === 'denied') {
            resolve('blocked');
            return;
          }
          if (err.code === 1) {
            resolve('denied');
            return;
          }
          resolve('denied');
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      );
    });
  }

  return 'denied';
}

export async function openPermissionSettings(): Promise<boolean> {
  const plugin = getLoomaAuthNativePlugin();
  if (plugin?.openAppSettings) {
    try {
      await plugin.openAppSettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function triggerNativeIncomingCallNotification(options: {
  callId: string;
  callerName: string;
  callType: string;
}): Promise<void> {
  const plugin = getLoomaAuthNativePlugin();
  if (plugin?.showIncomingCallNotification) {
    try {
      await plugin.showIncomingCallNotification(options);
    } catch {
      // Best-effort native call ring notification
    }
  }
}

export async function clearNativeIncomingCallNotification(): Promise<void> {
  const plugin = getLoomaAuthNativePlugin();
  if (plugin?.cancelIncomingCallNotification) {
    try {
      await plugin.cancelIncomingCallNotification();
    } catch {
      // Best-effort cancel
    }
  }
}

export function getPermissionCopy(
  type: PermissionType,
  status: PermissionResult
): {
  title: string;
  message: string;
  actionLabel: 'Try again' | 'Open Settings' | null;
} {
  const labels: Record<PermissionType, { name: string; purpose: string }> = {
    microphone: {
      name: 'Microphone',
      purpose: 'Microphone access is needed for calls and voice messages.',
    },
    camera: {
      name: 'Camera',
      purpose: 'Camera access is needed for video calls and capturing stories or posts.',
    },
    location: {
      name: 'Location',
      purpose: 'Location access is needed to find nearby listings and map directions.',
    },
    notifications: {
      name: 'Notifications',
      purpose: 'Notification access is needed to alert you about incoming calls and messages.',
    },
    media: {
      name: 'Photos and media',
      purpose: 'Media access is needed to attach photos, videos, and audio files.',
    },
  };

  const entry = labels[type];
  if (status === 'granted') {
    return {
      title: `${entry.name} enabled`,
      message: '',
      actionLabel: null,
    };
  }
  if (status === 'blocked') {
    return {
      title: `${entry.name} access was denied`,
      message: `${entry.purpose} Enable ${entry.name.toLowerCase()} access in Settings to continue.`,
      actionLabel: 'Open Settings',
    };
  }
  return {
    title: `${entry.name} access was denied`,
    message: entry.purpose,
    actionLabel: 'Try again',
  };
}

export function usePermissions() {
  const [statuses, setStatuses] = useState<Partial<Record<PermissionType, PermissionResult>>>({});

  const check = useCallback(async (type: PermissionType): Promise<PermissionResult> => {
    const res = await checkPermission(type);
    setStatuses((prev) => ({ ...prev, [type]: res }));
    return res;
  }, []);

  const request = useCallback(async (type: PermissionType): Promise<PermissionResult> => {
    const res = await requestPermission(type);
    setStatuses((prev) => ({ ...prev, [type]: res }));
    return res;
  }, []);

  return {
    statuses,
    checkPermission: check,
    requestPermission: request,
    openSettings: openPermissionSettings,
  };
}
