import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../../db/knex.js';
import { notFound } from '../../lib/errors.js';
import { publicUrl, storage } from '../../lib/storage.js';
import { allShopSettings } from '../../lib/settings.js';
import { escapeHtml, normalizePhone } from '../../lib/util.js';
import { config } from '../../config.js';
import { badRequest } from '../../lib/errors.js';
import { layout, sendMailQuietly } from '../../lib/mail.js';
import { requireCustomer } from '../../middleware/auth.js';
import { deliverySlots, listPlans, listProducts } from './catalog.js';
import { placeOrder, quote } from './orders.js';
import { createSubscription, greensOptions, subscriptionPreview, subscriptionWeekdayOptions } from './subscriptions.js';

export const addressSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().transform((p, ctx) => {
    const n = normalizePhone(p);
    if (!n) ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit mobile number' });
    return n ?? '';
  }),
  line1: z.string().trim().min(3).max(191),
  line2: z.string().trim().max(191).optional().nullable(),
  area: z.string().trim().max(120).optional().nullable(),
  landmark: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a 6-digit PIN code'),
});
export const cartSchema = z.array(z.object({ variant_id: z.number().int().positive(), quantity: z.number().int().min(1).max(500) })).min(1).max(50);

const orderLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false });

export const shop = Router();

/** Everything the storefront needs to render: brand, home content, delivery and payment options. */
shop.get('/config', async (_req, res) => {
  const s = await allShopSettings();
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    store: { ...s.store, logo_url: publicUrl(s.store.logo_key) },
    home: { ...s.home, hero_image_url: publicUrl(s.home.hero_image_key) },
    pages: s.pages,
    delivery: { fee: s.delivery.fee, free_above: s.delivery.free_above, city: s.delivery.city, weekdays: s.delivery.weekdays, windows: s.delivery.windows, pincodes: s.delivery.pincodes },
    payments: { methods: s.payments.methods.filter((m) => m.enabled), upi_id: s.payments.upi_id, upi_name: s.payments.upi_name },
    subscriptions: { payment_methods: s.subscriptions.payment_methods },
  });
});

shop.get('/products', async (_req, res) => {
  const products = await listProducts({ publicOnly: true });
  res.json({ products: products.filter((p) => p.variants.length) });
});

shop.get('/products/:slug', async (req, res) => {
  const [p] = await listProducts({ publicOnly: true, slug: String(req.params.slug) });
  if (!p) throw notFound('Product');
  res.json({ product: p });
});

shop.get('/plans', async (_req, res) => {
  res.json({ plans: await listPlans({ publicOnly: true }), weekdays: await subscriptionWeekdayOptions(), greens: await greensOptions() });
});

shop.get('/plans/:slug', async (req, res) => {
  const [p] = await listPlans({ publicOnly: true, slug: String(req.params.slug) });
  if (!p) throw notFound('Plan');
  res.json({ plan: p, weekdays: await subscriptionWeekdayOptions(), greens: await greensOptions() });
});

shop.get('/plans/:id/preview', async (req, res) => {
  res.json(await subscriptionPreview(Number(req.params.id), Number(req.query.weekday)));
});

shop.get('/delivery-slots', async (_req, res) => {
  res.json(await deliverySlots());
});

shop.post('/quote', async (req, res) => {
  const { items } = z.object({ items: cartSchema }).parse(req.body);
  res.json(await quote(items));
});

shop.post('/checkout', orderLimiter, requireCustomer, async (req, res) => {
  const body = z.object({
    items: cartSchema, delivery_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), delivery_window: z.string().max(60).optional().nullable(),
    address: addressSchema, payment_method: z.string().min(2).max(40), notes: z.string().max(500).optional().nullable(), save_address: z.boolean().optional(), greens_choice: z.string().regex(/^(rotate|product:\d+)$/).optional().nullable(),
  }).parse(req.body);
  const order = await placeOrder({ ...body, shop_customer_id: req.customer!.id, contact_email: req.customer!.email, channel: 'website' });
  if (body.save_address) await saveAddressIfNew(req.customer!.id, body.address);
  res.status(201).json({ order });
});

