/**
 * Operations on the shared farm-administration tables (orders, product stock, payments, inventory).
 *
 * These mirror the business rules in web_app/backend/src/modules/{orders,products,inventory}/service.ts so that
 * an order placed or packed here is indistinguishable from one handled in the farm app: same order numbers,
 * same FIFO reservations by best-before, same stock ledgers, same payment rules. If you change those rules in
 * the farm app, change them here too.
 */
import type { Knex } from 'knex';
import { DateTime } from 'luxon';
import { badRequest, conflict, notFound, unprocessable } from './errors.js';
import { money } from './util.js';
import { nextSequence } from './sequence.js';
import { farmSales, farmTimezone } from './settings.js';

type Trx = Knex.Transaction;

export const ORDER_TRANSITIONS: Record<string, string[]> = {
  draft: ['confirmed', 'cancelled'],
  confirmed: ['draft', 'reserved', 'cancelled'],
  reserved: ['confirmed', 'preparing', 'cancelled'],
  preparing: ['reserved', 'packed', 'cancelled'],
  packed: ['out_for_delivery', 'delivered', 'cancelled'],
  out_for_delivery: ['delivered', 'packed'],
  delivered: [],
  cancelled: [],
};

export async function audit(trx: Knex | Trx, userId: number | null, action: string, entityType: string, entityId: number | string | null, data?: unknown) {
  await trx('audit_logs').insert({ user_id: userId, action, entity_type: entityType, entity_id: entityId == null ? null : String(entityId), data: data === undefined ? null : JSON.stringify(data) });
}

export async function orderEvent(trx: Knex | Trx, orderId: number, e: { event_type: string; title: string; notes?: string | null; from_status?: string | null; to_status?: string | null; data?: unknown; user_id?: number | null }) {
  await trx('order_events').insert({ order_id: orderId, event_type: e.event_type, title: e.title, notes: e.notes ?? null, from_status: e.from_status ?? null, to_status: e.to_status ?? null, data: e.data === undefined ? null : JSON.stringify(e.data), user_id: e.user_id ?? null });
}

export function paymentStatus(total: number, paid: number): 'unpaid' | 'partial' | 'paid' {
  if (paid <= 0) return total <= 0 ? 'paid' : 'unpaid';
  return paid + 0.005 >= total ? 'paid' : 'partial';
}

export async function todayInFarm(trx: Knex | Trx) {
  return DateTime.now().setZone(await farmTimezone(trx)).toISODate()!;
}

/** Next order number, e.g. SO-20261207-004, from the farm's shared per-day sequence. */
export async function nextOrderNumber(trx: Trx, orderDate: string) {
  const sales = await farmSales(trx);
  const key = orderDate.replace(/-/g, '');
  const seq = await nextSequence(trx, 'order', key);
  return `${sales.order_prefix}-${key}-${String(seq).padStart(3, '0')}`;
}

// ---------------------------------------------------------------- harvested stock

async function productLedger(trx: Trx, lotId: number, type: string, qty: number, extra: { reference_type?: string | null; reference_id?: string | number | null; notes?: string | null; user_id?: number | null }) {
  const lot = await trx('product_lots').where({ id: lotId }).first();
  await trx('product_transactions').insert({
    product_lot_id: lotId, type, quantity_g: qty, on_hand_after: lot.on_hand_g, reserved_after: lot.reserved_g,
    reference_type: extra.reference_type ?? null, reference_id: extra.reference_id == null ? null : String(extra.reference_id), notes: extra.notes ?? null, created_by: extra.user_id ?? null,
  });
}

/** Sellable lots of a variety, earliest best-before first; locks them when `lock`. */
export async function sellableLots(trx: Knex | Trx, varietyId: number, today: string, lock = false) {
  const q = trx('product_lots').where({ variety_id: varietyId, quarantined: false }).where('on_hand_g', '>', 0)
    .where((w) => w.whereNull('best_before').orWhere('best_before', '>=', today)).orderByRaw('best_before IS NULL, best_before, harvested_at');
  if (lock) q.forUpdate();
  return q;
}

export interface Shortage { variety_id: number; variety: string; required_g: number; available_g: number }

