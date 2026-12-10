// routes/publicSite.js — public (no login) endpoints used by the home page.
//   GET  /api/public/site             company name, logo, product name and plan prices the admin / manager saved
//   POST /api/public/demo-request     "Request a free demo" / plan sign-up -> e-mailed straight to the support inbox
//   POST /api/public/free-signup     Free plan -> partner login + certificate + access link e-mailed automatically
//   POST /api/public/payment-receipt  after a Razorpay payment -> tax invoice + payment receipt + subscription certificate + login + access link e-mailed to the payer
//
// Mount it BEFORE any middleware that demands a login, next to your existing public router:
//   app.use('/api/public', require('./routes/publicSite'));
const fs = require('fs');
const path = require('path');
const express = require('express');
const { z } = require('zod');
const prisma = require('../db');
const wrap = require('../middleware/wrap');
const { httpError } = require('../lib/errors');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { sendMail, mailError } = require('../lib/mailer');   // your existing mailer (Brevo API or SMTP)
const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const { hashPassword } = require('../lib/accounts');
const { PLANS } = require('../lib/plans');
const { createTenant, applyPlan, isDemoAccount } = require('../lib/tenants');
const { subscriptionInvoicePdf, subscriptionReceiptPdf, subscriptionCertificatePdf } = require('../lib/invoicePdf');

// where demo requests and invoice copies arrive (set SUPPORT_INBOX in server/.env to change)
const supportInbox = () => process.env.SUPPORT_INBOX || 'poojitha@alphaauron.com';
const escapeHtml = (v) =>
  String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// your sendMail() returns true / false instead of throwing, so turn a failure into a clean API error
async function mail(opts) {
  const ok = await sendMail(opts);
  if (!ok) throw httpError(502, mailError() || 'We could not send the e-mail just now. Please try again in a moment.');
}

const router = express.Router();

// ---------- tiny in-memory rate limit (per IP) so the public forms cannot be used to spam ----------
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return next(httpError(429, 'Too many requests. Please try again in a few minutes.'));
    arr.push(now);
    hits.set(key, arr);
    return next();
  };
}

// ---------- reads the saved settings (the same store as PUT /api/settings/:name) ----------
// ADJUST THIS ONE FUNCTION if your settings table / columns have other names.
async function readSetting(name) {
  const model = prisma.setting || prisma.settings || prisma.appSetting || prisma.orgSetting;
  if (!model) return null;
  let row = null;
  for (const where of [{ name }, { key: name }, { id: name }]) {
    try {
      row = await model.findUnique({ where });
      if (row) break;
    } catch (err) {
      /* wrong column name: try the next one */
    }
  }
  if (!row) return null;
  let v = row.value !== undefined ? row.value : row.data !== undefined ? row.data : row.json;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch (err) { v = null; }
  }
  return v && typeof v === 'object' ? v : null;
}

// ---------- home-page copy of the branding + plan prices ----------
// The admin / manager app publishes it with PUT /site every time they save (company name, logo, product name, tagline, plan prices).
// It is a small JSON file, so it works whatever the settings table looks like.
// Hosting with a temporary disk (Render free ...): set PUBLIC_SITE_FILE to a persistent path; the app also re-publishes it on every admin sign-in.
const SNAP_FILE = process.env.PUBLIC_SITE_FILE || path.join(__dirname, '..', 'data', 'public-site.json');
function readSnap() {
  try { return JSON.parse(fs.readFileSync(SNAP_FILE, 'utf8')); } catch (err) { return null; }
}
function writeSnap(obj) {
  fs.mkdirSync(path.dirname(SNAP_FILE), { recursive: true });
  fs.writeFileSync(SNAP_FILE, JSON.stringify(obj));
}
const emptySite = { org: { name: '', productName: '', tagline: '', logoDataUrl: '', accentColor: '' }, planOverrides: {} };

// the home page must never fail: on any problem it simply gets the defaults
router.get('/site', async (req, res) => {
  try {
    let out = readSnap();
    if (!out) {
      const org = (await readSetting('org')) || {};
      out = {
        org: { name: org.name || '', productName: org.productName || '', tagline: org.tagline || '', logoDataUrl: org.logoDataUrl || '', accentColor: org.accentColor || '' },
        planOverrides: org.planOverrides || {},
      };
    }
    res.set('Cache-Control', 'no-store');
    res.json(out);
  } catch (err) {
    console.error('[public/site]', err.message);
    res.json(emptySite);
  }
});

