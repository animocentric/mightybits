import type { Knex } from 'knex';
import { importLiveCatalog } from './live-catalog.js';

/** The 2-month plan from the original brief (the live site sells 1, 3 and 6 months). */
const EXTRA_PLANS = [{ slug: '2-months', name: '2 Months', duration_months: 2, deliveries: 8, price: 2000, sort_order: 2 }];

/**
 * First-run content, idempotent: when the store has no products yet, the original mightybits.in listing is
 * imported (farm varieties + prices, store products, plans, site texts). Photos are copied separately
 * (`npm run import:live`, or automatically by the server at start-up).
 */
export async function seedShop(knex: Knex) {
  if (await knex('shop_products').first()) return 'Store content already present';
  for (const p of EXTRA_PLANS) {
    if (!(await knex('shop_plans').where({ slug: p.slug }).first())) await knex('shop_plans').insert({ ...p, is_active: true, is_popular: false });
  }
  const s = await importLiveCatalog(knex, { updatePlansAndSettings: true });
  return `Imported the mightybits.in listing: ${s.products_created} product(s), ${s.plans} plan(s), ${s.farm_prices_set} farm price(s)`;
}
