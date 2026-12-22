import dishKhamanImg from '../assets/images/dish_khaman_1797867755916.jpg';
import dishKhandviImg from '../assets/images/dish_khandvi_1797867756847.jpg';
import dishPatraImg from '../assets/images/dish_patra_1797867756613.jpg';
import dishSevKhamaniImg from '../assets/images/dish_sev_khamani_1797867755322.jpg';
import dishPartyBoxImg from '../assets/images/dish_party_box_1797867757908.jpg';

export type DishCategory = 'khaman' | 'khandvi' | 'patra' | 'combo';

export interface Dish {
  id: string;
  name: string;
  category: DishCategory;
  rate: number; // ₹ per kg
  batchTime: string;
  description: string;
  image: string;
  imageAlt: string;
  defaultKg: number;
  fixedKg?: number;
  featuredNote?: string;
}

export interface AhmedabadZone {
  id: string;
  region: string;
  label: string;
  shortLabel: string;
  areas: string;
  fee: number;
  freeKg: number;
  eta: string;
  vanFee: number;
  vanLabel: string;
  routeLandmark: string;
}

export interface BagItem {
  id: string;
  name: string;
  kg: number;
  rate: number;
}

export type OrderType = 'instant' | 'party';

export interface OrderStep {
  title: string;
  detail: string;
  time: string;
  icon: 'check' | 'flame' | 'scale' | 'bike' | 'home';
}

export interface TrackedOrder {
  id: string;
  firestoreId?: string;
  type: OrderType;
  zoneId: string;
  zoneName: string;
  destinationShort: string;
  routeTitle: string;
  routeSummary: string;
  status?: 'confirmed' | 'steaming' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
  statusText: string;
  currentStepIndex: number; // 0..4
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
  items: BagItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  depositPaid?: number;
  paymentMethod: string;
  paymentStatus?: 'pending_cod' | 'captured' | 'partially_paid' | 'refunded' | 'failed';
  paymentId?: string;
  eventDate?: string;
  eventSlot?: string;
  guestCount?: number;
  createdAt: string;
  steps: OrderStep[];
}

export type ViewRoute = 'shop' | 'party' | 'checkout' | 'track' | 'ledger';

export const DISHES: Dish[] = [
  {
    id: 'vati-khaman',
    name: 'Vati Dal Khaman',
    category: 'khaman',
    rate: 260,
    batchTime: 'Batch 08:30 AM',
    description:
      'Coarse-ground chana dal steamed to a tender crumb, tempered with mustard seeds, hing, and fresh green chutney.',
    image: dishKhamanImg,
    imageAlt: 'Steamed Vati Dal Khaman with mustard seeds, curry leaves, and green mint chutney',
    defaultKg: 1,
  },
  {
    id: 'khandvi',
    name: 'Hand-Rolled Khandvi',
    category: 'khandvi',
    rate: 320,
    batchTime: 'Batch 08:40 AM',
    description:
      'Thin, silky gram-flour and buttermilk ribbons rolled by hand with toasted sesame, grated coconut, and coriander.',
    image: dishKhandviImg,
    imageAlt: 'Hand-rolled golden Gujarati Khandvi garnished with sesame seeds and fresh coconut',
    defaultKg: 0.5,
  },
  {
    id: 'patra',
    name: 'Spiced Patra (Alu Vadi)',
    category: 'patra',
    rate: 280,
    batchTime: 'Batch 08:20 AM',
    description:
      'Tender colocasia leaves layered with sweet-tangy tamarind jaggery besan paste, steamed and crisp-tempered in sesame.',
    image: dishPatraImg,
    imageAlt: 'Gujarati Spiced Patra pinwheels layered with tamarind jaggery besan paste and sesame',
    defaultKg: 1,
  },
  {
    id: 'sev-khamani',
    name: 'Surti Sev Khamani',
    category: 'khaman',
    rate: 290,
    batchTime: 'Batch 08:35 AM',
    description:
      'Crumbled spiced chana dal khaman tossed with garlic-green chili tempering, packed separately with nylon sev and pomegranate.',
    image: dishSevKhamaniImg,
    imageAlt: 'Surti Sev Khamani topped with fine nylon sev and ruby pomegranate arils',
    defaultKg: 1,
  },
  {
    id: 'trio-box',
    name: 'Amdavad Trio Box (1 kg each)',
    category: 'combo',
    rate: 270,
    batchTime: 'Fresh Hourly',
    description:
      '1 kg Vati Dal Khaman + 1 kg Hand-Rolled Khandvi + 1 kg Spiced Patra, packed in thermal foil trays with mint & tamarind chutneys.',
    image: dishPartyBoxImg,
    imageAlt: 'Amdavad Trio Farsan Party Box with Khaman, Khandvi, Patra, mint and tamarind chutneys',
    defaultKg: 3,
    fixedKg: 3,
    featuredNote: 'Host Favorite · Serves 12–15',
  },
];