const siteSchema = z.object({
  org: z.object({
    name: z.string().trim().max(160).optional().default(''),
    productName: z.string().trim().max(120).optional().default(''),
    tagline: z.string().trim().max(200).optional().default(''),
    logoDataUrl: z.string().max(4_500_000).optional().default('').refine((v) => !v || /^data:image\//.test(v), 'The logo must be an image.'),
    accentColor: z.string().trim().max(20).optional().default(''),
  }),
  planOverrides: z.record(z.any()).optional().default({}),
});

// admin / manager only
router.put('/site', requireAuth, requireAdmin, wrap(async (req, res) => {
  if (req.tenantId) throw httpError(403, 'Only the platform admin can change the public home page.');
  const b = siteSchema.parse(req.body);
  writeSnap(b);
  res.json({ ok: true });
}));

// ---------- demo request -> support inbox (+ a confirmation to the visitor) ----------
const demoSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(30).optional().default(''),
  topic: z.string().trim().max(80).optional().default('Free demo request'),
  message: z.string().trim().min(1).max(5000),
  requireApproval: z.boolean().optional().default(true),
  autoAccept: z.boolean().optional().default(false),
});

router.post('/demo-request', limit(5, 10 * 60 * 1000), wrap(async (req, res) => {
  const b = demoSchema.parse(req.body);
  const org = (await readSetting('org')) || {};
  const product = org.productName || 'CommissionOS';
  const isFreeDemo = /^\s*free demo request\s*$/i.test(b.topic);
  const baseUrl = String(process.env.APP_URL || req.headers.origin || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

  // free demo: create the view-only demo login now and e-mail it right away (no waiting for the admin)
  let demo = null;
  let demoError = '';
  let till = '';
  // credentials are created and e-mailed only AFTER the admin accepts the request (Request Demo page > Send credentials);
  // the demo login is created here only if the caller explicitly asks for autoAccept
  if (isFreeDemo && b.autoAccept === true && b.requireApproval === false) {
    till = ymd(addDays(new Date(), DEMO_DAYS()));
    try {
      demo = await ensureDemoAccount(b.email, b.name, till);
    } catch (err) {
      demoError = err.message;
      console.error('[demo-request] could not create the demo login:', err.message);
    }
  }
  let demoMailed = false;
  if (demo && demo.password) {
    const ownerLink = `${baseUrl}/#owner`;
    const partnerLink = `${baseUrl}/#partner`;
    const html = credentialsMailHtml({
      who: b.name,
      intro: 'Your free demo request has been accepted. Your demo workspace is ready. It is empty and view-only, so you can explore every module and screen without any company data being shown.',
      email: b.email, password: demo.password, validUntil: till, link: ownerLink,
      links: [['Business owner login', ownerLink], ['Partner login (share with your channel partners)', partnerLink]],
      note: `This demo login works until ${till}. After that you will not be able to sign in.`,
    });
    demoMailed = await sendMail({ to: b.email, subject: 'Your Auron CommissionOS demo login', html });
    if (!demoMailed) console.error('[demo-request] demo e-mail failed:', mailError());
  }
  const autoNote = !isFreeDemo ? '' : !demo && !demoError ? '\n\nStatus: Waiting for admin approval (Request Demo page > Send credentials)' : demo && demo.password
    ? `\n\nStatus: Accepted automatically\nValid until: ${till}\nCredentials e-mailed: ${demoMailed ? 'yes' : 'NO - please resend'}`
    : demo && demo.skipped
      ? '\n\nStatus: Not created automatically - this e-mail already has a normal login (owner / manager / partner).'
      : `\n\nStatus: Not created automatically - ${demoError || 'please create the login'}`;

  // keep a copy in the admin inbox (Request Demo page); a failure here must not fail the request
  try {
    await prisma.contactMessage.create({ data: { name: b.name, email: b.email, phone: b.phone || '', topic: b.topic, message: b.message + autoNote } });
  } catch (err) {
    console.error('[demo-request] could not store the request:', err.message);
  }
  await mail({
    to: supportInbox(),
    replyTo: `${b.name.replace(/[<>"]/g, '')} <${b.email}>`,
    subject: `${b.topic} — ${b.name}`,
    text: `${b.topic}\n\nName: ${b.name}\nEmail: ${b.email}\nPhone: ${b.phone || '-'}\n\n${b.message}${autoNote}`,
    html: `<h2 style="font-family:Arial">${escapeHtml(b.topic)}</h2>
<p style="font-family:Arial"><b>Name:</b> ${escapeHtml(b.name)}<br><b>Email:</b> ${escapeHtml(b.email)}<br><b>Phone:</b> ${escapeHtml(b.phone || '-')}</p>
<pre style="font-family:Arial;white-space:pre-wrap">${escapeHtml(b.message + autoNote)}</pre>`,
  });
  // normal confirmation for every other request (a free demo already got its login e-mail)
  if (!(demo && demo.password && demoMailed)) {
    const videoUrl = /demo/i.test(b.topic) ? process.env.DEMO_VIDEO_URL || '' : '';
    const videoBlock = videoUrl
      ? `<p style="margin:18px 0"><a href="${escapeHtml(videoUrl)}" style="background:#dc2626;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:700;display:inline-block">▶ Watch the ${escapeHtml(product)} demo video</a></p>
<p style="color:#64748b;font-size:12px">Button not working? Copy this link: ${escapeHtml(videoUrl)}</p>`
      : '';
    sendMail({
      to: b.email,
      subject: videoUrl ? `Your ${product} demo video and request confirmation` : `We received your request — ${product}`,
      html: `<div style="font-family:Arial;max-width:560px"><h2>Thank you, ${escapeHtml(b.name)}.</h2>
<p>We have received your <b>${escapeHtml(b.topic.toLowerCase())}</b> for ${escapeHtml(product)}. Our team will review it and contact you soon.</p>
${demo && demo.skipped ? '<p>This e-mail address already has a login, so a separate demo login could not be created. Please sign in with your existing password, or request the demo again with a different e-mail address.</p>' : ''}
${videoBlock}
<p style="color:#64748b;font-size:13px">Office hours: 9:30 AM – 6:30 PM, Monday to Friday.</p></div>`,
    }).catch(() => {});
  }
  res.status(201).json({ ok: true, demoMailed: !!(demo && demo.password && demoMailed), validUntil: demo && demo.password ? till : undefined });
}));

// ---------- payment receipt: verify with Razorpay, then e-mail invoice + receipt ----------
const paidAlready = new Set(); // do not send twice for the same payment
const receiptSchema = z.object({
  paymentId: z.string().trim().min(5).max(60),
  orderId: z.string().trim().max(60).optional().default(''),
  planId: z.string().trim().max(60).optional().default(''),
  cycle: z.enum(['monthly', 'yearly']).default('monthly'),
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().max(120).optional().default(''),
});

async function fetchRazorpayPayment(paymentId) {
  const id = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!id || !secret) throw httpError(503, 'Payments are not configured on the server.');
  const r = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}` },
  });
  if (!r.ok) throw httpError(404, 'Payment not found.');
  return r.json();
}

const inr = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const COMPANY = () => ({
  name: process.env.COMPANY_NAME || 'Alpha Auron Private Limited',
  address: process.env.COMPANY_ADDRESS || '28-39/6, First Floor, Punganur, 28th Block, Kothaindlu, Madanapalli Road, Chittoor District, Andhra Pradesh – 517247, India',
  gstin: process.env.COMPANY_GSTIN || '37ABFCA2197M1Z7',
  cin: process.env.COMPANY_CIN || 'U62099AP2026PTC124821',
  email: supportInbox(),
});

function docHtml({ title, number, date, payer, desc, base, gst, total, paymentId, orderId, isReceipt, product }) {
  const c = COMPANY();
  return `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden">
