// Multi-tenant Prisma access.
//   * the default client (schema "public") is the PLATFORM workspace: Alpha Auron's own data, the admin / owner / demo logins,
//     plus the registry tables (Tenant, TenantUser, Registration).
//   * every paying customer gets its own PostgreSQL schema (t_<id>) with a full copy of the tables, so their data is isolated.
// `prisma` below is a proxy: inside a request that belongs to a customer (see middleware/auth.js) every call
// (prisma.employee..., prisma.account...) goes to that customer's schema automatically, so no route needs changing.
const { AsyncLocalStorage } = require('async_hooks');
const { PrismaClient } = require('@prisma/client');

const base = new PrismaClient();
const als = new AsyncLocalStorage();

const TENANT_ID_RE = /^[a-z0-9]{8,40}$/;
const MAX_CLIENTS = Number(process.env.TENANT_CLIENT_CACHE) || 25;
const clients = new Map(); // tenantId -> extended client (small LRU)

const schemaOf = (id) => `t_${id}`;

function tenantUrl(id) {
  const u = new URL(process.env.DATABASE_URL);
  u.searchParams.set('schema', schemaOf(id));
  if (!u.searchParams.has('connection_limit')) u.searchParams.set('connection_limit', '2');
  return u.toString();
}

// every new login created inside a customer's workspace (owner, invited employee / partner / manager) is registered in the
// platform registry, so that the sign-in page can find the right workspace from the e-mail alone.
async function registerEmail(email, tenantId) {
  const e = String(email || '').trim().toLowerCase();
  if (!e) return;
  const row = await base.tenantUser.findUnique({ where: { email: e } });
  if (row && row.tenantId !== tenantId) {
    const err = new Error('This e-mail already belongs to another workspace. Please use a different e-mail address.');
    err.status = 409;
    throw err;
  }
  if (!row) await base.tenantUser.create({ data: { email: e, tenantId } });
}

function makeClient(id) {
  const raw = new PrismaClient({ datasources: { db: { url: tenantUrl(id) } } });
  return raw.$extends({
    query: {
      account: {
        async create({ args, query }) {
          await registerEmail(args.data && args.data.email, id);
          return query(args);
        },
        async upsert({ args, query }) {
          await registerEmail(args.create && args.create.email, id);
          return query(args);
        },
      },
    },
  });
}

function tenantClient(id) {
  if (!TENANT_ID_RE.test(String(id || ''))) throw new Error('Invalid workspace id.');
  let c = clients.get(id);
  if (c) {
    clients.delete(id);
    clients.set(id, c); // most recently used last
    return c;
  }
  c = makeClient(id);
  clients.set(id, c);
  if (clients.size > MAX_CLIENTS) {
    const oldest = clients.keys().next().value;
    const old = clients.get(oldest);
    clients.delete(oldest);
    old.$disconnect().catch(() => {});
  }
  return c;
}

const currentTenantId = () => {
  const s = als.getStore();
  return s ? s.tenantId : null;
};

// run fn with every `prisma.*` call pointing at the tenant's schema (tenantId null = platform)
const runInTenant = (tenantId, fn) => als.run({ tenantId: tenantId || null, client: tenantId ? tenantClient(tenantId) : null }, fn);

// NOTE: properties are attached to the proxy via a get-trap wrapper so `require('../db').platform` works
const api = {
  platform: base, schemaOf, tenantUrl, tenantClient, currentTenantId, runInTenant, TENANT_ID_RE,
};
module.exports = new Proxy(base, {
  get(_t, prop) {
    if (Object.prototype.hasOwnProperty.call(api, prop)) return api[prop];
    const s = als.getStore();
    const client = s && s.client ? s.client : base;
    const v = client[prop];
    return typeof v === 'function' ? v.bind(client) : v;
  },
});
