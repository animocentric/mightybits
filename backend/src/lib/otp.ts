import crypto from 'node:crypto';
import { db } from '../db/knex.js';
import { config } from '../config.js';
import { AppError, badRequest } from './errors.js';
import { sendMail, otpEmail } from './mail.js';
import { randomToken } from './util.js';

export type OtpPurpose = 'signup' | 'login' | 'reset' | 'admin_login';
const TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const COOLDOWN_MS = 45_000;
const DAILY_CAP = 12;

const hashCode = (challenge: string, code: string) => crypto.createHmac('sha256', config.OTP_SECRET).update(`${challenge}:${code}`).digest('hex');

/**
 * Creates a 6-digit code for (email, purpose) and emails it via Resend. Returns an opaque challenge id that the
 * client sends back with the code. `send=false` creates a decoy challenge (used so responses don't reveal whether
 * an account exists).
 */
export async function issueOtp(email: string, purpose: OtpPurpose, ip: string | undefined, send = true) {
  const last = await db('shop_otps').where({ email, purpose }).orderBy('id', 'desc').first();
  if (last && Date.now() - new Date(last.created_at).getTime() < COOLDOWN_MS) {
    throw new AppError(429, 'Please wait a few seconds before asking for another code', 'too_many_requests');
  }
  const today = await db('shop_otps').where({ email }).where('created_at', '>', new Date(Date.now() - 24 * 3600_000)).count({ n: '*' }).first();
  if (Number(today?.n ?? 0) >= DAILY_CAP) throw new AppError(429, 'Too many codes requested today. Try again tomorrow or contact us on WhatsApp.', 'too_many_requests');

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const challenge = randomToken().slice(0, 43);
  // Invalidate earlier unused codes for the same purpose.
  await db('shop_otps').where({ email, purpose }).whereNull('consumed_at').update({ consumed_at: new Date() });
  await db('shop_otps').insert({ email, purpose, challenge, code_hash: hashCode(challenge, code), expires_at: new Date(Date.now() + TTL_MS), ip: ip ?? null });
  if (send) {
    const m = otpEmail(code, purpose);
    await sendMail(email, m.subject, m.html, m.text);
  }
  return challenge;
}

/** Checks a code; consumes it on success. Returns the email it was issued to. */
export async function verifyOtp(challenge: string, code: string, purposes: OtpPurpose[]) {
  return db.transaction(async (trx) => {
    const row = await trx('shop_otps').where({ challenge }).forUpdate().first();
    if (!row || !purposes.includes(row.purpose) || row.consumed_at) throw badRequest('This code has expired. Request a new one.');
    if (new Date(row.expires_at).getTime() < Date.now()) throw badRequest('This code has expired. Request a new one.');
    if (row.attempts >= MAX_ATTEMPTS) throw badRequest('Too many wrong attempts. Request a new code.');
    const ok = crypto.timingSafeEqual(Buffer.from(hashCode(challenge, String(code).trim())), Buffer.from(row.code_hash));
    if (!ok) {
      await trx('shop_otps').where({ id: row.id }).update({ attempts: row.attempts + 1 });
      throw badRequest(`Incorrect code. ${MAX_ATTEMPTS - row.attempts - 1} attempt(s) left.`);
    }
    await trx('shop_otps').where({ id: row.id }).update({ consumed_at: new Date() });
    return { email: row.email as string, purpose: row.purpose as OtpPurpose };
  });
}
