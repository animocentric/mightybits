import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../../db/knex.js';
import { config } from '../../config.js';
import { badRequest, conflict, forbidden, unauthorized } from '../../lib/errors.js';
import { issueOtp, verifyOtp } from '../../lib/otp.js';
import { ensureFarmCustomerTx } from '../../lib/customers.js';
import { normalizePhone } from '../../lib/util.js';
import { endSession, hasPerm, requireCustomer, startAdminSession, startCustomerSession, STORE_ADMIN_PERMISSION } from '../../middleware/auth.js';

const rl = rateLimit({ windowMs: 15 * 60_000, limit: 40, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'too_many_requests', message: 'Too many attempts. Try again in a few minutes.' } } });
/** Rate-limit sign-in / code attempts, not the GET /me that every page load makes. */
const limiter = (req: any, res: any, next: any) => (req.method === 'GET' ? next() : rl(req, res, next));

const email = z.string().trim().toLowerCase().email().max(191);
const password = z.string().min(8, 'Use at least 8 characters').max(128);
const code = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');

async function me(id: number) {
  const c = await db('shop_customers').where({ id }).first('id', 'email', 'name', 'phone', 'email_verified_at', 'created_at');
  return { ...c, has_password: !!(await db('shop_customers').where({ id }).whereNotNull('password_hash').first('id')) };
}

// ------------------------------------------------------------------ customers
export const customerAuth = Router();
customerAuth.use(limiter);

customerAuth.get('/me', async (req, res) => {
  res.json({ customer: req.customer ? await me(req.customer.id) : null });
});

/** Sign up: creates (or refreshes) an unverified account and emails a code. */
customerAuth.post('/signup', async (req, res) => {
  const body = z.object({ name: z.string().trim().min(2).max(120), email, phone: z.string().trim(), password }).parse(req.body);
  const phone = normalizePhone(body.phone);
  if (!phone) throw badRequest('Enter a valid 10-digit mobile number');
  const existing = await db('shop_customers').where({ email: body.email }).first();
  if (existing?.email_verified_at) throw conflict('An account with this email already exists. Sign in instead.');
  const hash = await bcrypt.hash(body.password, config.BCRYPT_ROUNDS);
  if (existing) await db('shop_customers').where({ id: existing.id }).update({ name: body.name, phone, password_hash: hash, updated_at: new Date() });
  else await db('shop_customers').insert({ name: body.name, email: body.email, phone, password_hash: hash });
  const challenge = await issueOtp(body.email, 'signup', req.ip);
  res.status(201).json({ challenge, email: body.email });
});

/** Verify a signup / login code and sign in. */
customerAuth.post('/verify', async (req, res) => {
  const body = z.object({ challenge: z.string().min(10), code }).parse(req.body);
  const { email: addr, purpose } = await verifyOtp(body.challenge, body.code, ['signup', 'login']);
  const c = await db('shop_customers').where({ email: addr }).first();
  if (!c || !c.is_active) throw unauthorized('Account not found');
  if (purpose === 'signup' || !c.email_verified_at) await db('shop_customers').where({ id: c.id }).update({ email_verified_at: c.email_verified_at ?? new Date() });
  await ensureFarmCustomerTx(c.id);
  await startCustomerSession(req, res, c.id);
  res.json({ customer: await me(c.id) });
});

customerAuth.post('/login', async (req, res) => {
  const body = z.object({ email, password: z.string().min(1) }).parse(req.body);
  const c = await db('shop_customers').where({ email: body.email }).first();
  if (!c?.password_hash || !c.is_active || !(await bcrypt.compare(body.password, c.password_hash))) throw unauthorized('Wrong email or password');
  if (!c.email_verified_at) {
    const challenge = await issueOtp(c.email, 'signup', req.ip);
    return res.json({ needs_verification: true, challenge, email: c.email });
  }
  await ensureFarmCustomerTx(c.id);
  await startCustomerSession(req, res, c.id);
  res.json({ customer: await me(c.id) });
});

/** Passwordless sign-in: email a login code. Always answers the same way, whether or not the account exists. */
customerAuth.post('/otp', async (req, res) => {
  const body = z.object({ email }).parse(req.body);
  const c = await db('shop_customers').where({ email: body.email, is_active: true }).first();
  const challenge = await issueOtp(body.email, 'login', req.ip, !!c);
  res.json({ challenge, email: body.email });
});

customerAuth.post('/password/forgot', async (req, res) => {
  const body = z.object({ email }).parse(req.body);
  const c = await db('shop_customers').where({ email: body.email, is_active: true }).first();
  const challenge = await issueOtp(body.email, 'reset', req.ip, !!c);
  res.json({ challenge, email: body.email });
});

