import type { Knex } from 'knex';
import { DateTime } from 'luxon';
import { db } from '../../db/knex.js';
import { config } from '../../config.js';
import { badRequest, notFound, unprocessable } from '../../lib/errors.js';
import { escapeHtml, money } from '../../lib/util.js';
import { layout, sendMailQuietly } from '../../lib/mail.js';
import { ensureFarmCustomer, formatAddress } from '../../lib/customers.js';
import { getShopSetting, farmTimezone } from '../../lib/settings.js';
import { assertPaymentMethod, audit, syncOrderPayments, orderEvent, todayInFarm } from '../../lib/farm.js';
import { nextSequence } from '../../lib/sequence.js';
import { listPlans, upcomingDates } from './catalog.js';
import { ensurePackSize, type Address } from './orders.js';
import { publicUrl } from '../../lib/storage.js';

type Trx = Knex.Transaction;
const WEEKDAY = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface SnapshotItem { variant_id: number; product_name: string; label: string; variety_id: number; pack_size_id: number; weight_g: number; quantity: number; price: number }
export interface PlanSnapshot {
  plan_id: number; name: string; price: number; deliveries: number; duration_months: number; items: SnapshotItem[];
  /** 'plan' = the plan's own box; 'product' = the customer's favourite; 'rotate' = a different variety each week, in this order. */
  greens?: 'plan' | 'product' | 'rotate';
  rotation?: SnapshotItem[];
}

export interface SubscribeInput {
  shop_customer_id?: number | null;
  customer_id?: number | null;
  plan_id: number;
  delivery_weekday: number;
  delivery_window?: string | null;
  address: Address;
  payment_method: string;
  notes?: string | null;
  /** 'rotate', 'product:<id>', or empty for the plan's default box. */
  greens_choice?: string | null;
  channel?: string;
  admin_user_id?: number | null;
}

/** First delivery on the chosen weekday, at least `start_lead_days` from today. */
async function firstDelivery(trx: Knex | Trx, weekday: number, from?: string | null) {
  const s = await getShopSetting('subscriptions', trx);
  const today = await todayInFarm(trx);
  const tz = await farmTimezone(trx);
  const earliest = DateTime.fromISO(today, { zone: tz }).plus({ days: s.start_lead_days });
  let d = from && DateTime.fromISO(from) > earliest ? DateTime.fromISO(from, { zone: tz }) : earliest;
  while (d.weekday !== weekday) d = d.plus({ days: 1 });
  return d.toISODate()!;
}

/**
 * Greens a subscriber can pick: every active product that has an active pack of the box weight, in shop order.
 * This list is also the weekly rotation order.
 */
export async function boxOptions(trx: Knex | Trx, weightG: number): Promise<(SnapshotItem & { product_id: number })[]> {
  const rows = await trx('shop_variants as sv').join('shop_products as p', 'p.id', 'sv.product_id')
    .where({ 'p.is_active': true, 'sv.is_active': true }).where('sv.weight_g', weightG)
    .orderBy([{ column: 'p.sort_order' }, { column: 'p.name' }])
    .select('sv.id as variant_id', 'sv.label', 'sv.weight_g', 'sv.price', 'sv.pack_size_id', 'p.id as product_id', 'p.name as product_name', 'p.variety_id');
  const out: (SnapshotItem & { product_id: number })[] = [];
  const seen = new Set<number>();
  for (const r of rows as any[]) {
    if (seen.has(r.product_id)) continue;
    seen.add(r.product_id);
    out.push({ product_id: r.product_id, variant_id: r.variant_id, product_name: r.product_name, label: r.label, variety_id: r.variety_id,
      pack_size_id: r.pack_size_id ?? (await ensurePackSize(trx, Number(r.weight_g))), weight_g: Number(r.weight_g), quantity: 1, price: Number(r.price) });
  }
  return out;
}

