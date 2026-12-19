const { failure } = require('../services/auth');

function requireValid(condition) {
  if (!condition) throw failure(400, 'INVALID_INPUT');
}

function onlyKeys(obj, keys) {
  requireValid(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).every(key => keys.includes(key)));
}

// BIGINT UNSIGNED identifiers travel as decimal strings, as in the Orders API.
function bigId(value) {
  if (Number.isSafeInteger(value)) value = String(value);
  requireValid(typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) &&
    BigInt(value) <= 18446744073709551615n);
  return value;
}

function intParam(value, min, max) {
  requireValid(typeof value === 'string' && /^\d{1,10}$/.test(value) &&
    Number(value) >= min && Number(value) <= max);
  return Number(value);
}

function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND' } });
}

// Same error envelope as the auth and orders routers.
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.publicCode) {
    return res.status(err.status).json({ error: { code: err.publicCode, ...err.details } });
  }
  if (err.status === 413) return res.status(413).json({ error: { code: 'BODY_TOO_LARGE' } });
  if (err.status >= 400 && err.status < 500) {
    return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
  }
  console.error(req.method, req.baseUrl + req.path, err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
}

module.exports = { requireValid, onlyKeys, bigId, intParam, notFound, errorHandler };