<div style="background:#0f0f13;color:#fff;padding:22px 26px"><div style="font-size:12px;letter-spacing:2px;color:#f87171;font-weight:700">${escapeHtml(product.toUpperCase())}</div>
<div style="font-size:24px;font-weight:800;margin-top:4px">${escapeHtml(title)}</div></div>
<div style="padding:24px 26px;color:#0f172a;font-size:14px">
<table style="width:100%;font-size:13px;color:#475569"><tr><td><b>${isReceipt ? 'Receipt' : 'Invoice'} no.</b><br>${escapeHtml(number)}</td><td style="text-align:right"><b>Date</b><br>${escapeHtml(date)}</td></tr></table>
<p style="margin:18px 0 4px;font-size:12px;color:#64748b">${isReceipt ? 'RECEIVED FROM' : 'BILLED TO'}</p><p style="margin:0"><b>${escapeHtml(payer)}</b></p>
<p style="margin:14px 0 4px;font-size:12px;color:#64748b">FROM</p><p style="margin:0"><b>${escapeHtml(c.name)}</b><br>${escapeHtml(c.address)}<br>GSTIN: ${escapeHtml(c.gstin)} · CIN: ${escapeHtml(c.cin)}</p>
<table style="width:100%;border-collapse:collapse;margin-top:20px;font-size:14px">
<tr style="background:#f1f5f9"><td style="padding:10px">Description</td><td style="padding:10px;text-align:right">Amount</td></tr>
<tr><td style="padding:10px;border-bottom:1px solid #e2e8f0">${escapeHtml(desc)}</td><td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right">${inr(base)}</td></tr>
<tr><td style="padding:10px;border-bottom:1px solid #e2e8f0">GST (18%)</td><td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right">${inr(gst)}</td></tr>
<tr><td style="padding:12px 10px;font-weight:800">${isReceipt ? 'Amount paid' : 'Total'}</td><td style="padding:12px 10px;text-align:right;font-weight:800;font-size:18px">${inr(total)}</td></tr></table>
<p style="font-size:12px;color:#64748b;margin-top:16px">Payment ID: ${escapeHtml(paymentId)}${orderId ? ` · Order ID: ${escapeHtml(orderId)}` : ''}<br>Payment method: Razorpay · Status: Paid</p>
<p style="font-size:12px;color:#64748b">Questions? Write to ${escapeHtml(c.email)}.</p></div></div>`;
}

// ---------- automatic onboarding after a paid home-page subscription ----------
function strongPassword() {
  const U = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const Lw = 'abcdefghijkmnpqrstuvwxyz';
  const D = '23456789';
  const S = '@#$%&*!?';
  const pick = (set) => set[crypto.randomInt(set.length)];
  const all = U + Lw + D + S;
  const chars = [pick(U), pick(U), pick(Lw), pick(Lw), pick(D), pick(D), pick(S)];
  while (chars.length < 14) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

// the name of the password column in your Account model (read from Prisma, so it works whatever it is called)
function accountPasswordField() {
  try {
    const m = Prisma.dmmf.datamodel.models.find((x) => x.name.toLowerCase() === 'account');
    const f = m.fields.find((x) => x.kind === 'scalar' && /pass/i.test(x.name));
    return f ? f.name : 'passwordHash';
  } catch (err) {
    return 'passwordHash';
  }
}

// ---------- registration link (replaces auto-generated passwords): the customer creates their own owner account ----------
const platformDb = prisma.platform;
const REG_DAYS = 7;
// a demo login (name ends with "(Demo ...)") does not count: a demo user who subscribes gets a real workspace with the same e-mail
const emailTaken = async (email) => {
  if (await platformDb.tenantUser.findUnique({ where: { email } })) return true;
  const acc = await platformDb.account.findFirst({ where: { email } });
  return !!acc && !isDemoAccount(acc);
};
function resolvePlanId(...ids) {
  for (const id of ids) {
    const k = String(id || '').trim().toLowerCase();
    if (PLANS[k]) return k;
  }
  return null;
}
const planIdFromName = (n) => {
  const t = String(n || '').toLowerCase();
  if (/starter|free/.test(t)) return 'starter';
  return Object.keys(PLANS).find((k) => t.includes(k)) || 'starter';
};
async function createRegistration({ email, name, planId, cycle, paymentId }) {
  return platformDb.registration.create({
    data: {
      token: crypto.randomBytes(24).toString('hex'), email, name, planId, cycle, paymentId: paymentId || null,
      expiresAt: addDays(new Date(), REG_DAYS),
    },
  });
}
function registrationMailHtml({ who, intro, link, extra }) {
  return `
