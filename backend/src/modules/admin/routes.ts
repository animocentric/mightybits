import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { DateTime } from 'luxon';
import { db } from '../../db/knex.js';
import { config } from '../../config.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { publicUrl, storage } from '../../lib/storage.js';
import { DEFAULT_SHOP_SETTINGS, SETTING_KEYS, allShopSettings, farmSales, setShopSetting, type SettingKey } from '../../lib/settings.js';
import { audit, recordOrderPayment, todayInFarm } from '../../lib/farm.js';
import { money, normalizePhone, slugify } from '../../lib/util.js';
import { requireAdmin, requireAdminPerm } from '../../middleware/auth.js';
import { addressSchema, cartSchema } from '../shop/routes.js';
import { availableGrams, listPlans, listProducts, nextHarvest } from '../shop/catalog.js';
import { changeOrderStatus, ensurePackSize, orderDetails, placeOrder, trackingStage } from '../shop/orders.js';
import { activateSubscription, createSubscription, markSubscriptionPaid, setSubscriptionState, subscriptionDetails } from '../shop/subscriptions.js';

export const admin = Router();
admin.use(requireAdmin);
const uid = (req: any) => req.admin!.id as number;
const id = (req: any) => Number(req.params.id);

// ------------------------------------------------------------------ dashboard
admin.get('/dashboard', async (_req, res) => {
  const today = await todayInFarm(db);
  const since = DateTime.fromISO(today).minus({ days: 30 }).toISODate()!;
  const shopOrders = db('orders').whereIn('channel', ['website', 'whatsapp', 'subscription']);
  const [open, todayDeliveries, revenue, subs, pendingSubs, customers] = await Promise.all([
    shopOrders.clone().whereIn('status', ['confirmed', 'reserved', 'preparing', 'packed', 'out_for_delivery']).count({ n: '*' }).first(),
    db('orders').where({ delivery_date: today }).whereNotIn('status', ['cancelled', 'draft']).select('status').then((r) => r.map((x: any) => x.status)),
    shopOrders.clone().whereNotIn('status', ['cancelled', 'draft']).where('order_date', '>=', since).groupBy('channel').select('channel').sum({ total: 'total' }).count({ n: '*' }),
    db('shop_subscriptions').where({ status: 'active' }).count({ n: '*' }).first(),
    db('shop_subscriptions').where({ status: 'pending_payment' }).count({ n: '*' }).first(),
    db('shop_customers').whereNotNull('email_verified_at').count({ n: '*' }).first(),
  ]);
  const products = await listProducts({ publicOnly: true });
  const recent = await db('orders as o').join('customers as c', 'c.id', 'o.customer_id').whereIn('o.channel', ['website', 'whatsapp', 'subscription'])
    .orderBy('o.id', 'desc').limit(8).select('o.id', 'o.order_number', 'o.status', 'o.delivery_status', 'o.delivery_date', 'o.total', 'o.channel', 'c.name as customer_name');
  res.json({
    today,
    open_orders: Number(open?.n ?? 0),
    today_deliveries: { total: todayDeliveries.length, delivered: todayDeliveries.filter((s) => s === 'delivered').length, pending: todayDeliveries.filter((s) => s !== 'delivered').length },
    revenue_30d: (revenue as any[]).map((r) => ({ channel: r.channel, total: Number(r.total), orders: Number(r.n) })),
    active_subscriptions: Number(subs?.n ?? 0),
    pending_subscriptions: Number(pendingSubs?.n ?? 0),
    customers: Number(customers?.n ?? 0),
    out_of_stock: products.filter((p) => !p.in_stock).map((p) => ({ id: p.id, name: p.name, next_harvest: p.next_harvest })),
    recent: recent.map((o: any) => ({ ...o, total: Number(o.total), stage: trackingStage(o) })),
  });
});

