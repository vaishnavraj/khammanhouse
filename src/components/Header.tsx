import { useState } from 'react';
import { MapPin, ShoppingBag, Menu, X } from 'lucide-react';
import { AhmedabadZone, ViewRoute, formatINR } from '../data/storeData';

interface HeaderProps {
  activeView: ViewRoute;
  onNavigate: (view: ViewRoute) => void;
  selectedZone: AhmedabadZone;
  totalKg: number;
  deliveryFee: number;
  grandTotal: number;
}

const NAV_ITEMS: { id: ViewRoute; label: string }[] = [
  { id: 'shop', label: 'Shop Menu' },
  { id: 'party', label: 'Party Pre-Book' },
  { id: 'checkout', label: 'Ahmedabad Zones' },
  { id: 'track', label: 'Track Order' },
  { id: 'ledger', label: 'Ledger' },
];

export function Header({
  activeView,
  onNavigate,
  selectedZone,
  totalKg,
  deliveryFee,
  grandTotal,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (view: ViewRoute) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
        {/* Brand */}
        <div className="flex items-center gap-8 min-w-0">
          <button
            type="button"
            onClick={() => handleNavClick('shop')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 rounded-sm"
          >
            <span className="w-8 h-8 rounded-sm bg-primary text-on-primary flex items-center justify-center font-headline text-base font-bold shrink-0">
              K
            </span>
            <span className="font-headline text-base font-semibold text-on-surface tracking-tight">
              Khaman &amp; Co.
            </span>
          </button>

          {/* Primary Navigation */}
          <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3.5 py-2 rounded-sm text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-surface-container text-primary'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('checkout')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface-container-low text-on-surface border border-outline-variant hover:bg-surface-container text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>
              {selectedZone.shortLabel} · {deliveryFee === 0 ? 'Free' : formatINR(selectedZone.fee)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('checkout')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums">
              {totalKg.toFixed(1)} kg · {formatINR(grandTotal)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-sm border border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-outline-variant bg-surface-container-lowest px-4 py-3 flex flex-col gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full text-left px-3 py-2.5 rounded-sm text-sm font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-surface-container text-primary'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleNavClick('checkout')}
            className="sm:hidden mt-1 w-full flex items-center gap-2 px-3 py-2 rounded-sm bg-surface-container-low border border-outline-variant text-xs font-semibold text-on-surface cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>
              Zone: {selectedZone.shortLabel} ·{' '}
              {deliveryFee === 0 ? 'Free delivery' : formatINR(selectedZone.fee)}
            </span>
          </button>
        </nav>
      )}
    </header>
  );
}