/** Human description of a subscription's weekly box. */
export function boxText(snap: PlanSnapshot) {
  if (snap.greens === 'rotate' && snap.rotation?.length) return `${snap.rotation[0].label} box, a different variety each week (${snap.rotation.length} varieties, starting with ${snap.rotation[0].product_name})`;
  return snap.items.map((i) => `${i.product_name} ${i.label}${i.quantity > 1 ? ` × ${i.quantity}` : ''}`).join(', ');
}

/**
 * Job: weekly rotation. The farm scheduler creates each week's order from `recurring_orders.items`, so after each
 * generated order the rule's items are moved on to the next variety in the subscriber's rotation.
 */
export async function rotateSubscriptionBoxes() {
  const subs = await db('shop_subscriptions as s').join('recurring_orders as r', 'r.id', 's.recurring_order_id')
    .where('s.greens_choice', 'rotate').whereIn('s.status', ['active', 'paused']).select('s.id', 's.plan_snapshot', 's.recurring_order_id', 'r.items');
  let changed = 0;
  for (const s of subs as any[]) {
    const snap: PlanSnapshot = typeof s.plan_snapshot === 'string' ? JSON.parse(s.plan_snapshot) : s.plan_snapshot;
    const rotation = snap.rotation ?? [];
    if (rotation.length < 2) continue;
    const generated = await db('orders').where({ recurring_order_id: s.recurring_order_id }).count({ n: '*' }).first();
    const next = rotation[Number(generated?.n ?? 0) % rotation.length];
    const current = (typeof s.items === 'string' ? JSON.parse(s.items) : s.items) as { variety_id: number }[];
    if (current?.length === 1 && current[0].variety_id === next.variety_id) continue;
    await db('recurring_orders').where({ id: s.recurring_order_id }).update({ items: JSON.stringify(recurringItems({ ...snap, items: [next] })), updated_at: new Date() });
    changed++;
  }
  return changed;
}

export async function subscriptionPreview(planId: number, weekday: number) {
  const start = await firstDelivery(db, weekday);
  const plan = (await listPlans({ publicOnly: true })).find((p) => p.id === planId);
  if (!plan) throw notFound('Plan');
  return { first_delivery: start, last_delivery: DateTime.fromISO(start).plus({ weeks: plan.deliveries - 1 }).toISODate(), deliveries: plan.deliveries };
}