<div style="background:#f4f4f5;padding:24px;font-family:Segoe UI,Arial,sans-serif;color:#18181b">
  <table role="presentation" width="100%" style="max-width:560px;margin:auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e4e4e7">
    <tr><td style="background:#b91c1c;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:800">Auron CommissionOS</td></tr>
    <tr><td style="padding:28px">
      <p style="margin:0 0 12px;font-size:15px">Hi ${escapeHtml(who)},</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6">${intro}</p>
      <p style="margin:22px 0 14px;text-align:center">
        <a href="${escapeHtml(link)}" style="background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:700;font-size:14px;display:inline-block">Create my account</a>
      </p>
      <p style="margin:0 0 12px;font-size:12px;color:#64748b">Button not working? Copy this link: ${escapeHtml(link)}<br>The link is valid for ${REG_DAYS} days and can be used once.</p>
      ${extra || ''}
    </td></tr>
    <tr><td style="padding:16px 28px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a">Alpha Auron Pvt Ltd &middot; Auron CommissionOS &middot; Sales incentive operations platform</td></tr>
  </table>
</div>`;
}

// the same look as the admin's "demo login" e-mail: header, login box (e-mail, password, valid until), sign-in button, partner link
function credentialsMailHtml({ who, intro, email, password, reset, plan, validUntil, link, links, note: noteIn, fallback, extra }) {
  const row = (k, v, mono) => `<tr><td style="padding:6px 10px;color:#71717a;width:130px">${k}</td><td style="padding:6px 10px;font-weight:700${mono ? ';font-family:Consolas,monospace;letter-spacing:.5px' : ''}">${v}</td></tr>`;
  const box = password
    ? `<table role="presentation" width="100%" style="background:#fafafa;border:1px solid #e4e4e7;border-radius:10px;padding:14px;font-size:14px">
        ${row('Login e-mail', escapeHtml(email))}
        ${row('Password', escapeHtml(password), true)}
        ${plan ? row('Plan', escapeHtml(plan)) : ''}
        ${validUntil ? row('Valid until', escapeHtml(validUntil)) : ''}
      </table>`
    : `<p style="margin:0;font-size:14px;line-height:1.6">${fallback}</p>`;
  const note = noteIn || (password
    ? `${reset ? 'This is your new password - any older password no longer works. ' : ''}For your security, please change your password after your first sign-in.`
    : '');
  const linkRows = (links || [['Partner login', link]]).map(([k, u]) => `<p style="margin:0 0 8px;font-size:13px;line-height:1.6">${escapeHtml(k)}: <a href="${escapeHtml(u)}">${escapeHtml(u)}</a></p>`).join('');
  return `
