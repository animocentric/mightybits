import { config } from './config.js';
import { db } from './db/knex.js';
import { applyPrepaidCredit, rotateSubscriptionBoxes } from './modules/shop/subscriptions.js';

let timer: NodeJS.Timeout | undefined;
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const n = await applyPrepaidCredit();
    if (n) console.log(`[jobs] applied prepaid subscription credit to ${n} order(s)`);
    const r = await rotateSubscriptionBoxes();
    if (r) console.log(`[jobs] moved ${r} rotating subscription box(es) to the next variety`);
    // Expired one-time codes and sessions.
    await db('shop_otps').where('expires_at', '<', new Date(Date.now() - 24 * 3600_000)).delete();
    await db('shop_sessions').where('expires_at', '<', new Date(Date.now() - 7 * 24 * 3600_000)).delete();
    await db('shop_admin_sessions').where('expires_at', '<', new Date(Date.now() - 7 * 24 * 3600_000)).delete();
  } catch (e: any) {
    console.error('[jobs] failed:', e?.message);
  } finally {
    running = false;
  }
}

export function startJobs() {
  if (!config.JOBS_ENABLED) return;
  timer = setInterval(tick, config.JOBS_INTERVAL_MS);
  setTimeout(tick, 5000);
}
export const stopJobs = () => timer && clearInterval(timer);