/** Customer buys a plan: the subscription waits for payment confirmation before deliveries are scheduled. */
export async function createSubscription(input: SubscribeInput) {
  const isAdmin = !!input.admin_user_id;
  const created = await db.transaction(async (trx) => {
    let customerId = input.customer_id ?? null;
    if (input.shop_customer_id) customerId = await ensureFarmCustomer(trx, input.shop_customer_id);
    if (!customerId) throw badRequest('Choose a customer');
    const settings = await getShopSetting('subscriptions', trx);
    if (!settings.weekdays.includes(input.delivery_weekday)) throw badRequest('Choose one of the available delivery days');
    if (!isAdmin && !settings.payment_methods.includes(input.payment_method)) throw badRequest('Choose a payment method');
    await assertPaymentMethod(trx, input.payment_method);
    const delivery = await getShopSetting('delivery', trx);
    if (!isAdmin && delivery.pincodes.length && !delivery.pincodes.includes(input.address.pincode.trim())) throw unprocessable(`Sorry, we don't deliver to PIN code ${input.address.pincode} yet.`);

    const plan = (await listPlans({ publicOnly: !isAdmin }, trx)).find((p) => p.id === input.plan_id);
    if (!plan) throw badRequest('This plan is not available');
    const snapshot: PlanSnapshot = { plan_id: plan.id, name: plan.name, price: plan.price, deliveries: plan.deliveries, duration_months: plan.duration_months, items: [], greens: 'plan' };
    const choice = (input.greens_choice ?? '').trim();
    if (choice) {
      // The customer chose their greens: one box of the plan's box weight (100 g by default) each week.
      const options = await boxOptions(trx, settings.box_weight_g);
      if (choice === 'rotate') {
        if (!options.length) throw unprocessable('No greens are available for subscriptions right now. Please contact us.');
        snapshot.greens = 'rotate';
        snapshot.rotation = options;
        snapshot.items = [options[0]];
      } else {
        const pid = Number(/^product:(\d+)$/.exec(choice)?.[1]);
        const pick = options.find((o) => o.product_id === pid);
        if (!pick) throw badRequest('Choose one of the listed greens, or a weekly rotation');
        snapshot.greens = 'product';
        snapshot.items = [pick];
      }
      snapshot.items = snapshot.items.map(({ product_id: _p, ...i }: any) => i);
      if (snapshot.rotation) snapshot.rotation = snapshot.rotation.map(({ product_id: _p, ...i }: any) => i);
    } else {
      const items = plan.items.filter((i) => i.available);
      if (!items.length) throw unprocessable('This plan has no products configured yet. Please contact us.');
      for (const i of items) {
        const v = await trx('shop_variants').where({ id: i.variant_id }).first();
        snapshot.items.push({ variant_id: i.variant_id, product_name: i.product_name, label: i.label, variety_id: i.variety_id, pack_size_id: v.pack_size_id ?? (await ensurePackSize(trx, i.weight_g)), weight_g: i.weight_g, quantity: i.quantity, price: i.price });
      }
    }
    const today = await todayInFarm(trx);
    const key = today.replace(/-/g, '');
    const code = `SUB-${key}-${String(await nextSequence(trx, 'subscription', key)).padStart(3, '0')}`;
    const [id] = await trx('shop_subscriptions').insert({
      code, shop_customer_id: input.shop_customer_id ?? null, customer_id: customerId, plan_id: plan.id, plan_snapshot: JSON.stringify(snapshot), status: 'pending_payment',
      channel: input.channel ?? 'website', delivery_weekday: input.delivery_weekday, delivery_window: input.delivery_window ?? null, address: JSON.stringify(input.address),
      address_text: formatAddress(input.address), contact_phone: input.address.phone, price: plan.price, payment_method: input.payment_method, notes: input.notes ?? null,
      greens_choice: snapshot.greens === 'plan' ? null : choice,
      created_by_user: input.admin_user_id ?? null,
    });
    await audit(trx, input.admin_user_id ?? null, 'subscription.created', 'shop_subscription', id, { code, plan: plan.name, price: plan.price });
    const customer = await trx('customers').where({ id: customerId }).first();
    return { id: id as number, code, plan, email: customer.email as string | null, box: boxText(snapshot) };
  });

  const team = config.ORDER_ALERT_EMAILS.split(',').map((s) => s.trim()).filter(Boolean);
  if (team.length) sendMailQuietly(team, `New subscription ${created.code}: ${created.plan.name}`, layout(`New subscription ${created.code}`, `<p>${escapeHtml(created.plan.name)} · ₹${created.plan.price} · ${WEEKDAY[input.delivery_weekday]}s · payment ${escapeHtml(input.payment_method)}</p><p>Greens: ${escapeHtml(created.box)}</p><p>Confirm the payment in the store admin to schedule deliveries.</p>`));
  if (created.email) {
    const payments = await getShopSetting('payments');
    const upi = payments.upi_id ? `<p>Pay <b>₹${created.plan.price}</b> to UPI ID <b>${escapeHtml(payments.upi_id)}</b> (${escapeHtml(payments.upi_name)}) with reference <b>${created.code}</b>, or pay on your first delivery.</p>` : '';
    sendMailQuietly(created.email, `Subscription ${created.code} received`, layout('Your subscription is almost ready', `<p>Thanks for choosing the <b>${escapeHtml(created.plan.name)}</b> plan: ${created.plan.deliveries} weekly deliveries on ${WEEKDAY[input.delivery_weekday]}s (${escapeHtml(created.box)}).</p>${upi}<p>We'll confirm your start date as soon as the payment is confirmed.</p><p><a href="${config.APP_URL}/account/subscriptions" style="color:#03591C;font-weight:600">View subscription</a></p>`));
  }
  return { id: created.id, code: created.code };
}