<div style="background:#f4f4f5;padding:24px;font-family:Segoe UI,Arial,sans-serif;color:#18181b">
  <table role="presentation" width="100%" style="max-width:560px;margin:auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e4e4e7">
    <tr><td style="background:#b91c1c;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:800">Auron CommissionOS</td></tr>
    <tr><td style="padding:28px">
      <p style="margin:0 0 12px;font-size:15px">Hi ${escapeHtml(who)},</p>
      <p style="margin:0 0 18px;font-size:14px;line-height:1.6">${intro}</p>
      ${box}
      <p style="margin:22px 0 14px;text-align:center">
        <a href="${escapeHtml(link)}" style="background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 26px;border-radius:10px;font-weight:700;font-size:14px;display:inline-block">Sign in to your workspace</a>
      </p>
      <div style="margin:0 0 8px">${linkRows}</div>
      ${note ? `<p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#52525b">${note}</p>` : ''}
      ${extra || ''}
    </td></tr>
    <tr><td style="padding:16px 28px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:12px;color:#71717a">Alpha Auron Pvt Ltd &middot; Auron CommissionOS &middot; Sales incentive operations platform</td></tr>
  </table>
</div>`;
}

// ---------- "Request a free demo": the demo login is created and e-mailed straight away ----------
const DEMO_DAYS = () => Math.min(15, Math.max(1, Number(process.env.DEMO_DAYS) || 7));
const protectedEmails = () =>
  [process.env.OWNER_EMAIL || 'poojitha@alphaauron.com', process.env.MANAGER_EMAIL || 'krish@alphaauron.com'].map((x) => x.toLowerCase());
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// creates (or renews) the view-only demo login. Real logins (owner, manager, partners, subscribers) are never touched.
async function ensureDemoAccount(email, fullName, till) {
  if (protectedEmails().includes(email)) return { skipped: true };
  const name = `${String(fullName || email.split('@')[0]).trim()} (Demo till ${till})`;
  const existing = await prisma.account.findFirst({ where: { email } });
  const password = strongPassword();
  if (existing) {
    if (!/\(demo(\s+till\s+\d{4}-\d{2}-\d{2})?\)\s*$/i.test(String(existing.name || ''))) return { skipped: true };
    await prisma.account.update({ where: { id: existing.id }, data: { name, status: 'Active', [accountPasswordField()]: await hashPassword(password) } });
    return { renewed: true, password };
  }
  await prisma.account.create({
    data: { name, email, role: 'admin', status: 'Active', provider: 'password', [accountPasswordField()]: await hashPassword(password) },
  });
  return { created: true, password };
}

const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

async function onboardSubscriber({ b, p, org, product, invoiceNo, receiptNo, base, gst, total, d, date, baseUrl, planId }) {
  const yearly = b.cycle === 'yearly';
  const cycleLabel = yearly ? 'Yearly' : 'Monthly';
  const validTill = addDays(d, yearly ? 365 : 30).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const plan = p.description || `${product} subscription`;
  const payerName = b.name || b.email.split('@')[0];
  const support = { email: supportInbox(), phone: process.env.SUPPORT_PHONE || '', hours: '9:30 AM - 6:30 PM, Monday to Friday' };

  // an existing customer (owner of a workspace) who pays again: the plan is applied to THEIR workspace straight away
  const owned = await platformDb.tenant.findUnique({ where: { ownerEmail: b.email } });
  let upgraded = false;
  if (owned) {
    try {
      await applyPlan(owned.id, {
        planId, cycle: yearly ? 'yearly' : 'monthly', paymentEmail: b.email,
        invoice: { id: invoiceNo, date, plan: PLANS[planId] ? PLANS[planId].name : planId, subtotal: base, gst, total, status: 'Paid', method: 'Razorpay', source: 'razorpay', razorpayPaymentId: b.paymentId, payerName, payerEmail: b.email },
      });
      upgraded = true;
    } catch (err) {
      console.error('[subscription] could not apply the plan to the workspace:', err.message);
    }
  }

  // registration link (the customer sets their own password; their workspace is created from the plan they paid for)
  const already = owned ? true : await emailTaken(b.email);
  let reg = null;
  let regError = '';
  if (!already) {
    try {
      reg = await createRegistration({ email: b.email, name: payerName, planId, cycle: b.cycle === 'yearly' ? 'yearly' : 'monthly', paymentId: b.paymentId });
    } catch (err) {
      regError = err.message;
      console.error('[subscription] could not create the registration link:', err.message);
    }
  }
  const regLink = reg ? `${baseUrl}/#register?token=${reg.token}` : `${baseUrl}/#owner`;

  const certNo = `CERT-${invoiceNo.replace(/^INV-/, '')}`;
  const inv = { id: invoiceNo, date, status: 'Paid', payerName, payerEmail: b.email, plan, subtotal: base, gst, total, method: 'Razorpay', razorpayPaymentId: b.paymentId };
  const orgPdf = { ...org, name: org.name || COMPANY().name, address: org.address || COMPANY().address, gstin: org.gstin || COMPANY().gstin };
  const attachments = [
    { filename: `${certNo}-subscription-certificate.pdf`, content: subscriptionCertificatePdf({ id: certNo, date, plan, cycle: cycleLabel, validTill, payerName, payerEmail: b.email, paymentId: b.paymentId, accessLink: regLink }, orgPdf, support) },
    { filename: `${receiptNo}-payment-receipt.pdf`, content: subscriptionReceiptPdf(inv, orgPdf, support) },
    { filename: `${invoiceNo}-tax-invoice.pdf`, content: subscriptionInvoicePdf(inv, orgPdf, support) },
  ];

  const extra = `<p style="margin:0;font-size:12px;color:#64748b">Payment ID: ${escapeHtml(b.paymentId)} &middot; Amount paid: ${inr(total)} (incl. GST). Questions? Write to ${escapeHtml(support.email)}.</p>`;
  const html = reg
    ? registrationMailHtml({
      who: payerName,
      link: regLink,
      intro: `Thank you for subscribing. Your <b>${escapeHtml(plan)}</b> (${cycleLabel}) payment is confirmed and valid until <b>${escapeHtml(validTill)}</b>. Click the button to create your account: enter your details and choose your own password. Your certificate, receipt and tax invoice are attached as PDF files.`,
      extra,
    })
    : registrationMailHtml({
      who: payerName,
      link: regLink,
      intro: upgraded
        ? `Thank you for your payment. Your workspace has been upgraded to the <b>${escapeHtml(planId)}</b> plan (${cycleLabel}, valid until <b>${escapeHtml(validTill)}</b>). Please sign in again (or refresh the page) to see all the features of your plan. Your receipt and tax invoice are attached.`
        : regError
        ? `Thank you for subscribing. Your payment is confirmed, but we could not prepare your registration link just now. Our team will e-mail it to you shortly. Your receipt and tax invoice are attached.`
        : `Thank you for your payment. This e-mail address already has an account, so please sign in with your existing password using the button below. Our team will apply the new plan to it. Your receipt and tax invoice are attached.`,
      extra,
    }).replace('Create my account', 'Sign in');
  const ok = await sendMail({ to: b.email, subject: `Your ${product} subscription - create your account`, html, attachments });
  if (!ok) console.error('[subscription] welcome e-mail failed:', mailError());

  try {
    await prisma.contactMessage.create({
      data: {
        name: payerName, email: b.email, phone: '', topic: 'Plan sign-up',
        message: [
          'Paid plan sign-up (handled automatically).',
          `Plan: ${plan} (${cycleLabel}) [${planId}]`,
          `Amount paid: ${inr(total)} (incl. GST)`,
          `Payment ID: ${b.paymentId}`,
          `Valid until: ${validTill}`,
          `Registration link: ${upgraded ? 'not needed - the plan was applied to the existing workspace' : reg ? 'created and e-mailed' : already ? 'NOT created - this e-mail already has an account; apply the plan manually' : 'could not be created - please resend'}`,
          `Certificate, receipt, invoice e-mailed: ${ok ? 'yes' : 'NO - please resend'}`,
        ].join('\n'),
      },
    });
  } catch (err) {
    console.error('[subscription] could not store the admin record:', err.message);
  }
}

