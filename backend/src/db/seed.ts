import type { Knex } from 'knex';
import { slugify } from '../lib/util.js';
import { ensurePackSize } from '../modules/shop/orders.js';

/** Default subscription plans (prices editable in Store admin → Plans). Weekly deliveries ≈ weeks in the period. */
const PLANS = [
  { name: 'Monthly', duration_months: 1, deliveries: 4, price: 1000, tagline: '4 weekly deliveries', sort_order: 1, is_popular: false },
  { name: '2 Months', duration_months: 2, deliveries: 8, price: 2000, tagline: '8 weekly deliveries', sort_order: 2, is_popular: false },
  { name: '3 Months', duration_months: 3, deliveries: 13, price: 3000, tagline: '13 weekly deliveries', sort_order: 3, is_popular: true },
  { name: '6 Months', duration_months: 6, deliveries: 26, price: 5500, tagline: '26 weekly deliveries · best value', sort_order: 4, is_popular: false },
];
const FEATURES = ['Fresh box every week, harvested the same morning', 'Free delivery on every box', 'Pause any time from your account', 'Rotating mix of our best greens'];
const WEIGHTS = [{ g: 50, label: '50 g', price: 60 }, { g: 100, label: '100 g', price: 110 }, { g: 250, label: '250 g', price: 250 }];

/**
 * First-run content, idempotent: products are created from the farm's active varieties (one per variety,
 * 50/100/250 g, using farm prices where they exist), plus the four subscription plans with a weekly box.
 */
export async function seedShop(knex: Knex) {
  const done: string[] = [];
  if (!(await knex('shop_products').first())) {
    const varieties = await knex('varieties as v').join('crops as c', 'c.id', 'v.crop_id').where('v.is_active', true).select('v.id', 'v.name', 'v.description', 'c.name as crop');
    let order = 0;
    for (const v of varieties) {
      const name = `${v.crop} Microgreens${v.name && v.name !== v.crop ? ` (${v.name})` : ''}`;
      await knex.transaction(async (trx) => {
        const [pid] = await trx('shop_products').insert({
          name, slug: slugify(`${v.crop}-${v.name}`), variety_id: v.id, short_description: v.description ?? `Freshly harvested ${v.crop.toLowerCase()} microgreens.`,
          highlights: JSON.stringify(['Harvested on delivery day', 'No pesticides', 'Grown in Hyderabad']), is_active: true, is_featured: order < 4, sort_order: order++,
        });
        for (const [i, w] of WEIGHTS.entries()) {
          const packSizeId = await ensurePackSize(trx, w.g);
          const farmPrice = await trx('product_prices').where({ variety_id: v.id, pack_size_id: packSizeId, customer_type: '' }).first();
          await trx('shop_variants').insert({ product_id: pid, label: w.label, weight_g: w.g, price: farmPrice ? Number(farmPrice.price) : w.price, pack_size_id: packSizeId, sort_order: i, max_per_order: 10 });
        }
      });
    }
    done.push(`${varieties.length} product(s)`);
  }
  if (!(await knex('shop_plans').first())) {
    // Weekly box: the 100 g size of up to three featured products.
    const box = await knex('shop_variants as sv').join('shop_products as p', 'p.id', 'sv.product_id').where('sv.weight_g', 100).where('p.is_active', true)
      .orderBy('p.sort_order').limit(3).select('sv.id');
    for (const p of PLANS) {
      const [planId] = await knex('shop_plans').insert({ ...p, slug: slugify(p.name), features: JSON.stringify(FEATURES), is_active: true, description: `Weekly microgreens box for ${p.duration_months} month${p.duration_months > 1 ? 's' : ''}.` });
      for (const b of box) await knex('shop_plan_items').insert({ plan_id: planId, variant_id: b.id, quantity: 1 });
    }
    done.push(`${PLANS.length} plan(s)`);
  }
  return done.length ? `Seeded ${done.join(', ')}` : 'Store content already present';
}