/** Splits the plan price over deliveries and items so generated weekly orders carry their share of revenue. */
export function recurringItems(snap: PlanSnapshot) {
  // Rounded DOWN to the paisa so a week's order never costs more than its prepaid share (the job then marks
  // every weekly order fully paid); the last line absorbs the rounding so the box adds up to that share.
  const perDelivery = Math.floor((snap.price / Math.max(1, snap.deliveries)) * 100) / 100;
  const weight = snap.items.reduce((a, i) => a + i.price * i.quantity, 0);
  let allocated = 0;
  return snap.items.map((i, idx) => {
    const last = idx === snap.items.length - 1;
    const share = weight > 0 ? (i.price * i.quantity) / weight : 1 / snap.items.length;
    const lineTarget = last ? perDelivery - allocated : perDelivery * share;
    const unitPrice = Math.max(0, Math.floor((lineTarget / i.quantity) * 100) / 100);
    allocated = money(allocated + unitPrice * i.quantity);
    return { variety_id: i.variety_id, pack_size_id: i.pack_size_id, quantity: i.quantity, unit: 'pack', unit_price: unitPrice, notes: `${i.product_name} ${i.label}` };
  });
}

/**
 * Admin confirms payment (or approves pay-on-delivery): schedules weekly deliveries by creating a farm
 * `recurring_orders` row. The farm app's scheduler then creates each week's confirmed order automatically.
 */
export async function activateSubscription(id: number, adminId: number, input: { paid: boolean; method?: string | null; reference?: string | null; start_date?: string | null }) {
  const res = await db.transaction(async (trx) => {
    const s = await trx('shop_subscriptions').where({ id }).forUpdate().first();
    if (!s) throw notFound('Subscription');
    if (s.status !== 'pending_payment') throw unprocessable('Only subscriptions waiting for payment can be activated');
    const snap: PlanSnapshot = s.plan_snapshot;
    const settings = await getShopSetting('subscriptions', trx);
    if (input.start_date && DateTime.fromISO(input.start_date).weekday !== s.delivery_weekday) throw badRequest(`Start date must be a ${WEEKDAY[s.delivery_weekday]}`);
    const start = await firstDelivery(trx, s.delivery_weekday, input.start_date);
    const end = DateTime.fromISO(start).plus({ weeks: snap.deliveries - 1 }).toISODate()!;
    const method = input.method ?? s.payment_method;
    await assertPaymentMethod(trx, method);
    const [rid] = await trx('recurring_orders').insert({
      customer_id: s.customer_id, name: `${snap.name} · ${s.code}`, frequency: 'weekly', weekdays: JSON.stringify([s.delivery_weekday]), start_date: start, end_date: end,
      next_delivery_date: null, lead_days: settings.order_lead_days, status: 'active', is_subscription: true, items: JSON.stringify(recurringItems(snap)),
      discount: 0, delivery_fee: 0, delivery_address: s.address_text, notes: [`Subscription ${s.code}${s.delivery_window ? ' · ' + s.delivery_window : ''}`, s.notes].filter(Boolean).join('\n'), created_by: adminId,
    });
    await trx('shop_subscriptions').where({ id }).update({
      status: 'active', start_date: start, end_date: end, recurring_order_id: rid, payment_method: method,
      payment_status: input.paid ? 'paid' : 'unpaid', paid_at: input.paid ? new Date() : null, payment_reference: input.reference ?? null, updated_at: new Date(),
    });
    await audit(trx, adminId, 'subscription.activated', 'shop_subscription', id, { start, end, paid: input.paid, recurring_order_id: rid });
    const customer = await trx('customers').where({ id: s.customer_id }).first();
    return { code: s.code, start, end, snap, email: customer?.email, weekday: s.delivery_weekday };
  });
  if (res.email) sendMailQuietly(res.email, `Subscription ${res.code} is active`, layout('Your weekly greens are scheduled', `<p>Your <b>${escapeHtml(res.snap.name)}</b> plan is active. First delivery: <b>${res.start}</b>, then every ${WEEKDAY[res.weekday]} until ${res.end} (${res.snap.deliveries} deliveries).</p><p><a href="${config.APP_URL}/account/subscriptions" style="color:#03591C;font-weight:600">Manage subscription</a></p>`));
  return res;
}