export const AHMEDABAD_ZONES: AhmedabadZone[] = [
  {
    id: 'central',
    region: 'Central',
    label: 'Central · Navrangpura & CG Rd',
    shortLabel: 'Navrangpura',
    areas: 'Navrangpura, CG Rd',
    fee: 30,
    freeKg: 3,
    eta: '25–35 mins',
    vanFee: 0,
    vanLabel: 'Central · CG Road / Navrangpura (Free Van)',
    routeLandmark: 'CG Road & Law Garden',
  },
  {
    id: 'west',
    region: 'West',
    label: 'West · Satellite & Bodakdev',
    shortLabel: 'Satellite',
    areas: 'Satellite, Vastrapur, Bodakdev',
    fee: 45,
    freeKg: 4,
    eta: '35–45 mins',
    vanFee: 150,
    vanLabel: 'West · Satellite / Bodakdev / Sindhu Bhavan (₹150 Van)',
    routeLandmark: 'Drive-In Road',
  },
  {
    id: 'southwest',
    region: 'South-West',
    label: 'South-West · Prahlad Nagar',
    shortLabel: 'Prahlad Nagar',
    areas: 'Prahlad Nagar, SG Hwy',
    fee: 50,
    freeKg: 4,
    eta: '40–50 mins',
    vanFee: 150,
    vanLabel: 'South-West · Prahlad Nagar / SG Highway (₹150 Van)',
    routeLandmark: 'SG Highway',
  },
  {
    id: 'outerwest',
    region: 'Outer West',
    label: 'Outer West · Bopal & Shilaj',
    shortLabel: 'Bopal',
    areas: 'Bopal, South Bopal, Shilaj',
    fee: 65,
    freeKg: 5,
    eta: '50–65 mins',
    vanFee: 220,
    vanLabel: 'Outer West · Bopal / Shilaj (₹220 Van)',
    routeLandmark: 'SP Ring Road',
  },
  {
    id: 'north',
    region: 'North',
    label: 'North · Sabarmati & Motera',
    shortLabel: 'Sabarmati',
    areas: 'Sabarmati, Motera, Chandkheda',
    fee: 60,
    freeKg: 5,
    eta: '45–60 mins',
    vanFee: 200,
    vanLabel: 'North · Sabarmati / Chandkheda (₹200 Van)',
    routeLandmark: 'Ashram Road',
  },
  {
    id: 'east',
    region: 'East',
    label: 'East · Maninagar & Kankaria',
    shortLabel: 'Maninagar',
    areas: 'Maninagar, Kankaria',
    fee: 55,
    freeKg: 5,
    eta: '45–55 mins',
    vanFee: 200,
    vanLabel: 'East · Maninagar / Kankaria (₹200 Van)',
    routeLandmark: 'Riverfront & Kankaria Rd',
  },
];

export const WEIGHT_OPTIONS = [0.5, 1, 2, 5];

export const CATEGORY_TABS: { id: 'all' | DishCategory; label: string }[] = [
  { id: 'all', label: 'All Farsan' },
  { id: 'khaman', label: 'Steamed Khaman' },
  { id: 'khandvi', label: 'Hand-Rolled Khandvi' },
  { id: 'patra', label: 'Spiced Patra' },
  { id: 'combo', label: 'Party Boxes' },
];

export const INITIAL_BAG: BagItem[] = [
  { id: 'vati-khaman', name: 'Vati Dal Khaman', kg: 1.0, rate: 260 },
  { id: 'khandvi', name: 'Hand-Rolled Khandvi', kg: 0.5, rate: 320 },
  { id: 'patra', name: 'Spiced Patra (Alu Vadi)', kg: 1.0, rate: 280 },
];