/** FIFO reservation of every line of an order (all-or-nothing). Throws 422 with the shortages. */
export async function reserveOrderStock(trx: Trx, order: { id: number; order_number: string }, userId: number | null) {
  const items = await trx('order_items as i').join('varieties as v', 'v.id', 'i.variety_id').where('i.order_id', order.id).select('i.*', 'v.name as variety_name');
  const today = await todayInFarm(trx);
  const pool = new Map<number, { id: number; free: number }[]>();
  const plan: { itemId: number; lotId: number; grams: number }[] = [];
  const shortages: Shortage[] = [];
  for (const it of items) {
    if (!pool.has(it.variety_id)) {
      const lots = await sellableLots(trx, it.variety_id, today, true);
      pool.set(it.variety_id, lots.map((l: any) => ({ id: l.id, free: Number(l.on_hand_g) - Number(l.reserved_g) })).filter((l) => l.free > 0));
    }
    let need = Number(it.total_grams);
    for (const lot of pool.get(it.variety_id)!) {
      if (need <= 0.005) break;
      const take = Math.min(need, lot.free);
      if (take <= 0) continue;
      plan.push({ itemId: it.id, lotId: lot.id, grams: money(take) });
      lot.free -= take;
      need = money(need - take);
    }
    if (need > 0.005) shortages.push({ variety_id: it.variety_id, variety: it.variety_name, required_g: Number(it.total_grams), available_g: money(Number(it.total_grams) - need) });
  }
  if (shortages.length) throw unprocessable(`Not enough harvested stock: ${shortages.map((s) => `${s.variety} needs ${s.required_g} g, ${s.available_g} g available`).join('; ')}`, { shortages });
  for (const p of plan) {
    const lot = await trx('product_lots').where({ id: p.lotId }).forUpdate().first();
    const [resId] = await trx('product_reservations').insert({ product_lot_id: p.lotId, quantity_g: p.grams, reference_type: 'order_item', reference_id: String(p.itemId), notes: order.order_number, created_by: userId });
    await trx('product_lots').where({ id: p.lotId }).update({ reserved_g: money(Number(lot.reserved_g) + p.grams), updated_at: new Date() });
    await productLedger(trx, p.lotId, 'reserve', p.grams, { reference_type: 'reservation', reference_id: resId, user_id: userId, notes: `order_item ${p.itemId} — ${order.order_number}` });
  }
  return plan;
}

export async function activeReservations(trx: Trx, orderId: number) {
  return trx('product_reservations as r').join('order_items as i', function () { this.on(trx.raw('CAST(r.reference_id AS UNSIGNED) = i.id')); })
    .where('r.reference_type', 'order_item').where('i.order_id', orderId).where('r.status', 'active').select('r.*');
}

/** Releases a reservation; with `fulfil` the reserved grams are then sold (leave stock). */
async function releaseReservation(trx: Trx, reservationId: number, userId: number | null, fulfil: boolean) {
  const res = await trx('product_reservations').where({ id: reservationId }).forUpdate().first();
  if (!res || res.status !== 'active') throw conflict('Reservation is not active');
  const lot = await trx('product_lots').where({ id: res.product_lot_id }).forUpdate().first();
  const qty = Math.min(Number(res.quantity_g), Number(lot.reserved_g));
  await trx('product_lots').where({ id: lot.id }).update({ reserved_g: money(Number(lot.reserved_g) - qty), updated_at: new Date() });
  await trx('product_reservations').where({ id: reservationId }).update({ status: fulfil ? 'fulfilled' : 'released', updated_at: new Date() });
  await productLedger(trx, lot.id, 'release', -qty, { reference_type: 'reservation', reference_id: reservationId, user_id: userId });
  if (fulfil) {
    const l = await trx('product_lots').where({ id: lot.id }).forUpdate().first();
    if (l.quarantined) throw unprocessable('Quarantined stock cannot be sold');
    const onHand = money(Number(l.on_hand_g) - qty);
    if (onHand < 0) throw unprocessable(`Only ${Number(l.on_hand_g)} g on hand in ${l.lot_code}`);
    await trx('product_lots').where({ id: lot.id }).update({ on_hand_g: onHand, sold_g: money(Number(l.sold_g) + qty), updated_at: new Date() });
    await productLedger(trx, lot.id, 'sale', -qty, { reference_type: res.reference_type, reference_id: res.reference_id, user_id: userId, notes: 'Reservation fulfilled' });
  }
}

export async function releaseOrderStock(trx: Trx, orderId: number, userId: number | null) {
  for (const r of await activeReservations(trx, orderId)) await releaseReservation(trx, r.id, userId, false);
}

