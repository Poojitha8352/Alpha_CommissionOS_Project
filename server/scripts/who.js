require('dotenv').config();
const prisma = require('../src/db');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  const acc = await prisma.platform.account.findUnique({ where: { email } });
  const tu = await prisma.platform.tenantUser.findUnique({ where: { email } });
  const t = await prisma.platform.tenant.findFirst({ where: { ownerEmail: email } });
  console.log('platform account:', acc ? { name: acc.name, role: acc.role, status: acc.status } : null);
  console.log('tenantUser:', tu);
  console.log('tenant (as owner):', t ? { id: t.id, planId: t.planId } : null);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });