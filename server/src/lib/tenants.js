// Creates a customer workspace: its own PostgreSQL schema + tables, owner login, organisation and subscription rows.
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const prisma = require('../db');

const { platform } = prisma;

const newTenantId = () => crypto.randomBytes(9).toString('hex'); // 18 chars, [0-9a-f]

// builds the tables inside the new schema with the same schema.prisma (needs the `prisma` CLI package installed: it is in dependencies)
function pushSchema(url) {
  return new Promise((resolve, reject) => {
    const cli = require.resolve('prisma/build/index.js');
    const schema = path.join(__dirname, '..', '..', 'prisma', 'schema.prisma');
    execFile(
      process.execPath,
      [cli, 'db', 'push', '--skip-generate', '--schema', schema],
      { env: { ...process.env, DATABASE_URL: url }, timeout: 120000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => (err ? reject(new Error(`Could not prepare the workspace: ${String(stderr || err.message).slice(0, 400)}`)) : resolve()),
    );
  });
}

async function createTenant({ name, email, ownerName, phone, organisation, passwordHash, planId, cycle, paymentEmail }) {
  const id = newTenantId();
  const schema = prisma.schemaOf(id);
  await platform.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schema}"`); // id is hex only, so this is safe
  try {
    await pushSchema(prisma.tenantUrl(id));
    await platform.tenant.create({
      data: { id, name: organisation, ownerEmail: email, ownerName, ownerPhone: phone, planId, cycle },
    });
    // everything below runs against the NEW schema; creating the account also registers the e-mail in the registry
    await prisma.runInTenant(id, async () => {
      await prisma.account.create({
        data: { name: ownerName, email, role: 'admin', provider: 'Email', status: 'Active', passwordHash },
      });
      await prisma.organisation.upsert({
        where: { id: 1 },
        update: {},
        create: { id: 1, name: organisation, legalEntity: organisation, extra: { ownerName, ownerPhone: phone } },
      });
      const next = new Date();
      next.setDate(next.getDate() + (cycle === 'yearly' ? 365 : 30));
      const nextBillingDate = planId === 'starter' ? '' : next.toISOString().slice(0, 10);
      await prisma.subscription.upsert({
        where: { id: 1 },
        update: {},
        create: { id: 1, planId, billingCycle: cycle, status: 'Active', nextBillingDate, paymentMethod: planId === 'starter' ? '' : 'Razorpay', billingEmail: paymentEmail || email },
      });
    });
  } catch (err) {
    // roll back so the customer can retry the same link
    await platform.tenantUser.deleteMany({ where: { tenantId: id } }).catch(() => {});
    await platform.tenant.deleteMany({ where: { id } }).catch(() => {});
    await platform.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => {});
    throw err;
  }
  return id;
}

// puts a paid plan on an EXISTING customer workspace (upgrade / renewal), optionally recording the invoice
async function applyPlan(tenantId, { planId, cycle, paymentEmail, invoice }) {
  const next = new Date();
  next.setDate(next.getDate() + (cycle === 'yearly' ? 365 : 30));
  const nextBillingDate = planId === 'starter' ? '' : next.toISOString().slice(0, 10);
  await prisma.runInTenant(tenantId, async () => {
    await prisma.subscription.upsert({
      where: { id: 1 },
      update: { planId, billingCycle: cycle, status: 'Active', nextBillingDate, paymentMethod: 'Razorpay', billingEmail: paymentEmail },
      create: { id: 1, planId, billingCycle: cycle, status: 'Active', nextBillingDate, paymentMethod: 'Razorpay', billingEmail: paymentEmail },
    });
    if (invoice) {
      await prisma.billingInvoice.create({ data: invoice }).catch((e) => console.error('[applyPlan] invoice not stored:', e.message));
    }
  });
  await platform.tenant.update({ where: { id: tenantId }, data: { planId, cycle } });
}

const csv = (v) => String(v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
// platform staff: never treated as a customer. Add more with PLATFORM_ADMIN_EMAILS=a@x.com,b@y.com in server/.env
const PROTECTED = () => [
  process.env.OWNER_EMAIL || 'poojitha@alphaauron.com',
  process.env.MANAGER_EMAIL || 'krish@alphaauron.com',
  process.env.ADMIN_EMAIL || '',
  ...csv(process.env.ADMIN_GOOGLE_EMAILS),
  ...csv(process.env.PLATFORM_ADMIN_EMAILS),
].map((x) => String(x).toLowerCase());
const DEMO_RE = /\(demo(\s+till\s+\d{4}-\d{2}-\d{2})?\)\s*$/i;
// demo login = admin-level login in the platform workspace that is not platform staff (created when the admin accepts a demo request).
// Real customers always live in their own workspace, so they never match this.
const isDemoAccount = (account) =>
  !!account && account.role === 'admin' && !PROTECTED().includes(String(account.email || '').toLowerCase());
const isPlatformStaff = (account) => PROTECTED().includes(String(account.email || '').toLowerCase()) || DEMO_RE.test(String(account.name || ''));

// An admin-level login that was created in the platform workspace before customers had their own workspace (credentials sent by e-mail)
// gets its own EMPTY workspace (the login and its password are copied). The old platform row is kept, but the registry now points
// the e-mail to the new workspace. Returns the new tenant id, or null when it does not apply.
async function migrateLegacyAdmin(email) {
  const e = String(email || '').trim().toLowerCase();
  const acc = await platform.account.findUnique({ where: { email: e } });
  if (!acc || acc.role !== 'admin' || acc.status !== 'Active' || isPlatformStaff(acc)) return null;
  if (await platform.tenantUser.findUnique({ where: { email: e } })) return null;
  return createTenant({
    email: e, ownerName: acc.name, phone: '', organisation: `${acc.name}'s workspace`,
    passwordHash: acc.passwordHash, planId: 'starter', cycle: 'monthly', paymentEmail: e,
  });
}

module.exports = { createTenant, applyPlan, migrateLegacyAdmin, isPlatformStaff, isDemoAccount };