admin.get('/meta', async (_req, res) => {
  const sales = await farmSales();
  res.json({ payment_methods: sales.payment_methods, farm_app_url: config.FARM_APP_URL || null, storage: storage.name });
});

// ------------------------------------------------------------------ farm catalogue & live stock
admin.get('/varieties', async (_req, res) => {
  const rows = await db('varieties as v').join('crops as c', 'c.id', 'v.crop_id').where('v.is_active', true).orderBy(['c.name', 'v.name'])
    .select('v.id', 'v.name', 'c.name as crop_name', 'v.description', 'v.shelf_life_days');
  const ids = rows.map((r: any) => r.id);
  const [stock, harvest] = await Promise.all([availableGrams(ids), nextHarvest(ids)]);
  res.json({ varieties: rows.map((r: any) => ({ ...r, available_g: stock.get(r.id) ?? 0, next_harvest: harvest.get(r.id) ?? null })) });
});

admin.get('/stock', async (_req, res) => {
  const today = await todayInFarm(db);
  const lots = await db('product_lots as l').join('varieties as v', 'v.id', 'l.variety_id').join('crops as c', 'c.id', 'v.crop_id').where('l.on_hand_g', '>', 0)
    .orderBy(['c.name', 'v.name', 'l.best_before'])
    .select('l.id', 'l.lot_code', 'l.variety_id', 'l.grade', 'l.harvested_at', 'l.best_before', 'l.on_hand_g', 'l.reserved_g', 'l.quarantined', 'v.name as variety_name', 'c.name as crop_name');
  res.json({
    today,
    lots: lots.map((l: any) => ({ ...l, on_hand_g: Number(l.on_hand_g), reserved_g: Number(l.reserved_g), expired: !!l.best_before && String(l.best_before) < today, sellable: !l.quarantined && (!l.best_before || String(l.best_before) >= today) })),
  });
});

// ------------------------------------------------------------------ uploads (R2)
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024 } });
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' };

admin.post('/uploads', upload.single('file'), async (req, res) => {
  const f = req.file;
  if (!f) throw badRequest('Choose an image');
  const ext = IMAGE_TYPES[f.mimetype];
  if (!ext) throw badRequest('Upload a JPG, PNG, WebP, AVIF or GIF image');
  const key = `shop/${DateTime.now().toFormat('yyyy-MM')}/${crypto.randomBytes(16).toString('hex')}.${ext}`;
  await storage.put(key, f.buffer, f.mimetype);
  res.status(201).json({ key, url: publicUrl(key) });
});

// ------------------------------------------------------------------ products & variants
const variantSchema = z.object({
  id: z.number().int().positive().optional(), label: z.string().trim().min(1).max(60), weight_g: z.number().positive().max(100000),
  price: z.number().min(0), mrp: z.number().min(0).nullable().optional(), max_per_order: z.number().int().min(1).max(500).default(10),
  is_active: z.boolean().default(true), sort_order: z.number().int().default(0), pack_size_id: z.number().int().positive().nullable().optional(),
});
const productSchema = z.object({
  name: z.string().trim().min(2).max(160), slug: z.string().trim().max(100).optional().nullable(), variety_id: z.number().int().positive(),
  short_description: z.string().max(255).optional().nullable(), description: z.string().max(10000).optional().nullable(), highlights: z.array(z.string().max(160)).max(12).default([]),
  how_to_use: z.string().max(5000).optional().nullable(), image_key: z.string().max(255).optional().nullable(), badge: z.string().max(40).optional().nullable(),
  taste: z.string().max(160).optional().nullable(), good_for: z.string().max(160).optional().nullable(), image_credit: z.string().max(255).optional().nullable(),
  is_active: z.boolean().default(true), is_featured: z.boolean().default(false), sort_order: z.number().int().default(0),
  variants: z.array(variantSchema).min(1, 'Add at least one size / weight').max(20),
});

