import type { Knex } from 'knex';
import { ensurePackSize } from '../modules/shop/orders.js';
import { slugify } from '../lib/util.js';
import { getShopSetting, setShopSetting } from '../lib/settings.js';
import type { Storage } from '../lib/storage.js';

/**
 * The product listing of the original mightybits.in website (its script.js PRODUCTS / PLANS, Dec 2026),
 * imported into the store and the farm catalogue. Photos and brand files are copied from the live site into
 * storage (R2) under `shop/…`, so they never clash with the farm app's own files in a shared bucket.
 */
export const LIVE_SITE = 'https://mightybits.in';

interface LiveProduct {
  id: string; name: string; taste: string; goodFor: string; prices: Record<50 | 100 | 200, number>; credit: string;
  /** Farm crop to use (matched by name or alias, created when missing) and the variety name to create under it. */
  crop: string; aliases: string[]; variety: string; code: string; prefer?: string;
}

export const LIVE_PRODUCTS: LiveProduct[] = [
  { id: 'sunflower', name: 'Sunflower', taste: 'Nutty, crunchy, juicy', goodFor: 'Salads, wraps, snacking', prices: { 50: 155, 100: 280, 200: 475 }, credit: 'Photo by Pannet, CC BY 4.0', crop: 'Sunflower', aliases: ['sunflower'], variety: 'Sunflower', code: 'SUN' },
  { id: 'pea', name: 'Pea Shoots', taste: 'Sweet, fresh, like garden peas', goodFor: 'Stir-fries, salads, smoothies', prices: { 50: 155, 100: 280, 200: 475 }, credit: 'Photo by Fumikas Sagisavas, CC0', crop: 'Pea', aliases: ['pea', 'peas', 'pea shoots'], variety: 'Pea Shoots', code: 'PEA' },
  { id: 'radish', name: 'Pink Radish', taste: 'Peppery, bold, a little spicy', goodFor: 'Sandwiches, tacos, chaat', prices: { 50: 155, 100: 280, 200: 475 }, credit: 'Photo by Stacy Spensley, CC BY 2.0', crop: 'Radish', aliases: ['radish'], variety: 'Pink Radish', code: 'RAD', prefer: 'pink' },
  { id: 'broccoli', name: 'Broccoli', taste: 'Mild, earthy, slightly bitter', goodFor: 'Smoothies, omelettes, bowls', prices: { 50: 160, 100: 290, 200: 495 }, credit: 'Photo by Julie Gibbons, CC BY 2.0', crop: 'Broccoli', aliases: ['broccoli'], variety: 'Broccoli', code: 'BRO' },
  { id: 'mustard', name: 'Mustard', taste: 'Sharp, tangy, wasabi-like kick', goodFor: 'Parathas, sandwiches, dals', prices: { 50: 155, 100: 280, 200: 475 }, credit: 'Photo by Goldlocki, CC BY-SA 3.0', crop: 'Mustard', aliases: ['mustard'], variety: 'Mustard', code: 'MUS' },
  { id: 'amaranth', name: 'Red Amaranth', taste: 'Mild, earthy, beautiful colour', goodFor: 'Garnish, salads, raita', prices: { 50: 160, 100: 290, 200: 495 }, credit: 'Photo by U.S. Department of Agriculture, Public domain', crop: 'Amaranth', aliases: ['amaranth', 'red amaranth'], variety: 'Red Amaranth', code: 'AMA', prefer: 'red' },
  { id: 'fenugreek', name: 'Fenugreek (Methi)', taste: 'Slightly bitter, aromatic', goodFor: 'Theplas, curries, salads', prices: { 50: 155, 100: 280, 200: 475 }, credit: 'Photo by M.Raghu praveera, CC BY-SA 4.0', crop: 'Fenugreek', aliases: ['fenugreek', 'methi', 'fenugreek (methi)'], variety: 'Methi', code: 'MET' },
  { id: 'basil', name: 'Basil', taste: 'Sweet, aromatic, herby', goodFor: 'Pasta, pizza, bruschetta', prices: { 50: 165, 100: 299, 200: 510 }, credit: 'Photo by Jon Eben Field, CC BY 2.0', crop: 'Basil', aliases: ['basil'], variety: 'Basil', code: 'BAS' },
  { id: 'wheatgrass', name: 'Wheatgrass', taste: 'Grassy, fresh, sweet finish', goodFor: 'Juices, shots, smoothies', prices: { 50: 155, 100: 280, 200: 475 }, credit: 'Photo by Mokkie, CC BY-SA 3.0', crop: 'Wheatgrass', aliases: ['wheatgrass', 'wheat grass', 'wheat'], variety: 'Wheatgrass', code: 'WHG' },
  { id: 'mix', name: 'MightyBits Mix', taste: 'A colourful blend of our favourites', goodFor: 'Everything: salads, bowls, garnish', prices: { 50: 160, 100: 295, 200: 500 }, credit: 'Photo by katerha, CC BY 2.0', crop: 'Mix', aliases: ['mix', 'mixed', 'microgreens mix', 'mightybits mix'], variety: 'MightyBits Mix', code: 'MIX', prefer: 'mightybits' },
];