router.post('/payment-receipt', limit(10, 10 * 60 * 1000), wrap(async (req, res) => {
  const b = receiptSchema.parse(req.body);
  if (paidAlready.has(b.paymentId) || (await platformDb.registration.findUnique({ where: { paymentId: b.paymentId } }))) return res.json({ ok: true, alreadySent: true });

  const p = await fetchRazorpayPayment(b.paymentId);
  if (!['captured', 'authorized'].includes(p.status)) throw httpError(409, 'This payment is not completed.');
  const payerEmails = [p.email, p.notes && p.notes.email].filter(Boolean).map((x) => String(x).toLowerCase());
  if (!payerEmails.includes(b.email)) throw httpError(403, 'The e-mail does not match this payment.');

  const planId = resolvePlanId(p.notes && p.notes.plan, b.planId);
  if (!planId) throw httpError(400, 'Unknown plan for this payment.');
  const org = (await readSetting('org')) || {};
  const product = org.productName || 'CommissionOS';
  const total = Number(p.amount) / 100;
  const base = Math.round((total / 1.18) * 100) / 100;
  const gst = Math.round((total - base) * 100) / 100;
  const d = new Date((p.created_at || Date.now() / 1000) * 1000);
  const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const stamp = d.toISOString().slice(0, 10).replace(/-/g, '');
  const tail = b.paymentId.slice(-6).toUpperCase();
  const common = {
    payer: b.email,
    desc: p.description || `${product} subscription (${b.cycle})`,
    base, gst, total, product, date,
    paymentId: b.paymentId,
    orderId: b.orderId || p.order_id || '',
  };
  const invoice = { subject: `Tax invoice INV-${stamp}-${tail} — ${product}`, html: docHtml({ ...common, title: 'Tax Invoice', number: `INV-${stamp}-${tail}`, isReceipt: false }) };
  const receipt = { subject: `Payment receipt RCP-${stamp}-${tail} — ${product}`, html: docHtml({ ...common, title: 'Payment Receipt', number: `RCP-${stamp}-${tail}`, isReceipt: true }) };
  await mail({ to: b.email, ...invoice });
  await mail({ to: b.email, ...receipt });
  // copies for the company (the mailer has no BCC): a failure here must not fail the payer's request
  sendMail({ to: supportInbox(), subject: `[Copy] ${invoice.subject}`, html: invoice.html }).catch(() => {});
  sendMail({ to: supportInbox(), subject: `[Copy] ${receipt.subject}`, html: receipt.html }).catch(() => {});
  paidAlready.add(b.paymentId);
  // certificate + plan access link + login details (never blocks the payer's response)
  try {
    const baseUrl = String(process.env.APP_URL || req.headers.origin || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
    await onboardSubscriber({
      b, p, org, product,
      invoiceNo: `INV-${stamp}-${tail}`, receiptNo: `RCP-${stamp}-${tail}`,
      base, gst, total, d, date, baseUrl, planId,
    });
  } catch (err) {
    console.error('[subscription] onboarding failed:', err.message);
  }
  res.status(201).json({ ok: true });
}));

// ---------- free plan sign-up: receipt + registration link ----------
const freeSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().max(120).optional().default(''),
  planName: z.string().trim().max(80).optional().default('Free Starter'),
  planId: z.string().trim().max(60).optional().default(''),
});

