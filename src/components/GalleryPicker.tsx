import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  Camera,
  FolderOpen,
  Loader2,
  MoreHorizontal,
  Music,
  Play,
  Plus,
  X,
} from 'lucide-react';
import {
  checkPermission,
  getLoomaAuthNativePlugin,
  isNativePlatformRuntime,
  openPermissionSettings,
  requestPermission,
  type NativeDeviceMediaItem,
  type PermissionResult,
} from '../utils/permissions';
import { CameraCaptureModal } from './CameraCaptureModal';

export type GalleryFilter = 'all' | 'photos' | 'videos';

interface GalleryTileItem {
  id: string;
  kind: 'image' | 'video';
  name: string;
  mimeType: string;
  thumbnailUrl: string;
  durationMs: number;
  nativeUri?: string;
  file?: File;
}

interface GalleryPickerProps {
  open: boolean;
  maxSelect?: number;
  onClose: () => void;
  onConfirmFiles: (files: File[]) => void;
  onPickAudioFile: (file: File) => void;
}

function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00';
  const totalSecs = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function probeVideoDurationMs(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    const done = (val: number) => {
      video.onloadedmetadata = null;
      video.onerror = null;
      video.src = '';
      resolve(val);
    };
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration * 1000 : 0;
      done(dur);
    };
    video.onerror = () => done(0);
    video.src = objectUrl;
  });
}

async function nativeItemToFile(item: NativeDeviceMediaItem): Promise<File> {
  if (!item.uri) {
    throw new Error('Missing device media URI.');
  }
  try {
    const converted = Capacitor.convertFileSrc(item.uri);
    const res = await fetch(converted);
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size > 0) {
        return new File([blob], item.name || `media_${item.id}`, {
          type: blob.type || item.mimeType || (item.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        });
      }
    }
  } catch {
    // Fall back to base64 native reader below
  }

  const plugin = getLoomaAuthNativePlugin();
  if (plugin?.readMediaUriBase64) {
    const { base64 } = await plugin.readMediaUriBase64({ uri: item.uri });
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], item.name || `media_${item.id}`, {
      type: item.mimeType || (item.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
    });
  }

  throw new Error('Unable to read selected device media.');
}

