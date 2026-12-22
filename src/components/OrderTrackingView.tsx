import { useState, FormEvent } from 'react';
import {
  Search,
  Thermometer,
  Bike,
  Phone,
  Check,
  Home,
  Flame,
  Scale,
  ArrowRight,
} from 'lucide-react';
import { OrderStep, TrackedOrder, ViewRoute, formatINR } from '../data/storeData';

interface OrderTrackingViewProps {
  orders: TrackedOrder[];
  activeOrderId: string;
  isAdmin: boolean;
  onSelectOrderId: (id: string) => void;
  onAdvanceOrderStep: (id: string) => void;
  onCancelOrder: (id: string) => void;
  onCallRider: (riderName: string, phone: string) => void;
  onNavigate: (view: ViewRoute) => void;
}

function StepIcon({ icon, className }: { icon: OrderStep['icon']; className: string }) {
  switch (icon) {
    case 'flame':
      return <Flame className={className} aria-hidden="true" />;
    case 'scale':
      return <Scale className={className} aria-hidden="true" />;
    case 'bike':
      return <Bike className={className} aria-hidden="true" />;
    case 'home':
      return <Home className={className} aria-hidden="true" />;
    default:
      return <Check className={className} aria-hidden="true" />;
  }
}

export function OrderTrackingView({
  orders,
  activeOrderId,
  isAdmin,
  onSelectOrderId,
  onAdvanceOrderStep,
  onCancelOrder,
  onCallRider,
  onNavigate,
}: OrderTrackingViewProps) {
  const [searchInput, setSearchInput] = useState(activeOrderId);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const order = orders.find((o) => o.id.toUpperCase() === activeOrderId.toUpperCase()) ?? orders[0];

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = searchInput.trim().replace(/^#/, '').toUpperCase();
    if (!cleaned) return;
    const found = orders.find((o) => o.id.toUpperCase() === cleaned);
    if (!found) {
      setLookupError(
        `No active order found for #${cleaned}. Try ${orders.map((o) => '#' + o.id).join(', ')}.`
      );
      return;
    }
    setLookupError(null);
    onSelectOrderId(found.id);
    setSearchInput(found.id);
  };

  const progressPercent = Math.min(100, Math.max(12, ((order.currentStepIndex + 1) / order.steps.length) * 100));
  const isDelivered = order.currentStepIndex >= order.steps.length - 1;
  const totalKg = order.items.reduce((sum, item) => sum + item.kg, 0);

  return (
    <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-8 flex flex-col gap-8">
      {/* Header & Order Lookup */}
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-outline-variant pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <span className="px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container text-xs font-semibold">
              {isDelivered ? 'Delivered · Verified Handover' : order.statusText}
            </span>
            <span className="font-mono text-xs text-on-surface-variant tabular-nums">
              Order #{order.id}
            </span>
            {order.type === 'party' && (
              <span className="font-mono text-xs text-primary">
                Party Pre-Booking
              </span>
            )}
          </div>
          <h1 className="font-headline text-3xl sm:text-[40px] font-bold leading-tight tracking-tight text-on-surface [text-wrap:balance]">
            Live Kitchen-to-Door Tracking
          </h1>
        </div>

        <div className="flex flex-col gap-1.5 items-start sm:items-end">
          <form onSubmit={handleLookup} className="flex items-center gap-2">
            <div className="relative flex items-center">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setLookupError(null);
                }}
                aria-label="Order ID"
                placeholder="AMD-8492"
                className="pl-9 pr-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant font-mono text-sm text-on-surface w-44 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface text-sm font-semibold hover:bg-surface-container-low cursor-pointer"
            >
              Track
            </button>
          </form>

          {lookupError && <p className="text-xs text-error font-medium">{lookupError}</p>}

          {orders.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
              <span>Recent:</span>
              {orders.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectOrderId(item.id);
                    setSearchInput(item.id);
                    setLookupError(null);
                  }}
                  className={`font-mono cursor-pointer hover:text-primary ${
                    item.id === order.id ? 'text-primary font-semibold underline' : ''
                  }`}
                >
                  #{item.id}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Route & Timeline (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Route Card */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-headline text-xl font-semibold text-on-surface">
                  {order.routeTitle}
                </h2>
                <p className="text-sm text-on-surface-variant mt-0.5">{order.routeSummary}</p>
              </div>
              <div className="inline-flex items-center gap-2 bg-surface-container-low px-3 py-2 rounded-sm border border-outline-variant shrink-0">
                <Thermometer className="w-4 h-4 text-primary" aria-hidden="true" />
                <span className="font-mono text-xs font-medium text-on-surface tabular-nums">
                  Thermal Box: {order.thermalTemp}
                </span>
              </div>
            </div>

            {/* Route Progress Bar */}
            <div className="bg-surface-container-low border border-outline-variant rounded p-4 flex items-center justify-between gap-4">
              <div className="flex flex-col shrink-0">
                <span className="text-xs text-on-surface-variant">Origin</span>
                <span className="font-headline text-sm sm:text-base font-semibold text-on-surface">
                  Navrangpura
                </span>
              </div>

              <div className="flex-1 flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-success shrink-0" aria-hidden="true" />
                <div className="relative flex-1 h-1.5 rounded-full bg-outline-variant overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <Bike className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 border-2 ${
                    isDelivered
                      ? 'bg-success border-success'
                      : 'border-primary bg-surface-container-lowest'
                  }`}
                  aria-hidden="true"
                />
              </div>

              <div className="flex flex-col text-right shrink-0">
                <span className="text-xs text-on-surface-variant">Destination</span>
                <span className="font-headline text-sm sm:text-base font-semibold text-on-surface">
                  {order.destinationShort}
                </span>
              </div>
            </div>

            {/* Rider Contact Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center font-headline text-sm font-semibold text-primary shrink-0">
                  {order.riderInitials}
                </div>
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    {order.riderName} · {order.type === 'party' ? 'Bulk Van Captain' : 'Delivery Partner'}
                  </p>
                  <p className="font-mono text-xs text-on-surface-variant tabular-nums">
                    {order.riderVehicle} · {isDelivered ? 'Delivered' : order.riderDistance}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!isDelivered &&
                  order.status !== 'cancelled' &&
                  (!order.firestoreId || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => onAdvanceOrderStep(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm bg-surface-container-low border border-outline-variant text-xs font-semibold text-primary hover:bg-surface-container cursor-pointer"
                    >
                      <span>Next Stage</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}

                {order.firestoreId &&
                  order.status === 'confirmed' &&
                  order.currentStepIndex === 0 && (
                    <button
                      type="button"
                      onClick={() => onCancelOrder(order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-error/40 text-xs font-semibold text-error hover:bg-error-container cursor-pointer"
                    >
                      <span>Cancel</span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() => onCallRider(order.riderName, order.riderPhone)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface text-xs font-semibold hover:bg-surface-container-low cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>Call Rider</span>
                </button>
              </div>
            </div>
          </section>

          {/* 5-Step Kitchen-to-Door Timeline */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              Batch &amp; Dispatch Milestones
            </h2>

            <ol className="flex flex-col gap-4">
              {order.steps.map((step, index) => {
                const completed = index < order.currentStepIndex || isDelivered;
                const current = index === order.currentStepIndex && !isDelivered;
                const isLast = index === order.steps.length - 1;

                return (
                  <li key={step.title} className="flex items-start gap-4">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        completed
                          ? 'bg-success text-on-success'
                          : current
                          ? 'bg-primary text-on-primary'
                          : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
                      }`}
                    >
                      {completed ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <StepIcon icon={step.icon} className="w-3.5 h-3.5" />
                      )}
                    </span>

                    <div
                      className={`flex-1 flex flex-wrap items-start justify-between gap-2 ${
                        isLast ? '' : 'border-b border-outline-variant pb-4'
                      }`}
                    >
                      <div>
                        <p
                          className={`text-sm font-semibold ${
                            current ? 'text-primary' : 'text-on-surface'
                          }`}
                        >
                          {step.title}
                        </p>
                        <p className="text-xs text-on-surface-variant mt-0.5">{step.detail}</p>
                      </div>
                      <span
                        className={`font-mono text-xs tabular-nums shrink-0 ${
                          current ? 'text-primary font-medium' : 'text-on-surface-variant'
                        }`}
                      >
                        {step.time}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        {/* Right: Verified Kg Receipt & Party Upsell (4 cols) */}
        <aside className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div className="border-b border-outline-variant pb-3 flex items-center justify-between">
            <h2 className="font-headline text-lg font-semibold text-on-surface">
              Verified Kg Receipt
            </h2>
            <span className="font-mono text-xs text-on-surface-variant tabular-nums">
              #{order.id}
            </span>
          </div>

          <ul className="flex flex-col divide-y divide-outline-variant">
            {order.items.map((item) => (
              <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">{item.name}</p>
                  <p className="font-mono text-xs text-on-surface-variant tabular-nums">
                    {item.kg.toFixed(1)} kg
                  </p>
                </div>
                <span className="font-mono text-sm font-medium text-on-surface tabular-nums shrink-0">
                  {formatINR(item.kg * item.rate)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-outline-variant pt-3 flex flex-col gap-1.5 text-sm">
            {order.discount > 0 && (
              <div className="flex items-center justify-between text-success">
                <span>10% Party Discount</span>
                <span className="font-mono font-medium tabular-nums">
                  −{formatINR(order.discount)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between text-on-surface-variant">
              <span>{order.zoneName}</span>
              <span className="font-mono font-medium text-on-surface tabular-nums">
                {order.deliveryFee === 0 ? 'FREE' : formatINR(order.deliveryFee)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span>Total Weight</span>
              <span className="font-mono tabular-nums">{totalKg.toFixed(2)} kg</span>
            </div>
            <div className="flex items-center justify-between pt-2.5 mt-1 border-t border-outline-variant">
              <span className="font-headline text-lg font-semibold text-on-surface">
                {order.paymentMethod}
              </span>
              <span className="font-mono text-lg font-semibold text-primary tabular-nums">
                {formatINR(order.depositPaid ?? order.total)}
              </span>
            </div>
            {order.depositPaid !== undefined && (
              <p className="text-xs text-on-surface-variant">
                Remaining balance of{' '}
                <span className="font-mono tabular-nums">
                  {formatINR(order.total - order.depositPaid)}
                </span>{' '}
                payable at hot-tray handover.
              </p>
            )}
            {order.paymentStatus && (
              <p className="text-xs text-on-surface-variant pt-1">
                Payment status:{' '}
                <span
                  className={`font-semibold ${
                    order.paymentStatus === 'captured'
                      ? 'text-success'
                      : order.paymentStatus === 'refunded'
                      ? 'text-error'
                      : 'text-primary'
                  }`}
                >
                  {order.paymentStatus.replace(/_/g, ' ')}
                </span>
                {order.paymentId ? (
                  <span className="font-mono ml-1">({order.paymentId})</span>
                ) : null}
              </p>
            )}
          </div>

          <div className="bg-surface-container-low border border-outline-variant rounded p-4 flex flex-col gap-2.5 mt-1">
            <h3 className="font-headline text-base font-semibold text-on-surface">
              Hosting a larger event?
            </h3>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Pre-book 10 kg+ party trays by 8:00 PM today for 10% bulk savings and hot-box
              delivery anywhere in Ahmedabad.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('party')}
              className="w-full py-2 px-4 rounded-sm bg-surface-container-lowest border border-outline-variant text-primary text-xs font-semibold hover:bg-surface-container text-center cursor-pointer"
            >
              Schedule Party Pre-Booking
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
