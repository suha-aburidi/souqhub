const express = require('express');
const { authenticate, authorizeRoles } = require('../middleware/authorization');
const { failure } = require('../services/auth');
const { checkout } = require('../services/checkout');
const { history, detail } = require('../services/orders');
const router = express.Router();

function requireValid(condition) {
  if (!condition) throw failure(400, 'INVALID_INPUT');
}

function id(value) {
  if (Number.isSafeInteger(value)) value = String(value);
  requireValid(typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) &&
    BigInt(value) <= 18446744073709551615n);
  return value;
}

function onlyKeys(obj, keys) {
  requireValid(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).every(k => keys.includes(k)));
}

function parseCart(body) {
  onlyKeys(body, ['items', 'shippingCountry', 'shippingCity']);
  requireValid(Array.isArray(body.items) && body.items.length > 0 && body.items.length <= 100);
  requireValid(typeof body.shippingCountry === 'string' && /^[A-Za-z]{2}$/.test(body.shippingCountry));
  let shippingCity = null;
  if (body.shippingCity !== undefined) {
    requireValid(typeof body.shippingCity === 'string');
    shippingCity = body.shippingCity.trim();
    requireValid(shippingCity && shippingCity.isWellFormed() && [...shippingCity].length <= 80 &&
      !/\p{Cc}/u.test(shippingCity));
  }
  const seen = new Set();
  const items = body.items.map(item => {
    onlyKeys(item, ['productId', 'quantity']);
    const productId = id(item.productId);
    requireValid(!seen.has(productId));
    seen.add(productId);
    const { quantity } = item;
    requireValid(Number.isInteger(quantity) && quantity >= 1 && quantity <= 65535);
    return { productId, quantity };
  });
  items.sort((a, b) => BigInt(a.productId) < BigInt(b.productId) ? -1 : 1);
  return { items, shippingCountry: body.shippingCountry.toUpperCase(), shippingCity };
}

router.use(authenticate, authorizeRoles('customer'));
router.post('/', express.json({ limit: '16kb' }), async (req, res) => {
  const key = req.get('Idempotency-Key');
  if (!key || !/^[A-Za-z0-9_-]{16,80}$/.test(key)) throw failure(400, 'INVALID_IDEMPOTENCY_KEY');
  const result = await checkout(req.auth.userId, key, parseCart(req.body));
  res.status(result.replayed ? 200 : 201).json(result);
});

router.get('/my', async (req, res) => {
  onlyKeys(req.query, ['limit', 'before']);
  const { limit = '20', before } = req.query;
  requireValid(typeof limit === 'string' && /^[1-9]\d?$/.test(limit) && Number(limit) <= 50);
  res.json(await history(req.auth.userId, Number(limit), before === undefined ? null : id(before)));
});

router.get('/:id', async (req, res) => {
  res.json(await detail(req.auth.userId, id(req.params.id)));
});

router.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND' } }));
router.use((err, req, res, next) => {
  if (err.publicCode) return res.status(err.status).json({ error: { code: err.publicCode } });
  if (err.status === 413) return res.status(413).json({ error: { code: 'BODY_TOO_LARGE' } });
  if (err.status >= 400 && err.status < 500) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
  res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
});

module.exports = router;
