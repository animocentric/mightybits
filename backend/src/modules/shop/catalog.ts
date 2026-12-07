import type { Knex } from 'knex';
import { DateTime } from 'luxon';
import { db } from '../../db/knex.js';
import { publicUrl } from '../../lib/storage.js';
import { money } from '../../lib/util.js';
import { todayInFarm } from '../../lib/farm.js';
import { getShopSetting, farmTimezone, type DeliverySettings } from '../../lib/settings.js';

type Q = Knex | Knex.Transaction;
const GROWING = ['planned', 'sown', 'germinating', 'blackout', 'growing', 'ready_for_harvest'];

/**
 * Sellable grams per variety straight from the farm's harvested product lots: on hand minus reserved, never
 * quarantined or past best-before. Recording a harvest in the farm app updates this immediately.
 */
export async function availableGrams(varietyIds: number[], trx: Q = db) {
  const out = new Map<number, number>();
  if (!varietyIds.length) return out;
  const today = await todayInFarm(trx);
  const rows = await trx('product_lots').whereIn('variety_id', varietyIds).where({ quarantined: false })
    .where((w) => w.whereNull('best_before').orWhere('best_before', '>=', today))
    .groupBy('variety_id').select('variety_id', trx.raw('SUM(GREATEST(on_hand_g - reserved_g, 0)) as free'));
  for (const r of rows as any[]) out.set(r.variety_id, money(Number(r.free)));
  return out;
}

/** Earliest expected harvest of batches still growing, per variety (shown when out of stock). */
export async function nextHarvest(varietyIds: number[], trx: Q = db) {
  const out = new Map<number, string>();
  if (!varietyIds.length) return out;
  const rows = await trx('batches').whereIn('variety_id', varietyIds).whereIn('status', GROWING).whereNotNull('expected_harvest_at')
    .where('expected_harvest_at', '>=', new Date(Date.now() - 86400_000)).groupBy('variety_id').select('variety_id', trx.raw('MIN(expected_harvest_at) as at'));
  const tz = await farmTimezone(trx);
  for (const r of rows as any[]) out.set(r.variety_id, DateTime.fromJSDate(new Date(r.at)).setZone(tz).toISODate()!);
  return out;
}

export interface VariantView { id: number; label: string; weight_g: number; price: number; mrp: number | null; max_per_order: number; is_active: boolean; pack_size_id: number | null; available_qty: number; sort_order: number }
export interface ProductView {
  id: number; slug: string; name: string; variety_id: number; variety_name: string; crop_name: string; short_description: string | null; description: string | null;
  highlights: string[]; how_to_use: string | null; taste: string | null; good_for: string | null; image_credit: string | null; image_key: string | null; image_url: string | null; badge: string | null; is_active: boolean; is_featured: boolean; sort_order: number;
  available_g: number; in_stock: boolean; next_harvest: string | null; price_from: number | null; variants: VariantView[];
}

/** Products with live stock. `publicOnly` hides inactive products and variants. */
export async function listProducts(opts: { publicOnly?: boolean; slug?: string; ids?: number[] } = {}, trx: Q = db): Promise<ProductView[]> {
  const q = trx('shop_products as p').join('varieties as v', 'v.id', 'p.variety_id').join('crops as c', 'c.id', 'v.crop_id')
    .select('p.*', 'v.name as variety_name', 'c.name as crop_name').orderBy([{ column: 'p.sort_order' }, { column: 'p.name' }]);
  if (opts.publicOnly) q.where('p.is_active', true);
  if (opts.slug) q.where('p.slug', opts.slug);
  if (opts.ids) q.whereIn('p.id', opts.ids);
  const products = await q;
  if (!products.length) return [];
  const vq = trx('shop_variants').whereIn('product_id', products.map((p: any) => p.id)).orderBy([{ column: 'sort_order' }, { column: 'weight_g' }]);
  if (opts.publicOnly) vq.where('is_active', true);
  const variants = await vq;
  const varietyIds = [...new Set(products.map((p: any) => p.variety_id as number))];
  const [stock, harvest] = await Promise.all([availableGrams(varietyIds, trx), nextHarvest(varietyIds, trx)]);
  return products.map((p: any) => {
    const avail = stock.get(p.variety_id) ?? 0;
    const vs: VariantView[] = variants.filter((v: any) => v.product_id === p.id).map((v: any) => ({
      id: v.id, label: v.label, weight_g: Number(v.weight_g), price: Number(v.price), mrp: v.mrp == null ? null : Number(v.mrp), max_per_order: v.max_per_order,
      is_active: !!v.is_active, pack_size_id: v.pack_size_id, sort_order: v.sort_order, available_qty: Math.floor(avail / Number(v.weight_g)),
    }));
    const active = vs.filter((v) => v.is_active);
    return {
      id: p.id, slug: p.slug, name: p.name, variety_id: p.variety_id, variety_name: p.variety_name, crop_name: p.crop_name,
      short_description: p.short_description, description: p.description, highlights: p.highlights ?? [], how_to_use: p.how_to_use, taste: p.taste ?? null, good_for: p.good_for ?? null, image_credit: p.image_credit ?? null,
      image_key: p.image_key, image_url: publicUrl(p.image_key), badge: p.badge, is_active: !!p.is_active, is_featured: !!p.is_featured, sort_order: p.sort_order,
      available_g: avail, in_stock: active.some((v) => v.available_qty > 0), next_harvest: harvest.get(p.variety_id) ?? null,
      price_from: active.length ? Math.min(...active.map((v) => v.price)) : null, variants: vs,
    };
  });
}

