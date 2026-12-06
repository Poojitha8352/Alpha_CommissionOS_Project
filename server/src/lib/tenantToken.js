// A customer's session token is "<tenantId>~<jwt>"; the platform's own tokens have no prefix.
const wrapToken = (tenantId, jwt) => (tenantId ? `${tenantId}~${jwt}` : jwt);
function splitToken(raw) {
  const i = String(raw).indexOf('~');
  return i > 0 ? { tenantId: raw.slice(0, i), jwt: raw.slice(i + 1) } : { tenantId: null, jwt: raw };
}
module.exports = { wrapToken, splitToken };
