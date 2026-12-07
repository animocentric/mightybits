import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/knex.js';
import { config, isProd } from '../config.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { hashToken, randomToken } from '../lib/util.js';

export const CUSTOMER_COOKIE = 'mb_sid';
export const ADMIN_COOKIE = 'mb_admin';

export interface ShopCustomer { id: number; email: string; name: string; phone: string | null; customer_id: number | null; session_id: number }
export interface ShopAdmin { id: number; email: string; name: string; role: string; permissions: string[]; session_id: number }

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request { customer?: ShopCustomer; admin?: ShopAdmin }
  }
}

const secure = () => isProd && config.APP_URL.startsWith('https');

function setCookie(res: Response, name: string, token: string, expires: Date) {
  res.cookie(name, token, { httpOnly: true, sameSite: 'lax', secure: secure(), expires, path: '/' });
}

export async function startCustomerSession(req: Request, res: Response, shopCustomerId: number) {
  const token = randomToken();
  const expires = new Date(Date.now() + config.SESSION_TTL_HOURS * 3600_000);
  await db('shop_sessions').insert({ token_hash: hashToken(token), shop_customer_id: shopCustomerId, expires_at: expires, ip: req.ip ?? null, user_agent: req.get('user-agent')?.slice(0, 255) ?? null });
  await db('shop_customers').where({ id: shopCustomerId }).update({ last_login_at: new Date() });
  setCookie(res, CUSTOMER_COOKIE, token, expires);
}

export async function startAdminSession(req: Request, res: Response, userId: number) {
  const token = randomToken();
  const expires = new Date(Date.now() + config.ADMIN_SESSION_TTL_HOURS * 3600_000);
  await db('shop_admin_sessions').insert({ token_hash: hashToken(token), user_id: userId, expires_at: expires, ip: req.ip ?? null, user_agent: req.get('user-agent')?.slice(0, 255) ?? null });
  setCookie(res, ADMIN_COOKIE, token, expires);
}

export async function endSession(req: Request, res: Response, kind: 'customer' | 'admin') {
  const name = kind === 'customer' ? CUSTOMER_COOKIE : ADMIN_COOKIE;
  const token = req.cookies?.[name];
  if (token) await db(kind === 'customer' ? 'shop_sessions' : 'shop_admin_sessions').where({ token_hash: hashToken(token) }).update({ revoked_at: new Date() });
  res.clearCookie(name, { path: '/' });
}

async function touch(table: string, id: number, lastSeen: Date, ttlHours: number, res: Response, cookie: string, token: string) {
  if (Date.now() - new Date(lastSeen).getTime() < 10 * 60_000) return;
  const expires = new Date(Date.now() + ttlHours * 3600_000);
  await db(table).where({ id }).update({ last_seen_at: new Date(), expires_at: expires });
  setCookie(res, cookie, token, expires);
}

/** Loads the signed-in customer and/or store admin from their cookies (never rejects). */
export async function loadSessions(req: Request, res: Response, next: NextFunction) {
  const ct = req.cookies?.[CUSTOMER_COOKIE];
  if (ct) {
    const row = await db('shop_sessions as s').join('shop_customers as c', 'c.id', 's.shop_customer_id')
      .where('s.token_hash', hashToken(ct)).whereNull('s.revoked_at').where('s.expires_at', '>', new Date()).where('c.is_active', true)
      .first('s.id as session_id', 's.last_seen_at', 'c.id', 'c.email', 'c.name', 'c.phone', 'c.customer_id');
    if (row) {
      req.customer = { id: row.id, email: row.email, name: row.name, phone: row.phone, customer_id: row.customer_id, session_id: row.session_id };
      await touch('shop_sessions', row.session_id, row.last_seen_at, config.SESSION_TTL_HOURS, res, CUSTOMER_COOKIE, ct);
    }
  }
  const at = req.cookies?.[ADMIN_COOKIE];
  if (at) {
    const row = await db('shop_admin_sessions as s').join('users as u', 'u.id', 's.user_id').join('roles as r', 'r.id', 'u.role_id')
      .where('s.token_hash', hashToken(at)).whereNull('s.revoked_at').where('s.expires_at', '>', new Date()).where('u.is_active', true)
      .first('s.id as session_id', 's.last_seen_at', 'u.id', 'u.email', 'u.name', 'r.name as role', 'r.permissions');
    if (row) {
      const perms = typeof row.permissions === 'string' ? JSON.parse(row.permissions) : row.permissions ?? [];
      req.admin = { id: row.id, email: row.email, name: row.name, role: row.role, permissions: perms, session_id: row.session_id };
      await touch('shop_admin_sessions', row.session_id, row.last_seen_at, config.ADMIN_SESSION_TTL_HOURS, res, ADMIN_COOKIE, at);
    }
  }
  next();
}

export function requireCustomer(req: Request, _res: Response, next: NextFunction) {
  if (!req.customer) throw unauthorized('Please sign in');
  next();
}

/** Farm-app permissions that open the store admin. Admins ('*') and managers have orders.manage. */
export const STORE_ADMIN_PERMISSION = 'orders.manage';
export const hasPerm = (perms: string[], p: string) => perms.includes('*') || perms.includes(p);

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.admin) throw unauthorized('Store admin sign-in required');
  if (!hasPerm(req.admin.permissions, STORE_ADMIN_PERMISSION)) throw forbidden('Your farm account does not have store access (orders.manage)');
  next();
}

export const requireAdminPerm = (p: string) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.admin || !hasPerm(req.admin.permissions, p)) throw forbidden(`This needs the "${p}" permission`);
  next();
};

/** CSRF defence for cookie auth: state-changing requests must come from our own origin. */
export function sameOrigin(req: Request, _res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin') ?? req.get('referer');
  if (!origin) return next(); // non-browser clients; browsers always send Origin on cross-site POSTs
  const allowed = new Set([new URL(config.APP_URL).origin, `${req.protocol}://${req.get('host')}`]);
  try {
    if (allowed.has(new URL(origin).origin)) return next();
  } catch { /* fallthrough */ }
  throw forbidden('Cross-origin request blocked');
}
