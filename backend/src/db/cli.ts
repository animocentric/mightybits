import { db } from './knex.js';
import { migrateLatest, migrateRollback } from './migrate.js';
import { seedShop } from './seed.js';
import { copyLiveFiles, importLiveCatalog } from './live-catalog.js';
import { storage } from '../lib/storage.js';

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
  } else if (cmd === 'import-live') {
    // Copies mightybits.in photos/brand files to storage (R2) and imports its product listing.
    const has = (f: string) => process.argv.includes(f);
    if (!has('--no-files')) {
      console.log(`Copying files from mightybits.in to ${storage.name} storage…`);
      await copyLiveFiles(storage, { force: has('--force-files'), log: console.log });
    }
    if (!has('--files-only')) {
      const farmOnly = has('--farm-only');
      if (!farmOnly) await migrateLatest(db);
      const s = await importLiveCatalog(db, { farmOnly, dryRun: has('--dry-run'), overwritePrices: !has('--keep-farm-prices'), hideOthers: !has('--keep-others'), updatePlansAndSettings: !has('--products-only'), log: console.log });
      console.log('Imported:', s);
    }
  } else {
    console.log('Commands: migrate | rollback [--all] | seed | import-live [--files-only | --no-files] [--force-files] [--keep-farm-prices] [--keep-others] [--products-only] [--farm-only] [--dry-run]');
  }
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