admin.get('/products', async (_req, res) => res.json({ products: await listProducts() }));
admin.get('/products/:id', async (req, res) => {
  const [p] = await listProducts({ ids: [id(req)] });
  if (!p) throw notFound('Product');
  res.json({ product: p });
});

async function saveProduct(productId: number | null, body: z.infer<typeof productSchema>, userId: number) {
  return db.transaction(async (trx) => {
    if (!(await trx('varieties').where({ id: body.variety_id }).first())) throw badRequest('Choose a variety from the farm catalogue');
    const slug = slugify(body.slug || body.name);
    const clash = await trx('shop_products').where({ slug }).modify((q) => { if (productId) q.whereNot({ id: productId }); }).first();
    if (clash) throw badRequest(`Another product already uses the link "${slug}"`);
    const row = {
      name: body.name, slug, variety_id: body.variety_id, short_description: body.short_description ?? null, description: body.description ?? null,
      highlights: JSON.stringify(body.highlights.filter(Boolean)), how_to_use: body.how_to_use ?? null, image_key: body.image_key ?? null, badge: body.badge || null,
      taste: body.taste || null, good_for: body.good_for || null, image_credit: body.image_credit || null,
      is_active: body.is_active, is_featured: body.is_featured, sort_order: body.sort_order, updated_at: new Date(),
    };
    if (productId) await trx('shop_products').where({ id: productId }).update(row);
    else [productId] = await trx('shop_products').insert(row);
    const existing = await trx('shop_variants').where({ product_id: productId });
    const keep = new Set<number>();
    for (const v of body.variants) {
      const packSizeId = v.pack_size_id ?? (await ensurePackSize(trx, v.weight_g));
      const vr = { label: v.label, weight_g: v.weight_g, price: money(v.price), mrp: v.mrp ? money(v.mrp) : null, max_per_order: v.max_per_order, is_active: v.is_active, sort_order: v.sort_order, pack_size_id: packSizeId, updated_at: new Date() };
      if (v.id && existing.some((e: any) => e.id === v.id)) {
        await trx('shop_variants').where({ id: v.id }).update(vr);
        keep.add(v.id);
      } else {
        const [vid] = await trx('shop_variants').insert({ ...vr, product_id: productId });
        keep.add(vid);
      }
    }
    for (const e of existing.filter((e: any) => !keep.has(e.id))) {
      const used = await trx('shop_plan_items').where({ variant_id: e.id }).first();
      if (used) await trx('shop_variants').where({ id: e.id }).update({ is_active: false, updated_at: new Date() });
      else await trx('shop_variants').where({ id: e.id }).delete();
    }
    await audit(trx, userId, productId ? 'shop.product.saved' : 'shop.product.created', 'shop_product', productId, { name: body.name });
    return productId!;
  });
}

admin.post('/products', async (req, res) => {
  const pid = await saveProduct(null, productSchema.parse(req.body), uid(req));
  res.status(201).json({ id: pid });
});
admin.put('/products/:id', async (req, res) => {
  if (!(await db('shop_products').where({ id: id(req) }).first())) throw notFound('Product');
  await saveProduct(id(req), productSchema.parse(req.body), uid(req));
  res.json({ ok: true });
});
admin.delete('/products/:id', async (req, res) => {
  const used = await db('shop_plan_items as i').join('shop_variants as v', 'v.id', 'i.variant_id').where('v.product_id', id(req)).first();
  if (used) throw badRequest('This product is part of a subscription plan. Remove it from the plan or deactivate the product instead.');
  await db('shop_products').where({ id: id(req) }).delete();
  res.json({ ok: true });
});

// ------------------------------------------------------------------ subscription plans
const planSchema = z.object({
  name: z.string().trim().min(2).max(120), slug: z.string().trim().max(100).optional().nullable(), duration_months: z.number().positive().max(36),
  deliveries: z.number().int().min(1).max(160), price: z.number().min(0), mrp: z.number().min(0).nullable().optional(), tagline: z.string().max(160).optional().nullable(),
  description: z.string().max(5000).optional().nullable(), features: z.array(z.string().max(160)).max(12).default([]), image_key: z.string().max(255).optional().nullable(),
  is_popular: z.boolean().default(false), is_active: z.boolean().default(true), sort_order: z.number().int().default(0),
  items: z.array(z.object({ variant_id: z.number().int().positive(), quantity: z.number().int().min(1).max(50) })).max(20),
});

