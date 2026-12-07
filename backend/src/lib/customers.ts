import type { Knex } from 'knex';
import { db, type Trx } from '../db/knex.js';

/**
 * Every website account is backed by a row in the farm `customers` table, so its orders, payments and
 * subscriptions appear in the farm admin app. Re-uses an existing farm customer with the same email
 * (e.g. someone who used to order on WhatsApp).
 */
export async function ensureFarmCustomer(trx: Trx, shopCustomerId: number): Promise<number> {
  const sc = await trx('shop_customers').where({ id: shopCustomerId }).first();
  if (sc.customer_id) return sc.customer_id;
  let farm = await trx('customers').whereRaw('LOWER(email) = ?', [sc.email.toLowerCase()]).where('is_active', true).first();
  if (!farm && sc.phone) farm = await trx('customers').where('phone', 'like', `%${sc.phone}`).where('is_active', true).whereNull('email').first();
  let id: number;
  if (farm) {
    id = farm.id;
    await trx('customers').where({ id }).update({ email: farm.email ?? sc.email, phone: farm.phone ?? sc.phone, updated_at: new Date() });
  } else {
    [id] = await trx('customers').insert({
      name: sc.name, customer_type: 'retail', contact_name: sc.name, phone: sc.phone, email: sc.email,
      notes: 'Signed up on mightybits.in', is_active: true,
    });
  }
  await trx('shop_customers').where({ id: shopCustomerId }).update({ customer_id: id, updated_at: new Date() });
  return id;
}

export const ensureFarmCustomerTx = (shopCustomerId: number) => db.transaction((trx: Knex.Transaction) => ensureFarmCustomer(trx, shopCustomerId));

export function formatAddress(a: { name?: string; phone?: string; line1: string; line2?: string | null; area?: string | null; landmark?: string | null; city: string; pincode: string }) {
  return [a.line1, a.line2, a.area, a.landmark ? `Near ${a.landmark}` : null, `${a.city} ${a.pincode}`].filter(Boolean).join(', ') + (a.name ? `\nContact: ${a.name}${a.phone ? ' · ' + a.phone : ''}` : '');
}