export async function markSubscriptionPaid(id: number, adminId: number, input: { method?: string | null; reference?: string | null }) {
  await db.transaction(async (trx) => {
    const s = await trx('shop_subscriptions').where({ id }).forUpdate().first();
    if (!s) throw notFound('Subscription');
    if (s.payment_status === 'paid') throw unprocessable('Already marked paid');
    const method = input.method ?? s.payment_method;
    await assertPaymentMethod(trx, method);
    await trx('shop_subscriptions').where({ id }).update({ payment_status: 'paid', paid_at: new Date(), payment_method: method, payment_reference: input.reference ?? s.payment_reference, updated_at: new Date() });
    await audit(trx, adminId, 'subscription.paid', 'shop_subscription', id, input);
  });
  await applyPrepaidCredit();
}

async function deliveredCount(trx: Knex | Trx, recurringOrderId: number) {
  const r = await trx('orders').where({ recurring_order_id: recurringOrderId }).whereNot('status', 'cancelled').count({ n: '*' }).first();
  return Number(r?.n ?? 0);
}

export async function setSubscriptionState(id: number, action: 'pause' | 'resume' | 'cancel', actor: { user_id: number | null; shop_customer_id?: number }, reason?: string | null) {
  return db.transaction(async (trx) => {
    const s = await trx('shop_subscriptions').where({ id }).forUpdate().first();
    if (!s || (actor.shop_customer_id && s.shop_customer_id !== actor.shop_customer_id)) throw notFound('Subscription');
    const snap: PlanSnapshot = s.plan_snapshot;
    if (action === 'pause') {
      if (s.status !== 'active') throw unprocessable('Only active subscriptions can be paused');
      await trx('recurring_orders').where({ id: s.recurring_order_id }).update({ status: 'paused', updated_at: new Date() });
      await trx('shop_subscriptions').where({ id }).update({ status: 'paused', updated_at: new Date() });
    } else if (action === 'resume') {
      if (s.status !== 'paused') throw unprocessable('Only paused subscriptions can be resumed');
      // Paused weeks are not lost: the remaining deliveries are re-scheduled from the next delivery day.
      const remaining = snap.deliveries - (await deliveredCount(trx, s.recurring_order_id));
      if (remaining <= 0) throw unprocessable('All deliveries of this plan have already been scheduled');
      const start = await firstDelivery(trx, s.delivery_weekday);
      const end = DateTime.fromISO(start).plus({ weeks: remaining - 1 }).toISODate()!;
      await trx('recurring_orders').where({ id: s.recurring_order_id }).update({ status: 'active', next_delivery_date: start, end_date: end, updated_at: new Date() });
      await trx('shop_subscriptions').where({ id }).update({ status: 'active', end_date: end, updated_at: new Date() });
    } else {
      if (['completed', 'cancelled'].includes(s.status)) throw unprocessable('This subscription has already ended');
      if (actor.shop_customer_id && s.status !== 'pending_payment') throw unprocessable('To cancel an active subscription, message us on WhatsApp so we can settle the remaining weeks.');
      if (s.recurring_order_id) await trx('recurring_orders').where({ id: s.recurring_order_id }).update({ status: 'ended', updated_at: new Date() });
      await trx('shop_subscriptions').where({ id }).update({ status: 'cancelled', cancelled_at: new Date(), cancel_reason: reason ?? null, updated_at: new Date() });
    }
    await audit(trx, actor.user_id, `subscription.${action}`, 'shop_subscription', id, { reason, by_customer: !!actor.shop_customer_id });
  });
}

/**
 * Job: for paid subscriptions, record the prepaid amount against each weekly order the farm scheduler has
 * generated, so those orders show as paid (and delivery staff don't collect cash). The final delivery absorbs
 * rounding so the payments add up exactly to the plan price. Also marks finished subscriptions completed.
 */
