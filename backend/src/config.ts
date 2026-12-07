import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'boolean' ? v : ['1', 'true', 'yes'].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4100),
  /** Public URL of the storefront, e.g. https://mightybits.in (CSRF origin check, links in emails). */
  APP_URL: z.string().default('http://localhost:5174'),
  /** Optional link to the farm admin app, shown in the store admin ("open in Farm OS"). */
  FARM_APP_URL: z.string().optional().default(''),

  // Same database as the farm administration app.
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().default(3306),
  DB_USER: z.string().default('farmos'),
  DB_PASSWORD: z.string().default('farmos'),
  DB_NAME: z.string().default('farmos'),
  DB_SSL: z.enum(['off', 'on', 'skip-verify']).default('off'),
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: bool.default(false),

  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  /** Customer sessions (sliding). */
  SESSION_TTL_HOURS: z.coerce.number().default(720),
  /** Store-admin sessions (sliding). */
  ADMIN_SESSION_TTL_HOURS: z.coerce.number().default(24),
  /** Secret mixed into OTP hashes. Set a long random value in production. */
  OTP_SECRET: z.string().default('dev-only-otp-secret-change-me'),
  /** Require an emailed one-time code after the password when staff sign in to the store admin. */
  ADMIN_OTP_REQUIRED: bool.default(true),

  // Resend (https://resend.com) — transactional email: OTP codes, order confirmations.
  RESEND_API_KEY: z.string().optional().default(''),
  MAIL_FROM: z.string().default('MightyBits <no-reply@mightybits.in>'),
  /** Where new-order alerts for the team go (comma separated). Empty = none. */
  ORDER_ALERT_EMAILS: z.string().optional().default(''),

  // Cloudflare R2 — product images and site banners.
  STORAGE_DRIVER: z.enum(['local', 'r2']).optional(),
  UPLOAD_DIR: z.string().default('./uploads'),
  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_BUCKET: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_JURISDICTION: z.enum(['', 'eu', 'fedramp']).optional().default(''),
  /** Optional public URL of the bucket (r2.dev or custom domain). Empty = images are streamed through the API. */
  R2_PUBLIC_URL: z.string().optional().default(''),
  MAX_UPLOAD_MB: z.coerce.number().default(8),

  /** Background jobs (applying prepaid subscription credit to generated weekly orders). */
  JOBS_ENABLED: bool.default(true),
  JOBS_INTERVAL_MS: z.coerce.number().default(60_000),
  TRUST_PROXY: bool.default(false),
});

const parsed = schema.parse(process.env);
export const config = { ...parsed, STORAGE_DRIVER: parsed.STORAGE_DRIVER ?? (parsed.R2_BUCKET ? 'r2' : 'local') } as const;
export const isProd = config.NODE_ENV === 'production';

if (isProd && config.OTP_SECRET === 'dev-only-otp-secret-change-me') {
  throw new Error('Set OTP_SECRET to a long random value in production');
}
