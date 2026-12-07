import type { Knex } from 'knex';
import { db } from '../../db/knex.js';
import { config } from '../../config.js';
import { badRequest, notFound, unprocessable } from '../../lib/errors.js';
import { escapeHtml, money } from '../../lib/util.js';
import { layout, sendMailQuietly } from '../../lib/mail.js';
import { formatAddress, ensureFarmCustomer } from '../../lib/customers.js';
import { getShopSetting } from '../../lib/settings.js';
import {
  ORDER_TRANSITIONS, assertPaymentMethod, audit, nextOrderNumber, orderEvent, packOrderStock, paymentStatus,
  releaseOrderStock, reserveOrderStock, todayInFarm,
} from '../../lib/farm.js';
import { availableGrams, deliverySlots } from './catalog.js';

type Trx = Knex.Transaction;

export interface CartItem { variant_id: number; quantity: number }
export interface Address { name: string; phone: string; line1: string; line2?: string | null; area?: string | null; landmark?: string | null; city: string; pincode: string }

/** Farm pack size for a weight; created when missing so packing consumes the right packaging. */
export async function ensurePackSize(trx: Knex | Trx, grams: number) {
  const g = money(grams);
  const existing = await trx('pack_sizes').where({ is_bulk: false }).where('grams', g).first();
  if (existing) return existing.id as number;
  const base = `${Number.isInteger(g) ? g : g.toFixed(1)} g`;
  let name = base;
  for (let i = 2; await trx('pack_sizes').where({ name }).first(); i++) name = `${base} (${i})`;
  const [id] = await trx('pack_sizes').insert({ name, grams: g, is_bulk: false, sort_order: 50, is_active: true });
  return id as number;
}

/** Prices a cart from the database (client prices are never trusted) and checks live stock. */
export async function quote(items: CartItem[], trx: Knex | Trx = db, opts: { adminPricing?: boolean } = {}) {
  const merged = new Map<number, number>();
  for (const it of items) {
    if (!Number.isInteger(it.quantity) || it.quantity < 1) throw badRequest('Quantities must be whole numbers of at least 1');
    merged.set(it.variant_id, (merged.get(it.variant_id) ?? 0) + it.quantity);
  }
  if (!merged.size) throw badRequest('Your cart is empty');
  const rows = await trx('shop_variants as sv').join('shop_products as p', 'p.id', 'sv.product_id').whereIn('sv.id', [...merged.keys()])
    .select('sv.*', 'p.name as product_name', 'p.slug', 'p.variety_id', 'p.image_key', 'p.is_active as product_active');
  const stock = await availableGrams([...new Set(rows.map((r: any) => r.variety_id as number))], trx);
  const needByVariety = new Map<number, number>();
  const lines = [...merged.entries()].map(([variantId, qty]) => {
    const v: any = rows.find((r: any) => r.id === variantId);
    if (!v || ((!v.is_active || !v.product_active) && !opts.adminPricing)) throw badRequest('An item in your cart is no longer available. Please remove it.');
    if (qty > v.max_per_order && !opts.adminPricing) throw badRequest(`${v.product_name} ${v.label}: at most ${v.max_per_order} per order`);
    const grams = money(Number(v.weight_g) * qty);
    needByVariety.set(v.variety_id, (needByVariety.get(v.variety_id) ?? 0) + grams);
    return {
      variant_id: v.id, product_name: v.product_name, slug: v.slug, label: v.label, variety_id: v.variety_id, pack_size_id: v.pack_size_id as number | null,
      weight_g: Number(v.weight_g), quantity: qty, unit_price: Number(v.price), mrp: v.mrp == null ? null : Number(v.mrp), line_total: money(Number(v.price) * qty), total_grams: grams,
      in_stock: true,
    };
  });
  for (const l of lines) l.in_stock = (needByVariety.get(l.variety_id) ?? 0) <= (stock.get(l.variety_id) ?? 0) + 0.005;
  const delivery = await getShopSetting('delivery', trx);
  const subtotal = money(lines.reduce((a, l) => a + l.line_total, 0));
  const fee = subtotal >= delivery.free_above && delivery.free_above > 0 ? 0 : delivery.fee;
  return { lines, subtotal, delivery_fee: money(fee), total: money(subtotal + fee), all_in_stock: lines.every((l) => l.in_stock), free_delivery_above: delivery.free_above };
}

export interface PlaceOrderInput {
  shop_customer_id?: number | null;
  customer_id?: number | null; // farm customer (admin-entered orders)
  items: CartItem[];
  delivery_date: string;
  delivery_window?: string | null;
  address: Address;
  payment_method: string;
  notes?: string | null;
  channel?: 'website' | 'whatsapp' | 'phone' | 'direct';
  contact_email?: string | null;
  // admin-only
  admin_user_id?: number | null;
  allow_without_stock?: boolean;
  delivery_fee?: number | null;
  discount?: number | null;
}

