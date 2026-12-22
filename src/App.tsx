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
  STAGE_METADATA,
  StoredOrderDoc,
} from './lib/ordersService';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { Toast } from './components/Toast';
import { ShopMenuView } from './components/ShopMenuView';
import { CheckoutZonesView } from './components/CheckoutZonesView';
import { PartyPreBookView } from './components/PartyPreBookView';
import { OrderTrackingView, TrackingNotificationResult } from './components/OrderTrackingView';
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
  recipientEmail?: string;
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

  const sendOrderTrackingNotification = useCallback(
    async (
      orderLike: {
        orderNumber: string;
        statusText: string;
        recipientName: string;
        recipientPhone: string;
        recipientEmail?: string;
        zoneName: string;
        address: string;
        total: number;
        paymentMethod: string;
        paymentStatus?: string;
        paymentId?: string;
        items: BagItem[];
      },
      channels: ('whatsapp' | 'email')[] = ['whatsapp', 'email'],
      silent = false
    ): Promise<TrackingNotificationResult | null> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.emailVerified) {
        if (!silent) {
          showToast('Sign in with Google to send WhatsApp or email tracking updates.');
        }
        return null;
      }

      try {
        const idToken = await currentUser.getIdToken();
        const res = await fetch('/api/notifications/order-update', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            orderNumber: orderLike.orderNumber,
            statusText: orderLike.statusText,
            recipientName: orderLike.recipientName,
            recipientPhone: orderLike.recipientPhone,
            recipientEmail: orderLike.recipientEmail || '',
            zoneName: orderLike.zoneName,
            address: orderLike.address,
            total: orderLike.total,
            paymentMethod: orderLike.paymentMethod,
            paymentStatus: orderLike.paymentStatus || 'confirmed',
            paymentId: orderLike.paymentId || '',
            items: orderLike.items,
            trackingUrl: `${window.location.origin}/#track`,
            channels,
          }),
        });
        const data = (await res.json()) as TrackingNotificationResult & {
          ok?: boolean;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          if (!silent) {
            showToast(data.error || 'Unable to prepare tracking notification.');
          }
          return null;
        }
        if (!silent) {
          const notes: string[] = [];
          if (channels.includes('whatsapp') && data.whatsapp) {
            notes.push(
              data.whatsapp.status === 'sent' ? 'WhatsApp sent' : 'WhatsApp link ready'
            );
          }
          if (channels.includes('email') && data.email) {
            notes.push(
              data.email.status === 'sent'
                ? 'Email sent'
                : data.email.status === 'draft_ready'
                ? 'Email draft ready'
                : data.email.detail
            );
          }
          if (notes.length > 0) {
            showToast(`#${orderLike.orderNumber}: ${notes.join(' · ')}`);
          }
        }
        return data;
      } catch {
        if (!silent) {
          showToast('Unable to reach notification service.');
        }
        return null;
      }
    },
    [showToast]
  );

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
    recipientEmail: string;
    address: string;
    paymentMethod: 'UPI / Card' | 'Cash on Delivery';
  }) => {
    const signedInUser = await ensureSignedIn();
    if (!signedInUser) return;
    const effectiveEmail = payload.recipientEmail || signedInUser.email || '';

    if (payload.paymentMethod === 'Cash on Delivery') {
      const orderNum = `AMD-${Math.floor(1000 + Math.random() * 9000)}`;
      const receiptRef = `COD-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const orderItems = bag.map((item) => ({ ...item }));
      const { orderId, paymentId } = await createOrderWithPaymentBatch({
        ownerId: signedInUser.uid,
        customerEmail: effectiveEmail || signedInUser.email,
        orderNumber: orderNum,
        type: 'instant',
        zone: selectedZone,
        recipientName: payload.recipientName,
        recipientPhone: payload.recipientPhone,
        recipientEmail: effectiveEmail,
        address: payload.address,
        items: orderItems,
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
      setItemsByOrderId((prev) => ({ ...prev, [orderId]: orderItems }));
      setActiveOrderId(orderNum);
      setBag([]);
      navigate('track');
      showToast(`Order #${orderNum} saved in Firestore (COD pending).`);
      void sendOrderTrackingNotification(
        {
          orderNumber: orderNum,
          statusText: `Order Confirmed · Est. ${selectedZone.eta}`,
          recipientName: payload.recipientName,
          recipientPhone: payload.recipientPhone,
          recipientEmail: effectiveEmail,
          zoneName: `${selectedZone.region} Zone (${selectedZone.shortLabel})`,
          address: payload.address,
          total: grandTotal,
          paymentMethod: 'Cash on Delivery',
          paymentStatus: 'pending_cod',
          paymentId,
          items: orderItems,
        },
        ['whatsapp', 'email'],
        true
      );
      return;
    }

    setPaymentIntent({
      orderType: 'instant',
      zoneId: selectedZone.id,
      items: bag.map((item) => ({ ...item })),
      recipientName: payload.recipientName,
      recipientPhone: payload.recipientPhone,
      recipientEmail: effectiveEmail,
      address: payload.address,
    });
  };

  const handleLockPartyOrder = async (payload: {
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
  }) => {
    const signedInUser = await ensureSignedIn();
    if (!signedInUser) return;

    const zone = AHMEDABAD_ZONES.find((z) => z.id === payload.zoneId) ?? AHMEDABAD_ZONES[2];
    setPaymentIntent({
      orderType: 'party',
      zoneId: zone.id,
      items: payload.items.map((item) => ({ ...item })),
      recipientName: payload.organizerName,
      recipientPhone: payload.recipientPhone,
      recipientEmail: payload.recipientEmail || signedInUser.email || '',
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
    const effectiveEmail = paymentIntent.recipientEmail || auth.currentUser.email || '';

    const { orderId, paymentId } = await createOrderWithPaymentBatch({
      ownerId: auth.currentUser.uid,
      customerEmail: effectiveEmail || auth.currentUser.email,
      orderNumber: result.orderRef,
      type: paymentIntent.orderType,
      zone,
      recipientName: paymentIntent.recipientName,
      recipientPhone: paymentIntent.recipientPhone,
      recipientEmail: effectiveEmail,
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
    const intentSnapshot = paymentIntent;
    setPaymentIntent(null);
    setActiveOrderId(result.orderRef);
    navigate('track');
    showToast(`Verified payment ${result.receiptRef} saved for #${result.orderRef}.`);
    void sendOrderTrackingNotification(
      {
        orderNumber: result.orderRef,
        statusText:
          intentSnapshot.orderType === 'party'
            ? `Party Slot Locked · ${intentSnapshot.eventDate || ''}`.trim()
            : `Order Confirmed · Est. ${zone.eta}`,
        recipientName: intentSnapshot.recipientName,
        recipientPhone: intentSnapshot.recipientPhone,
        recipientEmail: effectiveEmail,
        zoneName:
          intentSnapshot.orderType === 'party'
            ? `${zone.region} Bulk Van (${zone.shortLabel})`
            : `${zone.region} Zone (${zone.shortLabel})`,
        address: intentSnapshot.address,
        total: result.serverQuote.total,
        paymentMethod: result.label,
        paymentStatus: result.status,
        paymentId,
        items,
      },
      ['whatsapp', 'email'],
      true
    );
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
    const nextIndex = Math.min(STAGE_METADATA.length - 1, match.currentStepIndex + 1);
    const nextMeta = STAGE_METADATA[nextIndex];
    showToast(`Order #${match.orderNumber} updated live.`);
    void sendOrderTrackingNotification(
      {
        orderNumber: match.orderNumber,
        statusText: nextMeta.statusText,
        recipientName: match.recipientName,
        recipientPhone: match.recipientPhone,
        recipientEmail: match.recipientEmail,
        zoneName: match.zoneName,
        address: match.address,
        total: match.total,
        paymentMethod: match.paymentMethod,
        paymentStatus: match.paymentStatus,
        paymentId: match.paymentId,
        items: itemsByOrderId[match.id] || [],
      },
      ['whatsapp', 'email'],
      true
    );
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
          userEmail={user?.email}
          onSelectZone={setSelectedZoneId}
          onPlaceOrder={handlePlaceOrder}
          onNavigate={navigate}
        />
      )}

      {activeView === 'party' && (
        <PartyPreBookView
          userEmail={user?.email}
          onLockPartyOrder={handleLockPartyOrder}
        />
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
          onSendTrackingNotification={(order, channels) =>
            sendOrderTrackingNotification(
              {
                orderNumber: order.id,
                statusText: order.statusText,
                recipientName: order.recipientName,
                recipientPhone: order.recipientPhone,
                recipientEmail: order.recipientEmail,
                zoneName: order.zoneName,
                address: order.address,
                total: order.total,
                paymentMethod: order.paymentMethod,
                paymentStatus: order.paymentStatus,
                paymentId: order.paymentId,
                items: order.items,
              },
              channels,
              false
            )
          }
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
          onAdvanceStage={(orderId) => {
            void handleAdvanceOrderStep(orderId);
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
