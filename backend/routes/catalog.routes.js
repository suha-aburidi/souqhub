const express = require('express');
const catalog = require('../services/catalog.service');
const { requireValid, onlyKeys, bigId, notFound, errorHandler } = require('../utils/http');
const { parseFilters, filterKeys } = require('../utils/productFilters');
const router = express.Router();

router.get('/', async (req, res) => {
  if (req.query.ids !== undefined) {
    onlyKeys(req.query, ['ids']);
    requireValid(typeof req.query.ids === 'string');
    const ids = [...new Set(req.query.ids.split(',').map(bigId))];
    requireValid(ids.length <= 100);
    return res.json({ products: await catalog.productsByIds(ids), nextCursor: null });
  }
  onlyKeys(req.query, [...filterKeys, 'cursor']);
  const { cursor } = req.query;
  requireValid(cursor === undefined || (typeof cursor === 'string' && cursor.length <= 200));
  res.json(await catalog.listProducts({ ...parseFilters(req.query, catalog.sortNames), cursor }));
});

// Must stay above /:id.
router.get('/filters', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json(await catalog.listFilters());
});

router.get('/:id', async (req, res) => {
  res.json({ product: await catalog.getProduct(bigId(req.params.id)) });
});

router.use(notFound, errorHandler);
module.exports = router;
