import { useEffect, useRef, useState } from 'react';
import { VoiceRecorder } from 'capacitor-voice-recorder';
import { Mic, RotateCcw, Square, Trash2 } from 'lucide-react';
import {
  isNativePlatformRuntime,
  openPermissionSettings,
  requestPermission,
  type PermissionResult,
} from '../utils/permissions';
import { acquireVoiceNoteStream } from '../utils/mediaPermissions';

interface VoiceNoteRecorderPanelProps {
  autoStart?: boolean;
  onAttachAudioFile: (file: File) => void;
  onClose: () => void;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function VoiceNoteRecorderPanel({
  autoStart = false,
  onAttachAudioFile,
  onClose,
}: VoiceNoteRecorderPanelProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'preview'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recordedFile, setRecordedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permissionState, setPermissionState] = useState<PermissionResult>('granted');
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const nativeActiveRef = useRef(false);
  const previewUrlRef = useRef<string | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const cleanupStreams = () => {
    clearTimer();
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    if (nativeActiveRef.current) {
      nativeActiveRef.current = false;
      void VoiceRecorder.stopRecording().catch(() => {});
    }
  };

  useEffect(() => {
    return () => {
      cleanupStreams();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const resetPreviewUrl = (nextUrl: string | null) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  };

  const startRecording = async () => {
    setError(null);
    setSettingsNotice(null);
    setRecordedFile(null);
    resetPreviewUrl(null);
    setSeconds(0);

    if (isNativePlatformRuntime()) {
      const micPerm = await requestPermission('microphone');
      setPermissionState(micPerm);
      if (micPerm !== 'granted') {
        setError(
          micPerm === 'blocked'
            ? 'Microphone access is blocked in settings. Enable Microphone access to record voice notes.'
            : 'Microphone permission is required to record a voice note.'
        );
        return;
      }
      try {
        const res = await VoiceRecorder.startRecording();
        if (res.value) {
          nativeActiveRef.current = true;
          setStatus('recording');
          timerRef.current = window.setInterval(() => {
            setSeconds((s) => s + 1);
          }, 1000);
          return;
        }
      } catch {
        // Fall back to MediaRecorder WebView stream below
      }
    }

    const acquired = await acquireVoiceNoteStream();
    if (acquired.permissionStatus) {
      setPermissionState(acquired.permissionStatus);
    }
    if (!acquired.stream) {
      setError(acquired.error || 'Microphone access was denied or unavailable.');
      return;
    }

    try {
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(acquired.stream, { mimeType: preferredMime })
        : new MediaRecorder(acquired.stream);
      chunksRef.current = [];
      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          chunksRef.current.push(evt.data);
        }
      };
      recorder.onstop = () => {
        try {
          recorder.stream.getTracks().forEach((t) => t.stop());
        } catch {
          // ignore
        }
        const mime = (recorder.mimeType || preferredMime || 'audio/webm').split(';')[0];
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size > 0) {
          const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
            type: mime,
          });
          setRecordedFile(file);
          resetPreviewUrl(URL.createObjectURL(blob));
          setStatus('preview');
        } else {
          setStatus('idle');
        }
      };
      recorder.start(150);
      mediaRecorderRef.current = recorder;
      setStatus('recording');
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch {
      acquired.stream.getTracks().forEach((t) => t.stop());
      setError('Unable to start audio recording.');
    }
  };

  useEffect(() => {
    if (autoStart) {
      void startRecording();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopRecording = async () => {
    clearTimer();
    if (nativeActiveRef.current) {
      nativeActiveRef.current = false;
      try {
        const result = await VoiceRecorder.stopRecording();
        const b64 = result.value?.recordDataBase64;
        const mime = result.value?.mimeType || 'audio/aac';
        if (b64) {
          const binary = atob(b64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
          const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'aac';
          const blob = new Blob([bytes], { type: mime });
          const file = new File([blob], `voice-note-${Date.now()}.${ext}`, {
            type: mime,
          });
          setRecordedFile(file);
          resetPreviewUrl(URL.createObjectURL(blob));
          setStatus('preview');
          return;
        }
      } catch {
        setError('Could not save recorded audio.');
        setStatus('idle');
        return;
      }
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    } else {
      setStatus('idle');
    }
  };

  const handleOpenSettings = async () => {
    const opened = await openPermissionSettings();
    if (!opened) {
      setSettingsNotice(
        'Allow Microphone permission in your browser site settings (address bar lock icon), then tap Try again.'
      );
    }
  };

  return (
    <div
      data-testid="voice-note-recorder-panel"
      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center ${
              status === 'recording'
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400'
            }`}
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {status === 'recording'
                ? 'Recording voice note'
                : status === 'preview'
                  ? 'Voice note preview'
                  : 'Record a voice note'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {formatSeconds(seconds)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            cleanupStreams();
            resetPreviewUrl(null);
            onClose();
          }}
          aria-label="Discard voice note"
          className="min-h-[36px] min-w-[36px] rounded-xl text-slate-500 hover:text-rose-600 hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
        >
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 p-3 space-y-2 text-xs text-red-900 dark:text-red-200">
          <p>{error}</p>
          {settingsNotice && (
            <p className="text-amber-800 dark:text-amber-300">{settingsNotice}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {(permissionState === 'blocked' || permissionState === 'denied') && (
              <button
                type="button"
                onClick={() => void handleOpenSettings()}
                className="min-h-[34px] px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
              >
                Open Settings
              </button>
            )}
            <button
              type="button"
              onClick={() => void startRecording()}
              className="min-h-[34px] px-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {status === 'idle' && !error && (
        <button
          type="button"
          onClick={() => void startRecording()}
          data-testid="voice-note-start-btn"
          className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Mic className="w-4 h-4" aria-hidden="true" />
          <span>Start recording</span>
        </button>
      )}

      {status === 'recording' && (
        <button
          type="button"
          onClick={() => void stopRecording()}
          data-testid="voice-note-stop-btn"
          className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Square className="w-4 h-4 fill-current" aria-hidden="true" />
          <span>Stop recording</span>
        </button>
      )}

      {status === 'preview' && previewUrl && recordedFile && (
        <div className="space-y-3">
          <audio src={previewUrl} controls className="w-full" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void startRecording()}
              data-testid="voice-note-rerecord-btn"
              className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Re-record</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onAttachAudioFile(recordedFile);
              }}
              data-testid="voice-note-use-btn"
              className="flex-1 min-h-[42px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center cursor-pointer"
            >
              Attach voice note
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
