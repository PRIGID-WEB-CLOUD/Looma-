import { useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import type { ReportCategory } from '../../admin/adminLogic';
import { submitAudioReport } from '../utils/savedAudioStore';

const REPORT_AUDIO_REASONS: Array<{
  label: string;
  category: ReportCategory;
}> = [
  { label: 'Copyright or unauthorized use', category: 'copyright' },
  { label: 'Misleading title or artist', category: 'misinformation' },
  { label: 'Inappropriate or harmful content', category: 'hate_speech' },
  { label: 'Audio quality or broken clip', category: 'other' },
  { label: 'Spam or scam', category: 'spam' },
  { label: 'Other', category: 'other' },
];

interface ReportAudioModalProps {
  open: boolean;
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  targetAuthorUid?: string;
  onClose: () => void;
}

export function ReportAudioModal({
  open,
  trackId,
  trackTitle,
  trackArtist,
  targetAuthorUid,
  onClose,
}: ReportAudioModalProps) {
  const [selectedLabel, setSelectedLabel] = useState<string>(REPORT_AUDIO_REASONS[0].label);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleResetAndClose = () => {
    setSubmitted(false);
    setSubmitting(false);
    setErrorMessage(null);
    setSelectedLabel(REPORT_AUDIO_REASONS[0].label);
    setDetails('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setSubmitting(true);

    const chosen =
      REPORT_AUDIO_REASONS.find((r) => r.label === selectedLabel) || REPORT_AUDIO_REASONS[0];
    const combinedReason = details.trim()
      ? `${chosen.label}: ${details.trim()}`.slice(0, 500)
      : chosen.label;

    try {
      await submitAudioReport({
        trackId,
        trackTitle,
        trackArtist,
        targetAuthorUid,
        category: chosen.category,
        reason: combinedReason,
      });
      setSubmitted(true);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not submit report right now. Please try again.';
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Report audio"
      data-testid="report-audio-modal"
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        handleResetAndClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 pb-[calc(1.25rem+var(--looma-safe-bottom,env(safe-area-inset-bottom,0px)))] sm:pb-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Report audio
          </h2>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close report dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div data-testid="report-audio-confirmation" className="space-y-4 py-2 text-center">
            <CheckCircle2
              className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Thanks for reporting this audio
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Your report for <span className="font-semibold">{selectedLabel}</span> has been submitted to Looma moderation for review.
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetAndClose}
              className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {trackArtist ? `${trackArtist} • ${trackTitle}` : trackTitle}
            </p>

            <fieldset className="space-y-1.5">
              <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Why are you reporting this audio?
              </legend>
              {REPORT_AUDIO_REASONS.map(({ label }) => {
                const active = selectedLabel === label;
                return (
                  <label
                    key={label}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-white font-medium'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <input
                      type="radio"
                      name="audio-report-reason"
                      value={label}
                      checked={active}
                      onChange={() => setSelectedLabel(label)}
                      className="accent-blue-600 shrink-0"
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </fieldset>

            <div>
              <label
                htmlFor="audio-report-details"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                Additional details (optional)
              </label>
              <textarea
                id="audio-report-details"
                rows={2}
                maxLength={440}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Share anything that helps review this audio"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                disabled={submitting}
                className="flex-1 min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="report-audio-submit-button"
                disabled={submitting}
                className="flex-1 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
