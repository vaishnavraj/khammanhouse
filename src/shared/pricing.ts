export interface CatalogDishPrice {
  id: string;
  name: string;
  rate: number;
  fixedKg?: number;
}

export interface ZonePricing {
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

export const CATALOG_PRICES: Record<string, CatalogDishPrice> = {
  'vati-khaman': { id: 'vati-khaman', name: 'Vati Dal Khaman', rate: 260 },
  khandvi: { id: 'khandvi', name: 'Hand-Rolled Khandvi', rate: 320 },
  patra: { id: 'patra', name: 'Spiced Patra (Alu Vadi)', rate: 280 },
  'sev-khamani': { id: 'sev-khamani', name: 'Surti Sev Khamani', rate: 290 },
  'trio-box': { id: 'trio-box', name: 'Amdavad Trio Box (1 kg each)', rate: 270, fixedKg: 3 },
};

export const ZONE_PRICING_LIST: ZonePricing[] = [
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

export const ZONE_PRICING_MAP: Record<string, ZonePricing> = Object.fromEntries(
  ZONE_PRICING_LIST.map((zone) => [zone.id, zone])
);

export interface QuoteItemInput {
  id: string;
  kg: number;
}

export interface ServerPriceQuote {
  items: { id: string; name: string; kg: number; rate: number; lineTotal: number }[];
  totalKg: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  payableAmount: number;
  amountPaise: number;
  zone: ZonePricing;
}

export function calculateAuthoritativeQuote(
  orderType: 'instant' | 'party',
  zoneId: string,
  rawItems: QuoteItemInput[]
): ServerPriceQuote {
  const zone = ZONE_PRICING_MAP[zoneId];
  if (!zone) {
    throw new Error('Invalid delivery zone');
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 20) {
    throw new Error('Order must contain between 1 and 20 items');
  }

  const normalizedItems: { id: string; name: string; kg: number; rate: number; lineTotal: number }[] = [];
  for (const raw of rawItems) {
    if (!raw || typeof raw.id !== 'string' || typeof raw.kg !== 'number') {
      throw new Error('Invalid item format');
    }
    const dish = CATALOG_PRICES[raw.id];
    if (!dish) {
      throw new Error(`Unknown dish: ${raw.id}`);
    }
    if (!Number.isFinite(raw.kg) || raw.kg <= 0 || raw.kg > 250) {
      throw new Error(`Invalid weight for ${dish.name}`);
    }
    const kg = Math.round(raw.kg * 10) / 10;
    const lineTotal = Math.round(kg * dish.rate);
    normalizedItems.push({
      id: dish.id,
      name: dish.name,
      kg,
      rate: dish.rate,
      lineTotal,
    });
  }

  const totalKg = Math.round(normalizedItems.reduce((sum, i) => sum + i.kg, 0) * 10) / 10;
  const subtotal = normalizedItems.reduce((sum, i) => sum + i.lineTotal, 0);

  if (orderType === 'party') {
    if (totalKg < 5) {
      throw new Error('Party pre-booking requires at least 5 kg');
    }
    const discount = totalKg >= 10 ? Math.round(subtotal * 0.1) : 0;
    const deliveryFee = zone.vanFee;
    const total = subtotal - discount + deliveryFee;
    const payableAmount = Math.round(total * 0.3);
    return {
      items: normalizedItems,
      totalKg,
      subtotal,
      discount,
      deliveryFee,
      total,
      payableAmount,
      amountPaise: payableAmount * 100,
      zone,
    };
  }

  const discount = 0;
  const deliveryFee = totalKg >= zone.freeKg ? 0 : zone.fee;
  const total = subtotal + deliveryFee;
  return {
    items: normalizedItems,
    totalKg,
    subtotal,
    discount,
    deliveryFee,
    total,
    payableAmount: total,
    amountPaise: total * 100,
    zone,
  };
}