/**
 * Creates the order in the farm `orders` table (so the farm team packs and delivers it there or here) and
 * reserves harvested stock immediately, FIFO by best-before. Website orders that can't be fully reserved fail
 * with the shortages; admin-entered orders may be saved as "confirmed" without a reservation.
 */
export async function placeOrder(input: PlaceOrderInput) {
  const isAdmin = !!input.admin_user_id;
  const result = await db.transaction(async (trx) => {
    let customerId = input.customer_id ?? null;
    if (input.shop_customer_id) customerId = await ensureFarmCustomer(trx, input.shop_customer_id);
    if (!customerId) throw badRequest('Choose a customer');
    const customer = await trx('customers').where({ id: customerId }).first();
    if (!customer?.is_active) throw badRequest('This customer is inactive');

    const delivery = await getShopSetting('delivery', trx);
    const today = await todayInFarm(trx);
    if (isAdmin) {
      if (input.delivery_date < today) throw badRequest('Delivery date cannot be in the past');
    } else {
      const slots = await deliverySlots(trx);
      if (!slots.dates.includes(input.delivery_date)) throw badRequest('Please choose one of the available delivery dates');
      if (input.delivery_window && !slots.windows.includes(input.delivery_window)) throw badRequest('Please choose a delivery time slot');
      if (delivery.pincodes.length && !delivery.pincodes.includes(input.address.pincode.trim())) throw unprocessable(`Sorry, we don't deliver to PIN code ${input.address.pincode} yet. Message us on WhatsApp and we'll try to help.`);
      const payments = await getShopSetting('payments', trx);
      if (!payments.methods.some((m) => m.enabled && m.code === input.payment_method)) throw badRequest('Choose a payment method');
    }
    await assertPaymentMethod(trx, input.payment_method);

    const q = await quote(input.items, trx, { adminPricing: isAdmin });
    const fee = isAdmin && input.delivery_fee != null ? money(input.delivery_fee) : q.delivery_fee;
    const discount = isAdmin && input.discount ? money(input.discount) : 0;
    if (fee < 0 || discount < 0 || discount > q.subtotal) throw badRequest('Check the delivery fee and discount');
    const total = money(q.subtotal - discount + fee);

    const number = await nextOrderNumber(trx, today);
    const addressText = formatAddress(input.address);
    const [orderId] = await trx('orders').insert({
      order_number: number, customer_id: customerId, order_date: today, delivery_date: input.delivery_date, delivery_window: input.delivery_window ?? null,
      status: 'confirmed', delivery_status: 'scheduled', payment_status: paymentStatus(total, 0), channel: input.channel ?? 'website',
      subtotal: q.subtotal, discount, delivery_fee: fee, total, amount_paid: 0, delivery_address: addressText,
      notes: [input.notes?.trim(), `Payment: ${input.payment_method.replace(/_/g, ' ')}`].filter(Boolean).join('\n'), created_by: input.admin_user_id ?? null,
    });
    for (const l of q.lines) {
      const packSizeId = l.pack_size_id ?? (await ensurePackSize(trx, l.weight_g));
      await trx('order_items').insert({
        order_id: orderId, variety_id: l.variety_id, pack_size_id: packSizeId, quantity: l.quantity, unit: 'pack', grams_per_unit: l.weight_g,
        total_grams: l.total_grams, unit_price: l.unit_price, line_discount: 0, line_total: l.line_total, notes: `${l.product_name} ${l.label}`,
      });
    }
    await orderEvent(trx, orderId, { event_type: 'created', to_status: 'confirmed', title: `Order ${number} placed via ${input.channel ?? 'website'}`, user_id: input.admin_user_id ?? null, data: { source: 'mightybits-store' } });

    let status = 'confirmed';
    try {
      await trx.transaction(async (sp) => {
        await reserveOrderStock(sp, { id: orderId, order_number: number }, input.admin_user_id ?? null);
      });
      status = 'reserved';
      await trx('orders').where({ id: orderId }).update({ status });
      await orderEvent(trx, orderId, { event_type: 'status_change', from_status: 'confirmed', to_status: 'reserved', title: 'Status: confirmed → reserved (stock held automatically)', user_id: input.admin_user_id ?? null });
    } catch (e: any) {
      if (!(isAdmin && input.allow_without_stock && e?.status === 422)) throw e;
    }

    await trx('shop_order_meta').insert({
      order_id: orderId, shop_customer_id: input.shop_customer_id ?? null, payment_method: input.payment_method, contact_name: input.address.name,
      contact_phone: input.address.phone, contact_email: input.contact_email ?? customer.email ?? null, address: JSON.stringify(input.address),
    });
    await audit(trx, input.admin_user_id ?? null, 'order.created', 'order', orderId, { number, total, channel: input.channel ?? 'website', source: 'store' });
    return { id: orderId as number, order_number: number, status, total, lines: q.lines, fee, discount, subtotal: q.subtotal, email: input.contact_email ?? customer.email, addressText };
  });

  notifyOrderPlaced(result, input).catch(() => {});
  return { id: result.id, order_number: result.order_number, status: result.status, total: result.total };
}