shop.post('/subscribe', orderLimiter, requireCustomer, async (req, res) => {
  const body = z.object({
    plan_id: z.number().int().positive(), delivery_weekday: z.number().int().min(1).max(7), delivery_window: z.string().max(60).optional().nullable(),
    address: addressSchema, payment_method: z.string().min(2).max(40), notes: z.string().max(500).optional().nullable(), save_address: z.boolean().optional(), greens_choice: z.string().regex(/^(rotate|product:\d+)$/).optional().nullable(),
  }).parse(req.body);
  const sub = await createSubscription({ ...body, shop_customer_id: req.customer!.id, channel: 'website' });
  if (body.save_address) await saveAddressIfNew(req.customer!.id, body.address);
  res.status(201).json({ subscription: sub });
});

async function saveAddressIfNew(shopCustomerId: number, a: z.infer<typeof addressSchema>) {
  const same = await db('shop_addresses').where({ shop_customer_id: shopCustomerId, line1: a.line1, pincode: a.pincode }).first();
  if (same) return;
  const hasAny = await db('shop_addresses').where({ shop_customer_id: shopCustomerId }).first();
  await db('shop_addresses').insert({ shop_customer_id: shopCustomerId, ...a, label: 'Home', is_default: !hasAny });
}

/** Product and banner images (when the R2 bucket is private, they are streamed through here). */
export const media = Router();
media.get(/^\/(shop\/[\w-]+\/[\w.-]+)$/, async (req, res) => {
  const key = (req.params as any)[0] as string;
  const obj = await storage.get(key);
  if (!obj) throw notFound('Image');
  const ext = key.split('.').pop()?.toLowerCase();
  res.type({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }[ext ?? ''] ?? 'application/octet-stream');
  res.set('Cache-Control', 'public, max-age=604800, immutable');
  obj.body.pipe(res);
});

const contactLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 8, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'too_many_requests', message: 'Too many messages. Please try again later or reach us on WhatsApp.' } } });

/** Contact us form: saved for the store admin (Messages) and emailed to the team. */
shop.post('/contact', contactLimiter, async (req, res) => {
  const body = z.object({
    name: z.string().trim().min(2).max(120), email: z.string().trim().email().max(191).optional().or(z.literal('')), phone: z.string().trim().max(20).optional().or(z.literal('')),
    topic: z.enum(['general', 'order', 'bulk', 'subscription', 'feedback']).default('general'), message: z.string().trim().min(5).max(3000),
    website: z.string().optional(), // honeypot: real people leave it empty
  }).parse(req.body);
  if (body.website) return res.status(201).json({ ok: true });
  const phone = body.phone ? normalizePhone(body.phone) : null;
  if (body.phone && !phone) throw badRequest('Enter a valid 10-digit mobile number');
  if (!body.email && !phone) throw badRequest('Give us an email or a phone number so we can reply');
  await db('shop_messages').insert({ name: body.name, email: body.email || null, phone, topic: body.topic, message: body.message, shop_customer_id: req.customer?.id ?? null, ip: req.ip ?? null });
  const store = (await allShopSettings()).store;
  const to = [store.email, ...config.ORDER_ALERT_EMAILS.split(',').map((x) => x.trim())].filter(Boolean);
  sendMailQuietly([...new Set(to)], `Website message (${body.topic}) from ${body.name}`, layout(`New message from ${body.name}`,
    `<p><b>Topic:</b> ${escapeHtml(body.topic)}<br><b>Email:</b> ${escapeHtml(body.email || '—')}<br><b>Phone:</b> ${escapeHtml(phone ?? '—')}</p><p style="white-space:pre-line">${escapeHtml(body.message)}</p>`));
  res.status(201).json({ ok: true });
});
