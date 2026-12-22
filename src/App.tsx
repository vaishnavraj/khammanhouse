import { useState, useEffect, useCallback, useMemo } from 'react';
import { onAuthStateChanged, signInWithPopup, User } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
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
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  advanceOrderStageInDb,
  cancelCustomerOrderInDb,
  createOrderWithPaymentBatch,
  fetchOrderItems,
  mapStoredOrderToTracked,
  markCodCollectedInDb,
  markPaymentRefundedInDb,
  PaymentRecord,
  StoredOrderDoc,
} from './lib/ordersService';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { Toast } from './components/Toast';
import { ShopMenuView } from './components/ShopMenuView';
import { CheckoutZonesView } from './components/CheckoutZonesView';
import { PartyPreBookView } from './components/PartyPreBookView';
import { OrderTrackingView } from './components/OrderTrackingView';
import { PaymentsLedgerView } from './components/PaymentsLedgerView';
import { PaymentGatewayModal, VerifiedPaymentResult } from './components/PaymentGatewayModal';

const STORAGE_KEYS = {
  bag: 'khaman_co_bag_v1',
  zone: 'khaman_co_zone_v1',
};

function readInitialView(): ViewRoute {
  const hash = window.location.hash.replace('#', '');
  if (
    hash === 'party' ||
    hash === 'checkout' ||
    hash === 'track' ||
    hash === 'shop' ||
    hash === 'ledger'
  ) {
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

interface PendingPaymentIntent {
  orderType: 'instant' | 'party';
  zoneId: string;
  items: BagItem[];
  recipientName: string;
  recipientPhone: string;
  address: string;
  eventDate?: string;
  eventSlot?: string;
  guestCount?: number;
}

export default function App() {
  const [activeView, setActiveView] = useState<ViewRoute>(readInitialView);
  const [bag, setBag] = useState<BagItem[]>(() => loadJSON(STORAGE_KEYS.bag, INITIAL_BAG));
  const [selectedZoneId, setSelectedZoneId] = useState<string>(() =>
    loadJSON(STORAGE_KEYS.zone, 'central')
  );
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [storedOrders, setStoredOrders] = useState<StoredOrderDoc[]>([]);
  const [storedPayments, setStoredPayments] = useState<PaymentRecord[]>([]);
  const [itemsByOrderId, setItemsByOrderId] = useState<Record<string, BagItem[]>>({});
  const [activeOrderId, setActiveOrderId] = useState<string>(DEFAULT_TRACKED_ORDER.id);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [paymentIntent, setPaymentIntent] = useState<PendingPaymentIntent | null>(null);

  const isAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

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
    const onHashChange = () => setActiveView(readInitialView());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timeout = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [toastMessage]);

  // Real-time Firestore listener for orders
  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setStoredOrders([]);
      return;
    }

    const q = isAdmin
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50))
      : query(
          collection(db, 'orders'),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50)
        );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<StoredOrderDoc, 'id'>),
          id: d.id,
        }));
        setStoredOrders(docs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin]);

  // Real-time Firestore listener for payments ledger
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setStoredPayments([]);
      return;
    }

    const q = isAdmin
      ? query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(50))
      : query(
          collection(db, 'payments'),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          limit(50)
        );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const docs = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<PaymentRecord, 'id'>),
          id: d.id,
        }));
        setStoredPayments(docs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'payments');
      }
    );
    return unsubscribe;
  }, [authReady, uid, emailVerified, isAdmin]);

  // Lazy-fetch line items for currently tracked order from subcollection
  useEffect(() => {
    if (!uid || !emailVerified) return;
    const match = storedOrders.find(
      (o) => o.orderNumber.toUpperCase() === activeOrderId.toUpperCase() || o.id === activeOrderId
    );
    if (!match || itemsByOrderId[match.id]) return;

    let cancelled = false;
    void fetchOrderItems(match.id)
      .then((items) => {
        if (!cancelled) {
          setItemsByOrderId((prev) => ({ ...prev, [match.id]: items }));
        }
      })
      .catch(() => {
        // surfaced through ErrorBoundary / console
      });
    return () => {
      cancelled = true;
    };
  }, [uid, emailVerified, storedOrders, activeOrderId, itemsByOrderId]);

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

  const ensureSignedIn = useCallback(async (): Promise<User | null> => {
    if (auth.currentUser && auth.currentUser.emailVerified) {
      return auth.currentUser;
    }
    try {
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.emailVerified) {
        showToast('Please use a verified Google account to place orders.');
        return null;
      }
      showToast(`Signed in as ${result.user.displayName || result.user.email}`);
      return result.user;
    } catch {
      showToast('Sign-in was cancelled. Sign in with Google to save orders and payments.');
      return null;
    }
  }, [showToast]);

  const selectedZone =
    AHMEDABAD_ZONES.find((z) => z.id === selectedZoneId) ?? AHMEDABAD_ZONES[0];

  const totalKg = bag.reduce((sum, item) => sum + item.kg, 0);
  const subtotal = bag.reduce((sum, item) => sum + Math.round(item.kg * item.rate), 0);
  const deliveryFee = bag.length === 0 ? 0 : totalKg >= selectedZone.freeKg ? 0 : selectedZone.fee;
  const grandTotal = subtotal + deliveryFee;

  const trackedOrders: TrackedOrder[] = useMemo(() => {
    const mapped = storedOrders.map((docData) =>
      mapStoredOrderToTracked(docData, itemsByOrderId[docData.id] || [])
    );
    return mapped.length > 0 ? mapped : [DEFAULT_TRACKED_ORDER];
  }, [storedOrders, itemsByOrderId]);

  const paymentModalItems = useMemo(
    () => paymentIntent?.items.map((i) => ({ id: i.id, kg: i.kg })) ?? [],
    [paymentIntent]
  );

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

  const handlePlaceOrder = async (payload: {
    recipientName: string;
    recipientPhone: string;
    address: string;
    paymentMethod: 'UPI / Card' | 'Cash on Delivery';
  }) => {
    const signedInUser = await ensureSignedIn();
    if (!signedInUser) return;

    if (payload.paymentMethod === 'Cash on Delivery') {
      const orderNum = `AMD-${Math.floor(1000 + Math.random() * 9000)}`;
      const receiptRef = `COD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const { orderId } = await createOrderWithPaymentBatch({
        ownerId: signedInUser.uid,
        customerEmail: signedInUser.email,
        orderNumber: orderNum,
        type: 'instant',
        zone: selectedZone,
        recipientName: payload.recipientName,
        recipientPhone: payload.recipientPhone,
        address: payload.address,
        items: bag.map((item) => ({ ...item })),
        subtotal,
        discount: 0,
        deliveryFee,
        total: grandTotal,
        payment: {
          gateway: 'cod',
          gatewayOrderId: `cod_${orderNum}`,
          gatewayPaymentId: `cod_pending_${orderNum}`,
          method: 'cod',
          amount: grandTotal,
          status: 'pending_cod',
          signatureVerified: false,
          receiptRef,
          label: 'Cash on Delivery',
        },
      });
      setItemsByOrderId((prev) => ({ ...prev, [orderId]: bag.map((i) => ({ ...i })) }));
      setActiveOrderId(orderNum);
      setBag([]);
      navigate('track');
      showToast(`Order #${orderNum} saved in Firestore (COD pending).`);
      return;
    }

    setPaymentIntent({
      orderType: 'instant',
      zoneId: selectedZone.id,
      items: bag.map((item) => ({ ...item })),
      recipientName: payload.recipientName,
      recipientPhone: payload.recipientPhone,
      address: payload.address,
    });
  };

  const handleLockPartyOrder = async (payload: {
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
    const signedInUser = await ensureSignedIn();
    if (!signedInUser) return;

    const zone = AHMEDABAD_ZONES.find((z) => z.id === payload.zoneId) ?? AHMEDABAD_ZONES[2];
    setPaymentIntent({
      orderType: 'party',
      zoneId: zone.id,
      items: payload.items.map((item) => ({ ...item })),
      recipientName: payload.organizerName,
      recipientPhone: '+91 98250 44192',
      address: `${payload.organizerName}, ${zone.areas}, Ahmedabad`,
      eventDate: payload.eventDate,
      eventSlot: payload.eventSlot,
      guestCount: payload.guestCount,
    });
  };

  const handlePaymentVerified = async (result: VerifiedPaymentResult) => {
    if (!paymentIntent || !auth.currentUser) return;
    const zone =
      AHMEDABAD_ZONES.find((z) => z.id === paymentIntent.zoneId) ?? AHMEDABAD_ZONES[0];
    const items = result.serverQuote.items.map((i) => ({
      id: i.id,
      name: i.name,
      kg: i.kg,
      rate: i.rate,
    }));

    const { orderId } = await createOrderWithPaymentBatch({
      ownerId: auth.currentUser.uid,
      customerEmail: auth.currentUser.email,
      orderNumber: result.orderRef,
      type: paymentIntent.orderType,
      zone,
      recipientName: paymentIntent.recipientName,
      recipientPhone: paymentIntent.recipientPhone,
      address: paymentIntent.address,
      items,
      subtotal: result.serverQuote.subtotal,
      discount: result.serverQuote.discount,
      deliveryFee: result.serverQuote.deliveryFee,
      total: result.serverQuote.total,
      depositPaid: paymentIntent.orderType === 'party' ? result.amount : undefined,
      eventDate: paymentIntent.eventDate,
      eventSlot: paymentIntent.eventSlot,
      guestCount: paymentIntent.guestCount,
      payment: {
        gateway: result.gateway,
        gatewayOrderId: result.gatewayOrderId,
        gatewayPaymentId: result.gatewayPaymentId,
        method: result.method,
        amount: result.amount,
        status: result.status,
        signatureVerified: result.signatureVerified,
        receiptRef: result.receiptRef,
        label: result.label,
      },
    });

    setItemsByOrderId((prev) => ({ ...prev, [orderId]: items }));
    if (paymentIntent.orderType === 'instant') {
      setBag([]);
    }
    setPaymentIntent(null);
    setActiveOrderId(result.orderRef);
    navigate('track');
    showToast(`Verified payment ${result.receiptRef} saved for #${result.orderRef}.`);
  };

  const handleAdvanceOrderStep = async (orderIdOrNumber: string) => {
    const match = storedOrders.find(
      (o) => o.id === orderIdOrNumber || o.orderNumber === orderIdOrNumber
    );
    if (!match) {
      showToast('Sign in as the kitchen admin to update live order stages.');
      return;
    }
    await advanceOrderStageInDb(match.id, match.currentStepIndex);
    showToast(`Order #${match.orderNumber} updated live.`);
  };

  const handleCancelOrder = async (orderIdOrNumber: string) => {
    const match = storedOrders.find(
      (o) => o.id === orderIdOrNumber || o.orderNumber === orderIdOrNumber
    );
    if (!match) return;
    await cancelCustomerOrderInDb(match.id);
    showToast(`Order #${match.orderNumber} cancelled.`);
  };

  const handleMarkCodCollected = async (orderId: string, paymentId: string) => {
    await markCodCollectedInDb(orderId, paymentId);
    showToast('COD payment marked as collected.');
  };

  const handleRefundPayment = async (payment: PaymentRecord) => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/payments/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          gateway: payment.gateway,
          gatewayPaymentId: payment.gatewayPaymentId,
          amount: payment.amount,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; refundId?: string; error?: string };
      if (!res.ok || !data.ok || !data.refundId) {
        showToast(data.error || 'Refund could not be processed.');
        return;
      }
      await markPaymentRefundedInDb(payment.orderId, payment.id, data.refundId);
      showToast(`Refund ${data.refundId} recorded for #${payment.orderNumber}.`);
    } catch {
      showToast('Unable to process refund right now.');
    }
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
          orders={trackedOrders}
          activeOrderId={activeOrderId}
          isAdmin={isAdmin}
          onSelectOrderId={setActiveOrderId}
          onAdvanceOrderStep={handleAdvanceOrderStep}
          onCancelOrder={handleCancelOrder}
          onCallRider={handleCallRider}
          onNavigate={navigate}
        />
      )}

      {activeView === 'ledger' && (
        <PaymentsLedgerView
          user={user}
          authReady={authReady}
          isAdmin={isAdmin}
          orders={storedOrders}
          payments={storedPayments}
          onSignIn={() => {
            void ensureSignedIn();
          }}
          onSelectOrderToTrack={(orderNumber) => {
            setActiveOrderId(orderNumber);
            navigate('track');
          }}
          onAdvanceStage={(orderId, currentStepIndex) => {
            void advanceOrderStageInDb(orderId, currentStepIndex).then(() =>
              showToast('Order stage updated live.')
            );
          }}
          onMarkCodCollected={(orderId, paymentId) => {
            void handleMarkCodCollected(orderId, paymentId);
          }}
          onRefundPayment={(payment) => {
            void handleRefundPayment(payment);
          }}
        />
      )}

      <Footer onNavigate={navigate} />
      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />

      <PaymentGatewayModal
        open={Boolean(paymentIntent)}
        orderType={paymentIntent?.orderType ?? 'instant'}
        zoneId={paymentIntent?.zoneId ?? selectedZone.id}
        items={paymentModalItems}
        customerName={paymentIntent?.recipientName ?? ''}
        customerPhone={paymentIntent?.recipientPhone ?? ''}
        customerEmail={user?.email}
        onSuccess={handlePaymentVerified}
        onClose={() => setPaymentIntent(null)}
      />
    </div>
  );
}
