// End-to-end checks of catalogue, search and cart against real MySQL, Redis and
// Elasticsearch. They create users and orders and toggle products, so use a
// disposable database only. See docs/CUSTOMER_API.md.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

if (process.env.SOUQHUB_TEST !== '1') {
  console.error('These tests write to the configured database. Set SOUQHUB_TEST=1 to confirm it is disposable.');
  process.exit(1);
}

const app = require('../app');
const pool = require('../config/phase2-db');
const { closeRedis } = require('../config/redis');
const { reindexAll, syncProduct } = require('../services/search.service');

let server, base, alice, bob, stocked;

async function call(method, path, { token, body, headers } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token && { Authorization: 'Bearer ' + token }),
      ...(body && { 'Content-Type': 'application/json' }), ...headers,
    },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, ...(await response.json()) };
}
const get = (path, token) => call('GET', path, { token });

async function customer(name) {
  const login = { email: `${name}-${randomUUID()}@example.com`, password: 'a long test password' };
  await call('POST', '/auth/register', { body: { ...login, firstName: name, lastName: 'Tester' } });
  const { accessToken } = await call('POST', '/auth/login', { body: login });
  assert.ok(accessToken);
  return accessToken;
}

const setActive = (id, active) =>
  pool.execute('UPDATE shopdb.products SET is_active=? WHERE id=CAST(? AS UNSIGNED)', [active, id]);

