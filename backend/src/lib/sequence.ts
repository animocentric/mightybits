import type { Knex } from 'knex';

/**
 * Next number in a per-scope, per-day sequence (e.g. orders, incidents), allocated inside the caller's
 * transaction with the same atomic upsert used for batch codes: rolled-back documents don't burn numbers,
 * committed ones are never reused.
 */
export async function nextSequence(trx: Knex.Transaction, scope: string, dateKey: string) {
  const [res]: any = await trx.raw(
    'INSERT INTO doc_sequences (scope, date_key, last_seq) VALUES (?, ?, LAST_INSERT_ID(1)) ON DUPLICATE KEY UPDATE last_seq = LAST_INSERT_ID(last_seq + 1)',
    [scope, dateKey],
  );
  const seq = Number(res.insertId);
  if (!seq) throw new Error(`Failed to allocate ${scope} sequence`);
  return seq;
}

