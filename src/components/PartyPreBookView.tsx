import { useState, useEffect, FormEvent } from 'react';
import { CalendarClock, BadgeCheck } from 'lucide-react';
import {
  AHMEDABAD_ZONES,
  BagItem,
  PARTY_BULK_ITEMS,
  PARTY_SLOTS,
  formatINR,
  getTomorrowDateISO,
} from '../data/storeData';
import { DishImage } from './DishImage';

interface PartyPreBookViewProps {
  userEmail?: string | null;
  onLockPartyOrder: (payload: {
    eventDate: string;
    eventSlot: string;
    guestCount: number;
    zoneId: string;
    organizerName: string;
    recipientPhone: string;
    recipientEmail: string;
    items: BagItem[];
    subtotal: number;
    discount: number;
    vanFee: number;
    total: number;
    deposit: number;
  }) => void;
}

function getCutoffLabel(): string {
  const now = new Date();
  const target = new Date(now);
  target.setHours(20, 0, 0, 0);
  if (now.getTime() >= target.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  const diffMins = Math.max(1, Math.floor((target.getTime() - now.getTime()) / 60000));
  const hours = String(Math.floor(diffMins / 60)).padStart(2, '0');
  const mins = String(diffMins % 60).padStart(2, '0');
  return `Cutoff in ${hours}h ${mins}m`;
}

function formatReadableDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
}

