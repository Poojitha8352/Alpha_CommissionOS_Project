// routes/publicSite.js — public (no login) endpoints used by the home page.
//   GET  /api/public/site             company name, logo, product name and plan prices the admin / manager saved
//   POST /api/public/demo-request     "Request a free demo" / plan sign-up -> e-mailed straight to the support inbox
//   POST /api/public/payment-receipt  after a Razorpay payment -> tax invoice + payment receipt e-mailed to the payer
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
});

router.post('/demo-request', limit(5, 10 * 60 * 1000), wrap(async (req, res) => {
  const b = demoSchema.parse(req.body);
  const org = (await readSetting('org')) || {};
  const product = org.productName || 'CommissionOS';
  await mail({
    to: supportInbox(),
    replyTo: `${b.name.replace(/[<>"]/g, '')} <${b.email}>`,
    subject: `${b.topic} — ${b.name}`,
    text: `${b.topic}\n\nName: ${b.name}\nEmail: ${b.email}\nPhone: ${b.phone || '-'}\n\n${b.message}`,
    html: `<h2 style="font-family:Arial">${escapeHtml(b.topic)}</h2>
<p style="font-family:Arial"><b>Name:</b> ${escapeHtml(b.name)}<br><b>Email:</b> ${escapeHtml(b.email)}<br><b>Phone:</b> ${escapeHtml(b.phone || '-')}</p>
<pre style="font-family:Arial;white-space:pre-wrap">${escapeHtml(b.message)}</pre>`,
  });
  // confirmation for the visitor, with the demo video link for demo requests (a failure here must not fail the request)
  // DEMO_VIDEO_URL = public link of the demo video (YouTube unlisted, Google Drive share link, or https://<your-site>/demo.mp4)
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
${videoBlock}
<p style="color:#64748b;font-size:13px">Office hours: 9:30 AM – 6:30 PM, Monday to Friday.</p></div>`,
  }).catch(() => {});
  res.status(201).json({ ok: true, videoUrl: videoUrl || undefined });
}));

// ---------- payment receipt: verify with Razorpay, then e-mail invoice + receipt ----------
const paidAlready = new Set(); // do not send twice for the same payment
const receiptSchema = z.object({
  paymentId: z.string().trim().min(5).max(60),
  orderId: z.string().trim().max(60).optional().default(''),
  planId: z.string().trim().max(60).optional().default(''),
  cycle: z.enum(['monthly', 'yearly']).default('monthly'),
  email: z.string().trim().toLowerCase().email(),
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

router.post('/payment-receipt', limit(10, 10 * 60 * 1000), wrap(async (req, res) => {
  const b = receiptSchema.parse(req.body);
  if (paidAlready.has(b.paymentId)) return res.json({ ok: true, alreadySent: true });

  const p = await fetchRazorpayPayment(b.paymentId);
  if (!['captured', 'authorized'].includes(p.status)) throw httpError(409, 'This payment is not completed.');
  const payerEmails = [p.email, p.notes && p.notes.email].filter(Boolean).map((x) => String(x).toLowerCase());
  if (!payerEmails.includes(b.email)) throw httpError(403, 'The e-mail does not match this payment.');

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
  res.status(201).json({ ok: true });
}));

module.exports = router;