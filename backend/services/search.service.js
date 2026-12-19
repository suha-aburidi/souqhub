const { failure } = require('./auth');
const es = require('../config/elasticsearch');
const { productsByIds } = require('./catalog.service');

const ALIAS = process.env.ELASTICSEARCH_PRODUCT_INDEX || 'souqhub-products';
const BATCH = 2000;
const MAX_WINDOW = 10000; // Elasticsearch default index.max_result_window

const definition = {
  settings: { number_of_shards: 1, number_of_replicas: 0 },
  mappings: {
    dynamic: 'strict',
    properties: {
      title: {
        type: 'text', analyzer: 'english',
        // "lap" should already find "laptop" while the shopper is typing.
        fields: { prefix: { type: 'text', analyzer: 'standard', index_prefixes: { min_chars: 2, max_chars: 12 } } },
      },
      category: { type: 'keyword', fields: { text: { type: 'text', analyzer: 'english' } } },
      sku: { type: 'keyword' },
      tenantId: { type: 'integer' },
      storeId: { type: 'long' },
      currency: { type: 'keyword' },
      price: { type: 'scaled_float', scaling_factor: 100 },
      createdAt: { type: 'date' },
    },
  },
};

// Stock is deliberately not indexed. Checkout changes it constantly and
// search results read it from MySQL instead.
const documentQuery = `SELECT CAST(p.id AS CHAR) AS id, p.title, p.category, p.sku,
    p.tenant_id AS tenantId, p.store_id AS storeId, s.currency, p.price,
    DATE_FORMAT(p.created_at,'%Y-%m-%dT%H:%i:%s') AS createdAt
  FROM shopdb.products p JOIN shopdb.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
  WHERE p.is_active=1`;

const pool = () => require('../config/phase2-db');

// Build a new index, then move the alias in one step. Searches keep using the
// old index until the new one is complete.
async function reindexAll() {
  const index = `${ALIAS}-${Date.now()}`;
  await es.indices.create({ index, ...definition });
  let indexed = 0;
  try {
    for (let last = '0'; ;) {
      const [rows] = await pool().execute(
        `${documentQuery} AND p.id>CAST(? AS UNSIGNED) ORDER BY p.id LIMIT ${BATCH}`, [last]
      );
      if (!rows.length) break;
      const result = await es.bulk({
        index,
        operations: rows.flatMap(({ id, ...doc }) => [{ index: { _id: id } }, doc]),
      }, { requestTimeout: 60000 });
      if (result.errors) {
        throw new Error(JSON.stringify(result.items.find(item => item.index.error).index.error));
      }
      indexed += rows.length;
      last = rows.at(-1).id;
    }
    await es.indices.refresh({ index });
  } catch (err) {
    await es.indices.delete({ index }).catch(() => {});
    throw err;
  }
  const previous = Object.keys(await es.indices.getAlias({ name: ALIAS }, { ignore: [404] }))
    .filter(name => name.startsWith(`${ALIAS}-`));
  await es.indices.updateAliases({
    actions: [
      ...previous.map(name => ({ remove_index: { index: name } })),
      { add: { index, alias: ALIAS } },
    ],
  });
  return { index, indexed };
}

// For merchant code: call after the MySQL transaction has committed. It reads
// the committed row itself, so callers pass only the id. It never throws,
// because a search outage must not fail a saved product change.
async function syncProduct(productId) {
  try {
    const [[row]] = await pool().execute(`${documentQuery} AND p.id=CAST(? AS UNSIGNED)`, [String(productId)]);
    if (row) {
      const { id, ...document } = row;
      // require_alias stops Elasticsearch creating an unmapped index by accident.
      await es.index({ index: ALIAS, id, document, require_alias: true });
    } else {
      await es.delete({ index: ALIAS, id: String(productId) }, { ignore: [404] });
    }
    return true;
  } catch (err) {
    console.error(`Search sync failed for product ${productId}:`, err.message);
    return false;
  }
}

async function searchProducts({ q, page, limit, sort, category, storeId, currency, minPrice, maxPrice }) {
  if (page * limit > MAX_WINDOW) throw failure(400, 'INVALID_INPUT');
  const filter = [];
  if (storeId) filter.push({ term: { storeId } });
  if (currency) filter.push({ term: { currency } });
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.push({ range: { price: { gte: minPrice, lte: maxPrice } } });
  }
  let result;
  try {
    result = await es.search({
      index: ALIAS,
      from: (page - 1) * limit,
      size: limit,
      _source: false,
      track_total_hits: true,
      query: {
        bool: {
          filter,
          minimum_should_match: 1,
          should: [
            { match: { title: { query: q, operator: 'and', boost: 4 } } },
            { match_bool_prefix: { 'title.prefix': { query: q, operator: 'and', boost: 2 } } },
            { multi_match: { query: q, type: 'cross_fields', operator: 'and', fields: ['title^2', 'category.text'] } },
            { match: { title: { query: q, operator: 'and', fuzziness: 'AUTO', prefix_length: 1, boost: 0.5 } } },
            { term: { sku: { value: q.toUpperCase(), boost: 10 } } },
          ],
        },
      },
      // post_filter keeps the other categories visible in the filter counts.
      post_filter: category ? { term: { category } } : undefined,
      aggs: { categories: { terms: { field: 'category', size: 50 } } },
      sort: sort === 'relevance' ? ['_score', { createdAt: 'desc' }]
        : [{ price: sort === 'price_asc' ? 'asc' : 'desc' }, { createdAt: 'desc' }],
    });
  } catch (err) {
    console.error('Search:', err.message);
    throw failure(503, 'SEARCH_UNAVAILABLE');
  }
  // Elasticsearch ranks, MySQL decides. A product deactivated a moment ago is
  // dropped here even if the index has not caught up, and prices are current.
  const products = await productsByIds(result.hits.hits.map(hit => hit._id));
  const total = result.hits.total.value;
  return {
    products, total, page, limit,
    hasMore: page * limit < Math.min(total, MAX_WINDOW),
    facets: {
      categories: result.aggregations.categories.buckets.map(b => ({ name: b.key, products: b.doc_count })),
    },
  };
}

module.exports = { searchProducts, syncProduct, reindexAll, ALIAS };
