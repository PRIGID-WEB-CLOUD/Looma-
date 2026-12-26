import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';

export interface FullScreenModalSuccessAction {
  label: string;
  onClick: () => void;
}

export interface FullScreenModalSuccessState {
  title: string;
  message: string;
  meta?: string;
  secondaryAction?: FullScreenModalSuccessAction;
}

interface FullScreenModalProps {
  title: string;
  submitLabel: string;
  savingLabel?: string;
  saving?: boolean;
  submitDisabled?: boolean;
  isDirty?: boolean;
  discardTitle?: string;
  discardMessage?: string;
  error?: string | null;
  headerRight?: ReactNode;
  progressPct?: number | null;
  successState?: FullScreenModalSuccessState | null;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  maxWidthClass?: string;
  children: ReactNode;
}

export function FullScreenModal({
  title,
  submitLabel,
  savingLabel,
  saving = false,
  submitDisabled = false,
  isDirty = false,
  discardTitle = 'Discard unsaved changes?',
  discardMessage = 'Your changes have not been saved yet.',
  error,
  headerRight,
  progressPct = null,
  successState = null,
  onClose,
  onSubmit,
  maxWidthClass = 'max-w-2xl',
  children,
}: FullScreenModalProps) {
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  const requestClose = () => {
    if (saving) return;
    if (isDirty && !successState) {
      setConfirmDiscardOpen(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (confirmDiscardOpen) {
          setConfirmDiscardOpen(false);
        } else if (isDirty && !successState) {
          setConfirmDiscardOpen(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirmDiscardOpen, isDirty, onClose, saving, successState]);

  const activeButtonLabel = saving ? savingLabel || 'Saving...' : submitLabel;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#090C11] text-slate-100"
    >
      {/* Single Minimal Header: X + Title (no top submit or duplicate Cancel) */}
      <header className="shrink-0 border-b border-white/10 bg-[#0D111A]/95 backdrop-blur-md looma-safe-top">
        <div
          className={`mx-auto flex w-full ${maxWidthClass} items-center justify-between gap-3 px-4 py-3 sm:px-6`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              aria-label={`Close ${title}`}
              className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-white/25 hover:text-white disabled:opacity-50 cursor-pointer transition-colors"
            >
              <X className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {title}
            </h2>
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      </header>

      {/* Scrollable Body with bottom clearance above fixed footer */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
        {successState ? (
          <div className={`mx-auto w-full ${maxWidthClass} px-4 py-8 sm:px-6 pb-32 sm:pb-24`}>
            <div
              role="status"
              className="border-t border-b border-white/10 py-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="font-display text-base font-bold text-white">
                    {successState.title}
                  </h3>
                  <p className="text-sm text-slate-300 break-words">{successState.message}</p>
                  {successState.meta && (
                    <p className="text-xs text-slate-400 tabular-nums break-words">
                      {successState.meta}
                    </p>
                  )}
                </div>
              </div>

              {successState.secondaryAction && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={successState.secondaryAction.onClick}
                    className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs font-semibold text-slate-200 hover:border-white/30 hover:text-white cursor-pointer transition-colors"
                  >
                    {successState.secondaryAction.label}
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            className={`mx-auto w-full ${maxWidthClass} px-4 pt-2 pb-32 sm:px-6 sm:pt-4 sm:pb-24 divide-y divide-white/10`}
          >
            {error && (
              <div className="py-4">
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-3 text-sm text-rose-200 break-words"
                >
                  <AlertCircle
                    className="h-4 w-4 shrink-0 mt-0.5 text-rose-400"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              </div>
            )}
            {children}
          </div>
        )}
      </div>

      {/* Bottom Bar: Full-width single primary CTA with safe-area padding */}
      <footer className="shrink-0 border-t border-white/10 bg-[#0D111A]/95 backdrop-blur-md px-4 pt-3 sm:px-6 looma-safe-footer-bar">
        <div className={`mx-auto w-full ${maxWidthClass} space-y-2`}>
          {saving && typeof progressPct === 'number' && progressPct > 0 && !successState && (
            <div className="flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-cyan-400 transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                />
              </div>
              <span className="font-mono text-xs text-cyan-300 tabular-nums">
                {progressPct}%
              </span>
            </div>
          )}

          {successState ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[46px] inline-flex items-center justify-center rounded-lg bg-cyan-500 px-5 text-sm font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer transition-colors"
            >
              Done
            </button>
          ) : (
            <button
              type="submit"
              disabled={saving || submitDisabled}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{activeButtonLabel}</span>
            </button>
          )}
        </div>
      </footer>

      {/* Unsaved Changes Confirmation Dialog */}
      {confirmDiscardOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-4 looma-safe-bottom"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="discard-modal-title"
          aria-describedby="discard-modal-desc"
          onClick={() => setConfirmDiscardOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#10151F] p-5 shadow-2xl space-y-4"
          >
            <div className="space-y-1">
              <h3 id="discard-modal-title" className="font-display text-base font-bold text-white">
                {discardTitle}
              </h3>
              <p id="discard-modal-desc" className="text-xs text-slate-400">
                {discardMessage}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="min-h-[42px] rounded-lg border border-white/12 text-xs font-semibold text-slate-200 hover:border-white/25 hover:text-white cursor-pointer transition-colors"
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onClose();
                }}
                className="min-h-[42px] rounded-lg bg-rose-500 text-xs font-bold text-white hover:bg-rose-400 cursor-pointer transition-colors"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
