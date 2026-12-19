const express = require('express');
const { searchProducts } = require('../services/search.service');
const { requireValid, onlyKeys, intParam, notFound, errorHandler } = require('../utils/http');
const { parseFilters, filterKeys } = require('../utils/productFilters');
const router = express.Router();

router.get('/products', async (req, res) => {
  onlyKeys(req.query, [...filterKeys, 'q', 'page']);
  const { q, page = '1' } = req.query;
  requireValid(typeof q === 'string' && q.trim() && q.length <= 100);
  res.json(await searchProducts({
    ...parseFilters(req.query, ['relevance', 'price_asc', 'price_desc']),
    q: q.trim(),
    page: intParam(page, 1, 10000),
  }));
});

router.use(notFound, errorHandler);
module.exports = router;