export async function listPlans(opts: { publicOnly?: boolean; slug?: string } = {}, trx: Q = db) {
  const q = trx('shop_plans').orderBy([{ column: 'sort_order' }, { column: 'duration_months' }]);
  if (opts.publicOnly) q.where('is_active', true);
  if (opts.slug) q.where('slug', opts.slug);
  const plans = await q;
  if (!plans.length) return [];
  const items = await trx('shop_plan_items as i').join('shop_variants as sv', 'sv.id', 'i.variant_id').join('shop_products as p', 'p.id', 'sv.product_id')
    .whereIn('i.plan_id', plans.map((p: any) => p.id))
    .select('i.id', 'i.plan_id', 'i.variant_id', 'i.quantity', 'sv.label', 'sv.weight_g', 'sv.price', 'p.name as product_name', 'p.slug as product_slug', 'p.image_key', 'p.variety_id', 'sv.is_active as variant_active', 'p.is_active as product_active');
  return plans.map((p: any) => {
    const its = items.filter((i: any) => i.plan_id === p.id).map((i: any) => ({
      id: i.id, variant_id: i.variant_id, quantity: i.quantity, label: i.label, weight_g: Number(i.weight_g), price: Number(i.price), product_name: i.product_name,
      product_slug: i.product_slug, image_url: publicUrl(i.image_key), variety_id: i.variety_id, available: !!i.variant_active && !!i.product_active,
    }));
    const weeklyGrams = its.reduce((a: number, i: any) => a + i.weight_g * i.quantity, 0);
    const weeklyValue = its.reduce((a: number, i: any) => a + i.price * i.quantity, 0);
    return {
      id: p.id, slug: p.slug, name: p.name, duration_months: Number(p.duration_months), deliveries: p.deliveries, price: Number(p.price), mrp: p.mrp == null ? null : Number(p.mrp),
      tagline: p.tagline, description: p.description, features: p.features ?? [], image_key: p.image_key, image_url: publicUrl(p.image_key), is_popular: !!p.is_popular,
      is_active: !!p.is_active, sort_order: p.sort_order, items: its, weekly_grams: weeklyGrams, weekly_value: money(weeklyValue),
      per_delivery: money(Number(p.price) / Math.max(1, p.deliveries)), retail_value: money(weeklyValue * p.deliveries),
    };
  });
}

/** Upcoming dates on the given weekdays, starting `leadDays` from today (farm timezone). */
export async function upcomingDates(weekdays: number[], leadDays: number, daysAhead: number, trx: Q = db) {
  const tz = await farmTimezone(trx);
  const today = DateTime.now().setZone(tz).startOf('day');
  const out: string[] = [];
  for (let i = leadDays; i <= leadDays + daysAhead && out.length < 12; i++) {
    const d = today.plus({ days: i });
    if (weekdays.includes(d.weekday)) out.push(d.toISODate()!);
  }
  return out;
}

export async function deliverySlots(trx: Q = db) {
  const d: DeliverySettings = await getShopSetting('delivery', trx);
  return { dates: await upcomingDates(d.weekdays, Math.max(0, d.lead_days), d.max_days_ahead, trx), windows: d.windows };
}
