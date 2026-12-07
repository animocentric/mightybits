import { db } from './knex.js';
import { migrateLatest, migrateRollback } from './migrate.js';
import { seedShop } from './seed.js';

const cmd = process.argv[2];
try {
  if (cmd === 'migrate') {
    const [batch, log] = await migrateLatest(db);
    console.log(log.length ? `Batch ${batch}: ${log.join(', ')}` : 'Already up to date');
  } else if (cmd === 'rollback') {
    const [, log] = await migrateRollback(db, process.argv.includes('--all'));
    console.log('Rolled back:', log.join(', ') || 'nothing');
  } else if (cmd === 'seed') {
    await migrateLatest(db);
    console.log(await seedShop(db));
  } else {
    console.log('Commands: migrate | rollback [--all] | seed');
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