/** Weekly subscription plans from the live site (one 100 g box a week, free delivery). */
export const LIVE_PLANS = [
  { slug: 'monthly', name: 'Monthly', duration_months: 1, deliveries: 4, price: 999, is_popular: false, sort_order: 1 },
  { slug: '3-months', name: '3 Months', duration_months: 3, deliveries: 13, price: 2999, is_popular: true, sort_order: 3 },
  { slug: '6-months', name: '6 Months', duration_months: 6, deliveries: 26, price: 5999, is_popular: false, sort_order: 4 },
];
const PLAN_FEATURES = ['One 100 g box of fresh microgreens every week', 'Free delivery on every box', 'Pick a favourite, or rotate weekly', 'Choose any delivery day, Monday to Sunday', 'Pause any time from your account'];

/** Files used by the live website, copied into storage. Keys must match the media route (`shop/<folder>/<file>`). */
export const LIVE_FILES = [
  ...LIVE_PRODUCTS.map((p) => ({ url: `${LIVE_SITE}/assets/products/${p.id}.jpg`, key: `shop/products/${p.id}.jpg`, type: 'image/jpeg' })),
  { url: `${LIVE_SITE}/assets/logo-full.png`, key: 'shop/brand/logo-full.png', type: 'image/png' },
  { url: `${LIVE_SITE}/assets/logo-mark.png`, key: 'shop/brand/logo-mark.png', type: 'image/png' },
  { url: `${LIVE_SITE}/assets/favicon.png`, key: 'shop/brand/favicon.png', type: 'image/png' },
];
const imageKey = (p: LiveProduct) => `shop/products/${p.id}.jpg`;
/** Web address of the product: mightybits.in/shop/<slug>. */
const slugFor = (p: LiveProduct) => slugify(p.name.replace(/\(.*\)/, '').trim() || p.id);

export interface ImportOptions {
  /** Replace existing farm prices (product_prices) for these varieties with the live-site prices. */
  overwritePrices?: boolean;
  /** Hide store products that are not part of the live listing. */
  hideOthers?: boolean;
  /** Also update plan prices and the site texts / subscription settings. */
  updatePlansAndSettings?: boolean;
  /** Only the farm catalogue (crops, varieties, pack sizes, prices): no store tables are touched. */
  farmOnly?: boolean;
  /** Run everything, report, then roll back. */
  dryRun?: boolean;
  log?: (msg: string) => void;
}