admin.get('/plans', async (_req, res) => res.json({ plans: await listPlans() }));

async function savePlan(planId: number | null, body: z.infer<typeof planSchema>, userId: number) {
  return db.transaction(async (trx) => {
    const slug = slugify(body.slug || body.name);
    const clash = await trx('shop_plans').where({ slug }).modify((q) => { if (planId) q.whereNot({ id: planId }); }).first();
    if (clash) throw badRequest(`Another plan already uses the link "${slug}"`);
    const row = {
      name: body.name, slug, duration_months: body.duration_months, deliveries: body.deliveries, price: money(body.price), mrp: body.mrp ? money(body.mrp) : null,
      tagline: body.tagline ?? null, description: body.description ?? null, features: JSON.stringify(body.features.filter(Boolean)), image_key: body.image_key ?? null,
      is_popular: body.is_popular, is_active: body.is_active, sort_order: body.sort_order, updated_at: new Date(),
    };
    if (planId) await trx('shop_plans').where({ id: planId }).update(row);
    else [planId] = await trx('shop_plans').insert(row);
    await trx('shop_plan_items').where({ plan_id: planId }).delete();
    for (const it of body.items) {
      if (!(await trx('shop_variants').where({ id: it.variant_id }).first())) throw badRequest('Unknown product size in plan');
      await trx('shop_plan_items').insert({ plan_id: planId, variant_id: it.variant_id, quantity: it.quantity });
    }
    await audit(trx, userId, 'shop.plan.saved', 'shop_plan', planId, { name: body.name, price: body.price, deliveries: body.deliveries });
    return planId!;
  });
}

admin.post('/plans', async (req, res) => res.status(201).json({ id: await savePlan(null, planSchema.parse(req.body), uid(req)) }));
admin.put('/plans/:id', async (req, res) => {
  if (!(await db('shop_plans').where({ id: id(req) }).first())) throw notFound('Plan');
  await savePlan(id(req), planSchema.parse(req.body), uid(req));
  res.json({ ok: true });
});
admin.delete('/plans/:id', async (req, res) => {
  if (await db('shop_subscriptions').where({ plan_id: id(req) }).first()) throw badRequest('Customers have subscribed to this plan. Deactivate it instead (existing subscriptions keep their terms).');
  await db('shop_plans').where({ id: id(req) }).delete();
  res.json({ ok: true });
});

