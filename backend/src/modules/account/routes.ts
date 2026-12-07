import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/knex.js';
import { notFound } from '../../lib/errors.js';
import { requireCustomer } from '../../middleware/auth.js';
import { addressSchema } from '../shop/routes.js';
import { changeOrderStatus, orderDetails, trackingStage } from '../shop/orders.js';
import { setSubscriptionState, subscriptionDetails } from '../shop/subscriptions.js';

export const account = Router();
account.use(requireCustomer);

const farmCustomerId = async (shopCustomerId: number) => (await db('shop_customers').where({ id: shopCustomerId }).first('customer_id'))?.customer_id as number | null;

/** All orders of the customer's farm record: website, WhatsApp and subscription deliveries. */
account.get('/orders', async (req, res) => {
  const cid = await farmCustomerId(req.customer!.id);
  if (!cid) return res.json({ orders: [] });
  const orders = await db('orders').where({ customer_id: cid }).whereNot('status', 'draft').orderBy('id', 'desc').limit(100)
    .select('id', 'order_number', 'order_date', 'delivery_date', 'delivery_window', 'status', 'delivery_status', 'payment_status', 'channel', 'total', 'recurring_order_id');
  const counts = orders.length ? await db('order_items').whereIn('order_id', orders.map((o: any) => o.id)).groupBy('order_id').select('order_id').count({ n: '*' }) : [];
  res.json({ orders: orders.map((o: any) => ({ ...o, total: Number(o.total), stage: trackingStage(o), item_count: Number((counts as any[]).find((c) => c.order_id === o.id)?.n ?? 0) })) });
});

account.get('/orders/:number', async (req, res) => {
  const cid = await farmCustomerId(req.customer!.id);
  const o = await orderDetails({ order_number: String(req.params.number) });
  if (!o || o.customer_id !== cid) throw notFound('Order');
  const { customer_id: _c, created_by: _cb, delivery_assignee_id: _da, packed_by: _pb, delivered_by: _db, notes: _n, ...safe } = o;
  res.json({ order: safe });
});

account.post('/orders/:number/cancel', async (req, res) => {
  const { reason } = z.object({ reason: z.string().max(300).optional() }).parse(req.body ?? {});
  const cid = await farmCustomerId(req.customer!.id);
  const o = await db('orders').where({ order_number: String(req.params.number) }).first();
  if (!o || o.customer_id !== cid) throw notFound('Order');
  await changeOrderStatus(o.id, 'cancelled', { user_id: null, customer: true }, { notes: reason || 'Cancelled by customer on website' });
  res.json({ ok: true });
});

account.get('/subscriptions', async (req, res) => {
  const cid = await farmCustomerId(req.customer!.id);
  const rows = await db('shop_subscriptions').where((w) => { w.where({ shop_customer_id: req.customer!.id }); if (cid) w.orWhere({ customer_id: cid }); }).orderBy('id', 'desc').select('id');
  const subs = [];
  for (const r of rows) subs.push(await subscriptionDetails({ id: r.id }));
  res.json({ subscriptions: subs.map((s: any) => ({ ...s, recurring_order_id: undefined, created_by_user: undefined })) });
});

account.post('/subscriptions/:id/:action', async (req, res) => {
  const action = z.enum(['pause', 'resume', 'cancel']).parse(req.params.action);
  const { reason } = z.object({ reason: z.string().max(300).optional() }).parse(req.body ?? {});
  await setSubscriptionState(Number(req.params.id), action, { user_id: null, shop_customer_id: req.customer!.id }, reason ?? 'By customer');
  res.json({ ok: true });
});

// ---- addresses
account.get('/addresses', async (req, res) => {
  res.json({ addresses: await db('shop_addresses').where({ shop_customer_id: req.customer!.id }).orderBy([{ column: 'is_default', order: 'desc' }, { column: 'id', order: 'desc' }]) });
});

const addrBody = addressSchema.extend({ label: z.string().trim().max(40).optional().nullable(), is_default: z.boolean().optional() });

account.post('/addresses', async (req, res) => {
  const body = addrBody.parse(req.body);
  const hasAny = await db('shop_addresses').where({ shop_customer_id: req.customer!.id }).first();
  const isDefault = body.is_default || !hasAny;
  if (isDefault) await db('shop_addresses').where({ shop_customer_id: req.customer!.id }).update({ is_default: false });
  const [id] = await db('shop_addresses').insert({ ...body, is_default: isDefault, shop_customer_id: req.customer!.id });
  res.status(201).json({ id });
});

account.put('/addresses/:id', async (req, res) => {
  const body = addrBody.parse(req.body);
  const a = await db('shop_addresses').where({ id: Number(req.params.id), shop_customer_id: req.customer!.id }).first();
  if (!a) throw notFound('Address');
  if (body.is_default) await db('shop_addresses').where({ shop_customer_id: req.customer!.id }).update({ is_default: false });
  await db('shop_addresses').where({ id: a.id }).update({ ...body, is_default: body.is_default ?? a.is_default, updated_at: new Date() });
  res.json({ ok: true });
});

account.delete('/addresses/:id', async (req, res) => {
  await db('shop_addresses').where({ id: Number(req.params.id), shop_customer_id: req.customer!.id }).delete();
  res.json({ ok: true });
});