/** Copies the live site's files into storage. Existing objects are left alone unless `force`. */
export async function copyLiveFiles(storage: Storage, opts: { force?: boolean; log?: (m: string) => void } = {}) {
  const log = opts.log ?? (() => {});
  const done: string[] = [];
  for (const f of LIVE_FILES) {
    try {
      if (!opts.force && (await storage.exists(f.key))) { log(`  = ${f.key} (already stored)`); done.push(f.key); continue; }
      const res = await fetch(f.url, { headers: { 'User-Agent': 'MightyBits-store-import' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      await storage.put(f.key, body, res.headers.get('content-type')?.split(';')[0] || f.type);
      log(`  + ${f.key} (${Math.round(body.length / 1024)} KB, ${storage.name})`);
      done.push(f.key);
    } catch (e: any) {
      log(`  ! ${f.url}: ${e?.message ?? e}`);
    }
  }
  return done;
}

/** Finds the farm variety for a live product, creating the crop / variety when the farm has none yet. */
async function ensureVariety(trx: Knex.Transaction, p: LiveProduct, log: (m: string) => void) {
  const crops = await trx('crops').select('id', 'name');
  let crop = crops.find((c: any) => p.aliases.includes(String(c.name).trim().toLowerCase()));
  if (!crop) {
    const [id] = await trx('crops').insert({ name: p.crop, category: 'Microgreens', description: `${p.name} microgreens`, is_active: true });
    crop = { id, name: p.crop };
    log(`  + farm crop "${p.crop}"`);
  }
  const varieties = await trx('varieties').where({ crop_id: crop.id }).select('id', 'name', 'is_active');
  const want = p.variety.toLowerCase();
  // Reuse a variety only when it clearly is this product: same name, the preferred keyword (e.g. "pink" radish), or
  // the crop's only variety when no keyword is set. Otherwise add the product as its own variety under the crop.
  const v = varieties.find((x: any) => String(x.name).toLowerCase() === want)
    ?? (p.prefer ? varieties.find((x: any) => String(x.name).toLowerCase().includes(p.prefer!)) : (varieties.length === 1 ? varieties[0] : undefined));
  if (v) {
    if (!v.is_active) await trx('varieties').where({ id: v.id }).update({ is_active: true, updated_at: new Date() });
    return v.id as number;
  }
  const [id] = await trx('varieties').insert({ crop_id: crop.id, name: p.variety, code: p.code, category: 'Microgreens', description: `${p.taste}. Great for ${p.goodFor.toLowerCase()}.`, is_active: true });
  log(`  + farm variety "${crop.name} · ${p.variety}"`);
  return id as number;
}

/**
 * Imports the live listing (idempotent): farm crops/varieties, pack sizes (50/100/200 g) and prices, so the
 * products show up in the farm administration app, plus the store products, sizes and photos. Returns a summary.
 */
class DryRun extends Error {}

export async function importLiveCatalog(knex: Knex, opts: ImportOptions = {}) {
  const log = opts.log ?? (() => {});
  const summary = { products_created: 0, products_updated: 0, farm_prices_set: 0, farm_prices_kept: 0, hidden: 0, plans: 0 };
  await knex.transaction(async (trx) => {
    const keepIds: number[] = [];
    for (const [order, p] of LIVE_PRODUCTS.entries()) {
      const varietyId = await ensureVariety(trx, p, log);
      // Farm prices: this is what the administration app shows and uses for WhatsApp / direct orders.
      const sizes: { g: 50 | 100 | 200; packSizeId: number }[] = [];
      for (const g of [50, 100, 200] as const) {
        const packSizeId = await ensurePackSize(trx, g);
        sizes.push({ g, packSizeId });
        const existing = await trx('product_prices').where({ variety_id: varietyId, pack_size_id: packSizeId, customer_type: '' }).first();
        if (!existing) {
          await trx('product_prices').insert({ variety_id: varietyId, pack_size_id: packSizeId, customer_type: '', price: p.prices[g] });
          log(`  + price ${p.name} ${g} g = ₹${p.prices[g]}`);
          summary.farm_prices_set++;
        } else if (opts.overwritePrices && Number(existing.price) !== p.prices[g]) {
          await trx('product_prices').where({ id: existing.id }).update({ price: p.prices[g], updated_at: new Date() });
          log(`  ~ price ${p.name} ${g} g: ₹${Number(existing.price)} → ₹${p.prices[g]}`);
          summary.farm_prices_set++;
        } else summary.farm_prices_kept++;
      }
      if (opts.farmOnly) continue;
      // Store product.
      const row = {
        name: p.name, variety_id: varietyId, taste: p.taste, good_for: p.goodFor, image_credit: p.credit,
        short_description: `${p.taste}. Great for ${p.goodFor.toLowerCase()}.`,
        highlights: JSON.stringify(['Harvested close to delivery', 'No chemical pesticides', 'Grown indoors in Hyderabad']),
        is_active: true, is_featured: order < 4, sort_order: order, updated_at: new Date(),
      };
      const slug = slugFor(p);
      let prod = await trx('shop_products').where({ slug }).first()
        ?? await trx('shop_products').where({ variety_id: varietyId }).orderBy('id').first();
      if (prod) {
        // Keep a photo uploaded in the store admin; otherwise use the live site's photo.
        await trx('shop_products').where({ id: prod.id }).update({ ...row, slug, image_key: prod.image_key && !prod.image_key.startsWith('shop/products/') ? prod.image_key : imageKey(p) });
        summary.products_updated++;
      } else {
        const [id] = await trx('shop_products').insert({ ...row, slug, image_key: imageKey(p) });
        prod = { id };
        summary.products_created++;
      }
      keepIds.push(prod.id);
      // Sizes: 50 / 100 / 200 g at the live prices; any other size is hidden (kept for order history).
      const variants = await trx('shop_variants').where({ product_id: prod.id });
      for (const [i, s] of sizes.entries()) {
        const vr = { label: `${s.g} g`, weight_g: s.g, price: p.prices[s.g], pack_size_id: s.packSizeId, is_active: true, sort_order: i, updated_at: new Date() };
        const v = variants.find((x: any) => Number(x.weight_g) === s.g);
        if (v) await trx('shop_variants').where({ id: v.id }).update(vr);
        else await trx('shop_variants').insert({ ...vr, product_id: prod.id, max_per_order: 50 });
      }
      const extra = variants.filter((x: any) => ![50, 100, 200].includes(Number(x.weight_g))).map((x: any) => x.id);
      if (extra.length) await trx('shop_variants').whereIn('id', extra).update({ is_active: false, updated_at: new Date() });
    }
    if (opts.farmOnly) {
      if (opts.dryRun) throw new DryRun();
      return;
    }
    if (opts.hideOthers) summary.hidden = await trx('shop_products').whereNotIn('id', keepIds).where({ is_active: true }).update({ is_active: false, updated_at: new Date() });

    if (opts.updatePlansAndSettings) {
      // Default weekly box (used when a subscriber doesn't pick greens): 100 g of the MightyBits Mix.
      const mix = await trx('shop_variants as sv').join('shop_products as p', 'p.id', 'sv.product_id').where({ 'p.slug': slugFor(LIVE_PRODUCTS.find((x) => x.id === 'mix')!), 'sv.weight_g': 100 }).first('sv.id');
      for (const lp of LIVE_PLANS) {
        const row = {
          name: lp.name, duration_months: lp.duration_months, deliveries: lp.deliveries, price: lp.price, is_popular: lp.is_popular, sort_order: lp.sort_order, is_active: true,
          tagline: `${lp.deliveries} weekly boxes · 100 g each`, features: JSON.stringify(PLAN_FEATURES),
          description: `One 100 g box of freshly harvested microgreens every week for ${lp.duration_months} month${lp.duration_months > 1 ? 's' : ''}, delivered free.`, updated_at: new Date(),
        };
        let plan = await trx('shop_plans').where({ slug: lp.slug }).first();
        if (plan) await trx('shop_plans').where({ id: plan.id }).update(row);
        else [plan] = [{ id: (await trx('shop_plans').insert({ ...row, slug: lp.slug }))[0] }];
        if (mix) {
          await trx('shop_plan_items').where({ plan_id: plan.id }).delete();
          await trx('shop_plan_items').insert({ plan_id: plan.id, variant_id: mix.id, quantity: 1 });
        }
        summary.plans++;
      }
      // Other plans (e.g. 2 Months) are kept as they are; only their box follows the new default.
      const others = await trx('shop_plans').whereNotIn('slug', LIVE_PLANS.map((p) => p.slug));
      for (const o of others) {
        if (mix) {
          await trx('shop_plan_items').where({ plan_id: o.id }).delete();
          await trx('shop_plan_items').insert({ plan_id: o.id, variant_id: mix.id, quantity: 1 });
        }
        await trx('shop_plans').where({ id: o.id }).update({ tagline: `${o.deliveries} weekly boxes · 100 g each`, features: JSON.stringify(PLAN_FEATURES), updated_at: new Date() });
      }

      const store = await getShopSetting('store', trx);
      await setShopSetting('store', { ...store, tagline: 'Mighty in every byte' }, trx);
      const home = await getShopSetting('home', trx);
      await setShopSetting('home', {
        ...home, hero_title: 'Mighty in every byte.',
        hero_subtitle: 'Tiny greens with big flavour and serious nutrition. Grown in small batches and harvested fresh for your kitchen.',
        about_title: 'Small leaves. Mighty goodness.',
        about_text: 'Microgreens are the young seedlings of vegetables and herbs, harvested just 7–21 days after sprouting. At MightyBits we grow them in clean, indoor trays, from quality seed and filtered water, without chemical pesticides, and harvest close to delivery so they reach you crisp, living and full of flavour.',
        announcement: 'Weekly subscriptions with free delivery · Order on WhatsApp +91-8247620741',
      }, trx);
      const pages = await getShopSetting('pages', trx);
      await setShopSetting('pages', { ...pages, contact_intro: 'Restaurants, cafés, gyms and families: message us for bulk or regular orders, or with any question about our greens.' }, trx);
      const subs = await getShopSetting('subscriptions', trx);
      await setShopSetting('subscriptions', { ...subs, weekdays: [1, 2, 3, 4, 5, 6, 7], box_weight_g: 100 }, trx);
    }
    if (opts.dryRun) throw new DryRun();
  }).catch((e) => { if (!(e instanceof DryRun)) throw e; log('  (dry run: nothing was saved)'); });
  return summary;
}