// ------------------------------------------------------------------ orders & shipments
admin.get('/orders', async (req, res) => {
  const f = z.object({
    status: z.string().optional(), channel: z.string().optional(), delivery_date: z.string().optional(), q: z.string().optional(),
    scope: z.enum(['store', 'all']).default('store'), page: z.coerce.number().int().min(1).default(1),
  }).parse(req.query);
  const q = db('orders as o').join('customers as c', 'c.id', 'o.customer_id').leftJoin('shop_order_meta as m', 'm.order_id', 'o.id');
  if (f.scope === 'store') q.whereIn('o.channel', ['website', 'whatsapp', 'subscription']);
  if (f.status === 'open') q.whereIn('o.status', ['confirmed', 'reserved', 'preparing', 'packed', 'out_for_delivery']);
  else if (f.status) q.where('o.status', f.status);
  else q.whereNot('o.status', 'draft');
  if (f.channel) q.where('o.channel', f.channel);
  if (f.delivery_date) q.where('o.delivery_date', f.delivery_date);
  if (f.q) q.where((w) => w.where('o.order_number', 'like', `%${f.q}%`).orWhere('c.name', 'like', `%${f.q}%`).orWhere('c.phone', 'like', `%${f.q}%`).orWhere('m.contact_phone', 'like', `%${f.q}%`));
  const total = await q.clone().count({ n: '*' }).first();
  const rows = await q.orderBy(f.delivery_date ? [{ column: 'o.delivery_window' }, { column: 'o.id' }] : [{ column: 'o.id', order: 'desc' }]).limit(50).offset((f.page - 1) * 50)
    .select('o.id', 'o.order_number', 'o.order_date', 'o.delivery_date', 'o.delivery_window', 'o.status', 'o.delivery_status', 'o.payment_status', 'o.channel', 'o.total', 'o.amount_paid', 'o.delivery_address',
      'c.name as customer_name', 'c.phone as customer_phone', 'm.payment_method', 'm.contact_phone', 'm.tracking_note');
  const items = rows.length ? await db('order_items').whereIn('order_id', rows.map((r: any) => r.id)).select('order_id', 'notes', 'quantity') : [];
  res.json({
    total: Number(total?.n ?? 0), page: f.page,
    orders: rows.map((o: any) => ({ ...o, total: Number(o.total), amount_paid: Number(o.amount_paid), stage: trackingStage(o), items: items.filter((i: any) => i.order_id === o.id).map((i: any) => `${i.notes ?? 'Item'} × ${Number(i.quantity)}`) })),
  });
});

admin.get('/orders/:id', async (req, res) => {
  const o = await orderDetails({ id: id(req) }, { includeInternal: true });
  if (!o) throw notFound('Order');
  res.json({ order: o });
});

/** Orders taken on WhatsApp / phone. */
admin.post('/orders', async (req, res) => {
  const body = z.object({
    customer_id: z.number().int().positive(), items: cartSchema, delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), delivery_window: z.string().max(60).optional().nullable(),
    address: addressSchema, payment_method: z.string(), notes: z.string().max(500).optional().nullable(), channel: z.enum(['whatsapp', 'phone', 'direct', 'website']).default('whatsapp'),
    allow_without_stock: z.boolean().default(false), delivery_fee: z.number().min(0).nullable().optional(), discount: z.number().min(0).nullable().optional(),
    paid_amount: z.number().min(0).optional(), payment_reference: z.string().max(120).optional().nullable(),
  }).parse(req.body);
  const order = await placeOrder({ ...body, admin_user_id: uid(req) });
  if (body.paid_amount && body.paid_amount > 0) {
    await db.transaction((trx) => recordOrderPayment(trx, order.id, { amount: Math.min(body.paid_amount!, order.total), method: body.payment_method, reference: body.payment_reference, user_id: uid(req) }));
  }
  res.status(201).json({ order });
});

admin.post('/orders/:id/status', async (req, res) => {
  const body = z.object({ to: z.enum(['confirmed', 'reserved', 'preparing', 'packed', 'out_for_delivery', 'delivered', 'cancelled']), notes: z.string().max(500).optional().nullable(), recipient_name: z.string().max(120).optional().nullable() }).parse(req.body);
  await changeOrderStatus(id(req), body.to, { user_id: uid(req) }, body);
  res.json({ order: await orderDetails({ id: id(req) }, { includeInternal: true }) });
});

admin.post('/orders/:id/payments', requireAdminPerm('payments.manage'), async (req, res) => {
  const body = z.object({ amount: z.number().positive(), method: z.string(), reference: z.string().max(120).optional().nullable(), notes: z.string().max(300).optional().nullable() }).parse(req.body);
  await db.transaction((trx) => recordOrderPayment(trx, id(req), { ...body, user_id: uid(req) }));
  res.json({ order: await orderDetails({ id: id(req) }, { includeInternal: true }) });
});

