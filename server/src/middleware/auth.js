const prisma = require('../db');
const { verifyToken } = require('../lib/tokens');
const { httpError } = require('../lib/errors');
const { runInTenant, TENANT_ID_RE } = require('../db');
const { splitToken } = require('../lib/tenantToken');
const { isDemoAccount } = require('../lib/tenants');

// Reads "Authorization: Bearer <jwt>", loads the account and rejects suspended / signed-out accounts.
// Reads "Authorization: Bearer <token>". A customer's token looks like  <tenantId>~<jwt>  : the rest of the request then runs
// against that customer's own database schema. Tokens without a prefix belong to the platform workspace.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const raw = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!raw) return next(httpError(401, 'Please sign in.'));
  const { tenantId, jwt } = splitToken(raw);
  if (tenantId && !TENANT_ID_RE.test(tenantId)) return next(httpError(401, 'Your session is no longer valid. Please sign in again.'));
  return runInTenant(tenantId, async () => {
    try {
      let payload;
      try {
        payload = verifyToken(jwt);
      } catch (err) {
        throw httpError(401, 'Your session has expired. Please sign in again.');
      }
      const account = await prisma.account.findUnique({ where: { id: payload.sub } });
      if (!account || account.status !== 'Active' || account.tokenVersion !== payload.tv) {
        throw httpError(401, 'Your session is no longer valid. Please sign in again.');
      }
      // a demo login is view-only and never reads or writes the platform's real data through the API
      if (!tenantId && account.role === 'admin' && isDemoAccount(account) && !/\/(auth|public)\//.test(req.originalUrl || '')) {
        throw httpError(403, 'The demo workspace is view-only.');
      }
      req.account = account;
      req.tenantId = tenantId;
      next();
    } catch (err) {
      next(err);
    }
  });
}

function requireAdmin(req, res, next) {
  if (!req.account || req.account.role !== 'admin') {
    return next(httpError(403, 'Admin access required.'));
  }
  return next();
}

// allow only the listed roles, e.g. requireRoles('admin', 'user')
const requireRoles = (...roles) => (req, res, next) => {
  if (!req.account || !roles.includes(req.account.role)) return next(httpError(403, 'You do not have access to this.'));
  return next();
};

module.exports = { requireAuth, requireAdmin, requireRoles };