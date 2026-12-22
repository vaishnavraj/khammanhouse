import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  writeBatch,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { AhmedabadZone, BagItem, OrderStep, TrackedOrder } from '../data/storeData';

export type OrderStatus =
  | 'confirmed'
  | 'steaming'
  | 'packed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending_cod' | 'captured' | 'partially_paid' | 'refunded' | 'failed';

export interface PaymentRecord {
  id: string;
  ownerId: string;
  orderId: string;
  orderNumber: string;
  gateway: 'razorpay' | 'sandbox_hmac' | 'cod';
  gatewayOrderId: string;
  gatewayPaymentId: string;
  method: 'upi' | 'card' | 'netbanking' | 'cod';
  amount: number;
  currency: 'INR';
  status: PaymentStatus;
  signatureVerified: boolean;
  receiptRef: string;
  customerName: string;
  customerEmail?: string;
  refundId?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StoredOrderDoc {
  id: string;
  orderNumber: string;
  ownerId: string;
  type: 'instant' | 'party';
  zoneId: string;
  zoneName: string;
  destinationShort: string;
  routeTitle: string;
  routeSummary: string;
  status: OrderStatus;
  statusText: string;
  currentStepIndex: number;
  thermalTemp: string;
  riderName: string;
  riderInitials: string;
  riderVehicle: string;
  riderDistance: string;
  riderPhone: string;
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string;
  address: string;
  totalKg: number;
  itemCount: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  depositPaid?: number;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  paymentId: string;
  eventDate?: string;
  eventSlot?: string;
  guestCount?: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export const STAGE_METADATA: {
  status: OrderStatus;
  statusText: string;
  riderDistance: string;
  thermalTemp: string;
}[] = [
  {
    status: 'confirmed',
    statusText: 'Order Confirmed · Assigned to Kitchen',
    riderDistance: 'Assigned at kitchen',
    thermalTemp: '68°C',
  },
  {
    status: 'steaming',
    statusText: 'Freshly Steaming in Navrangpura',
    riderDistance: 'Steaming batch',
    thermalTemp: '72°C',
  },
  {
    status: 'packed',
    statusText: 'Weighed & Thermal-Packed',
    riderDistance: 'Loading rider bag',
    thermalTemp: '66°C',
  },
  {
    status: 'out_for_delivery',
    statusText: 'Out for Delivery · 14 mins away',
    riderDistance: '2.1 km away',
    thermalTemp: '64°C',
  },
  {
    status: 'delivered',
    statusText: 'Delivered · Verified Handover',
    riderDistance: 'Delivered',
    thermalTemp: 'Delivered',
  },
];

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
}

function formatTs(ts?: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'Just now';
  }
}

export function buildOrderSteps(docData: StoredOrderDoc): OrderStep[] {
  const createdTime = formatTs(docData.createdAt);
  const shortAddr = docData.address.split(',')[0] || docData.destinationShort;
  if (docData.type === 'party') {
    const shortSlot = (docData.eventSlot || '').split('(')[0].trim() || 'Scheduled slot';
    return [
      {
        title:
          docData.paymentStatus === 'pending_cod'
            ? 'Party Slot Requested'
            : 'Party Slot Locked (30% Advance Verified)',
        detail: `${docData.eventDate || 'Upcoming'} · ${shortSlot} (${docData.guestCount || 0} guests)`,
        time: createdTime,
        icon: 'check',
      },
      {
        title: 'Dedicated Steam Batch Reserved',
        detail: `${docData.totalKg.toFixed(1)} kg assorted farsan queued in Navrangpura`,
        time: docData.currentStepIndex >= 1 ? 'Active' : 'Scheduled',
        icon: 'flame',
      },
      {
        title: `Packed in Stainless-Steel Hot Boxes (${docData.totalKg.toFixed(1)} kg)`,
        detail: 'Includes eco-plates, napkins & 4L chutney canisters',
        time: docData.currentStepIndex >= 2 ? 'Packed' : 'Scheduled',
        icon: 'scale',
      },
      {
        title: `Bulk Van En Route to ${docData.destinationShort}`,
        detail: 'Insulated hot-tray transport',
        time: docData.currentStepIndex >= 3 ? 'En route' : 'Scheduled',
        icon: 'bike',
      },
      {
        title: `Event Handover · ${docData.recipientName}`,
        detail: `Delivery window ${shortSlot}`,
        time: docData.currentStepIndex >= 4 ? 'Completed' : shortSlot,
        icon: 'home',
      },
    ];
  }

  return [
    {
      title: 'Order Confirmed',
      detail: `Assigned to Batch #14 · ${docData.zoneName}`,
      time: createdTime,
      icon: 'check',
    },
    {
      title: 'Freshly Steamed in Navrangpura',
      detail: 'Preparing fresh batch and tempering spices',
      time: docData.currentStepIndex >= 1 ? 'Completed' : 'Pending',
      icon: 'flame',
    },
    {
      title: `Weighed & Thermal-Packed (${docData.totalKg.toFixed(2)} kg)`,
      detail: 'Digital scale check + fresh chutney tubs',
      time: docData.currentStepIndex >= 2 ? 'Completed' : 'Pending',
      icon: 'scale',
    },
    {
      title: `Out for Delivery (En route to ${docData.destinationShort})`,
      detail: docData.routeSummary,
      time: docData.currentStepIndex >= 3 ? 'Active' : 'Pending',
      icon: 'bike',
    },
    {
      title: `Delivered at ${shortAddr}`,
      detail: 'Handover verification',
      time: docData.currentStepIndex >= 4 ? 'Delivered' : 'Est. arrival',
      icon: 'home',
    },
  ];
}

