import knexFactory, { Knex } from 'knex';
import { config } from '../config.js';

/**
 * Per-connection setup. The `/*M!110602 ... *\/` part runs only on MariaDB >= 11.6.2 (MySQL ignores it): those
 * versions default innodb_snapshot_isolation=ON, which raises "Record has changed since last read" (1020) on
 * concurrent upserts that MySQL handles fine (e.g. batch / order sequence allocation).
 */
const SESSION_INIT_SQL = "SET time_zone = '+00:00' /*M!110602 , innodb_snapshot_isolation = OFF */";

export function makeKnex(overrides: Partial<{ database: string }> = {}): Knex {
  return knexFactory({
    client: 'mysql2',
    connection: <any>{
      host: config.DB_HOST,
      port: config.DB_PORT,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: overrides.database ?? config.DB_NAME,
      timezone: 'Z',
      ssl: config.DB_SSL === 'off' ? undefined : { rejectUnauthorized: config.DB_SSL === 'on' },
      allowPublicKeyRetrieval: config.DB_ALLOW_PUBLIC_KEY_RETRIEVAL,
      dateStrings: false,
      charset: 'utf8mb4',
      supportBigNumbers: true,
      decimalNumbers: true,
      typeCast(field: any, next: () => unknown) {
        if (field.type === 'TINY' && field.length === 1) {
          const v = field.string();
          return v === null ? null : v === '1';
        }
        // DATE columns are calendar dates, not instants: keep them as 'YYYY-MM-DD' strings.
        if (field.type === 'DATE') return field.string();
        // MySQL reports JSON natively; MariaDB (e.g. Hostinger) stores JSON as LONGTEXT and flags it via extended metadata.
        if (field.type === 'JSON' || field.extendedTypeName === 'json') {
          const v = field.string('utf8');
          return v === null ? null : JSON.parse(v);
        }
        return next();
      },
    },
    // The shop keeps its own migration history so it never interferes with the farm app's migrations.
    migrations: { tableName: 'shop_knex_migrations' },
    pool: { min: 0, max: 10, afterCreate: (conn: any, done: any) => conn.query(SESSION_INIT_SQL, (err: any) => done(err, conn)) },
  });
}

export const db = makeKnex();
export type Trx = Knex | Knex.Transaction;
