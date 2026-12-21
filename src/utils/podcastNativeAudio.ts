import { isNativePlatformRuntime } from './permissions';

export type PodcastAudioRoute = 'speaker' | 'earpiece';

interface LoomaPodcastNativePlugin {
  startPodcastAudioService?: (options: {
    roomTitle: string;
    hostName: string;
    isSpeaker: boolean;
    isMuted: boolean;
    audioRoute: PodcastAudioRoute;
  }) => Promise<{ active: boolean }>;
  updatePodcastAudioService?: (options: {
    roomTitle: string;
    hostName: string;
    isSpeaker: boolean;
    isMuted: boolean;
    audioRoute: PodcastAudioRoute;
  }) => Promise<{ active: boolean }>;
  stopPodcastAudioService?: () => Promise<{ active: boolean }>;
  setPodcastAudioRoute?: (options: {
    route: PodcastAudioRoute;
  }) => Promise<{ route: PodcastAudioRoute; applied: boolean }>;
}

function getPodcastNativePlugin(): LoomaPodcastNativePlugin | null {
  if (!isNativePlatformRuntime() || typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      Plugins?: Record<string, unknown>;
      isPluginAvailable?: (name: string) => boolean;
      registerPlugin?: <T>(name: string) => T;
    };
  }).Capacitor;
  const existing = cap?.Plugins?.LoomaAuth as LoomaPodcastNativePlugin | undefined;
  if (existing && typeof existing === 'object') {
    return existing;
  }
  if (cap?.isPluginAvailable?.('LoomaAuth') && typeof cap.registerPlugin === 'function') {
    return cap.registerPlugin<LoomaPodcastNativePlugin>('LoomaAuth');
  }
  return null;
}

export async function startNativePodcastAudioService(options: {
  roomTitle: string;
  hostName: string;
  isSpeaker: boolean;
  isMuted: boolean;
  audioRoute: PodcastAudioRoute;
}): Promise<boolean> {
  const plugin = getPodcastNativePlugin();
  if (!plugin?.startPodcastAudioService) return false;
  try {
    const res = await plugin.startPodcastAudioService(options);
    return Boolean(res?.active);
  } catch {
    return false;
  }
}

export async function updateNativePodcastAudioService(options: {
  roomTitle: string;
  hostName: string;
  isSpeaker: boolean;
  isMuted: boolean;
  audioRoute: PodcastAudioRoute;
}): Promise<boolean> {
  const plugin = getPodcastNativePlugin();
  if (!plugin?.updatePodcastAudioService) return false;
  try {
    const res = await plugin.updatePodcastAudioService(options);
    return Boolean(res?.active);
  } catch {
    return false;
  }
}

export async function stopNativePodcastAudioService(): Promise<void> {
  const plugin = getPodcastNativePlugin();
  if (!plugin?.stopPodcastAudioService) return;
  try {
    await plugin.stopPodcastAudioService();
  } catch {
    // Best-effort cleanup
  }
}

export async function setNativePodcastAudioRoute(
  route: PodcastAudioRoute
): Promise<boolean> {
  const plugin = getPodcastNativePlugin();
  if (!plugin?.setPodcastAudioRoute) return false;
  try {
    const res = await plugin.setPodcastAudioRoute({ route });
    return Boolean(res?.applied);
  } catch {
    return false;
  }
}