admin.patch('/orders/:id', async (req, res) => {
  const body = z.object({ delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), delivery_window: z.string().max(60).nullable().optional(), tracking_note: z.string().max(255).nullable().optional() }).parse(req.body);
  const o = await db('orders').where({ id: id(req) }).first();
  if (!o) throw notFound('Order');
  if (['delivered', 'cancelled'].includes(o.status) && body.delivery_date) throw badRequest('This order is closed');
  const patch: Record<string, unknown> = {};
  if (body.delivery_date) patch.delivery_date = body.delivery_date;
  if (body.delivery_window !== undefined) patch.delivery_window = body.delivery_window;
  if (Object.keys(patch).length) {
    await db('orders').where({ id: o.id }).update({ ...patch, updated_at: new Date() });
    await db('order_events').insert({ order_id: o.id, event_type: 'updated', title: 'Delivery rescheduled from the store admin', data: JSON.stringify(patch), user_id: uid(req) });
  }
  if (body.tracking_note !== undefined) {
    const m = await db('shop_order_meta').where({ order_id: o.id }).first();
    if (m) await db('shop_order_meta').where({ order_id: o.id }).update({ tracking_note: body.tracking_note });
    else await db('shop_order_meta').insert({ order_id: o.id, payment_method: 'cash', tracking_note: body.tracking_note });
  }
  res.json({ order: await orderDetails({ id: o.id }, { includeInternal: true }) });
});

// ------------------------------------------------------------------ farm customers (for WhatsApp orders)
admin.get('/farm-customers', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const rows = await db('customers').where('is_active', true).modify((b) => { if (q) b.where((w) => w.where('name', 'like', `%${q}%`).orWhere('phone', 'like', `%${q}%`).orWhere('email', 'like', `%${q}%`)); })
    .orderBy('name').limit(20).select('id', 'name', 'phone', 'email', 'delivery_address', 'delivery_area', 'customer_type');
  res.json({ customers: rows });
});

admin.post('/farm-customers', async (req, res) => {
  const body = z.object({ name: z.string().trim().min(2).max(160), phone: z.string(), email: z.string().email().optional().nullable().or(z.literal('')), delivery_address: z.string().max(1000).optional().nullable() }).parse(req.body);
  const phone = normalizePhone(body.phone);
  if (!phone) throw badRequest('Enter a valid 10-digit mobile number');
  const existing = await db('customers').where('phone', 'like', `%${phone}`).where('is_active', true).first();
  if (existing) return res.json({ id: existing.id, existing: true });
  const [cid] = await db('customers').insert({ name: body.name, contact_name: body.name, phone, email: body.email || null, customer_type: 'retail', delivery_address: body.delivery_address ?? null, notes: 'Added from the store admin (WhatsApp)', created_by: uid(req) });
  res.status(201).json({ id: cid });
});

// ------------------------------------------------------------------ website customers
admin.get('/customers', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const rows = await db('shop_customers as s').leftJoin('customers as c', 'c.id', 's.customer_id')
    .modify((b) => { if (q) b.where((w) => w.where('s.name', 'like', `%${q}%`).orWhere('s.email', 'like', `%${q}%`).orWhere('s.phone', 'like', `%${q}%`)); })
    .orderBy('s.id', 'desc').limit(200)
    .select('s.id', 's.name', 's.email', 's.phone', 's.email_verified_at', 's.is_active', 's.created_at', 's.last_login_at', 's.customer_id',
      db.raw("(SELECT COUNT(*) FROM orders o WHERE o.customer_id = s.customer_id AND o.status NOT IN ('draft','cancelled')) as orders"),
      db.raw("(SELECT COALESCE(SUM(o.total),0) FROM orders o WHERE o.customer_id = s.customer_id AND o.status NOT IN ('draft','cancelled')) as spent"),
      db.raw("(SELECT COUNT(*) FROM shop_subscriptions x WHERE x.customer_id = s.customer_id AND x.status = 'active') as active_subscriptions"));
  res.json({ customers: rows.map((r: any) => ({ ...r, orders: Number(r.orders), spent: Number(r.spent), active_subscriptions: Number(r.active_subscriptions) })) });
});

