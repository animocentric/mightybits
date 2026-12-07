import type { Knex } from 'knex';

/**
 * MightyBits store tables. Everything is prefixed `shop_` and links into the farm administration schema
 * (customers, varieties, pack_sizes, orders, recurring_orders, users), which this migration never alters.
 */
export async function up(knex: Knex) {
  await knex.schema.createTable('shop_settings', (t) => {
    t.string('key', 60).primary();
    t.json('value').notNullable();
    t.dateTime('updated_at').notNullable().defaultTo(knex.fn.now());
  });

  // ---- customer accounts ----
  await knex.schema.createTable('shop_customers', (t) => {
    t.increments('id');
    t.string('email', 191).notNullable().unique();
    t.string('name', 120).notNullable();
    t.string('phone', 20);
    t.string('password_hash', 100);
    t.dateTime('email_verified_at');
    t.integer('customer_id').unsigned().references('customers.id'); // farm customer record (orders live there)
    t.boolean('is_active').notNullable().defaultTo(true);
    t.dateTime('last_login_at');
    t.timestamps(true, true);
  });

  await knex.schema.createTable('shop_sessions', (t) => {
    t.bigIncrements('id');
    t.string('token_hash', 64).notNullable().unique();
    t.integer('shop_customer_id').unsigned().notNullable().references('shop_customers.id').onDelete('CASCADE');
    t.dateTime('expires_at').notNullable();
    t.dateTime('last_seen_at').notNullable().defaultTo(knex.fn.now());
    t.dateTime('revoked_at');
    t.string('ip', 64);
    t.string('user_agent', 255);
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
  });

  // Store-admin sessions for farm staff (users table of the admin app).
  await knex.schema.createTable('shop_admin_sessions', (t) => {
    t.bigIncrements('id');
    t.string('token_hash', 64).notNullable().unique();
    t.integer('user_id').unsigned().notNullable().references('users.id').onDelete('CASCADE');
    t.dateTime('expires_at').notNullable();
    t.dateTime('last_seen_at').notNullable().defaultTo(knex.fn.now());
    t.dateTime('revoked_at');
    t.string('ip', 64);
    t.string('user_agent', 255);
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable('shop_otps', (t) => {
    t.bigIncrements('id');
    t.string('email', 191).notNullable();
    t.enum('purpose', ['signup', 'login', 'reset', 'admin_login']).notNullable();
    t.string('code_hash', 64).notNullable();
    t.string('challenge', 64).notNullable().unique(); // opaque id the client sends back with the code
    t.dateTime('expires_at').notNullable();
    t.tinyint('attempts').unsigned().notNullable().defaultTo(0);
    t.dateTime('consumed_at');
    t.string('ip', 64);
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
    t.index(['email', 'purpose']);
  });

  await knex.schema.createTable('shop_addresses', (t) => {
    t.increments('id');
    t.integer('shop_customer_id').unsigned().notNullable().references('shop_customers.id').onDelete('CASCADE');
    t.string('label', 40);
    t.string('name', 120).notNullable();
    t.string('phone', 20).notNullable();
    t.string('line1', 191).notNullable();
    t.string('line2', 191);
    t.string('area', 120);
    t.string('city', 80).notNullable();
    t.string('pincode', 10).notNullable();
    t.string('landmark', 120);
    t.boolean('is_default').notNullable().defaultTo(false);
    t.timestamps(true, true);
  });

  // ---- catalogue (what the website sells) ----
  await knex.schema.createTable('shop_products', (t) => {
    t.increments('id');
    t.string('slug', 100).notNullable().unique();
    t.string('name', 160).notNullable();
    t.integer('variety_id').unsigned().notNullable().references('varieties.id'); // stock comes from this variety's harvests
    t.string('short_description', 255);
    t.text('description');
    t.json('highlights'); // ["Rich in vitamin K", ...]
    t.text('how_to_use');
    t.string('image_key', 255);
    t.string('badge', 40);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.boolean('is_featured').notNullable().defaultTo(false);
    t.integer('sort_order').notNullable().defaultTo(0);
    t.timestamps(true, true);
  });

  await knex.schema.createTable('shop_variants', (t) => {
    t.increments('id');
    t.integer('product_id').unsigned().notNullable().references('shop_products.id').onDelete('CASCADE');
    t.string('label', 60).notNullable(); // "100 g"
    t.decimal('weight_g', 10, 2).notNullable();
    t.decimal('price', 12, 2).notNullable();
    t.decimal('mrp', 12, 2);
    t.integer('pack_size_id').unsigned().references('pack_sizes.id'); // farm pack size used when packing
    t.integer('max_per_order').unsigned().notNullable().defaultTo(10);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.integer('sort_order').notNullable().defaultTo(0);
    t.timestamps(true, true);
  });

  await knex.schema.createTable('shop_plans', (t) => {
    t.increments('id');
    t.string('slug', 100).notNullable().unique();
    t.string('name', 120).notNullable();
    t.decimal('duration_months', 5, 1).notNullable();
    t.integer('deliveries').unsigned().notNullable(); // weekly deliveries included
    t.decimal('price', 12, 2).notNullable();
    t.decimal('mrp', 12, 2);
    t.string('tagline', 160);
    t.text('description');
    t.json('features');
    t.string('image_key', 255);
    t.boolean('is_popular').notNullable().defaultTo(false);
    t.boolean('is_active').notNullable().defaultTo(true);
    t.integer('sort_order').notNullable().defaultTo(0);
    t.timestamps(true, true);
  });

  // The weekly box of a plan.
  await knex.schema.createTable('shop_plan_items', (t) => {
    t.increments('id');
    t.integer('plan_id').unsigned().notNullable().references('shop_plans.id').onDelete('CASCADE');
    t.integer('variant_id').unsigned().notNullable().references('shop_variants.id');
    t.integer('quantity').unsigned().notNullable().defaultTo(1);
  });

  // ---- subscriptions ----
  await knex.schema.createTable('shop_subscriptions', (t) => {
    t.increments('id');
    t.string('code', 40).notNullable().unique();
    t.integer('shop_customer_id').unsigned().references('shop_customers.id');
    t.integer('customer_id').unsigned().notNullable().references('customers.id');
    t.integer('plan_id').unsigned().references('shop_plans.id');
    t.json('plan_snapshot').notNullable(); // plan name, price, deliveries and weekly items at purchase time
    t.enum('status', ['pending_payment', 'active', 'paused', 'completed', 'cancelled']).notNullable().defaultTo('pending_payment');
    t.string('channel', 40).notNullable().defaultTo('website');
    t.tinyint('delivery_weekday').unsigned().notNullable(); // ISO 1=Mon..7=Sun
    t.string('delivery_window', 60);
    t.date('start_date');
    t.date('end_date');
    t.json('address');
    t.text('address_text');
    t.string('contact_phone', 20);
    t.decimal('price', 12, 2).notNullable();
    t.string('payment_method', 40).notNullable();
    t.enum('payment_status', ['unpaid', 'paid', 'refunded']).notNullable().defaultTo('unpaid');
    t.dateTime('paid_at');
    t.string('payment_reference', 120);
    t.integer('recurring_order_id').unsigned().references('recurring_orders.id');
    t.text('notes');
    t.dateTime('cancelled_at');
    t.text('cancel_reason');
    t.integer('created_by_user').unsigned().references('users.id');
    t.timestamps(true, true);
    t.index(['status']);
  });

  // Website-specific details of an order in the farm `orders` table.
  await knex.schema.createTable('shop_order_meta', (t) => {
    t.integer('order_id').unsigned().primary().references('orders.id');
    t.integer('shop_customer_id').unsigned().references('shop_customers.id');
    t.string('payment_method', 40).notNullable();
    t.string('contact_name', 120);
    t.string('contact_phone', 20);
    t.string('contact_email', 191);
    t.json('address');
    t.string('tracking_note', 255);
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex: Knex) {
  for (const t of ['shop_order_meta', 'shop_subscriptions', 'shop_plan_items', 'shop_plans', 'shop_variants', 'shop_products', 'shop_addresses', 'shop_otps', 'shop_admin_sessions', 'shop_sessions', 'shop_customers', 'shop_settings'])
    await knex.schema.dropTableIfExists(t);
}