async function notifyOrderPlaced(r: { order_number: string; total: number; lines: any[]; fee: number; discount: number; subtotal: number; email: string | null; addressText: string }, input: PlaceOrderInput) {
  const rows = r.lines.map((l) => `<tr><td style="padding:4px 0">${escapeHtml(l.product_name)} · ${escapeHtml(l.label)} × ${l.quantity}</td><td align="right">₹${l.line_total.toFixed(2)}</td></tr>`).join('');
  const table = `<table width="100%" style="font-size:14px">${rows}
<tr><td style="padding-top:8px;color:#6b7a6e">Delivery</td><td align="right" style="padding-top:8px">₹${r.fee.toFixed(2)}</td></tr>
${r.discount ? `<tr><td style="color:#6b7a6e">Discount</td><td align="right">−₹${r.discount.toFixed(2)}</td></tr>` : ''}
<tr><td style="font-weight:700;padding-top:6px">Total</td><td align="right" style="font-weight:700;padding-top:6px">₹${r.total.toFixed(2)}</td></tr></table>`;
  const when = `${input.delivery_date}${input.delivery_window ? ', ' + input.delivery_window : ''}`;
  if (r.email) {
    sendMailQuietly(r.email, `Order ${r.order_number} confirmed`, layout(`Thank you! Order ${r.order_number} is confirmed`, `<p>We'll harvest and deliver on <b>${escapeHtml(when)}</b>.</p>${table}
<p style="margin-top:14px;font-size:13px;color:#6b7a6e">Delivering to: ${escapeHtml(r.addressText).replace(/\n/g, '<br>')}<br>Payment: ${escapeHtml(input.payment_method.replace(/_/g, ' '))}</p>
<p><a href="${config.APP_URL}/account/orders/${r.order_number}" style="color:#03591C;font-weight:600">Track your order</a></p>`));
  }
  const team = config.ORDER_ALERT_EMAILS.split(',').map((s) => s.trim()).filter(Boolean);
  if (team.length) sendMailQuietly(team, `New ${input.channel ?? 'website'} order ${r.order_number} · ₹${r.total.toFixed(0)}`, layout(`New order ${r.order_number}`, `<p>Delivery: ${escapeHtml(when)}</p>${table}<p style="font-size:13px">${escapeHtml(r.addressText).replace(/\n/g, '<br>')}</p>`));
}

// ---------------------------------------------------------------- status changes (store admin + customer cancel)

const LABEL = (s: string) => s.replace(/_/g, ' ');

export async function changeOrderStatus(orderId: number, to: string, actor: { user_id: number | null; customer?: boolean }, opts: { notes?: string | null; recipient_name?: string | null; failed?: boolean } = {}) {
  return db.transaction(async (trx) => {
    const o = await trx('orders').where({ id: orderId }).forUpdate().first();
    if (!o) throw notFound('Order');
    const from = o.status as string;
    if (from === to && !opts.failed) return o;
    if (!ORDER_TRANSITIONS[from]?.includes(to)) throw unprocessable(`Cannot move an order from ${LABEL(from)} to ${LABEL(to)}`);
    if (actor.customer && !(to === 'cancelled' && ['draft', 'confirmed', 'reserved'].includes(from))) throw unprocessable('This order is already being prepared. Message us on WhatsApp to change it.');
    const patch: Record<string, unknown> = { status: to, updated_at: new Date() };
    const uid = actor.user_id;

    if (from === 'draft' && to === 'confirmed') patch.delivery_status = o.delivery_date ? 'scheduled' : 'not_scheduled';
    if (to === 'draft') patch.delivery_status = 'not_scheduled';
    if (to === 'reserved' && from === 'confirmed') await reserveOrderStock(trx, o, uid);
    if (to === 'confirmed' && from === 'reserved') await releaseOrderStock(trx, orderId, uid);
    if (to === 'packed' && from === 'preparing') {
      await packOrderStock(trx, o, uid);
      Object.assign(patch, { packed_at: new Date(), packed_by: uid });
    }
    if (to === 'out_for_delivery') Object.assign(patch, { delivery_status: 'out_for_delivery', dispatched_at: new Date() });
    if (to === 'packed' && from === 'out_for_delivery') patch.delivery_status = 'failed';
    if (to === 'delivered') Object.assign(patch, { delivery_status: 'delivered', delivered_at: new Date(), delivered_by: uid, recipient_name: opts.recipient_name ?? null, delivery_notes: opts.notes ?? o.delivery_notes });
    if (to === 'cancelled') {
      if (['packed', 'out_for_delivery'].includes(from) && !opts.notes) throw badRequest('Give a reason when cancelling a packed order (packed stock is not returned automatically)');
      await releaseOrderStock(trx, orderId, uid);
      patch.delivery_status = 'not_scheduled';
    }
    await trx('orders').where({ id: orderId }).update(patch);
    await orderEvent(trx, orderId, { event_type: 'status_change', from_status: from, to_status: to, title: `Status: ${LABEL(from)} → ${LABEL(to)}${actor.customer ? ' (by customer on website)' : ''}`, notes: opts.notes, user_id: uid });
    await audit(trx, uid, `order.${to}`, 'order', orderId, { from, to, notes: opts.notes, source: actor.customer ? 'store-customer' : 'store-admin' });
    return trx('orders').where({ id: orderId }).first();
  });
}

