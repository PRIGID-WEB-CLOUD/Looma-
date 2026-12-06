import React, { useState } from 'react';
import { Check, Copy, Download, Share2, X, ChevronDown } from 'lucide-react';
import type { MarketplaceOrder, MarketplaceStore } from '@/src/types/marketplace';
import {
  buildOrderReceiptData,
  buildPrintableReceiptHtml,
} from '@/src/utils/paymentHardeningLogic';

interface OrderReceiptModalProps {
  order: MarketplaceOrder | null;
  store?: MarketplaceStore | null;
  onClose: () => void;
}

export const OrderReceiptModal: React.FC<OrderReceiptModalProps> = ({
  order,
  store,
  onClose,
}) => {
  const [copiedRef, setCopiedRef] = useState(false);
  const [shared, setShared] = useState(false);

  if (!order) return null;

  const receipt = buildOrderReceiptData(order, store);
  const isPaid = (order.paymentStatus || '').trim().toLowerCase() === 'paid';

  const handleCopyRef = () => {
    const value = receipt.providerTransactionId || receipt.paymentReference || receipt.orderId;
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedRef(true);
    window.setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleDownloadHtml = () => {
    if (!isPaid) return;
    try {
      const html = buildPrintableReceiptHtml(order, store);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `looma-receipt-${receipt.receiptNumber.toLowerCase()}.html`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // ignore download errors
    }
  };

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: isPaid ? `Receipt #${receipt.receiptNumber}` : `Order Summary #${receipt.receiptNumber}`,
          text: `Order ${receipt.receiptNumber} from ${receipt.storeName} - Total: ${receipt.totalFormatted}`,
          url: window.location.href,
        });
        setShared(true);
        window.setTimeout(() => setShared(false), 2000);
        return;
      }
    } catch {
      // fallback to clipboard
    }
    handleCopyRef();
  };

  const paymentStatusLower = (order.paymentStatus || 'pending').toLowerCase();
  const badgeClasses =
    paymentStatusLower === 'paid'
      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : paymentStatusLower === 'failed'
      ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPaid ? `Order receipt ${receipt.receiptNumber}` : `Order summary ${receipt.receiptNumber}`}
      data-testid="order-receipt-modal"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full md:max-w-2xl max-h-[95vh] md:max-h-[92vh] flex flex-col rounded-t-3xl md:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
      >
        {/* Header (Top Row: Logo & Store Name, Receipt/Order Number on right, Close X) */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={receipt.storeLogoUrl}
              alt={`${receipt.storeName} logo`}
              data-testid="receipt-seller-logo"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-base md:text-lg font-bold text-slate-900 dark:text-white truncate">
                {receipt.storeName}
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isPaid ? 'Official Receipt' : 'Order Summary'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <p className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                {receipt.receiptNumber}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {receipt.issuedAtLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs text-slate-700 dark:text-slate-300">
          {/* Full Width Legal & Billing Details */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900 dark:text-white">
                {receipt.storeLegalName}
              </p>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClasses}`}>
                {receipt.paymentStatusLabel}
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              {receipt.storeAddress}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
              <div>
                <span className="font-medium text-slate-900 dark:text-white">Billing Email:</span>{' '}
                {receipt.buyerEmail}
              </div>
              <div>
                <span className="font-medium text-slate-900 dark:text-white">Phone:</span>{' '}
                {receipt.buyerPhone}
              </div>
              {receipt.storeTaxId && (
                <div className="sm:col-span-2">
                  <span className="font-medium text-slate-900 dark:text-white">Tax ID:</span>{' '}
                  {receipt.storeTaxId}
                </div>
              )}
            </div>
          </div>

          {/* Customer & Shipping Info */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 bg-white dark:bg-slate-900">
            <p className="font-semibold text-slate-900 dark:text-white">Customer &amp; Recipient</p>
            <p className="text-slate-800 dark:text-slate-200 font-medium">{receipt.buyerName}</p>
            <p className="text-slate-600 dark:text-slate-400">{order.shippingAddress}, {order.shippingCity}</p>
          </div>

          {/* Stacked Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white">Items</h3>
              <span className="text-slate-500 text-[11px]">{receipt.items.length} item(s)</span>
            </div>

            {receipt.items.length === 0 ? (
              <div className="text-center py-6 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl text-slate-500">
                No items in this order.
              </div>
            ) : (
              <div className="space-y-2">
                {receipt.items.map((item: { title: string; sku: string; planPeriod: string; imageUrl: string; quantity: number; unitFormatted: string; lineTotalFormatted: string }, idx: number) => (
                  <div
                    key={`${item.sku}-${idx}`}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        data-testid={`receipt-item-image-${idx}`}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 shrink-0"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400">
                          Qty {item.quantity} × {item.unitFormatted}
                        </p>
                        {item.planPeriod && item.planPeriod !== 'None' && (
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                            {item.planPeriod} Plan
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {item.lineTotalFormatted}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        SKU: {item.sku}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Totals */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 bg-slate-50/50 dark:bg-slate-950/40">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-medium text-slate-900 dark:text-white">{receipt.subtotalFormatted}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Shipping</span>
              <span className="font-medium text-slate-900 dark:text-white">{receipt.shippingFormatted}</span>
            </div>
            {receipt.discountFormatted && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                <span>Discount</span>
                <span>{receipt.discountFormatted}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white">
              <span>Total</span>
              <span className="text-base">{receipt.totalFormatted}</span>
            </div>
          </div>

          {/* Order Ref & Collapsible Details */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Order Ref: {receipt.paymentReference}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyRef}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                {copiedRef ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Ref
                  </>
                )}
              </button>
            </div>

            <details className="group pt-2 border-t border-slate-100 dark:border-slate-800">
              <summary className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <span>Advanced Details &amp; Provider ID</span>
                <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
              </summary>
              <div className="pt-2 space-y-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all" data-testid="receipt-provider-transaction-id">
                <p>Provider Txn ID: {receipt.providerTransactionId || 'N/A'}</p>
                <p>Payment Method: {receipt.paymentMethodLabel}</p>
                <p>Order ID: {receipt.orderId}</p>
              </div>
            </details>
          </div>

          {/* Support & Collapsible Refund Policy */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs text-slate-600 dark:text-slate-400">
            <p data-testid="receipt-support-contact">
              <span className="font-semibold text-slate-900 dark:text-white">Support:</span>{' '}
              {receipt.supportEmail} · {receipt.supportPhone}
            </p>

            <details className="group pt-1 border-t border-slate-200 dark:border-slate-800">
              <summary className="flex items-center justify-between font-semibold text-slate-900 dark:text-white cursor-pointer select-none">
                <span>Refund &amp; Returns Policy</span>
                <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
              </summary>
              <p className="pt-2 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed" data-testid="receipt-refund-policy">
                {receipt.refundPolicy}
              </p>
            </details>
          </div>
        </div>

        {/* Sticky Footer Actions (Safe Area Aware) */}
        <div
          className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 shrink-0"
          style={{
            paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            {shared ? 'Shared!' : 'Share'}
          </button>

          {isPaid && (
            <button
              type="button"
              data-testid="receipt-download-btn"
              onClick={handleDownloadHtml}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold transition-colors cursor-pointer shadow-md"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download Receipt
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default OrderReceiptModal;
