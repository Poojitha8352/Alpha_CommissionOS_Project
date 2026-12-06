// Undo a wrongly created workspace for a platform login:  node scripts/restore-admin.js someone@alphaauron.com
// (removes the e-mail -> workspace link and the empty workspace; the original platform login works again)
require('dotenv').config();
const prisma = require('../src/db');

(async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!email) throw new Error('Usage: node scripts/restore-admin.js someone@alphaauron.com');
  const row = await prisma.platform.tenantUser.findUnique({ where: { email } });
  if (!row) throw new Error('This e-mail is not linked to a workspace.');
  const t = await prisma.platform.tenant.findUnique({ where: { id: row.tenantId } });
  if (t && t.ownerEmail !== email) throw new Error('This e-mail is a member of another owner\'s workspace; nothing changed.');
  await prisma.platform.tenantUser.deleteMany({ where: { tenantId: row.tenantId } });
  await prisma.platform.tenant.deleteMany({ where: { id: row.tenantId } });
  await prisma.platform.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${prisma.schemaOf(row.tenantId)}" CASCADE`);
  console.log(`Restored: ${email} uses the platform workspace again.`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