export function mapStoredOrderToTracked(
  docData: StoredOrderDoc,
  items: BagItem[]
): TrackedOrder {
  return {
    id: docData.orderNumber,
    firestoreId: docData.id,
    type: docData.type,
    zoneId: docData.zoneId,
    zoneName: docData.zoneName,
    destinationShort: docData.destinationShort,
    routeTitle: docData.routeTitle,
    routeSummary: docData.routeSummary,
    statusText: docData.statusText,
    status: docData.status,
    currentStepIndex: docData.currentStepIndex,
    thermalTemp: docData.thermalTemp,
    riderName: docData.riderName,
    riderInitials: docData.riderInitials,
    riderVehicle: docData.riderVehicle,
    riderDistance: docData.riderDistance,
    riderPhone: docData.riderPhone,
    recipientName: docData.recipientName,
    recipientPhone: docData.recipientPhone,
    recipientEmail: docData.recipientEmail,
    address: docData.address,
    items,
    subtotal: docData.subtotal,
    discount: docData.discount,
    deliveryFee: docData.deliveryFee,
    total: docData.total,
    depositPaid: docData.depositPaid,
    paymentMethod: docData.paymentMethod,
    paymentStatus: docData.paymentStatus,
    paymentId: docData.paymentId,
    eventDate: docData.eventDate,
    eventSlot: docData.eventSlot,
    guestCount: docData.guestCount,
    createdAt: formatTs(docData.createdAt),
    steps: buildOrderSteps(docData),
  };
}

export interface PersistOrderInput {
  ownerId: string;
  customerEmail?: string | null;
  orderNumber: string;
  type: 'instant' | 'party';
  zone: AhmedabadZone;
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string;
  address: string;
  items: BagItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  depositPaid?: number;
  eventDate?: string;
  eventSlot?: string;
  guestCount?: number;
  payment: {
    gateway: 'razorpay' | 'sandbox_hmac' | 'cod';
    gatewayOrderId: string;
    gatewayPaymentId: string;
    method: 'upi' | 'card' | 'netbanking' | 'cod';
    amount: number;
    status: PaymentStatus;
    signatureVerified: boolean;
    receiptRef: string;
    label: string;
  };
}

