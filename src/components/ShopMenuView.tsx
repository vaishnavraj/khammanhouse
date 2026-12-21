import { useState } from 'react';
import { ArrowRight, ShoppingBag, Plus, Minus, Trash2 } from 'lucide-react';
import {
  AHMEDABAD_ZONES,
  AhmedabadZone,
  BagItem,
  CATEGORY_TABS,
  DISHES,
  Dish,
  DishCategory,
  ViewRoute,
  WEIGHT_OPTIONS,
  formatINR,
} from '../data/storeData';
import { DishImage } from './DishImage';

interface ShopMenuViewProps {
  bag: BagItem[];
  selectedZone: AhmedabadZone;
  onSelectZone: (zoneId: string) => void;
  onAddToBag: (dish: Dish, kg: number) => void;
  onAdjustItemKg: (dishId: string, delta: number) => void;
  onRemoveItem: (dishId: string) => void;
  onNavigate: (view: ViewRoute) => void;
}

export function ShopMenuView({
  bag,
  selectedZone,
  onSelectZone,
  onAddToBag,
  onAdjustItemKg,
  onRemoveItem,
  onNavigate,
}: ShopMenuViewProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | DishCategory>('all');
  const [selectedWeights, setSelectedWeights] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    DISHES.forEach((d) => {
      initial[d.id] = d.defaultKg;
    });
    return initial;
  });

  const filteredDishes =
    activeCategory === 'all'
      ? DISHES
      : DISHES.filter((d) => d.category === activeCategory);

  const regularDishes = filteredDishes.filter((d) => d.category !== 'combo');
  const comboDishes = filteredDishes.filter((d) => d.category === 'combo');

  const totalKg = bag.reduce((sum, item) => sum + item.kg, 0);
  const subtotal = bag.reduce((sum, item) => sum + Math.round(item.kg * item.rate), 0);
  const deliveryFee = bag.length === 0 ? 0 : totalKg >= selectedZone.freeKg ? 0 : selectedZone.fee;
  const grandTotal = subtotal + deliveryFee;
  const remainingForFree = Math.max(0, selectedZone.freeKg - totalKg);

  return (
    <div className="flex flex-col flex-1">
      {/* Live Kitchen Dispatch Strip */}
      <div className="bg-surface-container-low border-b border-outline-variant">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm bg-success-container text-on-success-container text-xs font-semibold">
              Steaming Batch #14
            </span>
            <p className="text-on-surface">
              Navrangpura Central Kitchen{' '}
              <span aria-hidden="true" className="text-on-surface-variant mx-1">
                ·
              </span>{' '}
              Next dispatch in{' '}
              <span className="font-mono font-medium text-primary tabular-nums">18 mins</span>
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs sm:text-sm">
            <span className="text-on-surface-variant hidden sm:inline">
              Planning a gathering tomorrow?
            </span>
            <button
              type="button"
              onClick={() => onNavigate('party')}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Pre-book party trays by 8:00 PM</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Menu & Kg Ordering (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            {/* Page Title & Category Filters */}
            <div className="flex flex-col gap-4 border-b border-outline-variant pb-6">
              <div>
                <h1 className="font-headline text-3xl sm:text-[40px] font-bold leading-tight tracking-tight text-on-surface [text-wrap:balance]">
                  Fresh Farsan by the Kilo
                </h1>
                <p className="mt-1.5 text-base text-on-surface-variant max-w-2xl">
                  Steamed hourly in Navrangpura. Pick exact kilogram portions with transparent
                  Ahmedabad zone delivery.
                </p>
              </div>

              <div
                className="flex flex-wrap items-center gap-2"
                role="tablist"
                aria-label="Dish categories"
              >
                {CATEGORY_TABS.map((tab) => {
                  const isActive = activeCategory === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveCategory(tab.id)}
                      className={`px-4 py-1.5 rounded-sm text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                        isActive
                          ? 'bg-primary text-on-primary'
                          : 'bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2-Column Dish Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {regularDishes.map((dish) => {
                const chosenKg = selectedWeights[dish.id] ?? dish.defaultKg;
                const linePrice = Math.round(chosenKg * dish.rate);

                return (
                  <article
                    key={dish.id}
                    className="h-full bg-surface-container-lowest border border-outline-variant rounded overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div>
                      <div className="relative aspect-[4/3] bg-surface-container-low overflow-hidden">
                        <DishImage
                          src={dish.image}
                          alt={dish.imageAlt}
                          title={dish.name}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-3 left-3 px-2 py-0.5 rounded-sm bg-surface-container-lowest/95 text-on-surface border border-outline-variant font-mono text-xs tabular-nums">
                          {dish.batchTime}
                        </span>
                      </div>

                      <div className="p-4 flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="font-headline text-lg font-semibold text-on-surface leading-snug">
                            {dish.name}
                          </h2>
                          <span className="font-mono text-sm font-medium text-primary tabular-nums whitespace-nowrap shrink-0">
                            {formatINR(dish.rate)}/kg
                          </span>
                        </div>
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                          {dish.description}
                        </p>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-3 border-t border-outline-variant flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-medium text-on-surface-variant">
                          Select Weight
                        </span>
                        <div
                          className="flex items-center gap-1"
                          role="group"
                          aria-label={`Weight options for ${dish.name}`}
                        >
                          {WEIGHT_OPTIONS.map((kg) => {
                            const selected = chosenKg === kg;
                            return (
                              <button
                                key={kg}
                                type="button"
                                onClick={() =>
                                  setSelectedWeights((prev) => ({ ...prev, [dish.id]: kg }))
                                }
                                aria-pressed={selected}
                                className={`px-2 py-1 rounded-sm font-mono text-xs tabular-nums whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                                  selected
                                    ? 'bg-primary text-on-primary'
                                    : 'bg-surface-container-low text-on-surface border border-outline-variant hover:bg-surface-container'
                                }`}
                              >
                                {kg} kg
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onAddToBag(dish, chosenKg)}
                        className="w-full py-2.5 px-4 rounded-sm bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span className="tabular-nums">
                          Add {chosenKg} kg · {formatINR(linePrice)}
                        </span>
                      </button>
                    </div>
                  </article>
                );
              })}

              {/* Featured Combo Card(s) */}
              {comboDishes.map((dish) => {
                const comboKg = dish.fixedKg ?? 3;
                const comboPrice = Math.round(comboKg * dish.rate);

                return (
                  <article
                    key={dish.id}
                    className="md:col-span-2 bg-surface-container-lowest border border-outline-variant rounded overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch"
                  >
                    <div className="md:col-span-5 aspect-[4/3] md:aspect-auto md:min-h-[240px] bg-surface-container-low overflow-hidden">
                      <DishImage
                        src={dish.image}
                        alt={dish.imageAlt}
                        title={dish.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="md:col-span-7 p-6 flex flex-col justify-between gap-4">
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-on-warning-container bg-warning-container px-2 py-0.5 rounded-sm">
                            {dish.featuredNote}
                          </span>
                          <span className="font-mono text-sm font-medium text-primary tabular-nums">
                            {formatINR(comboPrice)} / {comboKg} kg box
                          </span>
                        </div>
                        <h2 className="font-headline text-2xl font-semibold text-on-surface leading-snug">
                          {dish.name}
                        </h2>
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                          {dish.description}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-outline-variant">
                        <span className="font-mono text-xs font-medium text-success">
                          Qualifies for Free Central &amp; West Zone Delivery
                        </span>
                        <button
                          type="button"
                          onClick={() => onAddToBag(dish, comboKg)}
                          className="px-5 py-2.5 rounded-sm bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
                        >
                          Add {comboKg} kg Box · {formatINR(comboPrice)}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Right: Sticky Kg Order Bag & Ahmedabad Zone Estimator (4 cols) */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <div>
                <h2 className="font-headline text-lg font-semibold text-on-surface">
                  Your Kg Order Bag
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Instant dispatch · Navrangpura Kitchen
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-sm bg-surface-container text-primary font-mono text-xs font-medium tabular-nums shrink-0">
                {totalKg.toFixed(1)} kg
              </span>
            </div>

            {/* Ahmedabad Region Selector */}
            <div className="bg-surface-container-low border border-outline-variant rounded p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-on-surface">
                <label htmlFor="zone-select">Ahmedabad Delivery Region</label>
                <span className="font-mono font-medium text-on-surface-variant tabular-nums shrink-0">
                  {selectedZone.eta}
                </span>
              </div>
              <select
                id="zone-select"
                value={selectedZone.id}
                onChange={(e) => onSelectZone(e.target.value)}
                className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-on-surface text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary cursor-pointer"
              >
                {AHMEDABAD_ZONES.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.region} ({zone.areas}) — {formatINR(zone.fee)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-on-surface-variant">
                {bag.length === 0 ? (
                  <>
                    Free {selectedZone.shortLabel} delivery on orders above{' '}
                    <span className="font-mono text-primary tabular-nums">
                      {selectedZone.freeKg.toFixed(1)} kg
                    </span>
                    .
                  </>
                ) : remainingForFree === 0 ? (
                  <span className="text-success font-medium">
                    Free {selectedZone.shortLabel} Zone delivery unlocked!
                  </span>
                ) : (
                  <>
                    Add{' '}
                    <span className="font-mono font-medium text-primary tabular-nums">
                      {remainingForFree.toFixed(1)} kg
                    </span>{' '}
                    more for free {selectedZone.shortLabel} Zone delivery.
                  </>
                )}
              </p>
            </div>

            {/* Cart Items List */}
            {bag.length === 0 ? (
              <div className="py-8 text-center flex flex-col items-center gap-2 border border-dashed border-outline-variant rounded bg-surface-container-low/50">
                <ShoppingBag className="w-6 h-6 text-on-surface-variant/60" aria-hidden="true" />
                <p className="text-sm font-medium text-on-surface">Your order bag is empty</p>
                <p className="text-xs text-on-surface-variant">
                  Select a weight on any dish to add fresh farsan.
                </p>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-outline-variant">
                {bag.map((item) => {
                  const isCombo = item.id === 'trio-box';
                  const step = isCombo ? 3 : 0.5;

                  return (
                    <li
                      key={item.id}
                      className="py-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-on-surface truncate">
                          {item.name}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="inline-flex items-center border border-outline-variant rounded-sm bg-surface-container-low">
                            <button
                              type="button"
                              onClick={() => onAdjustItemKg(item.id, -step)}
                              aria-label={`Decrease ${item.name} by ${step} kg`}
                              className="p-1 text-on-surface hover:bg-surface-container cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2 font-mono text-xs tabular-nums text-on-surface bg-surface-container-lowest">
                              {item.kg.toFixed(1)} kg
                            </span>
                            <button
                              type="button"
                              onClick={() => onAdjustItemKg(item.id, step)}
                              aria-label={`Increase ${item.name} by ${step} kg`}
                              className="p-1 text-on-surface hover:bg-surface-container cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="font-mono text-xs text-on-surface-variant tabular-nums">
                            × {formatINR(item.rate)}/kg
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-sm font-medium text-on-surface tabular-nums">
                          {formatINR(item.kg * item.rate)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1 text-on-surface-variant hover:text-error transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Totals */}
            <div className="border-t border-outline-variant pt-4 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-sm text-on-surface-variant">
                <span>Items Subtotal ({totalKg.toFixed(1)} kg)</span>
                <span className="font-mono font-medium text-on-surface tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm text-on-surface-variant">
                <span>Ahmedabad Zone Delivery</span>
                <span
                  className={`font-mono font-medium tabular-nums ${
                    bag.length > 0 && deliveryFee === 0 ? 'text-success' : 'text-on-surface'
                  }`}
                >
                  {bag.length === 0 ? '—' : deliveryFee === 0 ? 'FREE' : formatINR(deliveryFee)}
                </span>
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

            <button
              type="button"
              disabled={bag.length === 0}
              onClick={() => onNavigate('checkout')}
              className="w-full py-3 px-6 rounded-sm bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold transition-colors duration-150 text-center cursor-pointer"
            >
              Proceed to Ahmedabad Checkout
            </button>
          </aside>
        </div>
      </main>
    </div>
  );
}
