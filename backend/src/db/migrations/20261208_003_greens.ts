import type { Knex } from 'knex';

/**
 * Product tasting notes and photo credits (from the original mightybits.in listing), and the subscriber's
 * choice of greens: one favourite product, or a different variety each week.
 */
export async function up(knex: Knex) {
  await knex.schema.alterTable('shop_products', (t) => {
    t.string('taste', 160);
    t.string('good_for', 160);
    t.string('image_credit', 255); // e.g. "Photo by Pannet, CC BY 4.0" (shown on the Photo credits page)
  });
  await knex.schema.alterTable('shop_subscriptions', (t) => {
    t.string('greens_choice', 40); // 'rotate' | 'product:<id>' | null (plan's default box)
  });
}

export async function down(knex: Knex) {
  await knex.schema.alterTable('shop_subscriptions', (t) => t.dropColumn('greens_choice'));
  await knex.schema.alterTable('shop_products', (t) => {
    t.dropColumn('taste');
    t.dropColumn('good_for');
    t.dropColumn('image_credit');
  });
}