// ---------------------------------------------------------------- read models

/** Customer-facing stage of an order. */
export function trackingStage(o: { status: string; delivery_status: string }) {
  if (o.status === 'cancelled') return 'cancelled';
  if (o.status === 'delivered' || o.delivery_status === 'delivered') return 'delivered';
  if (o.status === 'out_for_delivery') return 'out_for_delivery';
  if (o.status === 'packed') return o.delivery_status === 'failed' ? 'delivery_failed' : 'packed';
  if (o.status === 'preparing') return 'harvesting';
  return 'confirmed';
}

export async function orderDetails(where: { id?: number; order_number?: string }, opts: { includeInternal?: boolean } = {}) {
  const o = await db('orders as o').join('customers as c', 'c.id', 'o.customer_id').leftJoin('shop_order_meta as m', 'm.order_id', 'o.id')
    .where(where.id ? { 'o.id': where.id } : { 'o.order_number': where.order_number })
    .first('o.*', 'c.name as customer_name', 'c.phone as customer_phone', 'c.email as customer_email', 'm.payment_method', 'm.contact_name', 'm.contact_phone', 'm.contact_email', 'm.address', 'm.tracking_note', 'm.shop_customer_id');
  if (!o) return null;
  const items = await db('order_items as i').join('varieties as v', 'v.id', 'i.variety_id').join('crops as c', 'c.id', 'v.crop_id').leftJoin('pack_sizes as p', 'p.id', 'i.pack_size_id')
    .where('i.order_id', o.id).select('i.*', 'v.name as variety_name', 'c.name as crop_name', 'p.name as pack_name');
  const events = await db('order_events as e').leftJoin('users as u', 'u.id', 'e.user_id').where('e.order_id', o.id).orderBy('e.occurred_at')
    .select('e.event_type', 'e.from_status', 'e.to_status', 'e.title', 'e.notes', 'e.occurred_at', 'u.name as user_name');
  const payments = opts.includeInternal ? await db('payments').where({ order_id: o.id }).orderBy('paid_at', 'desc') : [];
  const reservations = opts.includeInternal ? await db('product_reservations as r').join('order_items as i', function () { this.on(db.raw('CAST(r.reference_id AS UNSIGNED) = i.id')); })
    .join('product_lots as l', 'l.id', 'r.product_lot_id').where('r.reference_type', 'order_item').where('i.order_id', o.id).select('r.id', 'r.quantity_g', 'r.status', 'l.lot_code', 'l.best_before', 'i.id as order_item_id') : [];
  const sub = o.recurring_order_id ? await db('shop_subscriptions').where({ recurring_order_id: o.recurring_order_id }).first('code', 'id') : null;
  return {
    ...o,
    subtotal: Number(o.subtotal), discount: Number(o.discount), delivery_fee: Number(o.delivery_fee), total: Number(o.total), amount_paid: Number(o.amount_paid),
    stage: trackingStage(o), subscription: sub,
    items: items.map((i: any) => ({ id: i.id, name: i.notes || `${i.crop_name} ${i.variety_name}`, variety_id: i.variety_id, variety: `${i.crop_name} · ${i.variety_name}`, pack: i.pack_name, quantity: Number(i.quantity), unit: i.unit, total_grams: Number(i.total_grams), unit_price: Number(i.unit_price), line_total: Number(i.line_total) })),
    events: opts.includeInternal ? events : events.filter((e: any) => ['created', 'status_change'].includes(e.event_type)).map((e: any) => ({ to_status: e.to_status, title: e.title, occurred_at: e.occurred_at })),
    payments, reservations,
  };
}