export const PARTY_BULK_ITEMS = [
  {
    id: 'vati-khaman',
    name: 'Vati Dal Khaman (Hot Tray)',
    shortName: 'Vati Dal Khaman',
    rate: 260,
    note: '₹260/kg · Includes green & tamarind chutney',
    image: dishKhamanImg,
    defaultKg: 10,
  },
  {
    id: 'khandvi',
    name: 'Hand-Rolled Khandvi',
    shortName: 'Hand-Rolled Khandvi',
    rate: 320,
    note: '₹320/kg · Tempered with sesame & coconut',
    image: dishKhandviImg,
    defaultKg: 5,
  },
  {
    id: 'patra',
    name: 'Spiced Patra (Alu Vadi)',
    shortName: 'Spiced Patra',
    rate: 280,
    note: '₹280/kg · Tamarind-jaggery steamed rolls',
    image: dishPatraImg,
    defaultKg: 5,
  },
];

export const PARTY_SLOTS = [
  '07:30 AM – 08:30 AM (Breakfast)',
  '11:00 AM – 12:00 PM (Office Brunch)',
  '04:30 PM – 05:30 PM (Hi-Tea)',
  '07:00 PM – 08:00 PM (Dinner)',
];

export const DEFAULT_TRACKED_ORDER: TrackedOrder = {
  id: 'AMD-8492',
  type: 'instant',
  zoneId: 'west',
  zoneName: 'West Zone (Satellite)',
  destinationShort: 'Satellite',
  routeTitle: 'West Zone Route · Drive-In Road',
  routeSummary: 'Navrangpura Kitchen → Drive-In Cinema → Goyal Intercity, Satellite',
  statusText: 'Out for Delivery · 14 mins away',
  currentStepIndex: 3,
  thermalTemp: '64°C',
  riderName: 'Rameshbhai Patel',
  riderInitials: 'RP',
  riderVehicle: 'GJ-01-XY-4829',
  riderDistance: '2.1 km away',
  riderPhone: '+91 98250 71204',
  recipientName: 'Neha Desai',
  recipientPhone: '+91 98250 44192',
  address: 'B-402, Goyal Intercity, Near Drive-In Cinema, Satellite, Ahmedabad 380054',
  items: [
    { id: 'vati-khaman', name: 'Vati Dal Khaman', kg: 1.0, rate: 260 },
    { id: 'khandvi', name: 'Hand-Rolled Khandvi', kg: 0.5, rate: 320 },
    { id: 'patra', name: 'Spiced Patra (Alu Vadi)', kg: 1.0, rate: 280 },
  ],
  subtotal: 700,
  discount: 0,
  deliveryFee: 45,
  total: 745,
  paymentMethod: 'Paid via UPI',
  createdAt: '08:15 AM',
  steps: [
    {
      title: 'Order Confirmed',
      detail: 'Assigned to Batch #14 · West Zone Dispatch',
      time: '08:15 AM',
      icon: 'check',
    },
    {
      title: 'Freshly Steamed in Navrangpura',
      detail: 'Khaman, Khandvi & Patra tempered fresh',
      time: '08:28 AM',
      icon: 'flame',
    },
    {
      title: 'Weighed & Thermal-Packed (2.50 kg)',
      detail: 'Verified digital scale weight + 3 chutney tubs',
      time: '08:36 AM',
      icon: 'scale',
    },
    {
      title: 'Out for Delivery (En route to Satellite)',
      detail: 'Crossing Drive-In Road · 14 mins remaining',
      time: '08:42 AM',
      icon: 'bike',
    },
    {
      title: 'Delivered at Goyal Intercity',
      detail: 'Estimated arrival',
      time: 'Est. 08:56 AM',
      icon: 'home',
    },
  ],
};

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatKg(kg: number): string {
  return Number.isInteger(kg) ? `${kg.toFixed(1)} kg` : `${kg.toFixed(1)} kg`;
}

export function getTomorrowDateISO(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const year = tomorrow.getFullYear();
  const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const day = String(tomorrow.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
