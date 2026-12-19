const express = require('express');
const { authenticate, authorizeRoles } = require('../middleware/authorization');
const cart = require('../services/cart.service');
const { requireValid, onlyKeys, bigId, notFound, errorHandler } = require('../utils/http');
const router = express.Router();

function quantity(value) {
  requireValid(Number.isInteger(value) && value >= 1 && value <= cart.MAX_QUANTITY);
  return value;
}

// The cart owner is always the verified user. No route accepts a customer id.
router.use(authenticate, authorizeRoles('customer'), express.json({ limit: '16kb' }));

router.get('/', async (req, res) => {
  res.json({ cart: await cart.getCart(req.auth.userId) });
});

router.post('/items', async (req, res) => {
  onlyKeys(req.body, ['productId', 'quantity']);
  const { productId, quantity: amount = 1 } = req.body;
  res.json({ cart: await cart.addItem(req.auth.userId, bigId(productId), quantity(amount)) });
});

router.patch('/items/:id', async (req, res) => {
  onlyKeys(req.body, ['quantity']);
  res.json({ cart: await cart.setQuantity(req.auth.userId, bigId(req.params.id), quantity(req.body.quantity)) });
});

router.delete('/items/:id', async (req, res) => {
  res.json({ cart: await cart.removeItem(req.auth.userId, bigId(req.params.id)) });
});

// Called once POST /api/orders has confirmed the purchase.
router.post('/purchased', async (req, res) => {
  onlyKeys(req.body, ['items']);
  const { items } = req.body;
  requireValid(Array.isArray(items) && items.length > 0 && items.length <= cart.MAX_LINES);
  const lines = items.map(item => {
    onlyKeys(item, ['productId', 'revision']);
    return { productId: bigId(item.productId), revision: bigId(item.revision) };
  });
  res.json({ cart: await cart.clearPurchased(req.auth.userId, lines) });
});

router.use(notFound, errorHandler);
module.exports = router;
