import { useState, useEffect, useCallback } from 'react';
import {
  AHMEDABAD_ZONES,
  BagItem,
  DEFAULT_TRACKED_ORDER,
  Dish,
  INITIAL_BAG,
  TrackedOrder,
  ViewRoute,
  formatINR,
} from './data/storeData';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { Toast } from './components/Toast';
import { ShopMenuView } from './components/ShopMenuView';
import { CheckoutZonesView } from './components/CheckoutZonesView';
import { PartyPreBookView } from './components/PartyPreBookView';
import { OrderTrackingView } from './components/OrderTrackingView';

const STORAGE_KEYS = {
  bag: 'khaman_co_bag_v1',
  zone: 'khaman_co_zone_v1',
  orders: 'khaman_co_orders_v1',
};

function readInitialView(): ViewRoute {
  const hash = window.location.hash.replace('#', '');
  if (hash === 'party' || hash === 'checkout' || hash === 'track' || hash === 'shop') {
    return hash;
  }
  return 'shop';
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatCurrentTime(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function generateOrderId(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewRoute>(readInitialView);
  const [bag, setBag] = useState<BagItem[]>(() => loadJSON(STORAGE_KEYS.bag, INITIAL_BAG));
  const [selectedZoneId, setSelectedZoneId] = useState<string>(() =>
    loadJSON(STORAGE_KEYS.zone, 'central')
  );
  const [orders, setOrders] = useState<TrackedOrder[]>(() => {
    const stored = loadJSON<TrackedOrder[]>(STORAGE_KEYS.orders, []);
    return stored.length > 0 ? stored : [DEFAULT_TRACKED_ORDER];
  });
  const [activeOrderId, setActiveOrderId] = useState<string>(() => {
    const stored = loadJSON<TrackedOrder[]>(STORAGE_KEYS.orders, []);
    return stored[0]?.id ?? DEFAULT_TRACKED_ORDER.id;
  });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.bag, JSON.stringify(bag));
    } catch {
      // ignore storage quota errors
    }
  }, [bag]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.zone, JSON.stringify(selectedZoneId));
    } catch {
      // ignore storage quota errors
    }
  }, [selectedZoneId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders));
    } catch {
      // ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    const onHashChange = () => setActiveView(readInitialView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timeout = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timeout);
  }, [toastMessage]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const navigate = useCallback((view: ViewRoute) => {
    setActiveView(view);
    if (window.location.hash !== `#${view}`) {
      window.history.pushState(null, '', `#${view}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const selectedZone =
    AHMEDABAD_ZONES.find((z) => z.id === selectedZoneId) ?? AHMEDABAD_ZONES[0];

  const totalKg = bag.reduce((sum, item) => sum + item.kg, 0);
  const subtotal = bag.reduce((sum, item) => sum + Math.round(item.kg * item.rate), 0);
  const deliveryFee = bag.length === 0 ? 0 : totalKg >= selectedZone.freeKg ? 0 : selectedZone.fee;
  const grandTotal = subtotal + deliveryFee;

  const handleAddToBag = (dish: Dish, kg: number) => {
    setBag((prev) => {
      const existing = prev.find((i) => i.id === dish.id);
      if (existing) {
        return prev.map((i) =>
          i.id === dish.id ? { ...i, kg: Math.round((i.kg + kg) * 10) / 10 } : i
        );
      }
      return [...prev, { id: dish.id, name: dish.name, kg, rate: dish.rate }];
    });
    showToast(`Added ${kg} kg ${dish.name} (${formatINR(kg * dish.rate)}) to bag`);
  };

  const handleAdjustItemKg = (dishId: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((item) => {
          if (item.id !== dishId) return item;
          const nextKg = Math.round((item.kg + delta) * 10) / 10;
          return { ...item, kg: nextKg };
        })
        .filter((item) => item.kg > 0)
    );
  };

  const handleRemoveItem = (dishId: string) => {
    setBag((prev) => prev.filter((item) => item.id !== dishId));
  };

  const handlePlaceOrder = (payload: {
    recipientName: string;
    recipientPhone: string;
    address: string;
    paymentMethod: 'UPI / Card' | 'Cash on Delivery';
  }) => {
    const newId = generateOrderId('AMD');
    const nowTime = formatCurrentTime();
    const orderTotalKg = bag.reduce((sum, item) => sum + item.kg, 0);
    const shortAddr = payload.address.split(',')[0] || selectedZone.shortLabel;

    const newOrder: TrackedOrder = {
      id: newId,
      type: 'instant',
      zoneId: selectedZone.id,
      zoneName: `${selectedZone.region} Zone (${selectedZone.shortLabel})`,
      destinationShort: selectedZone.shortLabel,
      routeTitle: `${selectedZone.region} Zone Route · ${selectedZone.routeLandmark}`,
      routeSummary: `Navrangpura Kitchen → ${selectedZone.routeLandmark} → ${shortAddr}, ${selectedZone.shortLabel}`,
      statusText: `Order Confirmed · Est. ${selectedZone.eta}`,
      currentStepIndex: 0,
      thermalTemp: '68°C',
      riderName: 'Rameshbhai Patel',
      riderInitials: 'RP',
      riderVehicle: 'GJ-01-XY-4829',
      riderDistance: 'Assigned at kitchen',
      riderPhone: '+91 98250 71204',
      recipientName: payload.recipientName,
      recipientPhone: payload.recipientPhone,
      address: payload.address,
      items: bag.map((item) => ({ ...item })),
      subtotal,
      discount: 0,
      deliveryFee,
      total: grandTotal,
      paymentMethod:
        payload.paymentMethod === 'Cash on Delivery' ? 'Pay on Delivery' : 'Paid via UPI / Card',
      createdAt: nowTime,
      steps: [
        {
          title: 'Order Confirmed',
          detail: `Assigned to Batch #14 · ${selectedZone.region} Zone Dispatch`,
          time: nowTime,
          icon: 'check',
        },
        {
          title: 'Freshly Steamed in Navrangpura',
          detail: 'Preparing fresh batch and tempering spices',
          time: 'Pending',
          icon: 'flame',
        },
        {
          title: `Weighed & Thermal-Packed (${orderTotalKg.toFixed(2)} kg)`,
          detail: 'Digital scale check + chutney tubs',
          time: 'Pending',
          icon: 'scale',
        },
        {
          title: `Out for Delivery (En route to ${selectedZone.shortLabel})`,
          detail: `Via ${selectedZone.routeLandmark} · ${selectedZone.eta}`,
          time: 'Pending',
          icon: 'bike',
        },
        {
          title: `Delivered at ${shortAddr}`,
          detail: 'Estimated arrival',
          time: `Est. ${selectedZone.eta}`,
          icon: 'home',
        },
      ],
    };

    setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newId)]);
    setActiveOrderId(newId);
    setBag([]);
    navigate('track');
    showToast(`Order #${newId} confirmed for ${selectedZone.shortLabel} delivery`);
  };

  const handleLockPartyOrder = (payload: {
    eventDate: string;
    eventSlot: string;
    guestCount: number;
    zoneId: string;
    organizerName: string;
    items: BagItem[];
    subtotal: number;
    discount: number;
    vanFee: number;
    total: number;
    deposit: number;
  }) => {
    const zone = AHMEDABAD_ZONES.find((z) => z.id === payload.zoneId) ?? AHMEDABAD_ZONES[2];
    const newId = generateOrderId('PTY');
    const nowTime = formatCurrentTime();
    const partyKg = payload.items.reduce((sum, item) => sum + item.kg, 0);
    const shortSlot = payload.eventSlot.split('(')[0].trim();

    const newOrder: TrackedOrder = {
      id: newId,
      type: 'party',
      zoneId: zone.id,
      zoneName: `${zone.region} Bulk Van (${zone.shortLabel})`,
      destinationShort: zone.shortLabel,
      routeTitle: `${zone.region} Bulk Van · ${zone.routeLandmark}`,
      routeSummary: `Navrangpura Kitchen → ${zone.routeLandmark} → ${payload.organizerName}`,
      statusText: `Party Slot Locked · ${payload.eventDate}`,
      currentStepIndex: 0,
      thermalTemp: 'Hot-Box 70°C',
      riderName: 'Maheshbhai Solanki',
      riderInitials: 'MS',
      riderVehicle: 'GJ-01-HV-9012',
      riderDistance: 'Scheduled dispatch',
      riderPhone: '+91 98250 88412',
      recipientName: payload.organizerName,
      recipientPhone: '+91 98250 44192',
      address: `${payload.organizerName}, ${zone.areas}, Ahmedabad`,
      items: payload.items.map((item) => ({ ...item })),
      subtotal: payload.subtotal,
      discount: payload.discount,
      deliveryFee: payload.vanFee,
      total: payload.total,
      depositPaid: payload.deposit,
      paymentMethod: '30% Advance Paid',
      eventDate: payload.eventDate,
      eventSlot: payload.eventSlot,
      guestCount: payload.guestCount,
      createdAt: nowTime,
      steps: [
        {
          title: 'Party Slot Locked (30% Advance Received)',
          detail: `Scheduled for ${payload.eventDate} · ${shortSlot} (${payload.guestCount} guests)`,
          time: nowTime,
          icon: 'check',
        },
        {
          title: 'Dedicated Steam Batch Reserved',
          detail: `${partyKg.toFixed(1)} kg assorted farsan queued for event morning`,
          time: 'Scheduled',
          icon: 'flame',
        },
        {
          title: `Packed in Stainless-Steel Hot Boxes (${partyKg.toFixed(1)} kg)`,
          detail: 'Includes eco-plates, napkins & 4L chutney canisters',
          time: 'Scheduled',
          icon: 'scale',
        },
        {
          title: `Bulk Van En Route to ${zone.shortLabel}`,
          detail: `Insulated hot-tray transport via ${zone.routeLandmark}`,
          time: 'Scheduled',
          icon: 'bike',
        },
        {
          title: `Event Handover · ${payload.organizerName}`,
          detail: `Delivery window ${shortSlot}`,
          time: shortSlot,
          icon: 'home',
        },
      ],
    };

    setOrders((prev) => [newOrder, ...prev.filter((o) => o.id !== newId)]);
    setActiveOrderId(newId);
    navigate('track');
    showToast(`Party slot #${newId} locked for ${payload.eventDate}`);
  };

  const handleAdvanceOrderStep = (orderId: string) => {
    const nowTime = formatCurrentTime();
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id !== orderId) return order;
        const nextIndex = Math.min(order.steps.length - 1, order.currentStepIndex + 1);
        const updatedSteps = order.steps.map((step, idx) =>
          idx === nextIndex ? { ...step, time: nowTime } : step
        );
        const statusMap = [
          'Order Confirmed',
          'Freshly Steaming in Kitchen',
          'Weighed & Thermal-Packed',
          'Out for Delivery · 14 mins away',
          'Delivered · Verified Handover',
        ];
        const distanceMap = [
          'Assigned at kitchen',
          'Steaming batch',
          'Loading rider bag',
          '2.1 km away',
          'Delivered',
        ];
        return {
          ...order,
          currentStepIndex: nextIndex,
          statusText: statusMap[nextIndex] ?? order.statusText,
          riderDistance: distanceMap[nextIndex] ?? order.riderDistance,
          steps: updatedSteps,
        };
      })
    );
  };

  const handleCallRider = (riderName: string, phone: string) => {
    showToast(`Calling ${riderName} at ${phone}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <Header
        activeView={activeView}
        onNavigate={navigate}
        selectedZone={selectedZone}
        totalKg={totalKg}
        deliveryFee={deliveryFee}
        grandTotal={grandTotal}
      />

      {activeView === 'shop' && (
        <ShopMenuView
          bag={bag}
          selectedZone={selectedZone}
          onSelectZone={setSelectedZoneId}
          onAddToBag={handleAddToBag}
          onAdjustItemKg={handleAdjustItemKg}
          onRemoveItem={handleRemoveItem}
          onNavigate={navigate}
        />
      )}

      {activeView === 'checkout' && (
        <CheckoutZonesView
          bag={bag}
          selectedZone={selectedZone}
          onSelectZone={setSelectedZoneId}
          onPlaceOrder={handlePlaceOrder}
          onNavigate={navigate}
        />
      )}

      {activeView === 'party' && (
        <PartyPreBookView onLockPartyOrder={handleLockPartyOrder} />
      )}

      {activeView === 'track' && (
        <OrderTrackingView
          orders={orders}
          activeOrderId={activeOrderId}
          onSelectOrderId={setActiveOrderId}
          onAdvanceOrderStep={handleAdvanceOrderStep}
          onCallRider={handleCallRider}
          onNavigate={navigate}
        />
      )}

      <Footer onNavigate={navigate} />
      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </div>
  );
}
