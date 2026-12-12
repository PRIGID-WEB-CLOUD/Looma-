import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, Check, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import {
  deleteUploadedMedia,
  uploadMediaToCloudflareR2,
} from '../../services/storage';
import { APP_VERSION } from '../../utils/settingsLogic';
import { SettingsSubScreen } from './SettingsSubScreen';

interface ReportBugScreenProps {
  onSubmitBugReport: (input: {
    description: string;
    screenshotUrl?: string;
    appVersion: string;
  }) => Promise<void>;
  onBack: () => void;
}

export function ReportBugScreen({
  onSubmitBugReport,
  onBack,
}: ReportBugScreenProps) {
  const [description, setDescription] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const uploaded = await uploadMediaToCloudflareR2(file, 'posts');
      if (uploaded.kind !== 'image') {
        void deleteUploadedMedia(uploaded.url, { ignoreNotFound: true }).catch(
          () => {}
        );
        setError('Please select an image screenshot (PNG, JPG, or WebP).');
        return;
      }
      if (screenshotUrl) {
        void deleteUploadedMedia(screenshotUrl, { ignoreNotFound: true }).catch(
          () => {}
        );
      }
      setScreenshotUrl(uploaded.url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to upload screenshot right now.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveScreenshot = () => {
    const prev = screenshotUrl;
    setScreenshotUrl('');
    if (prev) {
      void deleteUploadedMedia(prev, { ignoreNotFound: true }).catch(() => {});
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = description.trim();
    if (clean.length < 10) {
      setError('Please describe the issue in at least 10 characters.');
      return;
    }
    if (clean.length > 1000) {
      setError('Bug description must be 1000 characters or fewer.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmitBugReport({
        description: clean,
        ...(screenshotUrl ? { screenshotUrl } : {}),
        appVersion: APP_VERSION,
      });
      setDescription('');
      setScreenshotUrl('');
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit bug report right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SettingsSubScreen
      title="Report a bug"
      onBack={onBack}
      testId="settings-report-bug-screen"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Tell us what went wrong and how to reproduce it. Adding a screenshot is optional.
        </p>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {submitted && (
          <div
            role="status"
            data-testid="bug-report-success"
            className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
          >
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Thank you. Your bug report has been submitted.</span>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="settings-bug-description"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              What happened?
            </label>
            <span className="text-xs text-slate-400 tabular-nums">
              {description.length}/1000
            </span>
          </div>
          <textarea
            id="settings-bug-description"
            rows={5}
            maxLength={1000}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setSubmitted(false);
              setError(null);
            }}
            placeholder="Describe what you were doing and what happened..."
            className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 leading-relaxed"
          />
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          {!screenshotUrl ? (
            <button
              type="button"
              disabled={uploading || submitting}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[48px] px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {uploading ? 'Uploading screenshot...' : 'Add screenshot (optional)'}
              </span>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                <img
                  src={screenshotUrl}
                  alt="Attached bug screenshot"
                  className="w-full max-h-56 object-contain"
                />
              </div>
              <button
                type="button"
                onClick={handleRemoveScreenshot}
                className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove screenshot</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="submit"
          data-testid="submit-bug-report-button"
          disabled={submitting || uploading || description.trim().length < 10}
          className="w-full min-h-[48px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>{submitting ? 'Submitting...' : 'Submit bug report'}</span>
        </button>

        <p className="text-xs text-slate-400 dark:text-slate-500 text-center">
          App version {APP_VERSION}
        </p>
      </form>
    </SettingsSubScreen>
  );
}
