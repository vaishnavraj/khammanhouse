import { ViewRoute } from '../data/storeData';

interface FooterProps {
  onNavigate: (view: ViewRoute) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-outline-variant bg-surface-container-lowest mt-auto">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-on-surface-variant">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-headline font-semibold text-on-surface">Khaman &amp; Co.</span>
          <span aria-hidden="true">·</span>
          <span>Navrangpura Central Kitchen, Ahmedabad 380009</span>
          <span aria-hidden="true">·</span>
          <span>Daily Batches 07:00 AM – 08:30 PM</span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="hover:text-primary transition-colors cursor-pointer"
          >
            Shop Menu
          </button>
          <button
            type="button"
            onClick={() => onNavigate('party')}
            className="hover:text-primary transition-colors cursor-pointer"
          >
            Party Pre-Book
          </button>
          <button
            type="button"
            onClick={() => onNavigate('checkout')}
            className="hover:text-primary transition-colors cursor-pointer"
          >
            Delivery Zones
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className="hover:text-primary transition-colors cursor-pointer"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="hover:text-primary transition-colors cursor-pointer"
          >
            Ledger
          </button>
        </div>
      </div>
    </footer>
  );
}
