// One-off fix: node scripts/apply-plan.js owner@email.com growth monthly
require('dotenv').config();
const prisma = require('../src/db');
const { applyPlan, migrateLegacyAdmin } = require('../src/lib/tenants');

(async () => {
  const [email, planId, cycle = 'monthly'] = process.argv.slice(2);
  if (!email || !planId) throw new Error('Usage: node scripts/apply-plan.js owner@email.com growth monthly');
  let t = await prisma.platform.tenant.findUnique({ where: { ownerEmail: email.toLowerCase() } });
  if (!t) {
    const id = await migrateLegacyAdmin(email); // old platform login -> its own empty workspace
    if (id) t = { id };
  }
  if (!t) throw new Error('No customer workspace has this owner e-mail.');
  await applyPlan(t.id, { planId, cycle, paymentEmail: email.toLowerCase() });
  console.log(`Done: ${email} is now on the ${planId} (${cycle}) plan.`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