admin.patch('/customers/:id', async (req, res) => {
  const body = z.object({ is_active: z.boolean() }).parse(req.body);
  await db('shop_customers').where({ id: id(req) }).update({ is_active: body.is_active, updated_at: new Date() });
  if (!body.is_active) await db('shop_sessions').where({ shop_customer_id: id(req) }).whereNull('revoked_at').update({ revoked_at: new Date() });
  await audit(db, uid(req), body.is_active ? 'shop.customer.enabled' : 'shop.customer.disabled', 'shop_customer', id(req));
  res.json({ ok: true });
});

// ------------------------------------------------------------------ subscriptions
admin.get('/subscriptions', async (req, res) => {
  const status = String(req.query.status ?? '');
  const rows = await db('shop_subscriptions as s').join('customers as c', 'c.id', 's.customer_id').leftJoin('recurring_orders as r', 'r.id', 's.recurring_order_id')
    .modify((q) => { if (status) q.where('s.status', status); }).orderBy('s.id', 'desc').limit(300)
    .select('s.id', 's.code', 's.status', 's.payment_status', 's.payment_method', 's.price', 's.start_date', 's.end_date', 's.delivery_weekday', 's.delivery_window', 's.channel', 's.created_at',
      db.raw("JSON_UNQUOTE(JSON_EXTRACT(s.plan_snapshot, '$.name')) as plan_name"), db.raw("JSON_EXTRACT(s.plan_snapshot, '$.deliveries') as deliveries"),
      'c.name as customer_name', 'c.phone as customer_phone', 'r.next_delivery_date',
      db.raw("(SELECT COUNT(*) FROM orders o WHERE o.recurring_order_id = s.recurring_order_id AND o.status = 'delivered') as delivered"));
  res.json({ subscriptions: rows.map((r: any) => ({ ...r, price: Number(r.price), deliveries: Number(r.deliveries), delivered: Number(r.delivered) })) });
});

admin.get('/subscriptions/:id', async (req, res) => {
  const s = await subscriptionDetails({ id: id(req) });
  if (!s) throw notFound('Subscription');
  res.json({ subscription: s });
});

admin.post('/subscriptions', async (req, res) => {
  const body = z.object({
    customer_id: z.number().int().positive(), plan_id: z.number().int().positive(), delivery_weekday: z.number().int().min(1).max(7), delivery_window: z.string().max(60).optional().nullable(),
    address: addressSchema, payment_method: z.string(), notes: z.string().max(500).optional().nullable(), channel: z.string().default('whatsapp'), greens_choice: z.string().regex(/^(rotate|product:\d+)$/).optional().nullable(),
  }).parse(req.body);
  res.status(201).json({ subscription: await createSubscription({ ...body, admin_user_id: uid(req) }) });
});

admin.post('/subscriptions/:id/activate', async (req, res) => {
  const body = z.object({ paid: z.boolean(), method: z.string().optional().nullable(), reference: z.string().max(120).optional().nullable(), start_date: z.string().optional().nullable() }).parse(req.body);
  await activateSubscription(id(req), uid(req), body);
  res.json({ subscription: await subscriptionDetails({ id: id(req) }) });
});

admin.post('/subscriptions/:id/mark-paid', async (req, res) => {
  const body = z.object({ method: z.string().optional().nullable(), reference: z.string().max(120).optional().nullable() }).parse(req.body);
  await markSubscriptionPaid(id(req), uid(req), body);
  res.json({ subscription: await subscriptionDetails({ id: id(req) }) });
});

admin.post('/subscriptions/:id/:action', async (req, res) => {
  const action = z.enum(['pause', 'resume', 'cancel']).parse(req.params.action);
  const { reason } = z.object({ reason: z.string().max(300).optional() }).parse(req.body ?? {});
  await setSubscriptionState(id(req), action, { user_id: uid(req) }, reason);
  res.json({ subscription: await subscriptionDetails({ id: id(req) }) });
});