export function GalleryPicker({
  open,
  maxSelect = 8,
  onClose,
  onConfirmFiles,
  onPickAudioFile,
}: GalleryPickerProps) {
  const isNative = isNativePlatformRuntime();
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [items, setItems] = useState<GalleryTileItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [preparingSelection, setPreparingSelection] = useState(false);
  const [mediaPermission, setMediaPermission] = useState<PermissionResult>('granted');
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [settingsHint, setSettingsHint] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  const webFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const revokeAllObjectUrls = () => {
    for (const url of objectUrlsRef.current) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    objectUrlsRef.current = [];
  };

  useEffect(() => {
    if (!open) {
      setSelectedIds([]);
      setMenuOpen(false);
      setCameraOpen(false);
      setPermissionNotice(null);
      setSettingsHint(null);
      return;
    }
    return () => {
      revokeAllObjectUrls();
    };
  }, [open]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (target && !menuRef.current?.contains(target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
    };
  }, [menuOpen]);

  const loadNativeGallery = useCallback(
    async (targetFilter: GalleryFilter, offset: number = 0, append: boolean = false) => {
      if (!isNative) return;
      const plugin = getLoomaAuthNativePlugin();
      if (!plugin?.getDeviceMedia) return;

      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setPermissionNotice(null);
      setSettingsHint(null);

      try {
        let currentStatus = await checkPermission('media');
        if (currentStatus !== 'granted') {
          currentStatus = await requestPermission('media');
        }
        setMediaPermission(currentStatus);

        if (currentStatus !== 'granted') {
          setItems([]);
          setHasMore(false);
          setPermissionNotice(
            currentStatus === 'blocked'
              ? 'Photos and videos permission is blocked in device settings.'
              : 'Allow access to your photos and videos to browse your gallery.'
          );
          return;
        }

        const res = await plugin.getDeviceMedia({
          filter: targetFilter,
          limit: 60,
          offset,
        });
        if (!res.granted) {
          const nextPerm =
            res.status === 'blocked' ? 'blocked' : 'denied';
          setMediaPermission(nextPerm);
          setPermissionNotice(
            nextPerm === 'blocked'
              ? 'Photos and videos permission is blocked in device settings.'
              : 'Allow access to your photos and videos to browse your gallery.'
          );
          setItems([]);
          setHasMore(false);
          return;
        }

        const mapped: GalleryTileItem[] = (res.items || []).map((raw) => ({
          id: `${raw.kind}_${raw.id}`,
          kind: raw.kind,
          name: raw.name,
          mimeType: raw.mimeType,
          thumbnailUrl: raw.thumbnailDataUrl || '',
          durationMs: Number(raw.durationMs || 0),
          nativeUri: raw.uri,
        }));
        setItems((prev) => (append ? [...prev, ...mapped] : mapped));
        setHasMore(Boolean(res.hasMore));
      } catch {
        setPermissionNotice('Unable to load device gallery right now.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [isNative]
  );

  useEffect(() => {
    if (!open) return;
    if (isNative) {
      void loadNativeGallery(filter, 0, false);
    }
  }, [open, filter, isNative, loadNativeGallery]);

  const displayedItems = useMemo(() => {
    if (isNative) return items;
    if (filter === 'photos') return items.filter((item) => item.kind === 'image');
    if (filter === 'videos') return items.filter((item) => item.kind === 'video');
    return items;
  }, [filter, isNative, items]);

  const itemById = useMemo(() => {
    const map = new Map<string, GalleryTileItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  if (!open) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= maxSelect) {
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleWebFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = '';
    if (fileList.length === 0) return;

    const addedTiles: GalleryTileItem[] = [];
    for (const file of fileList) {
      const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|ogv)$/i.test(file.name);
      const isImage = file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|avif)$/i.test(file.name);
      if (!isVideo && !isImage) continue;

      const url = URL.createObjectURL(file);
      objectUrlsRef.current.push(url);
      const durationMs = isVideo ? await probeVideoDurationMs(url) : 0;
      const id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      addedTiles.push({
        id,
        kind: isVideo ? 'video' : 'image',
        name: file.name,
        mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
        thumbnailUrl: url,
        durationMs,
        file,
      });
    }

    if (addedTiles.length === 0) return;

    setItems((prev) => [...addedTiles, ...prev]);
    setSelectedIds((prev) => {
      const next = [...prev];
      for (const tile of addedTiles) {
        if (next.length >= maxSelect) break;
        if (!next.includes(tile.id)) {
          next.push(tile.id);
        }
      }
      return next;
    });
  };

  const handleAudioPicked = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setMenuOpen(false);
    if (!file) return;
    onPickAudioFile(file);
    onClose();
  };

  const handleOpenSettings = async () => {
    const opened = await openPermissionSettings();
    if (!opened) {
      setSettingsHint(
        'Open your device or browser Settings to enable Photos, Videos, and Camera access, then tap Try again.'
      );
    }
  };

  const handleConfirm = async () => {
    if (selectedIds.length === 0 || preparingSelection) return;
    setPreparingSelection(true);
    setPermissionNotice(null);
    try {
      const files: File[] = [];
      for (const id of selectedIds) {
        const tile = itemById.get(id);
        if (!tile) continue;
        if (tile.file) {
          files.push(tile.file);
        } else if (tile.nativeUri) {
          const nativeFile = await nativeItemToFile({
            id: tile.id,
            uri: tile.nativeUri,
            kind: tile.kind,
            mimeType: tile.mimeType,
            name: tile.name,
            size: 0,
            dateModifiedMs: 0,
            width: 0,
            height: 0,
            durationMs: tile.durationMs,
            thumbnailDataUrl: tile.thumbnailUrl,
          });
          files.push(nativeFile);
        }
      }
      if (files.length > 0) {
        onConfirmFiles(files);
        onClose();
      }
    } catch (err) {
      setPermissionNotice(
        err instanceof Error ? err.message : 'Could not read selected media files.'
      );
    } finally {
      setPreparingSelection(false);
    }
  };

  const acceptForFilter =
    filter === 'photos'
      ? 'image/*'
      : filter === 'videos'
        ? 'video/*'
        : 'image/*,video/*';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gallery picker"
      data-testid="gallery-picker"
      className="fixed inset-0 z-[60] bg-white dark:bg-slate-950 text-slate-900 dark:text-white flex flex-col looma-safe-top looma-safe-bottom"
    >
      <input
        ref={webFileInputRef}
        type="file"
        multiple
        accept={acceptForFilter}
        onChange={(e) => void handleWebFilesSelected(e)}
        className="hidden"
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        onChange={handleAudioPicked}
        className="hidden"
      />

      {/* Top Header */}
      <header className="px-3 sm:px-4 h-14 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close gallery"
            data-testid="gallery-close-btn"
            className="min-h-[44px] min-w-[44px] -ml-1 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <h2 className="font-display text-base font-bold truncate">Gallery</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Gallery options"
              aria-expanded={menuOpen}
              data-testid="gallery-menu-btn"
              className="min-h-[40px] min-w-[40px] rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 flex items-center justify-center cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1 w-48 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-30"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-testid="gallery-audio-file-option"
                  onClick={() => audioInputRef.current?.click()}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Music className="w-4 h-4 text-cyan-500 shrink-0" aria-hidden="true" />
                  <span>Audio file</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    webFileInputRef.current?.click();
                  }}
                  className="w-full px-3.5 py-2.5 text-left text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
                  <span>Browse files</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={selectedIds.length === 0 || preparingSelection}
            onClick={() => void handleConfirm()}
            data-testid="gallery-done-btn"
            className="min-h-[38px] px-4 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {preparingSelection && (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>
              {selectedIds.length > 0 ? `Done (${selectedIds.length})` : 'Done'}
            </span>
          </button>
        </div>
      </header>

      {/* One small filter chip row only: All, Photos, Videos */}
      <div
        role="group"
        aria-label="Filter media type"
        className="px-3 py-2 border-b border-slate-100 dark:border-slate-900 flex items-center gap-2 shrink-0"
      >
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'photos', label: 'Photos' },
            { id: 'videos', label: 'Videos' },
          ] as const
        ).map((chip) => {
          const active = filter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              data-testid={`gallery-filter-${chip.id}`}
              aria-pressed={active}
              className={`min-h-[32px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                active
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable 3-column grid */}
      <div className="flex-1 overflow-y-auto">
        {permissionNotice && (
          <div
            role="status"
            data-testid="gallery-permission-banner"
            className="m-3 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 space-y-2.5"
          >
            <p className="font-medium">{permissionNotice}</p>
            {settingsHint && (
              <p className="text-amber-800 dark:text-amber-300">{settingsHint}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {(mediaPermission === 'denied' || mediaPermission === 'blocked') && (
                <button
                  type="button"
                  onClick={() => void handleOpenSettings()}
                  className="min-h-[36px] px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                >
                  Open Settings
                </button>
              )}
              {isNative && (
                <button
                  type="button"
                  onClick={() => void loadNativeGallery(filter, 0, false)}
                  className="min-h-[36px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Try again
                </button>
              )}
              <button
                type="button"
                onClick={() => webFileInputRef.current?.click()}
                className="min-h-[36px] px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Use system picker
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-[2px]">
          {/* First Tile: Camera */}
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            data-testid="gallery-camera-tile"
            className="aspect-square bg-slate-900 dark:bg-slate-900 text-white flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-slate-800 transition-colors"
          >
            <Camera className="w-7 h-7" aria-hidden="true" />
            <span className="text-xs font-semibold">Camera</span>
          </button>

          {/* Note: Live tile is intentionally hidden because no live video streaming backend exists */}

          {/* Web multi-file picker tile (also handy on Android when scoped picker is preferred) */}
          {!isNative && (
            <button
              type="button"
              onClick={() => webFileInputRef.current?.click()}
              data-testid="gallery-device-files-tile"
              className="aspect-square bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors p-2 text-center"
            >
              <Plus className="w-6 h-6 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span className="text-xs font-semibold leading-tight">
                Choose photos or videos
              </span>
            </button>
          )}

          {loading ? (
            Array.from({ length: 12 }).map((_, i) => (
              <div
                key={`skel-${i}`}
                className="aspect-square bg-slate-200 dark:bg-slate-800 animate-pulse"
              />
            ))
          ) : (
            displayedItems.map((item) => {
              const selIndex = selectedIds.indexOf(item.id);
              const isSelected = selIndex !== -1;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleSelect(item.id)}
                  aria-pressed={isSelected}
                  aria-label={`${item.kind === 'video' ? 'Video' : 'Photo'} ${item.name}${
                    isSelected ? `, selected #${selIndex + 1}` : ''
                  }`}
                  className="relative aspect-square overflow-hidden bg-slate-200 dark:bg-slate-900 cursor-pointer group"
                >
                  {item.kind === 'video' && !item.thumbnailUrl ? (
                    <div className="w-full h-full bg-slate-900 flex items-center justify-center text-white/70">
                      <Play className="w-6 h-6" aria-hidden="true" />
                    </div>
                  ) : item.kind === 'video' && item.file && item.thumbnailUrl.startsWith('blob:') ? (
                    <video
                      src={item.thumbnailUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className={`w-full h-full object-cover transition-transform ${
                        isSelected ? 'scale-95 brightness-90' : ''
                      }`}
                    />
                  ) : (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.name}
                      loading="lazy"
                      className={`w-full h-full object-cover transition-transform ${
                        isSelected ? 'scale-95 brightness-90' : ''
                      }`}
                    />
                  )}

                  {isSelected && (
                    <div className="absolute inset-0 ring-2 ring-inset ring-blue-500 pointer-events-none" />
                  )}

                  {/* Multi-select numbered badge */}
                  <div
                    className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full border-2 flex items-center justify-center text-[11px] font-bold tabular-nums shadow-sm ${
                      isSelected
                        ? 'bg-blue-600 border-white text-white'
                        : 'bg-black/35 border-white/85 text-transparent'
                    }`}
                  >
                    {isSelected ? selIndex + 1 : ''}
                  </div>

                  {/* Video duration badge */}
                  {item.kind === 'video' && item.durationMs > 0 && (
                    <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold tabular-nums flex items-center gap-0.5">
                      <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                      <span>{formatDurationMs(item.durationMs)}</span>
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {isNative && hasMore && !loading && (
          <div className="p-4 flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadNativeGallery(filter, items.length, true)}
              className="min-h-[40px] px-4 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {loadingMore ? 'Loading more...' : 'Load more media'}
            </button>
          </div>
        )}
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptureFile={(file) => {
          onConfirmFiles([file]);
          onClose();
        }}
      />
    </div>
  );
}
