import type { Knex } from 'knex';
import * as m001 from './migrations/20261207_001_shop.js';
import * as m002 from './migrations/20261207_002_messages.js';
import * as m003 from './migrations/20261208_003_greens.js';

const migrations: Record<string, { up: (k: Knex) => Promise<void>; down: (k: Knex) => Promise<void> }> = {
  '20261207_001_shop': m001,
  '20261207_002_messages': m002,
  '20261208_003_greens': m003,
};

/** Static migration source so migrations work identically under tsx and compiled JS. */
export const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: async () => Object.keys(migrations).sort(),
  getMigrationName: (m) => m,
  getMigration: async (m) => migrations[m],
};

/** The store builds on the farm schema: refuse to start against a database the farm app hasn't initialised. */
export async function assertFarmSchema(knex: Knex) {
  for (const t of ['customers', 'orders', 'order_items', 'recurring_orders', 'varieties', 'product_lots', 'pack_sizes', 'users', 'doc_sequences']) {
    if (!(await knex.schema.hasTable(t))) {
      throw new Error(`Table "${t}" is missing. Point DB_* at the farm administration database and start the farm app once so its migrations run.`);
    }
  }
}

export async function migrateLatest(knex: Knex) {
  await assertFarmSchema(knex);
  return knex.migrate.latest({ migrationSource });
}
export async function migrateRollback(knex: Knex, all = false) {
  return knex.migrate.rollback({ migrationSource }, all);
}
