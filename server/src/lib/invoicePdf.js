// Server copy: branded invoice PDF for e-mail attachments.
const zlib = require('zlib');
// Branded invoice PDFs (subscription invoice, adjustment invoice, dispute invoice).
// Pure JavaScript, no libraries. Uses the organisation's LOGO and THEME COLOURS
// (Organisation Settings -> primary colour / accent colour), defaults: black + red.

const A4_W = 595;
const A4_H = 842;
const DEFAULT_PRIMARY = '#0A0A0B';
const DEFAULT_ACCENT = '#DC2626';

// ---------------------------------------------------------------- helpers
const validHex = (h, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(h || '')) ? h : fallback);
const rgb = (hex) => [0, 2, 4].map((i) => (parseInt(hex.slice(1).slice(i, i + 2), 16) / 255).toFixed(3));

// light tint of a colour (mix with white) - used for table headers / boxes
const tint = (hex, amount = 0.9) => {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(1).slice(i, i + 2), 16));
  const mixed = c.map((v) => Math.round(v + (255 - v) * amount));
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

// is the colour dark? (decides white or black text on top of it)
const isDark = (hex) => {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(1).slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 < 150;
};

const pdfSafe = (t) =>
  String(t ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

// approximate Helvetica text width (points) - good enough for right alignment
const textWidth = (text, size, bold) => {
  let w = 0;
  for (const ch of String(text ?? '')) {
    if (ch === ' ') w += 0.278;
    else if (/[0-9]/.test(ch)) w += 0.556;
    else if (/[ilj.,:;'|!]/.test(ch)) w += 0.26;
    else if (/[mwMW@%]/.test(ch)) w += bold ? 0.9 : 0.85;
    else if (/[A-Z]/.test(ch)) w += bold ? 0.72 : 0.667;
    else if (/[a-z]/.test(ch)) w += bold ? 0.58 : 0.52;
    else w += 0.5;
  }
  return w * size;
};

const wrapText = (text, maxChars) => {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  words.forEach((w) => {
    if ((`${cur} ${w}`).trim().length > maxChars) {
      if (cur) lines.push(cur);
      cur = w;
    } else cur = `${cur} ${w}`.trim();
  });
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
};

const inr = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// ---------------------------------------------------------------- PDF writer (text, rectangles, lines, one JPEG)
function buildPdfBytes(ops, logo) {
  const enc = new TextEncoder();
  let content = '';
  ops.forEach((o) => {
    if (o.t === 'rect') {
      content += `${rgb(o.color).join(' ')} rg ${o.x} ${A4_H - o.y - o.h} ${o.w} ${o.h} re f\n`;
    } else if (o.t === 'line') {
      content += `${rgb(o.color || '#D4D4D8').join(' ')} RG ${o.width || 0.8} w ${o.x1} ${A4_H - o.y} m ${o.x2} ${A4_H - o.y} l S\n`;
    } else if (o.t === 'text') {
      const x = o.align === 'right' ? o.x - textWidth(o.text, o.size, o.bold) : o.align === 'center' ? o.x - textWidth(o.text, o.size, o.bold) / 2 : o.x;
      content += `BT /${o.bold ? 'F2' : 'F1'} ${o.size} Tf ${rgb(o.color || '#09090B').join(' ')} rg ${x.toFixed(1)} ${A4_H - o.y} Td (${pdfSafe(o.text)}) Tj ET\n`;
    } else if (o.t === 'image' && logo) {
      content += `q ${o.w} 0 0 ${o.h} ${o.x} ${A4_H - o.y - o.h} cm /Im1 Do Q\n`;
    }
  });

  const parts = []; // Uint8Array chunks
  const offsets = [];
  let length = 0;
  const push = (chunk) => {
    const bytes = typeof chunk === 'string' ? enc.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (n, body) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    if (typeof body === 'string') push(body);
    else body.forEach(push);
    push('\nendobj\n');
  };

  const hasLogo = Boolean(logo && logo.bytes);
  push('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >>${hasLogo ? ' /XObject << /Im1 7 0 R >>' : ''} >> >>`);
  const contentBytes = enc.encode(content);
  object(4, [`<< /Length ${contentBytes.length} >>\nstream\n`, contentBytes, '\nendstream']);
  object(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  object(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  let total = 6;
  if (hasLogo) {
    object(7, [
      `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace ${logo.colorSpace || '/DeviceRGB'} /BitsPerComponent 8 /Filter /${logo.filter || 'DCTDecode'} /Length ${logo.bytes.length} >>\nstream\n`,
      logo.bytes,
      '\nendstream',
    ]);
    total = 7;
  }
  const xref = length;
  let table = `xref\n0 ${total + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= total; i += 1) table += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(table);
  push(`trailer\n<< /Size ${total + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);

  const out = new Uint8Array(length);
  let pos = 0;
  parts.forEach((p) => { out.set(p, pos); pos += p.length; });
  return out;
}

// ---------------------------------------------------------------- layout kit
function kit(org, logo) {
  const primary = validHex(org && org.primaryColor, DEFAULT_PRIMARY);
  const accent = validHex(org && org.accentColor, DEFAULT_ACCENT);
  const onPrimary = isDark(primary) ? '#FFFFFF' : '#09090B';
  const onPrimarySoft = isDark(primary) ? '#D4D4D8' : '#52525B';
  const ops = [];
  const T = (x, y, text, size = 10, extra = {}) => ops.push({ t: 'text', x, y, text, size, ...extra });
  const R = (x, y, w, h, color) => ops.push({ t: 'rect', x, y, w, h, color });
  const L = (x1, x2, y, color, width) => ops.push({ t: 'line', x1, x2, y, color, width });

  const orgName = (org && org.name) || 'Auron CommissionOS';
  const initials = orgName.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  function header({ title, subtitle, id, date, status }) {
    R(0, 0, A4_W, 118, primary);
    R(0, 118, A4_W, 5, accent); // accent stripe in the brand colour
    // logo / monogram
    if (logo && logo.bytes) {
      R(40, 28, 62, 62, '#FFFFFF');
      ops.push({ t: 'image', x: 43, y: 31, w: 56, h: 56 });
    } else {
      R(40, 28, 62, 62, accent);
      T(71, 67, initials || 'AC', 24, { bold: true, color: '#FFFFFF', align: 'center' });
    }
    T(114, 52, orgName, 16, { bold: true, color: onPrimary });
    T(114, 70, (org && org.tagline) || 'Commission management', 9.5, { color: onPrimarySoft });
    if (subtitle) T(114, 86, subtitle, 9, { color: onPrimarySoft });
    T(555, 46, title, 20, { bold: true, color: onPrimary, align: 'right' });
    T(555, 66, id, 11, { bold: true, color: accent === primary ? onPrimary : '#FFFFFF', align: 'right' });
    T(555, 82, `Date: ${date}`, 9.5, { color: onPrimarySoft, align: 'right' });
    if (status) T(555, 98, `Status: ${String(status).toUpperCase()}`, 9.5, { bold: true, color: '#FFFFFF', align: 'right' });
  }

  function party(x, y, label, name, lines) {
    T(x, y, label, 8.5, { bold: true, color: accent });
    T(x, y + 17, name, 11.5, { bold: true });
    lines.filter(Boolean).forEach((l, i) => T(x, y + 33 + i * 13, l, 9.5, { color: '#52525B' }));
  }

  function tableHead(y, cols) {
    R(40, y, 515, 26, tint(accent, 0.9));
    R(40, y, 4, 26, accent);
    cols.forEach((c) => T(c.x, y + 17, c.label, 8.5, { bold: true, color: '#3F3F46', align: c.align }));
  }

  function footer(extra) {
    L(40, 555, 770, accent, 1.2);
    T(40, 788, extra || 'This is a computer-generated document and does not require a signature.', 8.5, { color: '#71717A' });
    T(40, 802, `${orgName}${org && org.address ? `  |  ${org.address}` : ''}`.slice(0, 110), 8.5, { color: '#71717A' });
    R(0, 832, A4_W, 10, primary);
    R(0, 832, 140, 10, accent);
  }

  return { ops, T, R, L, header, party, tableHead, footer, primary, accent, orgName, onPrimary };
}

const orgLines = (org) => [
  ...wrapText((org && org.address) || '', 46),
  `GSTIN: ${(org && org.gstin) || '-'}   PAN: ${(org && org.pan) || '-'}`,
];

// ---------------------------------------------------------------- 1) subscription invoice (paid by admin / user)
function subscriptionInvoiceOps(inv, org, logo, support = {}) {
  const k = kit(org, logo);
  const { T, R, L } = k;
  k.header({ title: 'TAX INVOICE', subtitle: 'SaaS subscription', id: inv.id, date: inv.date, status: inv.status });

  k.party(40, 152, 'BILLED TO', inv.payerName || (org && (org.legalEntity || org.name)) || '', [inv.payerEmail, ...orgLines(org)]);
  k.party(340, 152, 'FROM', 'Auron CommissionOS', [support.email, support.phone, support.hours]);

  k.tableHead(262, [
    { x: 52, label: 'DESCRIPTION' }, { x: 380, label: 'BASE', align: 'right' },
    { x: 462, label: 'GST 18%', align: 'right' }, { x: 548, label: 'TOTAL', align: 'right' },
  ]);
  T(52, 310, inv.plan, 11, { bold: true });
  T(52, 325, 'Auron CommissionOS subscription', 9, { color: '#71717A' });
  T(380, 310, inr(inv.subtotal), 10, { align: 'right' });
  T(462, 310, inr(inv.gst), 10, { align: 'right' });
  T(548, 310, inr(inv.total), 10, { bold: true, align: 'right' });
  L(40, 555, 342, '#E4E4E7');

  R(330, 366, 225, 78, '#FAFAFA');
  T(345, 386, 'Subtotal', 10, { color: '#52525B' });
  T(540, 386, inr(inv.subtotal), 10, { align: 'right' });
  T(345, 404, 'GST (18%)', 10, { color: '#52525B' });
  T(540, 404, inr(inv.gst), 10, { align: 'right' });
  R(330, 414, 225, 32, k.primary);
  R(330, 414, 4, 32, k.accent);
  T(346, 435, 'TOTAL PAID', 11, { bold: true, color: k.onPrimary });
  T(540, 435, inr(inv.total), 12, { bold: true, color: k.onPrimary, align: 'right' });

  T(40, 386, 'PAYMENT METHOD', 8.5, { bold: true, color: k.accent });
  wrapText(inv.method || '-', 38).forEach((l, i) => T(40, 402 + i * 13, l, 10));
  if (inv.razorpayPaymentId) {
    T(40, 440, 'RAZORPAY PAYMENT ID', 8.5, { bold: true, color: k.accent });
    T(40, 455, inv.razorpayPaymentId, 10);
  }
  k.footer(`This is a computer-generated invoice and does not require a signature.${support.email ? `  Questions? ${support.email}` : ''}`);
  return k.ops;
}


function subscriptionReceiptOps(inv, org, logo, support = {}) {
  const k = kit(org, logo);
  const { ops, T, R, L, primary, accent, onPrimary, orgName } = k;
  const cx = A4_W / 2;
  const soft = isDark(primary) ? '#D4D4D8' : '#52525B';
  // double frame (black + red) with corner blocks
  R(18, 18, 559, 806, primary);
  R(22, 22, 551, 798, '#FFFFFF');
  R(28, 28, 539, 786, accent);
  R(31, 31, 533, 780, '#FFFFFF');
  [[18, 18], [551, 18], [18, 798], [551, 798]].forEach(([x, y]) => { R(x, y, 26, 26, primary); R(x + 6, y + 6, 14, 14, accent); });
  // brand band
  R(31, 31, 533, 140, primary);
  R(31, 171, 533, 5, accent);
  const initials = orgName.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  if (logo && logo.bytes) {
    R(cx - 31, 44, 62, 62, '#FFFFFF');
    ops.push({ t: 'image', x: cx - 28, y: 47, w: 56, h: 56 });
  } else {
    R(cx - 31, 44, 62, 62, accent);
    T(cx, 85, initials || 'AC', 24, { bold: true, color: '#FFFFFF', align: 'center' });
  }
  T(cx, 128, orgName, 15, { bold: true, color: onPrimary, align: 'center' });
  T(cx, 144, (org && org.tagline) || 'Commission management', 9, { color: soft, align: 'center' });

  const receiptNo = `RCPT-${String(inv.id || '').replace(/^INV-?/i, '')}`;
  T(56, 204, `Receipt No: ${receiptNo}`, 9.5, { bold: true, color: '#3F3F46' });
  T(539, 204, `Date: ${inv.date || ''}`, 9.5, { bold: true, color: '#3F3F46', align: 'right' });

  T(cx, 256, 'PAYMENT RECEIPT', 26, { bold: true, color: primary, align: 'center' });
  L(190, 405, 270, accent, 2);
  T(cx, 288, 'SUBSCRIPTION CONFIRMATION', 9, { bold: true, color: accent, align: 'center' });

  T(cx, 326, 'This is to certify that', 11, { color: '#52525B', align: 'center' });
  T(cx, 356, inv.payerName || inv.payerEmail || 'Valued Customer', 21, { bold: true, color: primary, align: 'center' });
  if (inv.payerEmail) T(cx, 374, inv.payerEmail, 10, { color: '#71717A', align: 'center' });
  T(cx, 404, 'has successfully subscribed to the', 11, { color: '#52525B', align: 'center' });
  T(cx, 432, `${inv.plan || ''}`, 18, { bold: true, color: accent, align: 'center' });
  T(cx, 454, 'of Auron CommissionOS, and the payment has been received in full.', 10.5, { color: '#52525B', align: 'center' });

  R(150, 480, 295, 66, primary);
  R(150, 480, 5, 66, accent);
  T(cx, 502, 'AMOUNT PAID (INCL. GST)', 8.5, { bold: true, color: soft, align: 'center' });
  T(cx, 532, inr(inv.total), 22, { bold: true, color: onPrimary, align: 'center' });

  const rows = [
    ['Invoice number', inv.id],
    ['Subscription plan', inv.plan],
    ['Base amount', inr(inv.subtotal)],
    ['GST (18%)', inr(inv.gst)],
    ['Payment method', inv.method || '-'],
    ['Payment reference', inv.razorpayPaymentId || (inv.source === 'free' ? 'Free first subscription' : '-')],
  ];
  rows.forEach(([label, value], i) => {
    const y = 570 + i * 24;
    if (i % 2 === 0) R(64, y, 467, 24, tint(accent, 0.93));
    R(64, y, 3, 24, accent);
    T(78, y + 16, label, 9.5, { color: '#52525B' });
    T(520, y + 16, String(value ?? '-').slice(0, 48), 9.5, { bold: true, align: 'right' });
  });

  L(80, 240, 752, primary, 1);
  T(160, 766, 'Authorised Signatory', 9, { bold: true, color: '#3F3F46', align: 'center' });
  L(355, 515, 752, primary, 1);
  T(435, 766, 'Customer Support', 9, { bold: true, color: '#3F3F46', align: 'center' });

  T(cx, 790, 'This is a computer-generated receipt and does not require a physical signature.', 8, { color: '#71717A', align: 'center' });
  T(cx, 802, [orgName, support.email, support.phone].filter(Boolean).join('  |  ').slice(0, 100), 8, { color: '#71717A', align: 'center' });
  return ops;
}

// ---------------------------------------------------------------- 3) subscription certificate (issued automatically after a home-page subscription)
function subscriptionCertificateOps(c, org, logo, support = {}) {
  const k = kit(org, logo);
  const { ops, T, R, L, primary, accent, onPrimary, orgName } = k;
  const cx = A4_W / 2;
  const soft = isDark(primary) ? '#D4D4D8' : '#52525B';
  // double frame (black + red) with corner blocks
  R(18, 18, 559, 806, primary);
  R(22, 22, 551, 798, '#FFFFFF');
  R(28, 28, 539, 786, accent);
  R(31, 31, 533, 780, '#FFFFFF');
  [[18, 18], [551, 18], [18, 798], [551, 798]].forEach(([x, y]) => { R(x, y, 26, 26, primary); R(x + 6, y + 6, 14, 14, accent); });
  R(31, 31, 533, 140, primary);
  R(31, 171, 533, 5, accent);
  const initials = orgName.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  if (logo && logo.bytes) {
    R(cx - 31, 44, 62, 62, '#FFFFFF');
    ops.push({ t: 'image', x: cx - 28, y: 47, w: 56, h: 56 });
  } else {
    R(cx - 31, 44, 62, 62, accent);
    T(cx, 85, initials || 'AC', 24, { bold: true, color: '#FFFFFF', align: 'center' });
  }
  T(cx, 128, orgName, 15, { bold: true, color: onPrimary, align: 'center' });
  T(cx, 144, (org && org.tagline) || 'Commission management', 9, { color: soft, align: 'center' });

  T(56, 204, `Certificate No: ${c.id}`, 9.5, { bold: true, color: '#3F3F46' });
  T(539, 204, `Date: ${c.date || ''}`, 9.5, { bold: true, color: '#3F3F46', align: 'right' });

  T(cx, 252, 'SUBSCRIPTION CERTIFICATE', 24, { bold: true, color: primary, align: 'center' });
  L(170, 425, 266, accent, 2);
  T(cx, 286, 'CERTIFICATE OF ACTIVE SUBSCRIPTION', 9, { bold: true, color: accent, align: 'center' });

  T(cx, 326, 'This is to certify that', 11, { color: '#52525B', align: 'center' });
  T(cx, 356, c.payerName || c.payerEmail || 'Valued Customer', 21, { bold: true, color: primary, align: 'center' });
  if (c.payerEmail) T(cx, 374, c.payerEmail, 10, { color: '#71717A', align: 'center' });
  T(cx, 404, 'holds an active subscription to the', 11, { color: '#52525B', align: 'center' });
  T(cx, 432, `${c.plan || ''}`, 18, { bold: true, color: accent, align: 'center' });
  T(cx, 454, 'of Auron CommissionOS, with access to the plan as listed below.', 10.5, { color: '#52525B', align: 'center' });

  R(150, 480, 295, 66, primary);
  R(150, 480, 5, 66, accent);
  T(cx, 502, 'VALID UNTIL', 8.5, { bold: true, color: soft, align: 'center' });
  T(cx, 532, c.validTill || '-', 22, { bold: true, color: onPrimary, align: 'center' });

  const rows = [
    ['Certificate number', c.id],
    ['Subscription plan', c.plan],
    ['Billing cycle', c.cycle],
    ['Active from', c.date],
    ['Payment reference', c.paymentId || '-'],
  ];
  rows.forEach(([label, value], i) => {
    const y = 570 + i * 24;
    if (i % 2 === 0) R(64, y, 467, 24, tint(accent, 0.93));
    R(64, y, 3, 24, accent);
    T(78, y + 16, label, 9.5, { color: '#52525B' });
    T(520, y + 16, String(value ?? '-').slice(0, 52), 9.5, { bold: true, align: 'right' });
  });

  L(80, 240, 752, primary, 1);
  T(160, 766, 'Authorised Signatory', 9, { bold: true, color: '#3F3F46', align: 'center' });
  L(355, 515, 752, primary, 1);
  T(435, 766, 'Customer Support', 9, { bold: true, color: '#3F3F46', align: 'center' });

  T(cx, 790, 'This is a computer-generated certificate and does not require a physical signature.', 8, { color: '#71717A', align: 'center' });
  T(cx, 802, [orgName, support.email, support.phone].filter(Boolean).join('  |  ').slice(0, 100), 8, { color: '#71717A', align: 'center' });
  return ops;
}

// ---------------------------------------------------------------- logo: data URL (JPEG or PNG) -> PDF image
function jpegInfo(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) { i += 1; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), comps: buf[i + 9] };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

function decodePng(buf, maxSide = 200) {
  if (buf.readUInt32BE(0) !== 0x89504e47) return null;
  let pos = 8; let width; let height; let bitDepth; let colorType; let interlace; let plte = null; let trns = null; const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; interlace = data[12]; }
    else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!width || bitDepth !== 8 || interlace !== 0 || !channels) return null; // unusual PNGs fall back to the monogram
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = Buffer.alloc(height * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = px.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i += 1) {
      const a = i >= channels ? cur[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    prev = cur;
  }
  // scale down (nearest) and flatten transparency onto white
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const o = Math.floor(y / scale) * stride + Math.floor(x / scale) * channels;
      let r; let g; let b; let al = 255;
      if (colorType === 0) { r = g = b = px[o]; }
      else if (colorType === 2) { r = px[o]; g = px[o + 1]; b = px[o + 2]; }
      else if (colorType === 3) { const idx = px[o]; r = plte[idx * 3]; g = plte[idx * 3 + 1]; b = plte[idx * 3 + 2]; if (trns && idx < trns.length) al = trns[idx]; }
      else if (colorType === 4) { r = g = b = px[o]; al = px[o + 1]; }
      else { r = px[o]; g = px[o + 1]; b = px[o + 2]; al = px[o + 3]; }
      const k = (y * w + x) * 3;
      rgb[k] = Math.round((r * al + 255 * (255 - al)) / 255);
      rgb[k + 1] = Math.round((g * al + 255 * (255 - al)) / 255);
      rgb[k + 2] = Math.round((b * al + 255 * (255 - al)) / 255);
    }
  }
  return { bytes: new Uint8Array(zlib.deflateSync(rgb)), width: w, height: h, colorSpace: '/DeviceRGB', filter: 'FlateDecode' };
}

// the Auron dragon logo: always printed on the certificate, receipt and invoice (these documents are issued by Alpha Auron)
const BRAND_LOGO_DATA_URL = 'data:image/jpeg;base64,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';

function logoFromDataUrl(dataUrl) {
  try {
    const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(String(dataUrl || ''));
    if (!m) return null;
    const buf = Buffer.from(m[2], 'base64');
    if (/png/i.test(m[1])) return decodePng(buf);
    const info = jpegInfo(buf);
    if (!info || (info.comps !== 3 && info.comps !== 1)) return null;
    return { bytes: new Uint8Array(buf), width: info.width, height: info.height, colorSpace: info.comps === 1 ? '/DeviceGray' : '/DeviceRGB', filter: 'DCTDecode' };
  } catch (err) {
    return null; // never block an e-mail because of a logo
  }
}

// the finished invoice as a Buffer, ready to attach to an e-mail
function subscriptionInvoicePdf(inv, org, support) {
  const logo = logoFromDataUrl(BRAND_LOGO_DATA_URL);
  return Buffer.from(buildPdfBytes(subscriptionInvoiceOps(inv, org, logo, support), logo));
}

// the payment receipt (red + black certificate style) as a Buffer, ready to attach to an e-mail
function subscriptionReceiptPdf(inv, org, support) {
  const logo = logoFromDataUrl(BRAND_LOGO_DATA_URL);
  return Buffer.from(buildPdfBytes(subscriptionReceiptOps(inv, org, logo, support), logo));
}

// the subscription certificate as a Buffer, ready to attach to an e-mail
function subscriptionCertificatePdf(cert, org, support) {
  const logo = logoFromDataUrl(BRAND_LOGO_DATA_URL);
  return Buffer.from(buildPdfBytes(subscriptionCertificateOps(cert, org, logo, support), logo));
}

module.exports = { subscriptionInvoicePdf, logoFromDataUrl, subscriptionReceiptPdf, subscriptionCertificatePdf };