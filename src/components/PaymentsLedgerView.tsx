import { useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldCheck,
  LogIn,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import { formatINR } from '../data/storeData';
import { PaymentRecord, PaymentStatus, StoredOrderDoc } from '../lib/ordersService';

interface PaymentsLedgerViewProps {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  orders: StoredOrderDoc[];
  payments: PaymentRecord[];
  onSignIn: () => void;
  onSelectOrderToTrack: (orderNumber: string) => void;
  onAdvanceStage: (orderId: string, currentStepIndex: number) => void;
  onMarkCodCollected: (orderId: string, paymentId: string) => void;
  onRefundPayment: (payment: PaymentRecord) => void;
}

const FILTER_TABS: { id: 'all' | PaymentStatus; label: string }[] = [
  { id: 'all', label: 'All Transactions' },
  { id: 'captured', label: 'Captured' },
  { id: 'partially_paid', label: 'Partial Deposit' },
  { id: 'pending_cod', label: 'Pending COD' },
  { id: 'refunded', label: 'Refunded' },
];

function StatusLabel({ status }: { status: PaymentStatus }) {
  switch (status) {
    case 'captured':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Captured</span>
        </span>
      );
    case 'partially_paid':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-secondary">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>30% Advance</span>
        </span>
      );
    case 'pending_cod':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Pending COD</span>
        </span>
      );
    case 'refunded':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant">
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Refunded</span>
        </span>
      );
    default:
      return <span className="text-xs font-semibold text-error">Failed</span>;
  }
}

