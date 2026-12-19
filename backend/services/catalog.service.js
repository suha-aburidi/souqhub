const { failure } = require('./auth');

const fields = `CAST(p.id AS CHAR) AS id, p.sku, p.title, p.category, p.price,
  p.stock_qty AS stock, p.store_id AS storeId, s.name AS storeName, s.slug AS storeSlug, s.currency,
  DATE_FORMAT(p.created_at,'%Y-%m-%dT%H:%i:%s') AS createdAt`;

// Matching tenant_id on both sides keeps a mis-assigned row out of the storefront.
const source = `FROM shopdb.products p
  JOIN shopdb.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id`;

const sorts = {
  newest: { column: 'p.created_at', cursor: "DATE_FORMAT(p.created_at,'%Y-%m-%d %H:%i:%s')", direction: 'DESC' },
  price_asc: { column: 'p.price', cursor: 'CAST(p.price AS CHAR)', direction: 'ASC' },
  price_desc: { column: 'p.price', cursor: 'CAST(p.price AS CHAR)', direction: 'DESC' },
};

const pool = () => require('../config/phase2-db');

function view(row) {
  const { storeId, storeName, storeSlug, currency, stock, cursorValue, ...product } = row;
  return {
    ...product,
    currency,
    stock: Math.max(0, stock),
    inStock: stock > 0,
    store: { id: storeId, name: storeName, slug: storeSlug },
  };
}

function encodeCursor(sort, row) {
  return Buffer.from(JSON.stringify([sort, row.cursorValue, row.id])).toString('base64url');
}

function decodeCursor(sort, cursor) {
  try {
    const [savedSort, value, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    const shape = sort === 'newest' ? /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/ : /^-?\d{1,8}\.\d\d$/;
    if (savedSort === sort && shape.test(value) && /^[1-9]\d{0,19}$/.test(id)) return { value, id };
  } catch {
    // Fall through to the same error as a well-formed but foreign cursor.
  }
  throw failure(400, 'INVALID_INPUT');
}

// Keyset pagination: the cost of a page does not grow with how deep it is.
async function listProducts({ sort, limit, cursor, category, storeId, currency, minPrice, maxPrice }) {
  const { column, cursor: cursorField, direction } = sorts[sort];
  const where = ['p.is_active=1'];
  const params = [];
  const add = (sql, ...values) => { where.push(sql); params.push(...values); };
  if (category) add('p.category=?', category);
  if (storeId) add('p.store_id=?', storeId);
  if (currency) add('s.currency=?', currency);
  if (minPrice !== undefined) add('p.price>=CAST(? AS DECIMAL(10,2))', minPrice);
  if (maxPrice !== undefined) add('p.price<=CAST(? AS DECIMAL(10,2))', maxPrice);
  if (cursor) {
    const { value, id } = decodeCursor(sort, cursor);
    const type = sort === 'newest' ? 'DATETIME' : 'DECIMAL(10,2)';
    const op = direction === 'DESC' ? '<' : '>';
    add(`(${column}${op}CAST(? AS ${type}) OR (${column}=CAST(? AS ${type}) AND p.id${op}CAST(? AS UNSIGNED)))`,
      value, value, id);
  }
  const [rows] = await pool().query(
    `SELECT ${fields}, ${cursorField} AS cursorValue ${source}
     WHERE ${where.join(' AND ')} ORDER BY ${column} ${direction}, p.id ${direction} LIMIT ?`,
    [...params, limit + 1]
  );
  const more = rows.length > limit;
  if (more) rows.pop();
  return { products: rows.map(view), nextCursor: more ? encodeCursor(sort, rows.at(-1)) : null };
}

// Active products for the given ids, in the order requested. Missing ids are omitted.
async function productsByIds(ids) {
  if (!ids.length) return [];
  const [rows] = await pool().query(
    `SELECT ${fields} ${source} WHERE p.is_active=1 AND p.id IN (${ids.map(() => 'CAST(? AS UNSIGNED)').join(',')})`,
    ids
  );
  const found = new Map(rows.map(row => [row.id, view(row)]));
  return ids.map(id => found.get(id)).filter(Boolean);
}

async function getProduct(id) {
  const [product] = await productsByIds([id]);
  if (!product) throw failure(404, 'NOT_FOUND');
  return product;
}

async function listFilters() {
  const [rows] = await pool().query(
    `SELECT p.category, s.id, s.name, s.slug, s.currency, COUNT(*) AS products
     ${source} WHERE p.is_active=1 GROUP BY p.category, s.id, s.name, s.slug, s.currency`
  );
  const categories = new Map();
  const stores = new Map();
  for (const { category, products, ...store } of rows) {
    categories.set(category, (categories.get(category) || 0) + products);
    const entry = stores.get(store.id) || { ...store, products: 0 };
    entry.products += products;
    stores.set(store.id, entry);
  }
  return {
    categories: [...categories].map(([name, products]) => ({ name, products }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    stores: [...stores.values()].sort((a, b) => b.products - a.products || a.id - b.id),
    currencies: [...new Set([...stores.values()].map(store => store.currency))].sort(),
  };
}

module.exports = { listProducts, productsByIds, getProduct, listFilters, sortNames: Object.keys(sorts) };