/** Raw-material consumption (packaging, labels) through the inventory ledger. */
async function consumeInventory(trx: Trx, itemId: number, qty: number, ref: { order_id: number; order_number: string; user_id: number | null }) {
  const item = await trx('inventory_items').where({ id: itemId }).forUpdate().first();
  if (!item) throw notFound('Inventory item');
  if (!item.is_active) throw unprocessable(`Item ${item.name} is inactive`);
  if (item.track_lots) throw unprocessable(`${item.name} is lot-tracked: pack this order in the farm app so you can choose the lot`);
  const balance = Math.round((Number(item.quantity_on_hand) - qty) * 1000) / 1000;
  if (balance < 0) throw unprocessable(`Insufficient stock of ${item.name}: on hand ${Number(item.quantity_on_hand)} ${item.unit}, requested ${qty} ${item.unit}`);
  await trx('inventory_transactions').insert({
    item_id: itemId, lot_id: null, type: 'consumption', quantity: -qty, balance_after: balance, lot_balance_after: null, reference_type: 'order', reference_id: String(ref.order_id),
    notes: `Packing ${ref.order_number}`, created_by: ref.user_id, occurred_at: new Date(),
  });
  await trx('inventory_items').where({ id: itemId }).update({ quantity_on_hand: balance, updated_at: new Date() });
}

/** Packing: reservations become sales, and one packaging item / label per pack is consumed. */
export async function packOrderStock(trx: Trx, o: { id: number; order_number: string }, userId: number | null) {
  const res = await activeReservations(trx, o.id);
  if (!res.length) throw unprocessable('Nothing is reserved for this order. Reserve stock first.');
  const lots = await trx('product_lots').whereIn('id', res.map((r: any) => r.product_lot_id)).forUpdate();
  const bad = lots.filter((l: any) => l.quarantined);
  if (bad.length) throw unprocessable(`Lot(s) ${bad.map((l: any) => l.lot_code).join(', ')} are quarantined. Release this order's stock and reserve again.`);
  for (const r of res) await releaseReservation(trx, r.id, userId, true);
  const items = await trx('order_items as i').leftJoin('pack_sizes as p', 'p.id', 'i.pack_size_id').where('i.order_id', o.id).where('i.unit', 'pack').select('i.quantity', 'p.packaging_item_id', 'p.label_item_id');
  const usage = new Map<number, number>();
  for (const it of items) for (const itemId of [it.packaging_item_id, it.label_item_id]) if (itemId) usage.set(itemId, (usage.get(itemId) ?? 0) + Number(it.quantity));
  for (const [itemId, qty] of usage) await consumeInventory(trx, itemId, qty, { order_id: o.id, order_number: o.order_number, user_id: userId });
  await trx('product_lots').whereIn('id', lots.map((l: any) => l.id)).update({ packaging_status: trx.raw("CASE WHEN on_hand_g > 0 THEN 'partially_packed' ELSE 'packed' END"), packed_at: new Date() });
}

// ---------------------------------------------------------------- payments

export async function syncOrderPayments(trx: Trx, orderId: number) {
  const o = await trx('orders').where({ id: orderId }).forUpdate().first();
  const sum = await trx('payments').where({ order_id: orderId, voided: false }).sum({ s: 'amount' }).first();
  const paid = money(Number(sum?.s ?? 0));
  await trx('orders').where({ id: orderId }).update({ amount_paid: paid, payment_status: paymentStatus(Number(o.total), paid), updated_at: new Date() });
  return paid;
}

export async function assertPaymentMethod(trx: Knex | Trx, method: string) {
  const sales = await farmSales(trx);
  if (!sales.payment_methods.includes(method)) throw badRequest(`Unknown payment method "${method}". Add it in the farm app under Settings → Sales.`);
}

/** Records a payment against an order (never more than the outstanding balance). */
export async function recordOrderPayment(trx: Trx, orderId: number, input: { amount: number; method: string; reference?: string | null; notes?: string | null; user_id: number | null }) {
  if (!(input.amount > 0)) throw badRequest('Payment amount must be positive');
  await assertPaymentMethod(trx, input.method);
  const o = await trx('orders').where({ id: orderId }).forUpdate().first();
  if (!o) throw notFound('Order');
  if (o.status === 'cancelled') throw unprocessable('Cannot take payment for a cancelled order');
  const outstanding = money(Number(o.total) - Number(o.amount_paid));
  if (input.amount > outstanding + 0.005) throw unprocessable(`Payment exceeds the outstanding balance of ₹${outstanding.toFixed(2)}`);
  const [pid] = await trx('payments').insert({ customer_id: o.customer_id, order_id: orderId, amount: money(input.amount), paid_at: new Date(), method: input.method, reference: input.reference ?? null, notes: input.notes ?? null, created_by: input.user_id });
  const paid = await syncOrderPayments(trx, orderId);
  await orderEvent(trx, orderId, { event_type: 'payment', title: `Payment ${money(input.amount).toFixed(2)} via ${input.method.replace(/_/g, ' ')} (paid ${paid.toFixed(2)})`, notes: input.reference, user_id: input.user_id });
  await audit(trx, input.user_id, 'payment.recorded', 'payment', pid, { order_id: orderId, amount: input.amount, method: input.method, source: 'store' });
  return pid as number;
}
