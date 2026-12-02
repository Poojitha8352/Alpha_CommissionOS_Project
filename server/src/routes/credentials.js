// Admin: e-mail login details (e-mail + strong password + owner / partner links) to a demo user or a new subscriber.
// Called by the Request Demo page: POST /api/admin/send-credentials
const express = require('express');
const { z } = require('zod');
const wrap = require('../middleware/wrap');
const { sendMail, mailError } = require('../lib/mailer');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const bodySchema = z.object({
  to: z.string().trim().toLowerCase().email(),
  name: z.string().trim().max(100).optional().default(''),
  password: z.string().min(6).max(200),
  kind: z.enum(['demo', 'subscription']).default('demo'),
  till: z.string().trim().max(20).optional().default(''),
  ownerLink: z.string().trim().max(300),
  partnerLink: z.string().trim().max(300),
});

const esc = (v) =>
  String(v || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

router.post('/admin/send-credentials', requireAuth, requireAdmin, wrap(async (req, res) => {
  const b = bodySchema.parse(req.body);
  const isDemo = b.kind === 'demo';
  const who = b.name || b.to.split('@')[0];
  // demo users sign in at the owner / demo address, subscribers sign in at their partner login
  const mainLink = isDemo ? b.ownerLink : b.partnerLink;

  const subject = isDemo
    ? 'Your Auron CommissionOS demo login'
    : 'Welcome to Auron CommissionOS - your login details';
  const intro = isDemo
    ? 'Your free demo request has been accepted. Your demo workspace is ready. It is view-only and contains no company data, so you can explore every module and screen without any real information being shown.'
    : 'Thank you for subscribing to Auron CommissionOS. Your account is ready.';
  const noteText = isDemo
    ? `This demo login works${b.till ? ` until ${b.till}` : ' for a limited time'}. After that you will not be able to sign in.`
    : 'For your security, please change your password after your first sign-in.';

  const html = `
<div style="background:#f4f4f5;padding:24px;font-family:Segoe UI,Arial,sans-serif;color:#18181b">
  <table role="presentation" width="100%" style="max-width:560px;margin:auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e4e4e7">
    <tr><td style="background:#b91c1c;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:800">Auron CommissionOS</td></tr>
    <tr><td style="padding:28px">
      <p style="margin:0 0 12px;font-size:15px">Hi ${esc(who)},</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6">${esc(intro)}</p>
      <table role="presentation" width="100%" style="background:#fafafa;border:1px solid #e4e4e7;border-radius:10px;padding:14px;font-size:14px">
        <tr><td style="padding:6px 10px;color:#71717a;width:130px">Login e-mail</td><td style="padding:6px 10px;font-weight:700">${esc(b.to)}</td></tr>
        <tr><td style="padding:6px 10px;color:#71717a">Password</td><td style="padding:6px 10px;font-weight:700;font-family:Consolas,monospace;letter-spacing:.5px">${esc(b.password)}</td></tr>
        ${isDemo && b.till ? `<tr><td style="padding:6px 10px;color:#71717a">Valid until</td><td style="padding:6px 10px;font-weight:700">${esc(b.till)}</td></tr>` : ''}
      </table>
      <p style="margin:22px 0 14px;text-align:center">
        <a href="${esc(mainLink)}" style="background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:700;font-size:14px;display:inline-block">Sign in to your workspace</a>
      </p>
      <p style="margin:0 0 16px;font-size:13px;line-height:1.6">${isDemo ? 'Demo login' : 'Partner login'}: <a href="${esc(mainLink)}">${esc(mainLink)}</a></p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#52525b">${esc(noteText)}</p>
    </td></tr>
    <tr><td style="padding:16px 28px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a">Alpha Auron Pvt Ltd &middot; Auron CommissionOS &middot; Sales incentive operations platform</td></tr>
  </table>
</div>`;

  const text =
    `Hi ${who},\n\n${intro}\n\nLogin e-mail: ${b.to}\nPassword: ${b.password}\n` +
    `${isDemo && b.till ? `Valid until: ${b.till}\n` : ''}\n` +
    `${isDemo ? 'Demo login' : 'Partner login'}: ${mainLink}\n\n${noteText}\n\nRegards,\nAuron CommissionOS team`;

  const ok = await sendMail({ to: b.to, subject, text, html });
  if (!ok) return res.status(502).json({ error: mailError() || 'Could not send the e-mail.' });
  return res.json({ ok: true });
}));

module.exports = router;