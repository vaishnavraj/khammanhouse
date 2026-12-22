import { useState, useEffect } from 'react';
import { X, ShieldCheck, Smartphone, CreditCard, Landmark, Loader2, AlertCircle } from 'lucide-react';
import { formatINR } from '../data/storeData';

export interface ServerOrderInit {
  orderRef: string;
  gateway: 'razorpay' | 'sandbox_hmac';
  gatewayOrderId: string;
  keyId: string | null;
  currency: 'INR';
  quote: {
    items: { id: string; name: string; kg: number; rate: number; lineTotal: number }[];
    totalKg: number;
    subtotal: number;
    discount: number;
    deliveryFee: number;
    total: number;
    payableAmount: number;
    amountPaise: number;
  };
  quoteToken: string;
  sandboxSignature: string | null;
}

export interface VerifiedPaymentResult {
  orderRef: string;
  gateway: 'razorpay' | 'sandbox_hmac';
  gatewayOrderId: string;
  gatewayPaymentId: string;
  method: 'upi' | 'card' | 'netbanking';
  amount: number;
  total: number;
  status: 'captured' | 'partially_paid';
  signatureVerified: boolean;
  receiptRef: string;
  label: string;
  serverQuote: ServerOrderInit['quote'];
}

interface PaymentGatewayModalProps {
  open: boolean;
  orderType: 'instant' | 'party';
  zoneId: string;
  items: { id: string; kg: number }[];
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  onSuccess: (result: VerifiedPaymentResult) => Promise<void> | void;
  onClose: () => void;
}

type PaymentMethodOption = 'upi' | 'card' | 'netbanking';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const METHOD_OPTIONS: { id: PaymentMethodOption; label: string; subtitle: string }[] = [
  { id: 'upi', label: 'UPI / QR', subtitle: 'GPay, PhonePe, Paytm, BHIM' },
  { id: 'card', label: 'Debit / Credit Card', subtitle: 'Visa, Mastercard, RuPay' },
  { id: 'netbanking', label: 'NetBanking', subtitle: 'HDFC, ICICI, SBI, Axis' },
];