export async function createOrderWithPaymentBatch(input: PersistOrderInput): Promise<{
  orderId: string;
  paymentId: string;
}> {
  const orderId = sanitizeId(input.orderNumber);
  const paymentId = sanitizeId(`PAY-${input.payment.receiptRef.replace(/[^a-zA-Z0-9]/g, '')}`);
  const shortAddr = input.address.split(',')[0]?.trim() || input.zone.shortLabel;
  const totalKg = Math.round(input.items.reduce((sum, i) => sum + i.kg, 0) * 100) / 100;

  const orderDocPayload: Record<string, unknown> = {
    orderNumber: input.orderNumber.toUpperCase().slice(0, 32),
    ownerId: input.ownerId,
    type: input.type,
    zoneId: input.zone.id,
    zoneName:
      input.type === 'party'
        ? `${input.zone.region} Bulk Van (${input.zone.shortLabel})`.slice(0, 80)
        : `${input.zone.region} Zone (${input.zone.shortLabel})`.slice(0, 80),
    destinationShort: input.zone.shortLabel.slice(0, 60),
    routeTitle:
      input.type === 'party'
        ? `${input.zone.region} Bulk Van · ${input.zone.routeLandmark}`.slice(0, 120)
        : `${input.zone.region} Zone Route · ${input.zone.routeLandmark}`.slice(0, 120),
    routeSummary: `Navrangpura Kitchen → ${input.zone.routeLandmark} → ${shortAddr}, ${input.zone.shortLabel}`.slice(
      0,
      240
    ),
    status: 'confirmed',
    statusText:
      input.type === 'party'
        ? `Party Slot Locked · ${input.eventDate || ''}`.trim().slice(0, 120)
        : `Order Confirmed · Est. ${input.zone.eta}`.slice(0, 120),
    currentStepIndex: 0,
    thermalTemp: input.type === 'party' ? 'Hot-Box 70°C' : '68°C',
    riderName: input.type === 'party' ? 'Maheshbhai Solanki' : 'Rameshbhai Patel',
    riderInitials: input.type === 'party' ? 'MS' : 'RP',
    riderVehicle: input.type === 'party' ? 'GJ-01-HV-9012' : 'GJ-01-XY-4829',
    riderDistance: input.type === 'party' ? 'Scheduled dispatch' : 'Assigned at kitchen',
    riderPhone: input.type === 'party' ? '+91 98250 88412' : '+91 98250 71204',
    recipientName: input.recipientName.trim().slice(0, 100),
    recipientPhone: input.recipientPhone.trim().slice(0, 24),
    address: input.address.trim().slice(0, 300),
    totalKg,
    itemCount: input.items.length,
    subtotal: input.subtotal,
    discount: input.discount,
    deliveryFee: input.deliveryFee,
    total: input.total,
    paymentMethod: input.payment.label.slice(0, 60),
    paymentStatus: input.payment.status,
    paymentId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.recipientEmail && input.recipientEmail.trim()) {
    orderDocPayload.recipientEmail = input.recipientEmail.trim().slice(0, 160);
  }
  if (typeof input.depositPaid === 'number') {
    orderDocPayload.depositPaid = input.depositPaid;
  }
  if (input.eventDate) {
    orderDocPayload.eventDate = input.eventDate.slice(0, 20);
  }
  if (input.eventSlot) {
    orderDocPayload.eventSlot = input.eventSlot.slice(0, 80);
  }
  if (typeof input.guestCount === 'number') {
    orderDocPayload.guestCount = Math.max(1, Math.round(input.guestCount));
  }

  const paymentDocPayload: Record<string, unknown> = {
    ownerId: input.ownerId,
    orderId,
    orderNumber: input.orderNumber.toUpperCase().slice(0, 32),
    gateway: input.payment.gateway,
    gatewayOrderId: input.payment.gatewayOrderId.slice(0, 128),
    gatewayPaymentId: input.payment.gatewayPaymentId.slice(0, 128),
    method: input.payment.method,
    amount: input.payment.amount,
    currency: 'INR',
    status: input.payment.status,
    signatureVerified: input.payment.signatureVerified,
    receiptRef: input.payment.receiptRef.slice(0, 64),
    customerName: input.recipientName.trim().slice(0, 100),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.customerEmail) {
    paymentDocPayload.customerEmail = input.customerEmail.slice(0, 160);
  }

  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', orderId);
  const paymentRef = doc(db, 'payments', paymentId);

  batch.set(orderRef, orderDocPayload);
  for (const item of input.items) {
    const itemId = sanitizeId(item.id);
    const itemRef = doc(db, 'orders', orderId, 'items', itemId);
    batch.set(itemRef, {
      dishId: itemId,
      name: item.name.slice(0, 100),
      kg: item.kg,
      rate: item.rate,
      lineTotal: Math.round(item.kg * item.rate),
    });
  }
  batch.set(paymentRef, paymentDocPayload);

  try {
    await batch.commit();
    return { orderId, paymentId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function fetchOrderItems(orderId: string): Promise<BagItem[]> {
  const path = `orders/${orderId}/items`;
  try {
    const snap = await getDocs(collection(db, path));
    return snap.docs.map((d) => {
      const data = d.data() as { dishId: string; name: string; kg: number; rate: number };
      return {
        id: data.dishId,
        name: data.name,
        kg: data.kg,
        rate: data.rate,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function advanceOrderStageInDb(orderId: string, currentStepIndex: number): Promise<void> {
  const nextIndex = Math.min(STAGE_METADATA.length - 1, currentStepIndex + 1);
  const meta = STAGE_METADATA[nextIndex];
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, path), {
      status: meta.status,
      statusText: meta.statusText,
      currentStepIndex: nextIndex,
      riderDistance: meta.riderDistance,
      thermalTemp: meta.thermalTemp,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markCodCollectedInDb(orderId: string, paymentId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', orderId), {
    paymentStatus: 'captured',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'payments', paymentId), {
    status: 'captured',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${paymentId}`);
  }
}

export async function markPaymentRefundedInDb(
  orderId: string,
  paymentId: string,
  refundId: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', orderId), {
    paymentStatus: 'refunded',
    status: 'cancelled',
    statusText: 'Cancelled · Payment Refunded',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'payments', paymentId), {
    status: 'refunded',
    refundId: refundId.slice(0, 128),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${paymentId}`);
  }
}

export async function cancelCustomerOrderInDb(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, path), {
      status: 'cancelled',
      statusText: 'Cancelled by Customer',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