export async function applyPrepaidCredit() {
  const subs = await db('shop_subscriptions').where({ payment_status: 'paid' }).whereIn('status', ['active', 'paused', 'completed']).whereNotNull('recurring_order_id');
  let applied = 0;
  for (const s of subs) {
    await db.transaction(async (trx) => {
      const orders = await trx('orders').where({ recurring_order_id: s.recurring_order_id }).whereNot('status', 'cancelled').orderBy('delivery_date').forUpdate();
      const used = await trx('payments').where({ customer_id: s.customer_id, reference: s.code, voided: false }).sum({ s: 'amount' }).first();
      let credit = money(Number(s.price) - Number(used?.s ?? 0));
      for (const o of orders) {
        if (credit <= 0.004) break;
        const outstanding = money(Number(o.total) - Number(o.amount_paid));
        if (outstanding <= 0.004) continue;
        const amount = Math.min(outstanding, credit);
        await trx('payments').insert({ customer_id: s.customer_id, order_id: o.id, amount, paid_at: new Date(), method: s.payment_method, reference: s.code, notes: `Prepaid subscription ${s.code}`, created_by: null });
        await syncOrderPayments(trx, o.id);
        await orderEvent(trx, o.id, { event_type: 'payment', title: `Prepaid via subscription ${s.code}: ${amount.toFixed(2)}` });
        credit = money(credit - amount);
        applied++;
      }
    });
  }
  // Finished plans.
  const today = await todayInFarm(db);
  const done = await db('shop_subscriptions as s').join('recurring_orders as r', 'r.id', 's.recurring_order_id').where('s.status', 'active')
    .where((w) => w.where('r.status', 'ended').orWhere('s.end_date', '<', today)).select('s.id');
  if (done.length) await db('shop_subscriptions').whereIn('id', done.map((d: any) => d.id)).update({ status: 'completed', updated_at: new Date() });
  return applied;
}

export async function subscriptionDetails(where: { id: number } | { code: string }) {
  const s = await db('shop_subscriptions as s').join('customers as c', 'c.id', 's.customer_id').leftJoin('recurring_orders as r', 'r.id', 's.recurring_order_id')
    .where('id' in where ? { 's.id': where.id } : { 's.code': where.code })
    .first('s.*', 'c.name as customer_name', 'c.email as customer_email', 'c.phone as customer_phone', 'r.next_delivery_date', 'r.status as schedule_status');
  if (!s) return null;
  const orders = s.recurring_order_id
    ? await db('orders').where({ recurring_order_id: s.recurring_order_id }).orderBy('delivery_date').select('id', 'order_number', 'delivery_date', 'status', 'delivery_status', 'total', 'payment_status')
    : [];
  const delivered = orders.filter((o: any) => o.status === 'delivered').length;
  return { ...s, price: Number(s.price), weekday_name: WEEKDAY[s.delivery_weekday], box_text: boxText(s.plan_snapshot), orders, delivered, scheduled: orders.filter((o: any) => o.status !== 'cancelled').length };
}

/** What a subscriber can choose for the weekly box (shown on the Subscribe page). */
export async function greensOptions() {
  const s = await getShopSetting('subscriptions');
  const opts = await boxOptions(db, s.box_weight_g);
  const products = opts.length ? await db('shop_products').whereIn('id', opts.map((o) => o.product_id)).select('id', 'taste', 'image_key') : [];
  return {
    box_label: opts[0]?.label ?? `${s.box_weight_g} g`,
    products: opts.map((o) => {
      const p = products.find((x: any) => x.id === o.product_id);
      return { product_id: o.product_id, name: o.product_name, taste: p?.taste ?? null, image_url: publicUrl(p?.image_key) };
    }),
  };
}

export async function subscriptionWeekdayOptions() {
  const s = await getShopSetting('subscriptions');
  const dates = await upcomingDates(s.weekdays, s.start_lead_days, 14);
  return s.weekdays.map((d) => ({ weekday: d, name: WEEKDAY[d], first_date: dates.find((x) => DateTime.fromISO(x).weekday === d) ?? null }));
}