export function PaymentGatewayModal({
  open,
  orderType,
  zoneId,
  items,
  customerName,
  customerPhone,
  customerEmail,
  onSuccess,
  onClose,
}: PaymentGatewayModalProps) {
  const [initData, setInitData] = useState<ServerOrderInit | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodOption>('upi');
  const [loadingInit, setLoadingInit] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setInitData(null);
      setError(null);
      setProcessing(false);
      return;
    }

    let cancelled = false;
    const initOrder = async () => {
      setLoadingInit(true);
      setError(null);
      try {
        const res = await fetch('/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderType, zoneId, items }),
        });
        const data = (await res.json()) as ServerOrderInit & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not initialize payment order.');
        }
        if (!cancelled) {
          setInitData(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to reach payment backend.');
        }
      } finally {
        if (!cancelled) {
          setLoadingInit(false);
        }
      }
    };

    void initOrder();
    return () => {
      cancelled = true;
    };
  }, [open, orderType, zoneId, items]);

  if (!open) return null;

  const verifyWithServer = async (payload: Record<string, unknown>, method: PaymentMethodOption) => {
    if (!initData) return;
    const res = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const verified = (await res.json()) as {
      verified?: boolean;
      error?: string;
      orderRef?: string;
      gateway?: 'razorpay' | 'sandbox_hmac';
      gatewayOrderId?: string;
      gatewayPaymentId?: string;
      method?: PaymentMethodOption;
      amount?: number;
      total?: number;
      status?: 'captured' | 'partially_paid';
      signatureVerified?: boolean;
      receiptRef?: string;
    };

    if (!res.ok || !verified.verified) {
      throw new Error(verified.error || 'Server payment verification failed.');
    }

    const methodLabels: Record<PaymentMethodOption, string> = {
      upi: 'Paid via UPI',
      card: 'Paid via Card',
      netbanking: 'Paid via NetBanking',
    };

    await onSuccess({
      orderRef: verified.orderRef || initData.orderRef,
      gateway: verified.gateway || initData.gateway,
      gatewayOrderId: verified.gatewayOrderId || initData.gatewayOrderId,
      gatewayPaymentId: verified.gatewayPaymentId || '',
      method: verified.method || method,
      amount: verified.amount ?? initData.quote.payableAmount,
      total: verified.total ?? initData.quote.total,
      status: verified.status || (orderType === 'party' ? 'partially_paid' : 'captured'),
      signatureVerified: Boolean(verified.signatureVerified),
      receiptRef: verified.receiptRef || `RCPT-${Date.now()}`,
      label:
        orderType === 'party'
          ? `30% Advance (${methodLabels[method].replace('Paid via ', '')})`
          : methodLabels[method],
      serverQuote: initData.quote,
    });
  };

  const handlePayNow = async () => {
    if (!initData) return;
    setProcessing(true);
    setError(null);

    try {
      if (initData.gateway === 'razorpay' && initData.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay checkout SDK. Check your connection.');
        }

        const rzp = new window.Razorpay({
          key: initData.keyId,
          amount: initData.quote.amountPaise,
          currency: 'INR',
          name: 'Khaman & Co. Ahmedabad',
          description:
            orderType === 'party'
              ? `Party Pre-Book Advance (${initData.orderRef})`
              : `Fresh Farsan Order (${initData.orderRef})`,
          order_id: initData.gatewayOrderId,
          prefill: {
            name: customerName,
            contact: customerPhone,
            email: customerEmail || undefined,
          },
          theme: { color: '#87200A' },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            try {
              await verifyWithServer(
                {
                  quoteToken: initData.quoteToken,
                  method: selectedMethod,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpayOrderId: response.razorpay_order_id,
                  razorpaySignature: response.razorpay_signature,
                },
                selectedMethod
              );
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Payment verification failed.');
            } finally {
              setProcessing(false);
            }
          },
          modal: {
            ondismiss: () => setProcessing(false),
          },
        });
        rzp.open();
        return;
      }

      // Sandbox HMAC-SHA256 verification flow (server-signed quote verified cryptographically)
      await verifyWithServer(
        {
          quoteToken: initData.quoteToken,
          method: selectedMethod,
          sandboxSignature: initData.sandboxSignature,
        },
        selectedMethod
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between gap-4 bg-surface-container-low">
          <div>
            <h2
              id="payment-modal-title"
              className="font-headline text-lg font-semibold text-on-surface"
            >
              Complete Verified Payment
            </h2>
            <p className="text-xs text-on-surface-variant">
              {initData?.gateway === 'razorpay'
                ? 'Razorpay Live Checkout · HMAC-SHA256 Verified'
                : 'Test Payment Verification · Server HMAC-SHA256'}
            </p>
          </div>
          <button
            type="button"
            disabled={processing}
            onClick={onClose}
            aria-label="Close payment window"
            className="p-1.5 rounded-sm text-on-surface-variant hover:bg-surface-container cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 flex flex-col gap-4">
          {loadingInit ? (
            <div className="py-10 flex flex-col items-center gap-3 text-on-surface-variant">
              <Loader2 className="w-6 h-6 animate-spin text-primary" aria-hidden="true" />
              <p className="text-sm font-medium">Calculating server-verified quote...</p>
            </div>
          ) : initData ? (
            <>
              <div className="bg-surface-container-low border border-outline-variant rounded p-4 flex items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-on-surface-variant block">
                    {orderType === 'party' ? '30% Batch Lock Advance' : 'Server-Verified Total'}
                  </span>
                  <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                    Order #{initData.orderRef} · {initData.quote.totalKg.toFixed(1)} kg
                  </span>
                </div>
                <span className="font-mono text-2xl font-semibold text-primary tabular-nums">
                  {formatINR(initData.quote.payableAmount)}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-on-surface">Choose Payment Method</span>
                <div className="flex flex-col gap-2">
                  {METHOD_OPTIONS.map((opt) => {
                    const active = selectedMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedMethod(opt.id)}
                        className={`w-full px-3.5 py-2.5 rounded-sm border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                          active
                            ? 'border-primary bg-surface-container-low'
                            : 'border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
                        }`}
                      >
                        {opt.id === 'upi' && (
                          <Smartphone className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        )}
                        {opt.id === 'card' && (
                          <CreditCard className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        )}
                        {opt.id === 'netbanking' && (
                          <Landmark className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <span className="block text-sm font-semibold text-on-surface">
                            {opt.label}
                          </span>
                          <span className="block text-xs text-on-surface-variant">{opt.subtitle}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-start gap-2 text-xs text-on-surface-variant bg-surface-container-low/70 p-3 rounded-sm border border-outline-variant">
                <ShieldCheck className="w-4 h-4 text-success shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {initData.gateway === 'razorpay'
                    ? 'Amount and signature are verified by the backend server before writing to Firestore.'
                    : 'No Razorpay keys are set yet, so this records a real server-signed HMAC-SHA256 test transaction in Firestore. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets for live charges.'}
                </span>
              </div>
            </>
          ) : null}

          {error && (
            <div className="flex items-start gap-2 text-xs text-error bg-error-container px-3 py-2.5 rounded-sm font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={processing}
            onClick={onClose}
            className="px-4 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface text-sm font-semibold hover:bg-surface-container cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loadingInit || processing || !initData}
            onClick={handlePayNow}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {processing && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>
              {processing
                ? 'Verifying...'
                : initData
                ? `Pay ${formatINR(initData.quote.payableAmount)}`
                : 'Pay Now'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
