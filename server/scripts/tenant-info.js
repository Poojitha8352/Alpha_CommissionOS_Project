require('dotenv').config();
const prisma = require('../src/db');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  const tu = await prisma.platform.tenantUser.findUnique({ where: { email } });
  if (!tu) throw new Error('No workspace for this e-mail.');
  await prisma.runInTenant(tu.tenantId, async () => {
    console.log('subscription:', await prisma.subscription.findMany());
    console.log('organisation:', await prisma.organisation.findMany({ select: { id: true, name: true } }));
    console.log('accounts:', (await prisma.account.findMany({ select: { email: true, name: true, role: true } })));
    console.log('invoices:', (await prisma.billingInvoice.findMany({ select: { id: true, plan: true, total: true } })));
  });
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });