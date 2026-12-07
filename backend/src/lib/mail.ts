import { config, isProd } from '../config.js';
import { escapeHtml } from './util.js';

/**
 * Sends email through Resend's HTTP API. Without RESEND_API_KEY (development) the message is printed to the
 * console instead, so OTP codes can still be read locally.
 */
export async function sendMail(to: string | string[], subject: string, html: string, text?: string) {
  const recipients = Array.isArray(to) ? to : [to];
  if (!config.RESEND_API_KEY) {
    if (isProd) throw new Error('RESEND_API_KEY is not set: cannot send email');
    console.log(`\n[mail:dev] to=${recipients.join(', ')} subject="${subject}"\n${text ?? html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')}\n`);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: config.MAIL_FROM, to: recipients, subject, html, text }),
  });
  if (!res.ok) throw new Error(`Resend error ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

/** Fire-and-forget for non-critical mail (order confirmations): never fails the request. */
export function sendMailQuietly(to: string | string[], subject: string, html: string, text?: string) {
  sendMail(to, subject, html, text).catch((e) => console.error('[mail] failed:', e?.message));
}

export function layout(title: string, body: string) {
  return `<!doctype html><html><body style="margin:0;background:#f3f6ef;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#17261b">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table width="100%" style="max-width:520px;background:#fff;border-radius:14px;overflow:hidden" cellpadding="0" cellspacing="0">
<tr><td style="background:#ffffff;padding:20px 24px;border-bottom:4px solid #03591C"><img src="${escapeHtml(config.APP_URL)}/brand/logo-email.png" alt="MightyBits" height="44" style="display:block;height:44px;width:auto;border:0;color:#03591C;font-size:20px;font-weight:700"></td></tr>
<tr><td style="padding:24px"><h2 style="margin:0 0 12px;font-size:18px">${escapeHtml(title)}</h2>${body}</td></tr>
<tr><td style="padding:14px 24px;background:#f7f9f4;color:#6b7a6e;font-size:12px">MightyBits · 16-2-67/16, CBCID Colony, Kukatpally, Hyderabad 500085 · +91 82476 20741<br>${escapeHtml(config.APP_URL)}</td></tr>
</table></td></tr></table></body></html>`;
}

export function otpEmail(code: string, purpose: string) {
  const what = { signup: 'verify your email', login: 'sign in', reset: 'reset your password', admin_login: 'sign in to the store admin' }[purpose] ?? 'continue';
  const html = layout('Your verification code', `<p style="margin:0 0 16px">Use this code to ${what}. It expires in 10 minutes.</p>
<div style="font-size:32px;letter-spacing:8px;font-weight:700;background:#eef5ea;border-radius:10px;padding:14px 0;text-align:center">${code}</div>
<p style="margin:16px 0 0;color:#6b7a6e;font-size:13px">If you didn't ask for this, you can ignore this email.</p>`);
  return { subject: `${code} is your MightyBits code`, html, text: `Your MightyBits code is ${code}. Use it to ${what}. It expires in 10 minutes.` };
}