before(async () => {
  server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/api`;
  alice = await customer('Alice');
  bob = await customer('Bob');
  await reindexAll();
  const [rows] = await pool.query(
    `SELECT CAST(MIN(id) AS CHAR) AS id, store_id FROM shopdb.products
     WHERE is_active=1 AND stock_qty>100 GROUP BY store_id ORDER BY store_id LIMIT 3`
  );
  stocked = rows.map(row => row.id);
});

after(async () => {
  server.close();
  await Promise.all([pool.end(), closeRedis()]);
});

test('catalogue pages never repeat or skip a product', async () => {
  for (const sort of ['newest', 'price_asc', 'price_desc']) {
    const ids = [];
    let cursor = '';
    do {
      const page = await get(`/products?currency=JOD&category=Books&sort=${sort}&limit=7${cursor && '&cursor=' + cursor}`);
      assert.equal(page.status, 200);
      assert.ok(page.products.every(p => p.currency === 'JOD' && p.category === 'Books'));
      ids.push(...page.products.map(p => p.id));
      cursor = page.nextCursor;
    } while (cursor);
    const [[{ expected }]] = await pool.query(
      `SELECT COUNT(*) AS expected FROM shopdb.products p JOIN shopdb.stores s ON s.id=p.store_id
       WHERE p.is_active=1 AND p.category='Books' AND s.currency='JOD'`
    );
    assert.equal(ids.length, expected);
    assert.equal(new Set(ids).size, expected);
  }
});

test('catalogue filters by price within one currency and rejects bad input', async () => {
  const page = await get('/products?currency=USD&minPrice=20&maxPrice=30.50&sort=price_asc');
  const prices = page.products.map(p => Number(p.price));
  assert.ok(prices.length && prices.every(p => p >= 20 && p <= 30.5));
  assert.deepEqual(prices, prices.toSorted((a, b) => a - b));
  for (const bad of ['sort=price_asc', 'minPrice=5', 'limit=0', 'limit=1000', 'sort=drop', 'cursor=abc',
    'unknown=1', 'storeId=x', 'category=a&category=b', 'ids=1,x']) {
    const result = await get('/products?' + bad);
    assert.equal(result.status, 400, bad);
    assert.equal(result.error.code, 'INVALID_INPUT');
  }
  assert.equal((await get("/products?category=' OR 1=1 -- ")).products.length, 0);
});

test('product details hide missing and inactive products', async () => {
  const [id] = stocked;
  const { product } = await get('/products/' + id);
  assert.equal(product.id, id);
  assert.match(product.price, /^\d+\.\d\d$/);
  assert.ok(product.store.name);
  assert.equal((await get('/products/999999999')).status, 404);
  assert.equal((await get('/products/abc')).status, 400);
  await setActive(id, 0);
  try {
    assert.equal((await get('/products/' + id)).status, 404);
  } finally {
    await setActive(id, 1);
  }
});

test('search finds by word, prefix, typo, category and SKU', async () => {
  const titles = async q => (await get('/search/products?q=' + encodeURIComponent(q))).products.map(p => p.title);
  for (const q of ['yoga mat', 'yog', 'yogaa mat']) {
    const found = await titles(q);
    assert.ok(found.length && found.every(t => /yoga/i.test(t)), `${q}: ${found.slice(0, 3)}`);
  }
  const { product } = await get('/products/' + stocked[0]);
  const bySku = await get('/search/products?q=' + product.sku.toLowerCase());
  assert.equal(bySku.products[0].id, product.id);
  const garden = await get('/search/products?q=garden');
  assert.ok(garden.total > 0);
  const filtered = await get('/search/products?q=mug&currency=USD&sort=price_desc&maxPrice=40');
  const prices = filtered.products.map(p => Number(p.price));
  assert.ok(prices.length && prices.every(p => p <= 40));
  assert.deepEqual(prices, prices.toSorted((a, b) => b - a));
  assert.equal((await get('/search/products?q=zzzqqqxx')).total, 0);
  assert.equal((await get('/search/products?q=')).status, 400);
});

test('a deactivated product leaves search at once, and the index after sync', async () => {
  const [id] = stocked;
  const { product } = await get('/products/' + id);
  const find = () => get('/search/products?q=' + product.sku);
  await setActive(id, 0);
  try {
    const stale = await find();
    assert.equal(stale.total, 1, 'the index has not been told yet');
    assert.equal(stale.products.length, 0, 'but MySQL already removes it');
    assert.equal(await syncProduct(id), true);
    await new Promise(resolve => setTimeout(resolve, 1200));
    assert.equal((await find()).total, 0);
  } finally {
    await setActive(id, 1);
    await syncProduct(id);
  }
  await new Promise(resolve => setTimeout(resolve, 1200));
  assert.equal((await find()).products[0].id, id);
});

test('cart needs a customer and belongs to that customer', async () => {
  assert.equal((await get('/cart')).status, 401);
  assert.equal((await get('/cart', 'not-a-token')).status, 401);
  await call('POST', '/cart/items', { token: alice, body: { productId: stocked[0], quantity: 2 } });
  assert.equal((await get('/cart', alice)).cart.itemCount, 2);
  assert.equal((await get('/cart', bob)).cart.itemCount, 0);
});

test('cart adds, updates, removes and validates', async () => {
  const items = '/cart/items';
  const one = `${items}/${stocked[0]}`;
  let { cart } = await call('POST', items, { token: alice, body: { productId: stocked[0] } });
  assert.equal(cart.items[0].quantity, 3);
  ({ cart } = await call('PATCH', one, { token: alice, body: { quantity: 4 } }));
  const [line] = cart.items;
  assert.equal(line.quantity, 4);
  assert.equal(Number(line.lineTotal), Number((line.product.price * 4).toFixed(2)));
  assert.equal(cart.subtotals[0].amount, line.lineTotal);

  const tooMany = await call('PATCH', one, { token: alice, body: { quantity: 60000 } });
  assert.equal(tooMany.status, 409);
  assert.deepEqual(tooMany.error, { code: 'INSUFFICIENT_STOCK', available: line.product.stock });
  for (const body of [{ quantity: 0 }, { quantity: -1 }, { quantity: 1.5 }, { quantity: '2' }, {}, { quantity: 1, price: 1 }]) {
    assert.equal((await call('PATCH', one, { token: alice, body })).status, 400, JSON.stringify(body));
  }
  assert.equal((await call('POST', items, { token: alice, body: { productId: '999999999' } })).status, 409);
  assert.equal((await call('PATCH', `${items}/${stocked[1]}`, { token: alice, body: { quantity: 1 } })).status, 404);
  assert.equal((await call('DELETE', one, { token: alice })).cart.items.length, 0);
  assert.equal((await call('DELETE', one, { token: alice })).status, 404);
});

test('parallel adds are not lost and cannot pass the stock limit', async () => {
  const add = quantity => call('POST', '/cart/items', { token: bob, body: { productId: stocked[1], quantity } });
  await Promise.all(Array.from({ length: 20 }, () => add(1)));
  const { cart } = await get('/cart', bob);
  assert.equal(cart.items[0].quantity, 20);
  const { stock } = cart.items[0].product;
  const results = await Promise.all(Array.from({ length: 6 }, () => add(Math.floor(stock / 3))));
  assert.ok(results.some(r => r.error?.code === 'INSUFFICIENT_STOCK'));
  assert.ok((await get('/cart', bob)).cart.items[0].quantity <= stock);
  await call('DELETE', '/cart/items/' + stocked[1], { token: bob });
});

test('checkout clears purchased lines and keeps lines edited meanwhile', async () => {
  for (const productId of stocked) {
    await call('POST', '/cart/items', { token: alice, body: { productId, quantity: 2 } });
  }
  const { cart: snapshot } = await get('/cart', alice);
  assert.equal(snapshot.readyForCheckout, true);
  const before = snapshot.items.map(item => item.product.stock);

  const order = { token: alice, headers: { 'Idempotency-Key': randomUUID() }, body: {
    shippingCountry: 'PS', shippingCity: 'Nablus',
    items: snapshot.items.map(({ productId, quantity }) => ({ productId, quantity })),
  } };
  const placed = await call('POST', '/orders', order);
  assert.equal(placed.status, 201);
  assert.equal(placed.orders.length, 3, 'one order per store');
  const replay = await call('POST', '/orders', order);
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.orders.map(o => o.id), placed.orders.map(o => o.id));

  // Another tab edits one line between the snapshot and the cleanup.
  const kept = stocked[2];
  await call('PATCH', '/cart/items/' + kept, { token: alice, body: { quantity: 5 } });
  const items = snapshot.items.map(({ productId, revision }) => ({ productId, revision }));
  const { cart } = await call('POST', '/cart/purchased', { token: alice, body: { items } });
  assert.deepEqual(cart.items.map(i => [i.productId, i.quantity]), [[kept, 5]]);

  const { products } = await get('/products?ids=' + snapshot.items.map(i => i.productId).join(','));
  assert.deepEqual(products.map(p => p.stock), before.map(stock => stock - 2));
  const history = await get('/orders/my', alice);
  assert.equal(history.orders.length, 3);
  assert.equal((await get('/orders/' + placed.orders[0].id, bob)).status, 404);
});

test('cart marks products that became unavailable', async () => {
  const kept = stocked[2];
  await setActive(kept, 0);
  try {
    const { cart } = await get('/cart', alice);
    assert.equal(cart.items[0].issue, 'PRODUCT_UNAVAILABLE');
    assert.equal(cart.items[0].product, null);
    assert.equal(cart.readyForCheckout, false);
  } finally {
    await setActive(kept, 1);
  }
});
