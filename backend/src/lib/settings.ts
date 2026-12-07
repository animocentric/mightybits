import { db, type Trx } from '../db/knex.js';

export interface StoreSettings {
  name: string; tagline: string; email: string; phone: string; whatsapp: string; address: string; instagram: string; logo_key: string | null;
}
export interface HomeSettings {
  hero_title: string; hero_subtitle: string; hero_image_key: string | null; announcement: string; about_title: string; about_text: string;
}
export interface PagesSettings {
  about_heading: string; about_intro: string; about_story: string; mission: string;
  values: { title: string; text: string }[];
  contact_intro: string; hours: string; map_query: string;
}
export interface DeliverySettings {
  /** ISO weekdays (1=Mon..7=Sun) on which one-off orders are delivered. */
  weekdays: number[];
  windows: string[];
  /** Orders must be placed at least this many days before the delivery day. */
  lead_days: number;
  max_days_ahead: number;
  fee: number;
  free_above: number;
  /** Serviceable PIN codes. Empty = deliver everywhere in the city. */
  pincodes: string[];
  city: string;
}
export interface PaymentMethodSetting { code: string; label: string; enabled: boolean; instructions?: string }
export interface PaymentSettings { methods: PaymentMethodSetting[]; upi_id: string; upi_name: string }
export interface SubscriptionSettings {
  /** Weekdays a subscriber may choose for the weekly delivery. */
  weekdays: number[];
  /** First delivery is at least this many days after activation. */
  start_lead_days: number;
  /** Farm scheduler creates each weekly order this many days before delivery. */
  order_lead_days: number;
  payment_methods: string[];
  /** Pack weight of the weekly box when the subscriber picks their greens (favourite or rotation). */
  box_weight_g: number;
}

export const DEFAULT_SHOP_SETTINGS = {
  store: {
    name: 'MightyBits', tagline: 'Mighty in every byte', email: 'hello@mightybits.in', phone: '8247620741', whatsapp: '918247620741',
    address: '16-2-67/16, CBCID Colony, Kukatpally, Hyderabad 500085', instagram: '', logo_key: null,
  } as StoreSettings,
  home: {
    hero_title: 'Mighty in every byte.',
    hero_subtitle: 'Tiny greens with big flavour and serious nutrition. Grown in small batches and harvested fresh for your kitchen.',
    hero_image_key: null,
    announcement: 'Weekly subscriptions with free delivery · Order on WhatsApp +91-8247620741',
    about_title: 'Small leaves. Mighty goodness.',
    about_text: 'Microgreens are the young seedlings of vegetables and herbs, harvested just 7–21 days after sprouting. At MightyBits we grow them in clean, indoor trays, from quality seed and filtered water, without chemical pesticides, and harvest close to delivery so they reach you crisp, living and full of flavour.',
  } as HomeSettings,
  pages: {
    about_heading: 'Growing mighty nutrition in the heart of Hyderabad',
    about_intro: 'MightyBits is a small indoor microgreens farm in Kukatpally. We grow, harvest and deliver living greens to homes, cafés and restaurants across Hyderabad.',
    about_story: 'We started MightyBits with a simple idea: the freshest greens are the ones grown closest to you. Supermarket greens can spend days in transit. Our microgreens are harvested on the morning of delivery, so they reach your kitchen at peak flavour and nutrition.\n\nEvery tray is grown in a clean, climate-controlled room on food-safe media, with no pesticides. Each batch carries its own ID, so we can trace every pack from seed to your door.',
    mission: 'Make fresh, nutrient-dense microgreens an easy, everyday part of every Hyderabad kitchen.',
    values: [
      { title: 'Freshness first', text: 'Harvested on delivery day, never stored for days.' },
      { title: 'Clean growing', text: 'No pesticides, controlled indoor environment, food-safe trays.' },
      { title: 'Fully traceable', text: 'Every batch is tracked from sowing to harvest to your order.' },
      { title: 'Local & sustainable', text: 'Grown in Kukatpally, delivered locally, minimal water use.' },
    ],
    contact_intro: 'Restaurants, cafés, gyms and families: message us for bulk or regular orders, or with any question about our greens.',
    hours: 'Mon–Sat · 8:00 AM – 7:00 PM',
    map_query: 'CBCID Colony, Kukatpally, Hyderabad 500085',
  } as PagesSettings,
  delivery: { weekdays: [2, 5], windows: ['Morning (7–10 AM)', 'Evening (5–8 PM)'], lead_days: 1, max_days_ahead: 14, fee: 40, free_above: 499, pincodes: [], city: 'Hyderabad' } as DeliverySettings,
  payments: {
    methods: [
      { code: 'cash', label: 'Cash on delivery', enabled: true },
      { code: 'upi', label: 'UPI (pay on delivery or to our UPI ID)', enabled: true, instructions: 'Pay to our UPI ID and share the screenshot on WhatsApp, or pay the delivery person.' },
    ],
    upi_id: '', upi_name: 'MightyBits',
  } as PaymentSettings,
  subscriptions: { weekdays: [1, 2, 3, 4, 5, 6, 7], start_lead_days: 2, order_lead_days: 2, payment_methods: ['upi', 'cash', 'bank_transfer'], box_weight_g: 100 } as SubscriptionSettings,
};
export type SettingKey = keyof typeof DEFAULT_SHOP_SETTINGS;
export const SETTING_KEYS = Object.keys(DEFAULT_SHOP_SETTINGS) as SettingKey[];

export async function getShopSetting<K extends SettingKey>(key: K, trx: Trx = db): Promise<(typeof DEFAULT_SHOP_SETTINGS)[K]> {
  const row = await trx('shop_settings').where({ key }).first();
  return { ...DEFAULT_SHOP_SETTINGS[key], ...(row?.value ?? {}) } as any;
}

export async function setShopSetting(key: SettingKey, value: unknown, trx: Trx = db) {
  await trx('shop_settings').insert({ key, value: JSON.stringify(value), updated_at: new Date() }).onConflict('key').merge();
}

export async function allShopSettings(trx: Trx = db) {
  const out: Record<string, unknown> = {};
  for (const k of SETTING_KEYS) out[k] = await getShopSetting(k, trx);
  return out as { [K in SettingKey]: (typeof DEFAULT_SHOP_SETTINGS)[K] };
}

/** Farm-app settings this store reads (order number prefix, timezone, payment methods). */
export async function farmSetting<T = any>(key: string, fallback: T, trx: Trx = db): Promise<T> {
  const row = await trx('settings').where({ key }).first();
  return { ...(fallback as object), ...(row?.value ?? {}) } as T;
}
export const farmTimezone = async (trx: Trx = db) => (await farmSetting('farm', { timezone: 'Asia/Kolkata' }, trx)).timezone as string;
export const farmSales = (trx: Trx = db) => farmSetting('sales', { order_prefix: 'SO', payment_methods: ['cash', 'upi', 'bank_transfer', 'card', 'cheque', 'other'] }, trx);
