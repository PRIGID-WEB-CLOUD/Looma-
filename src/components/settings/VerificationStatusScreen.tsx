import { useEffect, useState } from 'react';
import { BadgeCheck, Clock, ShieldAlert } from 'lucide-react';
import type { ThemeMode, VerificationRequest } from '../../types/social';
import { verifyVerificationPayment } from '../../services/monetization';
import { formatMoneyMinor } from '../../utils/monetizationLogic';
import { RequestVerificationModal } from '../RequestVerificationModal';
import { SettingsSubScreen } from './SettingsSubScreen';

interface VerificationStatusScreenProps {
  theme: ThemeMode;
  isVerified?: boolean;
  userVerificationRequest?: VerificationRequest | null;
  onSubmitVerificationRequest?: (
    reason: string,
    links: string[],
    documentUrls?: string[],
    paymentMeta?: {
      paymentRequired?: boolean;
      paymentStatus?: 'not_required' | 'unpaid' | 'pending' | 'waived';
      paymentReference?: string;
      billingMode?: 'one_time' | 'monthly' | 'annual';
      paymentCurrency?: string;
      paymentAmountMinor?: number;
    }
  ) => Promise<{ ok: boolean; requestId?: string; error?: string }>;
  onResubmitVerificationRequest?: (
    requestId: string,
    reason: string,
    links: string[],
    documentUrls?: string[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onBack: () => void;
}

export function VerificationStatusScreen({
  theme,
  isVerified = false,
  userVerificationRequest,
  onSubmitVerificationRequest,
  onResubmitVerificationRequest,
  onBack,
}: VerificationStatusScreenProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search || '');
    const isReturn = params.get('billing') === 'verification_return';
    const queryRef =
      params.get('reference') || params.get('trxref') || params.get('transaction_id') || '';
    let storedRef = '';
    let storedReqId = '';
    try {
      const raw = sessionStorage.getItem('looma_pending_verification_payment');
      if (raw) {
        const parsed = JSON.parse(raw) as { reference?: string; requestId?: string };
        storedRef = parsed.reference || '';
        storedReqId = parsed.requestId || '';
      }
    } catch {
      // Ignore storage access failure
    }
    const ref = queryRef || (isReturn ? storedRef : '');
    if (!ref) return;

    let cancelled = false;
    void (async () => {
      const res = await verifyVerificationPayment({
        reference: ref,
        requestId: storedReqId || userVerificationRequest?.id || undefined,
      });
      if (cancelled) return;
      try {
        sessionStorage.removeItem('looma_pending_verification_payment');
      } catch {
        // Ignore
      }
      if (!res.ok) {
        setPaymentMessage({
          kind: 'error',
          text: res.error || 'Could not confirm verification payment yet.',
        });
      } else {
        setPaymentMessage({
          kind: 'success',
          text: `Verification payment confirmed (${formatMoneyMinor(res.amountMinor, res.currency)}). Your request is ready for admin review.`,
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userVerificationRequest?.id]);

  const status = userVerificationRequest?.status;
  const isInReview = status === 'pending' || status === 'under_review';
  const canAppealOrResubmit =
    status === 'rejected' || status === 'more_info_required';

  return (
    <SettingsSubScreen
      title="Verification status"
      onBack={onBack}
      testId="settings-verification-screen"
    >
      <div className="space-y-5">
        {paymentMessage && (
          <div
            role={paymentMessage.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              paymentMessage.kind === 'error'
                ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
            }`}
          >
            {paymentMessage.text}
          </div>
        )}
        {isVerified ? (
          <div className="flex items-start gap-3">
            <BadgeCheck
              className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Your profile is verified
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Your verified badge appears next to your name across Looma.
              </p>
            </div>
          </div>
        ) : isInReview ? (
          <div className="flex items-start gap-3">
            <Clock
              className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Request under review
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Our team is reviewing your verification submission. We will notify you once a decision is ready.
              </p>
              {userVerificationRequest?.paymentStatus &&
                userVerificationRequest.paymentStatus !== 'not_required' && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-2 tabular-nums">
                    Payment status:{' '}
                    <span className="font-semibold">
                      {userVerificationRequest.paymentStatus === 'waived'
                        ? 'Waived by store plan'
                        : userVerificationRequest.paymentStatus.toUpperCase()}
                    </span>
                    {userVerificationRequest.paymentAmountMinor
                      ? ` · ${formatMoneyMinor(
                          userVerificationRequest.paymentAmountMinor,
                          userVerificationRequest.paymentCurrency
                        )}`
                      : ''}
                  </p>
                )}
            </div>
          </div>
        ) : canAppealOrResubmit ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert
                className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {status === 'more_info_required'
                    ? 'More information requested'
                    : 'Previous request was not approved'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {userVerificationRequest?.reviewerNote ||
                    'You can update your links or supporting documents and resubmit your request.'}
                </p>
              </div>
            </div>
            {(onResubmitVerificationRequest || onSubmitVerificationRequest) && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
              >
                Appeal &amp; resubmit request
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Apply for a verified badge
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Confirm your identity as a notable creator, public figure, or community leader.
              </p>
            </div>
            {onSubmitVerificationRequest && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
              >
                Apply for verification
              </button>
            )}
          </div>
        )}
      </div>

      <RequestVerificationModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialReason={
          canAppealOrResubmit ? userVerificationRequest?.reason || '' : ''
        }
        initialLinks={
          canAppealOrResubmit ? userVerificationRequest?.links || [] : []
        }
        initialDocumentUrls={
          canAppealOrResubmit
            ? userVerificationRequest?.documentUrls || []
            : []
        }
        onSubmit={async (reason, links, documentUrls, paymentMeta) => {
          if (
            canAppealOrResubmit &&
            userVerificationRequest &&
            onResubmitVerificationRequest
          ) {
            return onResubmitVerificationRequest(
              userVerificationRequest.id,
              reason,
              links,
              documentUrls
            );
          }
          if (onSubmitVerificationRequest) {
            return onSubmitVerificationRequest(reason, links, documentUrls, paymentMeta);
          }
          return { ok: true };
        }}
        theme={theme}
      />
    </SettingsSubScreen>
  );
}