export function PaymentsLedgerView({
  user,
  authReady,
  isAdmin,
  orders,
  payments,
  onSignIn,
  onSelectOrderToTrack,
  onAdvanceStage,
  onMarkCodCollected,
  onRefundPayment,
}: PaymentsLedgerViewProps) {
  const [filter, setFilter] = useState<'all' | PaymentStatus>('all');

  if (!authReady) {
    return (
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-12">
        <p className="text-sm text-on-surface-variant">Loading account status...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-12">
        <section className="max-w-lg mx-auto bg-surface-container-lowest border border-outline-variant rounded-md p-8 flex flex-col items-start gap-4">
          <div className="flex items-center gap-2 text-primary">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Real-Time Orders &amp; Payment Ledger
            </span>
          </div>
          <h1 className="font-headline text-2xl font-bold text-on-surface">
            Sign in to view stored orders &amp; receipts
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            Your orders and payment records sync live from Firestore. Customers see their own
            receipts, while verified kitchen admins manage all live orders, COD collections, and
            refunds.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-sm bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold cursor-pointer"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Sign in with Google</span>
          </button>
        </section>
      </main>
    );
  }

  const orderById = new Map(orders.map((o) => [o.id, o]));

  const capturedTotal = payments
    .filter((p) => p.status === 'captured' || p.status === 'partially_paid')
    .reduce((sum, p) => sum + p.amount, 0);

  const pendingCodTotal = payments
    .filter((p) => p.status === 'pending_cod')
    .reduce((sum, p) => sum + p.amount, 0);

  const activeOrderCount = orders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  ).length;

  const filteredPayments =
    filter === 'all' ? payments : payments.filter((p) => p.status === filter);

  return (
    <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-8 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant pb-6">
        <div>
          <h1 className="font-headline text-3xl sm:text-[40px] font-bold leading-tight tracking-tight text-on-surface [text-wrap:balance]">
            {isAdmin ? 'Kitchen Orders & Payment Ledger' : 'My Orders & Payment Receipts'}
          </h1>
          <p className="mt-1.5 text-base text-on-surface-variant">
            {isAdmin
              ? 'Live Firestore sync across all Ahmedabad orders, verified transactions, and COD collections.'
              : `Signed in as ${user.email || user.displayName}. Showing your verified payment history.`}
          </p>
        </div>

        <span className="text-xs font-semibold text-on-surface-variant">
          {isAdmin ? 'Role: Kitchen Admin' : 'Role: Customer'}
        </span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-variant">Revenue Collected</span>
          <span className="font-mono text-2xl font-semibold text-primary tabular-nums">
            {formatINR(capturedTotal)}
          </span>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-variant">Verified Transactions</span>
          <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
            {payments.filter((p) => p.signatureVerified).length}
          </span>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-variant">Pending COD Balance</span>
          <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
            {formatINR(pendingCodTotal)}
          </span>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-variant">Active Kitchen Orders</span>
          <span className="font-mono text-2xl font-semibold text-on-surface tabular-nums">
            {activeOrderCount}
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Payment filters">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-1.5 rounded-sm text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Ledger Table */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
        {filteredPayments.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center gap-2">
            <p className="text-sm font-semibold text-on-surface">No payment records found</p>
            <p className="text-xs text-on-surface-variant">
              Place an order or lock a party pre-booking to see live records appear here instantly.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low text-xs font-semibold text-on-surface-variant">
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Method &amp; Gateway</th>
                  <th className="py-3 px-4">Receipt Ref</th>
                  <th className="py-3 px-4">Payment Status</th>
                  <th className="py-3 px-4">Kitchen Stage</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredPayments.map((payment) => {
                  const linkedOrder = orderById.get(payment.orderId);
                  const canAdvance =
                    isAdmin &&
                    linkedOrder &&
                    linkedOrder.status !== 'delivered' &&
                    linkedOrder.status !== 'cancelled';
                  const canCollectCod = isAdmin && payment.status === 'pending_cod';
                  const canRefund =
                    isAdmin &&
                    (payment.status === 'captured' || payment.status === 'partially_paid');

                  return (
                    <tr key={payment.id} className="hover:bg-surface-container-low/50">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-primary tabular-nums whitespace-nowrap">
                        #{payment.orderNumber}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-medium text-on-surface block">
                          {payment.customerName}
                        </span>
                        {linkedOrder && (
                          <span className="text-xs text-on-surface-variant">
                            {linkedOrder.destinationShort} · {linkedOrder.totalKg.toFixed(1)} kg
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant whitespace-nowrap">
                        <span className="text-on-surface font-medium uppercase">
                          {payment.method}
                        </span>{' '}
                        ·{' '}
                        {payment.gateway === 'razorpay'
                          ? 'Razorpay'
                          : payment.gateway === 'sandbox_hmac'
                          ? 'Test HMAC'
                          : 'Cash'}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-on-surface-variant tabular-nums whitespace-nowrap">
                        {payment.receiptRef}
                        {payment.signatureVerified && (
                          <span className="block text-[11px] text-success">Verified</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusLabel status={payment.status} />
                      </td>
                      <td className="py-3 px-4 text-xs text-on-surface-variant whitespace-nowrap">
                        {linkedOrder ? linkedOrder.status.replace(/_/g, ' ') : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-sm font-semibold text-on-surface text-right tabular-nums whitespace-nowrap">
                        {formatINR(payment.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectOrderToTrack(payment.orderNumber)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface hover:bg-surface-container-low cursor-pointer"
                          >
                            <span>Track</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </button>

                          {canAdvance && linkedOrder && (
                            <button
                              type="button"
                              onClick={() =>
                                onAdvanceStage(linkedOrder.id, linkedOrder.currentStepIndex)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-outline-variant bg-surface-container-low text-xs font-semibold text-primary hover:bg-surface-container cursor-pointer"
                            >
                              <span>Next</span>
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}

                          {canCollectCod && linkedOrder && (
                            <button
                              type="button"
                              onClick={() => onMarkCodCollected(linkedOrder.id, payment.id)}
                              className="px-2.5 py-1 rounded-sm bg-success text-on-success text-xs font-semibold hover:opacity-90 cursor-pointer"
                            >
                              Collect
                            </button>
                          )}

                          {canRefund && (
                            <button
                              type="button"
                              onClick={() => onRefundPayment(payment)}
                              className="px-2.5 py-1 rounded-sm border border-error/40 text-error text-xs font-semibold hover:bg-error-container cursor-pointer"
                            >
                              Refund
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
