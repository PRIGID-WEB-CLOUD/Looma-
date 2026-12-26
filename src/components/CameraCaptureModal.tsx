import { useEffect, useRef, useState } from 'react';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Camera, RefreshCw, Square, Video, X } from 'lucide-react';
import {
  isNativePlatformRuntime,
  openPermissionSettings,
  requestPermission,
  type PermissionResult,
} from '../utils/permissions';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCaptureFile: (file: File) => void;
}

async function dataUrlToFile(dataUrl: string, format: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const safeExt = format.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  const mime = blob.type || `image/${safeExt === 'jpg' ? 'jpeg' : safeExt}`;
  return new File([blob], `camera_${Date.now()}.${safeExt}`, { type: mime });
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function CameraCaptureModal({
  open,
  onClose,
  onCaptureFile,
}: CameraCaptureModalProps) {
  const [captureMode, setCaptureMode] = useState<'photo' | 'video'>('photo');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [permissionState, setPermissionState] = useState<PermissionResult>('granted');
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [ready, setReady] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopStream = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    chunksRef.current = [];
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setRecording(false);
    setRecordSeconds(0);
    setReady(false);
  };

  const startLiveCamera = async (
    mode: 'photo' | 'video',
    facing: 'environment' | 'user'
  ) => {
    stopStream();
    setPermissionError(null);
    setSettingsNotice(null);

    const camPerm = await requestPermission('camera');
    setPermissionState(camPerm);
    if (camPerm !== 'granted') {
      setPermissionError(
        camPerm === 'blocked'
          ? 'Camera access is blocked in settings. Enable Camera access to take photos or record video.'
          : 'Camera permission is required to take photos or record video.'
      );
      return;
    }

    if (mode === 'video') {
      const micPerm = await requestPermission('microphone');
      if (micPerm !== 'granted') {
        setPermissionState(micPerm);
        setPermissionError(
          micPerm === 'blocked'
            ? 'Microphone access is blocked in settings. Enable Microphone access to record video with audio.'
            : 'Microphone permission is required to record video with sound.'
        );
        return;
      }
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPermissionError('Live camera preview is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing },
        audio: mode === 'video',
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        void videoRef.current.play().catch(() => {});
      }
      setReady(true);
    } catch (err) {
      setPermissionState('denied');
      setPermissionError(
        err instanceof Error
          ? err.message
          : 'Unable to start camera. Check your device permissions and try again.'
      );
    }
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      return;
    }
    void startLiveCamera(captureMode, facingMode);
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, captureMode, facingMode]);

  if (!open) return null;

  const handleNativePhotoFallback = async () => {
    if (!isNativePlatformRuntime()) return;
    try {
      const camPerm = await requestPermission('camera');
      setPermissionState(camPerm);
      if (camPerm !== 'granted') {
        setPermissionError('Camera permission is required to capture photos.');
        return;
      }
      const photo = await CapacitorCamera.getPhoto({
        quality: 90,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      });
      if (photo.dataUrl) {
        const file = await dataUrlToFile(photo.dataUrl, photo.format || 'jpeg');
        stopStream();
        onCaptureFile(file);
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (!msg.includes('cancel')) {
        setPermissionError('Could not capture photo from native camera.');
      }
    }
  };

  const handleTakePhoto = async () => {
    const video = videoRef.current;
    if (!video || !ready || video.videoWidth === 0 || video.videoHeight === 0) {
      await handleNativePhotoFallback();
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
    );
    if (!blob) return;
    const file = new File([blob], `photo_${Date.now()}.jpg`, {
      type: 'image/jpeg',
    });
    stopStream();
    onCaptureFile(file);
    onClose();
  };

  const handleStartVideoRecording = () => {
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      setPermissionError('Video recording is not supported on this device.');
      return;
    }
    const preferredMime = MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : 'video/webm';
    try {
      const recorder = new MediaRecorder(streamRef.current, {
        mimeType: preferredMime,
      });
      chunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          chunksRef.current.push(evt.data);
        }
      };
      recorder.onstop = () => {
        const mime = (recorder.mimeType || preferredMime).split(';')[0];
        const ext = mime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size > 0) {
          const file = new File([blob], `video_${Date.now()}.${ext}`, {
            type: mime,
          });
          stopStream();
          onCaptureFile(file);
          onClose();
        }
      };
      recorder.start(200);
      recorderRef.current = recorder;
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 119) {
            handleStopVideoRecording();
            return 120;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setPermissionError('Unable to start video recording.');
    }
  };

  const handleStopVideoRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleOpenSettings = async () => {
    const opened = await openPermissionSettings();
    if (!opened) {
      setSettingsNotice(
        'Open your browser site settings (lock icon in the address bar) to allow Camera access, then tap Try again.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Camera capture"
      data-testid="camera-capture-modal"
      className="fixed inset-0 z-[70] bg-black text-white flex flex-col looma-safe-top looma-safe-bottom"
    >
      <header className="px-4 py-3 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onClose();
          }}
          aria-label="Close camera"
          className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>

        {recording ? (
          <div className="px-3 py-1 rounded-full bg-rose-600 text-xs font-bold tabular-nums flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>{formatTimer(recordSeconds)}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1 bg-white/10 p-1 rounded-full">
            <button
              type="button"
              onClick={() => setCaptureMode('photo')}
              className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                captureMode === 'photo'
                  ? 'bg-white text-slate-950'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Photo
            </button>
            <button
              type="button"
              onClick={() => setCaptureMode('video')}
              className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                captureMode === 'video'
                  ? 'bg-white text-slate-950'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Video
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
          }
          disabled={recording}
          aria-label="Switch camera"
          className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden bg-slate-950">
        {permissionError ? (
          <div className="max-w-sm mx-auto px-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center mx-auto">
              <Camera className="w-6 h-6 text-slate-300" aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-white">{permissionError}</p>
            {settingsNotice && (
              <p className="text-xs text-amber-300">{settingsNotice}</p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {(permissionState === 'blocked' || permissionState === 'denied') && (
                <button
                  type="button"
                  onClick={() => void handleOpenSettings()}
                  className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Open Settings
                </button>
              )}
              <button
                type="button"
                onClick={() => void startLiveCamera(captureMode, facingMode)}
                className="min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
              >
                Try again
              </button>
              {isNativePlatformRuntime() && captureMode === 'photo' && (
                <button
                  type="button"
                  onClick={() => void handleNativePhotoFallback()}
                  className="min-h-[42px] px-4 rounded-xl bg-white text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  Use system camera
                </button>
              )}
            </div>
          </div>
        ) : (
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            className={`w-full h-full object-cover ${
              facingMode === 'user' ? 'scale-x-[-1]' : ''
            }`}
          />
        )}
      </div>

      {!permissionError && (
        <footer className="px-6 py-6 flex items-center justify-center shrink-0">
          {captureMode === 'photo' ? (
            <button
              type="button"
              onClick={() => void handleTakePhoto()}
              disabled={!ready}
              aria-label="Capture photo"
              data-testid="camera-shutter-photo"
              className="w-18 h-18 rounded-full border-4 border-white p-1 flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <span className="w-full h-full rounded-full bg-white block active:scale-95 transition-transform" />
            </button>
          ) : recording ? (
            <button
              type="button"
              onClick={handleStopVideoRecording}
              aria-label="Stop recording video"
              data-testid="camera-shutter-stop-video"
              className="w-18 h-18 rounded-full border-4 border-white flex items-center justify-center cursor-pointer"
            >
              <Square className="w-7 h-7 text-rose-500 fill-rose-500" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartVideoRecording}
              disabled={!ready}
              aria-label="Start recording video"
              data-testid="camera-shutter-start-video"
              className="w-18 h-18 rounded-full border-4 border-white p-1.5 flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <span className="w-full h-full rounded-full bg-rose-600 flex items-center justify-center">
                <Video className="w-5 h-5 text-white" aria-hidden="true" />
              </span>
            </button>
          )}
        </footer>
      )}
    </div>
  );
}
