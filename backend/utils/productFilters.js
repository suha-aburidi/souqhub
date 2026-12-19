const { requireValid, intParam } = require('./http');

const keys = ['category', 'storeId', 'currency', 'minPrice', 'maxPrice', 'sort', 'limit'];

function price(value) {
  requireValid(typeof value === 'string' && /^\d{1,8}(\.\d{1,2})?$/.test(value));
  return value;
}

// Filters shared by the MySQL catalogue and the Elasticsearch search.
function parseFilters(query, sorts) {
  const { category, storeId, currency, minPrice, maxPrice, sort = sorts[0], limit = '24' } = query;
  const filters = { sort, limit: intParam(limit, 1, 60) };
  requireValid(sorts.includes(sort));
  if (category !== undefined) {
    requireValid(typeof category === 'string' && category.trim() && category.length <= 60);
    filters.category = category.trim();
  }
  if (storeId !== undefined) filters.storeId = intParam(storeId, 1, 4294967295);
  if (currency !== undefined) {
    requireValid(typeof currency === 'string' && /^[A-Z]{3}$/.test(currency));
    filters.currency = currency;
  }
  if (minPrice !== undefined) filters.minPrice = price(minPrice);
  if (maxPrice !== undefined) filters.maxPrice = price(maxPrice);
  requireValid(!(minPrice && maxPrice) || Number(minPrice) <= Number(maxPrice));
  // Stores sell in different currencies. Comparing 20 JOD with 20 USD is
  // meaningless, so price rules need one currency (a store has exactly one).
  const usesPrice = minPrice !== undefined || maxPrice !== undefined || sort.startsWith('price');
  requireValid(!usesPrice || filters.currency || filters.storeId);
  return filters;
}

module.exports = { parseFilters, filterKeys: keys };
