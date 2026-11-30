const config = require('./config');
const prisma = require('./db');
const { createApp } = require('./app');
const { seedIfEmpty, ensureAdminAccount } = require('./lib/seed-lib');
const { hashPassword } = require('./lib/accounts');

// Manager portal login (frontend: default login page). The manager is an "admin" role account, so the existing
// /auth/login (portal "admin") accepts it. Override with MANAGER_EMAIL / MANAGER_PASSWORD / MANAGER_NAME in .env.
async function ensureManagerAccount(db) {
  const email = String(process.env.MANAGER_EMAIL || 'krish@alphaauron.com').trim().toLowerCase();
  const password = process.env.MANAGER_PASSWORD || 'Krish@123';
  const name = process.env.MANAGER_NAME || 'Krish';
  const passwordHash = await hashPassword(password);
  const existing = await db.account.findUnique({ where: { email } });
  if (!existing) {
    await db.account.create({ data: { name, email, role: 'admin', provider: 'Email', passwordHash } });
    return { email, created: true };
  }
  // NOTE: tokenVersion is NOT incremented here. Bumping it on every server start signed the manager out
  // (every saved token became invalid, so /contact, /auth/me ... returned 401 "session no longer valid").
  await db.account.update({
    where: { id: existing.id },
    data: { passwordHash, role: 'admin', status: 'Active' },
  });
  return { email, created: false };
}

async function main() {
  await prisma.$connect();
  const admin = await ensureAdminAccount(prisma);
  if (admin) console.log(`[setup] Admin account created: ${admin.email}`);
  const manager = await ensureManagerAccount(prisma);
  console.log(`[setup] Manager account ${manager.created ? 'created' : 'verified'}: ${manager.email}`);
  if (config.autoSeed && (await seedIfEmpty(prisma))) console.log('[setup] Empty database detected — demo data loaded.');

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`Auron CommissionOS API listening on http://localhost:${config.port}`);
  });

  const shutdown = async () => {
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(async (err) => {
  console.error('Failed to start server:', err);
  await prisma.$disconnect();
  process.exit(1);
});