import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db/knex.js';
import { migrateLatest } from './db/migrate.js';
import { seedShop } from './db/seed.js';
import { startJobs, stopJobs } from './jobs.js';

let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined;

async function main() {
  await migrateLatest(db);
  await seedShop(db); // idempotent: only fills empty tables
  server = createApp().listen(config.PORT, () => console.log(`MightyBits store API listening on :${config.PORT}`));
  startJobs();
}

const shutdown = () => {
  stopJobs();
  if (!server) return void db.destroy().then(() => process.exit(0));
  server.close(() => void db.destroy().then(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

main().catch((err) => {
  console.error('Startup failed:', err);
  process.exit(1);
});
