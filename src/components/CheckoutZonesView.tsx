import { useState, useEffect, FormEvent } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import {
  AHMEDABAD_ZONES,
  AhmedabadZone,
  BagItem,
  ViewRoute,
  formatINR,
} from '../data/storeData';

interface CheckoutZonesViewProps {
  bag: BagItem[];
  selectedZone: AhmedabadZone;
  userEmail?: string | null;
  onSelectZone: (zoneId: string) => void;
  onPlaceOrder: (payload: {
    recipientName: string;
    recipientPhone: string;
    recipientEmail: string;
    address: string;
    paymentMethod: 'UPI / Card' | 'Cash on Delivery';
  }) => void;
  onNavigate: (view: ViewRoute) => void;
}

export function CheckoutZonesView({
  bag,
  selectedZone,
  userEmail,
  onSelectZone,
  onPlaceOrder,
  onNavigate,
}: CheckoutZonesViewProps) {
  const [recipientName, setRecipientName] = useState('Neha Desai');
  const [recipientPhone, setRecipientPhone] = useState('+91 98250 44192');
  const [recipientEmail, setRecipientEmail] = useState(userEmail || '');
  const [address, setAddress] = useState(
    'B-402, Goyal Intercity, Near Drive-In Cinema, Satellite, Ahmedabad 380054'
  );
  const [paymentMethod, setPaymentMethod] = useState<'UPI / Card' | 'Cash on Delivery'>(
    'UPI / Card'
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (userEmail) {
      setRecipientEmail((prev) => (prev.trim() ? prev : userEmail));
    }
  }, [userEmail]);

  const totalKg = bag.reduce((sum, item) => sum + item.kg, 0);
  const subtotal = bag.reduce((sum, item) => sum + Math.round(item.kg * item.rate), 0);
  const deliveryFee = bag.length === 0 ? 0 : totalKg >= selectedZone.freeKg ? 0 : selectedZone.fee;
  const grandTotal = subtotal + deliveryFee;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (bag.length === 0) {
      setError('Add at least one farsan item from the Shop Menu before checking out.');
      return;
    }
    const cleanEmail = recipientEmail.trim();
    if (!recipientName.trim() || !recipientPhone.trim() || !address.trim()) {
      setError('Please complete your name, phone number, and Ahmedabad delivery address.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address for order tracking updates.');
      return;
    }
    setError(null);
    onPlaceOrder({
      recipientName: recipientName.trim(),
      recipientPhone: recipientPhone.trim(),
      recipientEmail: cleanEmail,
      address: address.trim(),
      paymentMethod,
    });
  };

  return (
    <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-8">
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Ahmedabad Zone Matrix & Delivery Form (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <div>
            <h1 className="font-headline text-3xl sm:text-[40px] font-bold leading-tight tracking-tight text-on-surface [text-wrap:balance]">
              Checkout &amp; Ahmedabad Delivery Zones
            </h1>
            <p className="mt-1.5 text-base text-on-surface-variant max-w-2xl">
              Rates are calculated by distance from our Navrangpura kitchen. Orders above each
              zone&apos;s kilogram threshold ship free.
            </p>
          </div>

          {/* 1. Zone Tile Grid */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              1. Select Your Ahmedabad Region
            </h2>

            <div
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
              role="radiogroup"
              aria-label="Ahmedabad local delivery regions"
            >
              {AHMEDABAD_ZONES.map((zone) => {
                const isSelected = zone.id === selectedZone.id;
                const isFreeForCurrentBag = bag.length > 0 && totalKg >= zone.freeKg;

                return (
                  <button
                    key={zone.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => onSelectZone(zone.id)}
                    className={`text-left rounded p-4 flex flex-col gap-1 border transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-surface-container-low border-primary ring-1 ring-primary/20'
                        : 'bg-surface-container-lowest border-outline-variant hover:bg-surface-container-low'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline text-base font-semibold text-on-surface">
                        {zone.label}
                      </span>
                      <span className="font-mono text-sm font-medium text-primary tabular-nums shrink-0">
                        {isFreeForCurrentBag ? 'FREE' : formatINR(zone.fee)}
                      </span>
                    </div>
                    <span className="text-xs text-on-surface-variant">
                      {zone.eta} · Free above {zone.freeKg.toFixed(1)} kg
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Delivery Address */}
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <h2 className="font-headline text-xl font-semibold text-on-surface">
              2. Delivery Address &amp; Contact
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">Recipient Name</span>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  WhatsApp / Mobile (For Live Tracking)
                </span>
                <input
                  type="tel"
                  required
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant font-mono text-sm text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  Email Address (For Tracking &amp; Receipt)
                </span>
                <input
                  type="email"
                  maxLength={160}
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>

              <label className="md:col-span-2 flex flex-col gap-1">
                <span className="text-xs font-semibold text-on-surface">
                  Flat / Bungalow, Society &amp; Landmark
                </span>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </label>
            </div>

            {/* Payment Option */}
            <div className="pt-2 border-t border-outline-variant flex flex-col gap-2">
              <span className="text-xs font-semibold text-on-surface">Payment Method</span>
              <div className="flex flex-wrap gap-2">
                {(['UPI / Card', 'Cash on Delivery'] as const).map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-sm text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-surface-container text-primary border-primary'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:bg-surface-container-low'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      <span>{method}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Right: Order & Zone Fee Summary (4 cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div className="border-b border-outline-variant pb-3 flex items-center justify-between">
            <h2 className="font-headline text-lg font-semibold text-on-surface">Order Summary</h2>
            <span className="font-mono text-xs font-medium text-primary tabular-nums">
              {totalKg.toFixed(1)} kg
            </span>
          </div>

          {bag.length === 0 ? (
            <div className="py-6 text-center flex flex-col items-center gap-3">
              <p className="text-sm text-on-surface-variant">No items in your bag yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-surface-container-low border border-outline-variant text-sm font-semibold text-primary hover:bg-surface-container cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Browse Shop Menu</span>
              </button>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant">
              {bag.map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-on-surface truncate">{item.name}</p>
                    <p className="font-mono text-xs text-on-surface-variant tabular-nums">
                      {item.kg.toFixed(1)} kg × {formatINR(item.rate)}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-medium text-on-surface tabular-nums shrink-0">
                    {formatINR(item.kg * item.rate)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-outline-variant pt-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-sm text-on-surface-variant">
              <span>Farsan Subtotal ({totalKg.toFixed(1)} kg)</span>
              <span className="font-mono font-medium text-on-surface tabular-nums">
                {formatINR(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm text-on-surface-variant">
              <span>{selectedZone.region} · {selectedZone.shortLabel}</span>
              <span
                className={`font-mono font-medium tabular-nums ${
                  bag.length > 0 && deliveryFee === 0 ? 'text-success' : 'text-on-surface'
                }`}
              >
                {bag.length === 0 ? '—' : deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm text-on-surface-variant">
              <span>Thermal Foil Boxes &amp; Chutney</span>
              <span className="font-mono text-sm font-medium text-success">Included</span>
            </div>
            <div className="flex items-center justify-between pt-3 mt-1 border-t border-outline-variant">
              <span className="font-headline text-lg font-semibold text-on-surface">
                Total Payable
              </span>
              <span className="font-mono text-lg font-semibold text-primary tabular-nums">
                {formatINR(grandTotal)}
              </span>
            </div>
          </div>

          {error && (
            <p className="text-xs text-error bg-error-container px-3 py-2 rounded-sm font-medium">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={bag.length === 0}
            className="w-full py-3 px-6 rounded-sm bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold transition-colors duration-150 text-center cursor-pointer"
          >
            Confirm &amp; Pay {formatINR(grandTotal)} ({paymentMethod})
          </button>
        </aside>
      </form>
    </main>
  );
}