export function PartyPreBookView({ userEmail, onLockPartyOrder }: PartyPreBookViewProps) {
  const minDate = getTomorrowDateISO();
  const [eventDate, setEventDate] = useState(minDate);
  const [eventSlot, setEventSlot] = useState(PARTY_SLOTS[1]);
  const [guestCount, setGuestCount] = useState(80);
  const [selectedZoneId, setSelectedZoneId] = useState('southwest');
  const [organizerName, setOrganizerName] = useState('Aarav Mehta — Pinnacle Corp');
  const [recipientPhone, setRecipientPhone] = useState('+91 98250 44192');
  const [recipientEmail, setRecipientEmail] = useState(userEmail || '');
  const [cutoffText, setCutoffText] = useState<string>(() => getCutoffLabel());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (userEmail) {
      setRecipientEmail((prev) => (prev.trim() ? prev : userEmail));
    }
  }, [userEmail]);

  const [bulkKg, setBulkKg] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    PARTY_BULK_ITEMS.forEach((item) => {
      initial[item.id] = item.defaultKg;
    });
    return initial;
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCutoffText(getCutoffLabel());
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedZone =
    AHMEDABAD_ZONES.find((z) => z.id === selectedZoneId) ?? AHMEDABAD_ZONES[2];

  const items: BagItem[] = PARTY_BULK_ITEMS.map((item) => ({
    id: item.id,
    name: item.shortName,
    kg: bulkKg[item.id] ?? 0,
    rate: item.rate,
  })).filter((i) => i.kg > 0);

  const totalKg = items.reduce((sum, item) => sum + item.kg, 0);
  const subtotal = items.reduce((sum, item) => sum + item.kg * item.rate, 0);
  const discount = totalKg >= 10 ? Math.round(subtotal * 0.1) : 0;
  const vanFee = selectedZone.vanFee;
  const total = subtotal - discount + vanFee;
  const deposit = Math.round(total * 0.3);
  const suggestedKg = (Math.max(20, guestCount) * 0.25).toFixed(1);

  const adjustKg = (id: string, delta: number) => {
    setBulkKg((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      return { ...prev, [id]: next };
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (totalKg < 5) {
      setError('Please select at least 5 kg of farsan trays to lock a party slot.');
      return;
    }
    if (!organizerName.trim() || !recipientPhone.trim()) {
      setError('Please enter an organizer name and WhatsApp / mobile number.');
      return;
    }
    const cleanEmail = recipientEmail.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address for event tracking updates.');
      return;
    }
    setError(null);
    onLockPartyOrder({
      eventDate,
      eventSlot,
      guestCount: Math.max(20, guestCount),
      zoneId: selectedZone.id,
      organizerName: organizerName.trim(),
      recipientPhone: recipientPhone.trim(),
      recipientEmail: cleanEmail,
      items,
      subtotal,
      discount,
      vanFee,
      total,
      deposit,
    });
  };

  const shortSlotLabel = eventSlot.split('(')[0].trim();

  return (
    <div className="flex flex-col flex-1">
      {/* Previous-Day Cutoff Banner */}
      <div className="bg-warning-container border-b border-outline-variant">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-on-warning-container">
            <CalendarClock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>Previous-Day Pre-Booking Rule:</strong> Lock party orders (10 kg+) by{' '}
              <span className="font-mono font-medium tabular-nums">8:00 PM</span> today for
              guaranteed tomorrow morning or evening hot-tray dispatch.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-sm bg-surface-container-lowest text-on-warning-container border border-outline-variant font-mono text-xs font-medium tabular-nums shrink-0">
            {cutoffText}
          </span>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-8">
        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          {/* Left: Event & Bulk Kg Configurator (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            <div>
              <h1 className="font-headline text-3xl sm:text-[40px] font-bold leading-tight tracking-tight text-on-surface [text-wrap:balance]">
                Previous-Day Party Pre-Booking
              </h1>
              <p className="mt-1.5 text-base text-on-surface-variant max-w-2xl">
                Dedicated steaming capacity for Ahmedabad office events, society gatherings, and
                weddings. Delivered in insulated stainless-steel hot boxes.
              </p>
            </div>

            {/* 1. Event Schedule & Venue */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
              <h2 className="font-headline text-xl font-semibold text-on-surface">
                1. Event Schedule &amp; Ahmedabad Venue
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    Event Date (Next Day+)
                  </span>
                  <input
                    type="date"
                    value={eventDate}
                    min={minDate}
                    required
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant font-mono text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    Hot-Tray Delivery Window
                  </span>
                  <select
                    value={eventSlot}
                    onChange={(e) => setEventSlot(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    {PARTY_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">Estimated Guests</span>
                  <input
                    type="number"
                    min={20}
                    step={10}
                    value={guestCount}
                    onChange={(e) => setGuestCount(parseInt(e.target.value || '20', 10))}
                    className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant font-mono text-sm text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    Ahmedabad Venue Region (Bulk Van)
                  </span>
                  <select
                    value={selectedZoneId}
                    onChange={(e) => setSelectedZoneId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer"
                  >
                    {AHMEDABAD_ZONES.map((zone) => (
                      <option key={zone.id} value={zone.id}>
                        {zone.vanLabel}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    Organizer / Company Name
                  </span>
                  <input
                    type="text"
                    required
                    value={organizerName}
                    onChange={(e) => setOrganizerName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    WhatsApp / Mobile (For Dispatch Alerts)
                  </span>
                  <input
                    type="tel"
                    required
                    maxLength={24}
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant font-mono text-sm text-on-surface tabular-nums focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-on-surface">
                    Email Address (For Tracking &amp; Receipt)
                  </span>
                  <input
                    type="email"
                    maxLength={160}
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="events@company.com"
                    className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                </label>
              </div>
            </section>

            {/* 2. Bulk Kg Tray Selection */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
                <div>
                  <h2 className="font-headline text-xl font-semibold text-on-surface">
                    2. Configure Bulk Kg Trays
                  </h2>
                  <p className="text-xs text-on-surface-variant mt-0.5">
                    Recommended: ~250g assorted farsan per guest. 10% bulk discount applies
                    automatically at 10 kg+.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-sm bg-surface-container text-primary font-mono text-xs font-medium tabular-nums shrink-0">
                  Suggested: {suggestedKg} kg for {Math.max(20, guestCount)} guests
                </span>
              </div>

              <div className="flex flex-col divide-y divide-outline-variant">
                {PARTY_BULK_ITEMS.map((item) => {
                  const kg = bulkKg[item.id] ?? 0;
                  const lineTotal = kg * item.rate;

                  return (
                    <div
                      key={item.id}
                      className="py-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-16 h-16 rounded-sm overflow-hidden border border-outline-variant shrink-0 bg-surface-container-low">
                          <DishImage
                            src={item.image}
                            alt={item.name}
                            title={item.shortName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-headline text-base font-semibold text-on-surface">
                            {item.name}
                          </h3>
                          <p className="font-mono text-xs text-on-surface-variant tabular-nums">
                            {item.note}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="flex items-center border border-outline-variant rounded-sm bg-surface-container-low">
                          <button
                            type="button"
                            onClick={() => adjustKg(item.id, -5)}
                            aria-label={`Decrease ${item.shortName} by 5 kg`}
                            className="px-3 py-1.5 font-mono text-sm text-on-surface hover:bg-surface-container cursor-pointer"
                          >
                            −5
                          </button>
                          <span className="px-4 py-1.5 font-mono text-sm font-medium text-on-surface tabular-nums bg-surface-container-lowest min-w-[72px] text-center">
                            {kg} kg
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustKg(item.id, 5)}
                            aria-label={`Increase ${item.shortName} by 5 kg`}
                            className="px-3 py-1.5 font-mono text-sm text-on-surface hover:bg-surface-container cursor-pointer"
                          >
                            +5
                          </button>
                        </div>
                        <span className="w-24 text-right font-mono text-sm font-medium text-on-surface tabular-nums">
                          {formatINR(lineTotal)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right: Party Slot Summary (4 cols) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-lg font-semibold text-on-surface">
                  Party Slot Summary
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {formatReadableDate(eventDate)} · {shortSlotLabel}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-sm bg-surface-container text-primary font-mono text-xs font-medium tabular-nums shrink-0">
                {totalKg.toFixed(1)} kg
              </span>
            </div>

            <div className="bg-success-container text-on-success-container rounded p-4 flex items-start gap-2.5">
              <BadgeCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs leading-relaxed">
                {totalKg >= 10
                  ? 'Dedicated steam batch reserved. Includes disposable eco-plates, napkins, and 4L chutney canisters.'
                  : 'Add at least 10 kg total to unlock the 10% party volume discount and dedicated batch reservation.'}
              </p>
            </div>

            <div className="flex flex-col gap-1.5 pt-1">
              <div className="flex items-center justify-between text-sm text-on-surface-variant">
                <span>Bulk Farsan Subtotal</span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm text-success">
                <span>10% Party Volume Discount</span>
                <span className="font-mono font-medium tabular-nums">
                  {discount > 0 ? `−${formatINR(discount)}` : formatINR(0)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm text-on-surface-variant">
                <span>Ahmedabad Bulk Van Delivery</span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {vanFee === 0 ? 'FREE' : formatINR(vanFee)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-3 mt-1 border-t border-outline-variant">
                <span className="font-headline text-lg font-semibold text-on-surface">
                  Total Party Estimate
                </span>
                <span className="font-mono text-lg font-semibold text-on-surface tabular-nums">
                  {formatINR(total)}
                </span>
              </div>

              <div className="flex items-center justify-between bg-surface-container-low p-3 rounded-sm mt-1">
                <span className="text-xs font-semibold text-primary">
                  30% Advance to Lock Batch
                </span>
                <span className="font-mono text-sm font-medium text-primary tabular-nums">
                  {formatINR(deposit)}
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
              className="w-full py-3 px-6 rounded-sm bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold transition-colors duration-150 text-center cursor-pointer"
            >
              Lock Party Slot · Pay {formatINR(deposit)}
            </button>
          </aside>
        </form>
      </main>
    </div>
  );
}