router.post('/free-signup', limit(5, 10 * 60 * 1000), wrap(async (req, res) => {
  const b = freeSchema.parse(req.body);
  const org = (await readSetting('org')) || {};
  const product = org.productName || 'CommissionOS';
  const baseUrl = String(process.env.APP_URL || req.headers.origin || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const payerName = b.name || b.email.split('@')[0];
  const d = new Date();
  const date = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const planId = resolvePlanId(b.planId) || planIdFromName(b.planName);
  if (PLANS[planId].monthly > 0) throw httpError(400, 'This plan needs a payment.');
  const plan = `${b.planName} plan`;
  const support = { email: supportInbox(), phone: process.env.SUPPORT_PHONE || '', hours: '9:30 AM - 6:30 PM, Monday to Friday' };
  if (await emailTaken(b.email)) throw httpError(409, 'This e-mail already has an account. Please sign in instead.');

  const reg = await createRegistration({ email: b.email, name: payerName, planId, cycle: 'monthly', paymentId: null });
  const regLink = `${baseUrl}/#register?token=${reg.token}`;
  const invNo = `INV-SAAS-${d.getFullYear()}-${String(crypto.randomInt(1, 10000)).padStart(4, '0')}`;
  const orgPdf = { ...org, name: org.name || COMPANY().name, address: org.address || COMPANY().address, gstin: org.gstin || COMPANY().gstin };
  const planTitle = `${/plan/i.test(b.planName) ? b.planName : `${b.planName} Plan`}${/free/i.test(b.planName) ? '' : ' - Free'}`;
  const inv = { id: invNo, date, status: 'Paid', payerName, payerEmail: b.email, plan: planTitle, subtotal: 0, gst: 0, total: 0, method: 'Free plan', source: 'free' };
  const attachments = [
    { filename: `Receipt-${invNo}.pdf`, content: subscriptionReceiptPdf(inv, orgPdf, support) },
    { filename: `Invoice-${invNo}.pdf`, content: subscriptionInvoicePdf(inv, orgPdf, support) },
  ];
  const html = registrationMailHtml({
    who: payerName,
    link: regLink,
    intro: `Welcome! Your <b>${escapeHtml(plan)}</b> is ready. Click the button to create your account: enter your details and choose your own password. Your receipt and invoice are attached as PDF files.`,
    extra: `<p style="margin:0;font-size:12px;color:#64748b">Questions? Write to ${escapeHtml(support.email)}.</p>`,
  });
  const ok = await sendMail({ to: b.email, subject: `Your ${product} ${b.planName} plan - create your account`, html, attachments });
  if (!ok) console.error('[free-signup] welcome e-mail failed:', mailError());
  try {
    await prisma.contactMessage.create({
      data: { name: payerName, email: b.email, phone: '', topic: 'Plan sign-up', message: [`${b.planName} plan sign-up (handled automatically).`, `Registration link e-mailed: ${ok ? 'yes' : 'NO - please resend'}`].join('\n') },
    });
  } catch (err) {
    console.error('[free-signup] could not store the admin record:', err.message);
  }
  if (!ok) throw httpError(502, 'We could not send the e-mail just now. Please try again in a moment.');
  res.status(201).json({ ok: true, mailed: true });
}));

// ---------- registration page: GET shows who/what, POST creates the customer's own workspace ----------
const planLabel = (id) => (PLANS[id] ? PLANS[id].name : id);

async function loadRegistration(token) {
  const reg = await platformDb.registration.findUnique({ where: { token: String(token || '') } });
  if (!reg || reg.status === 'Done') throw httpError(410, 'This registration link was already used. Please sign in from the Business Owner login.');
  if (reg.expiresAt < new Date()) throw httpError(410, 'This registration link has expired. Please contact support to get a new one.');
  return reg;
}

router.get('/registration/:token', limit(30, 10 * 60 * 1000), wrap(async (req, res) => {
  const reg = await loadRegistration(req.params.token);
  res.json({ email: reg.email, name: reg.name, planName: planLabel(reg.planId) });
}));

const completeSchema = z.object({
  token: z.string().trim().min(10).max(200),
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(10).max(20),
  organisation: z.string().trim().min(2).max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
});

router.post('/registration/complete', limit(10, 10 * 60 * 1000), wrap(async (req, res) => {
  const b = completeSchema.parse(req.body);
  const reg = await loadRegistration(b.token);
  if (await emailTaken(reg.email)) throw httpError(409, 'An account with this e-mail already exists. Please sign in.');
  // claim the link atomically so a double click cannot build two workspaces
  const claimed = await platformDb.registration.updateMany({ where: { id: reg.id, status: 'Pending' }, data: { status: 'Working' } });
  if (claimed.count !== 1) throw httpError(409, 'Your account is already being created. Please wait a moment and sign in.');
  try {
    await createTenant({
      email: reg.email, ownerName: b.name, phone: b.phone, organisation: b.organisation,
      passwordHash: await hashPassword(b.password), planId: reg.planId, cycle: reg.cycle, paymentEmail: reg.email,
    });
  } catch (err) {
    await platformDb.registration.update({ where: { id: reg.id }, data: { status: 'Pending' } }).catch(() => {});
    console.error('[registration] workspace creation failed:', err.message);
    throw httpError(err.status || 500, err.status ? err.message : 'We could not create your account just now. Please try again in a moment.');
  }
  await platformDb.registration.update({ where: { id: reg.id }, data: { status: 'Done', doneAt: new Date() } });

  const baseUrl = String(process.env.APP_URL || req.headers.origin || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  const link = `${baseUrl}/#owner`;
  const html = credentialsMailHtml({
    who: b.name,
    intro: `Your <b>${escapeHtml(planLabel(reg.planId))}</b> workspace for <b>${escapeHtml(b.organisation)}</b> is ready. You are the Business Owner: sign in with this e-mail and the password you just created. You can invite your employees, partners and managers from Organisation Settings; they get the features of your plan.`,
    email: reg.email, password: '', plan: planLabel(reg.planId),
    link, links: [['Business Owner login', link]],
    fallback: `Login e-mail: <b>${escapeHtml(reg.email)}</b><br>Password: the one you created on the registration page.`,
    note: 'For your security we never e-mail your password.',
  });
  const ok = await sendMail({ to: reg.email, subject: 'Your Auron CommissionOS owner login', html });
  if (!ok) console.error('[registration] owner e-mail failed:', mailError());
  res.status(201).json({ ok: true, mailed: !!ok });
}));

module.exports = router;