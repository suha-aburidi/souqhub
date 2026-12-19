const { current } = require('../services/auth');

const roles = new Set(['customer', 'merchant', 'admin']);
const verified = new WeakMap();

function deny(res, status, code) {
  if (status === 401) res.set('WWW-Authenticate', 'Bearer');
  return res.status(status).json({ error: { code } });
}

function publish(req, context) {
  req.auth = Object.freeze(context);
  verified.set(req, req.auth);
}

async function authenticate(req, res, next) {
  res.set('Cache-Control', 'no-store');
  verified.delete(req);
  try {
    const user = await current(req.get('Authorization'));
    publish(req, { userId: user.id, role: user.role });
  } catch (err) {
    if (err.publicCode === 'UNAUTHORIZED') return deny(res, 401, 'UNAUTHORIZED');
    if (err.publicCode === 'ACCOUNT_DISABLED') return deny(res, 403, 'ACCOUNT_DISABLED');
    return deny(res, 500, 'INTERNAL_ERROR');
  }
  next();
}

function authorizeRoles(...allowed) {
  if (!allowed.length || allowed.some(role => !roles.has(role))) {
    throw new TypeError('Expected one or more customer, merchant or admin roles');
  }
  return (req, res, next) => {
    const identity = verified.get(req);
    if (!identity || req.auth !== identity) return deny(res, 401, 'UNAUTHORIZED');
    if (!allowed.includes(identity.role)) return deny(res, 403, 'FORBIDDEN');
    return next();
  };
}

const merchantOnly = authorizeRoles('merchant');

function requireMerchantStore(req, res, next) {
  return merchantOnly(req, res, async () => {
    const selected = req.get('X-Store-Id');
    if (!/^[1-9]\d{0,9}$/.test(selected) || Number(selected) > 4294967295) {
      return deny(res, 400, 'INVALID_STORE_ID');
    }
    const identity = verified.get(req);
    try {
      const pool = require('../config/phase2-db');
      const [[store]] = await pool.execute(
        `SELECT s.tenant_id AS tenantId, s.id AS storeId
         FROM souqhub_auth.merchant_store_access m
         JOIN souqhub_auth.users u ON u.id=m.user_id AND u.role=m.user_role
         JOIN shopdb.stores s ON s.id=m.store_id AND s.tenant_id=m.tenant_id
         JOIN shopdb.tenants t ON t.id=s.tenant_id
         WHERE m.user_id=CAST(? AS UNSIGNED) AND m.store_id=?
           AND u.role='merchant' AND u.status='active'`,
        [identity.userId, Number(selected)]
      );
      if (!store) return deny(res, 404, 'NOT_FOUND');
      publish(req, { ...identity, tenantId: store.tenantId, storeId: store.storeId });
    } catch {
      return deny(res, 500, 'INTERNAL_ERROR');
    }
    next();
  });
}

module.exports = { authenticate, authorizeRoles, requireMerchantStore };