customerAuth.post('/password/reset', async (req, res) => {
  const body = z.object({ challenge: z.string().min(10), code, password }).parse(req.body);
  const { email: addr } = await verifyOtp(body.challenge, body.code, ['reset']);
  const c = await db('shop_customers').where({ email: addr, is_active: true }).first();
  if (!c) throw unauthorized('Account not found');
  await db('shop_customers').where({ id: c.id }).update({ password_hash: await bcrypt.hash(body.password, config.BCRYPT_ROUNDS), email_verified_at: c.email_verified_at ?? new Date(), updated_at: new Date() });
  await db('shop_sessions').where({ shop_customer_id: c.id }).whereNull('revoked_at').update({ revoked_at: new Date() });
  await ensureFarmCustomerTx(c.id);
  await startCustomerSession(req, res, c.id);
  res.json({ customer: await me(c.id) });
});

customerAuth.post('/logout', async (req, res) => {
  await endSession(req, res, 'customer');
  res.json({ ok: true });
});

customerAuth.patch('/profile', requireCustomer, async (req, res) => {
  const body = z.object({ name: z.string().trim().min(2).max(120).optional(), phone: z.string().optional(), current_password: z.string().optional(), new_password: password.optional() }).parse(req.body);
  const patch: Record<string, unknown> = { updated_at: new Date() };
  if (body.name) patch.name = body.name;
  if (body.phone !== undefined) {
    const p = normalizePhone(body.phone);
    if (!p) throw badRequest('Enter a valid 10-digit mobile number');
    patch.phone = p;
  }
  if (body.new_password) {
    const c = await db('shop_customers').where({ id: req.customer!.id }).first();
    if (c.password_hash && !(body.current_password && (await bcrypt.compare(body.current_password, c.password_hash)))) throw badRequest('Current password is wrong');
    patch.password_hash = await bcrypt.hash(body.new_password, config.BCRYPT_ROUNDS);
  }
  await db('shop_customers').where({ id: req.customer!.id }).update(patch);
  const c = await db('shop_customers').where({ id: req.customer!.id }).first();
  if (c.customer_id) await db('customers').where({ id: c.customer_id }).update({ name: c.name, contact_name: c.name, phone: c.phone, updated_at: new Date() });
  res.json({ customer: await me(req.customer!.id) });
});

// ------------------------------------------------------------------ store admin (farm staff accounts)
export const adminAuth = Router();
adminAuth.use(limiter);

function adminView(u: { id: number; email: string; name: string; role: string; permissions: string[] }) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, permissions: u.permissions };
}

adminAuth.get('/me', (req, res) => {
  res.json({ admin: req.admin ? adminView(req.admin) : null, otp_required: config.ADMIN_OTP_REQUIRED, farm_app_url: config.FARM_APP_URL || null });
});

/** Step 1: farm-app email + password. Step 2 (when ADMIN_OTP_REQUIRED): emailed code. */
adminAuth.post('/login', async (req, res) => {
  const body = z.object({ email, password: z.string().min(1) }).parse(req.body);
  const u = await db('users as u').join('roles as r', 'r.id', 'u.role_id').whereRaw('LOWER(u.email) = ?', [body.email]).first('u.*', 'r.permissions');
  if (!u || !u.is_active || !(await bcrypt.compare(body.password, u.password_hash))) throw unauthorized('Wrong email or password');
  const perms: string[] = typeof u.permissions === 'string' ? JSON.parse(u.permissions) : u.permissions ?? [];
  if (!hasPerm(perms, STORE_ADMIN_PERMISSION)) throw forbidden('This farm account has no store access. Ask an admin to grant "orders.manage".');
  if (u.must_change_password) throw forbidden('Set a new password in the farm app first, then sign in here.');
  if (config.ADMIN_OTP_REQUIRED) {
    const challenge = await issueOtp(u.email.toLowerCase(), 'admin_login', req.ip);
    return res.json({ otp_required: true, challenge, email: u.email });
  }
  await startAdminSession(req, res, u.id);
  res.json({ ok: true });
});

adminAuth.post('/verify', async (req, res) => {
  const body = z.object({ challenge: z.string().min(10), code }).parse(req.body);
  const { email: addr } = await verifyOtp(body.challenge, body.code, ['admin_login']);
  const u = await db('users').whereRaw('LOWER(email) = ?', [addr]).where('is_active', true).first();
  if (!u) throw unauthorized();
  await startAdminSession(req, res, u.id);
  res.json({ ok: true });
});

adminAuth.post('/logout', async (req, res) => {
  await endSession(req, res, 'admin');
  res.json({ ok: true });
});
