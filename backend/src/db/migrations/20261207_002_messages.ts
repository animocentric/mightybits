import type { Knex } from 'knex';

/** Messages sent from the website's Contact us page. */
export async function up(knex: Knex) {
  await knex.schema.createTable('shop_messages', (t) => {
    t.increments('id');
    t.string('name', 120).notNullable();
    t.string('email', 191);
    t.string('phone', 20);
    t.string('topic', 60).notNullable().defaultTo('general');
    t.text('message').notNullable();
    t.enum('status', ['new', 'replied', 'closed']).notNullable().defaultTo('new');
    t.integer('shop_customer_id').unsigned().references('shop_customers.id');
    t.string('ip', 64);
    t.dateTime('created_at').notNullable().defaultTo(knex.fn.now());
    t.index(['status']);
  });
}

export async function down(knex: Knex) {
  await knex.schema.dropTableIfExists('shop_messages');
}