// ------------------------------------------------------------------ site settings
admin.get('/settings', async (_req, res) => res.json({ settings: await allShopSettings(), defaults: DEFAULT_SHOP_SETTINGS }));

const settingSchemas: Record<SettingKey, z.ZodTypeAny> = {
  store: z.object({ name: z.string().min(1).max(80), tagline: z.string().max(160), email: z.string().email(), phone: z.string().max(20), whatsapp: z.string().regex(/^\d{10,15}$/, 'WhatsApp number with country code, digits only (e.g. 918247620741)'), address: z.string().max(300), instagram: z.string().max(191).default(''), logo_key: z.string().nullable().default(null) }),
  home: z.object({ hero_title: z.string().max(160), hero_subtitle: z.string().max(500), hero_image_key: z.string().nullable().default(null), announcement: z.string().max(200), about_title: z.string().max(160), about_text: z.string().max(3000) }),
  pages: z.object({
    about_heading: z.string().max(200), about_intro: z.string().max(1000), about_story: z.string().max(6000), mission: z.string().max(500),
    values: z.array(z.object({ title: z.string().max(80), text: z.string().max(300) })).max(8), contact_intro: z.string().max(1000), hours: z.string().max(200), map_query: z.string().max(300),
  }),
  delivery: z.object({ weekdays: z.array(z.number().int().min(1).max(7)).min(1), windows: z.array(z.string().min(1).max(60)).min(1), lead_days: z.number().int().min(0).max(14), max_days_ahead: z.number().int().min(1).max(60), fee: z.number().min(0), free_above: z.number().min(0), pincodes: z.array(z.string().regex(/^\d{6}$/)).default([]), city: z.string().max(80) }),
  payments: z.object({ methods: z.array(z.object({ code: z.string(), label: z.string().min(1).max(80), enabled: z.boolean(), instructions: z.string().max(500).optional() })).min(1), upi_id: z.string().max(100), upi_name: z.string().max(100) }),
  subscriptions: z.object({ weekdays: z.array(z.number().int().min(1).max(7)).min(1), start_lead_days: z.number().int().min(0).max(30), order_lead_days: z.number().int().min(0).max(7), payment_methods: z.array(z.string()).min(1) }),
};

admin.put('/settings/:key', requireAdminPerm('settings.manage'), async (req, res) => {
  const key = z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]]).parse(req.params.key);
  const value = settingSchemas[key].parse(req.body);
  if (key === 'payments' || key === 'subscriptions') {
    const sales = await farmSales();
    const codes = key === 'payments' ? (value as any).methods.map((m: any) => m.code) : (value as any).payment_methods;
    const unknown = codes.filter((c: string) => !sales.payment_methods.includes(c));
    if (unknown.length) throw badRequest(`Unknown payment method(s): ${unknown.join(', ')}. Valid: ${sales.payment_methods.join(', ')}`);
  }
  await setShopSetting(key, value);
  await audit(db, uid(req), 'shop.settings.updated', 'shop_settings', key, value);
  res.json({ settings: await allShopSettings() });
});

// ------------------------------------------------------------------ contact messages
admin.get('/messages', async (req, res) => {
  const status = String(req.query.status ?? '');
  const rows = await db('shop_messages').modify((q) => { if (status) q.where({ status }); }).orderBy('id', 'desc').limit(300);
  const counts = await db('shop_messages').groupBy('status').select('status').count({ n: '*' });
  res.json({ messages: rows, counts: Object.fromEntries((counts as any[]).map((c) => [c.status, Number(c.n)])) });
});

admin.patch('/messages/:id', async (req, res) => {
  const body = z.object({ status: z.enum(['new', 'replied', 'closed']) }).parse(req.body);
  await db('shop_messages').where({ id: id(req) }).update(body);
  res.json({ ok: true });
});
