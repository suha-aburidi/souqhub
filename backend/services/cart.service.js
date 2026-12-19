const { failure } = require('./auth');
const { redis } = require('../config/redis');
const { productsByIds } = require('./catalog.service');

const MAX_LINES = 100;      // POST /api/orders accepts at most 100 products
const MAX_QUANTITY = 65535; // and at most 65535 units per product
const TTL_SECONDS = 30 * 24 * 60 * 60;

// One hash per customer. Field = product id, value = "quantity:revision".
// "_rev" is a counter. Every change gives its line a new revision, so the
// cleanup after checkout can tell a purchased line from one edited since.
const key = userId => `souqhub:cart:${userId}`;

// Scripts run atomically in Redis, so two tabs cannot lose each other's update.
const WRITE = `
local line = redis.call('HGET', KEYS[1], ARGV[1])
local quantity = tonumber(ARGV[2])
if ARGV[3] == 'add' then
  if line then
    quantity = quantity + tonumber(string.match(line, '^%d+'))
  elseif redis.call('HLEN', KEYS[1]) - redis.call('HEXISTS', KEYS[1], '_rev') >= tonumber(ARGV[5]) then
    return 'CART_FULL'
  end
elseif not line then
  return 'NOT_FOUND'
end
if quantity > tonumber(ARGV[4]) then return 'INSUFFICIENT_STOCK' end
local revision = redis.call('HINCRBY', KEYS[1], '_rev', 1)
redis.call('HSET', KEYS[1], ARGV[1], quantity .. ':' .. revision)
redis.call('EXPIRE', KEYS[1], ARGV[6])
return 'OK'`;

const CLEAR_PURCHASED = `
local removed = 0
for i = 1, #ARGV, 2 do
  local line = redis.call('HGET', KEYS[1], ARGV[i])
  if line and string.match(line, ':(%d+)$') == ARGV[i + 1] then
    removed = removed + redis.call('HDEL', KEYS[1], ARGV[i])
  end
end
return removed`;

async function store(work) {
  try {
    return await work(await redis());
  } catch (err) {
    console.error('Cart store:', err.code || err.message);
    throw failure(503, 'CART_UNAVAILABLE');
  }
}

const cents = price => BigInt(price.replace('.', ''));
const money = value => `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;

// Redis holds only ids and quantities. Title, price and stock are read from
// MySQL on every request, so the cart can never show a stale price as current.
async function getCart(userId) {
  const saved = await store(client => client.hGetAll(key(userId)));
  const lines = Object.entries(saved).filter(([field]) => field !== '_rev').map(([productId, value]) => {
    const [quantity, revision] = value.split(':');
    return { productId, quantity: Number(quantity), revision };
  }).sort((a, b) => (BigInt(a.productId) < BigInt(b.productId) ? -1 : 1));

  const products = new Map((await productsByIds(lines.map(line => line.productId))).map(p => [p.id, p]));
  const subtotals = new Map();
  const items = lines.map(line => {
    const product = products.get(line.productId) || null;
    const issue = !product ? 'PRODUCT_UNAVAILABLE' : product.stock < line.quantity ? 'INSUFFICIENT_STOCK' : null;
    let lineTotal = null;
    if (product) {
      const total = cents(product.price) * BigInt(line.quantity);
      lineTotal = money(total);
      subtotals.set(product.currency, (subtotals.get(product.currency) || 0n) + total);
    }
    return { ...line, product, lineTotal, issue };
  });
  return {
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    // Never add different currencies together.
    subtotals: [...subtotals].map(([currency, total]) => ({ currency, amount: money(total) })),
    readyForCheckout: items.length > 0 && items.every(item => !item.issue),
  };
}

async function write(userId, productId, quantity, mode) {
  const [product] = await productsByIds([productId]);
  if (!product) throw failure(409, 'PRODUCT_UNAVAILABLE');
  const max = Math.min(product.stock, MAX_QUANTITY);
  const result = await store(client => client.eval(WRITE, {
    keys: [key(userId)],
    arguments: [productId, String(quantity), mode, String(max), String(MAX_LINES), String(TTL_SECONDS)],
  }));
  if (result === 'INSUFFICIENT_STOCK') {
    throw Object.assign(failure(409, result), { details: { available: max } });
  }
  if (result !== 'OK') throw failure(result === 'NOT_FOUND' ? 404 : 409, result);
  return getCart(userId);
}

const addItem = (userId, productId, quantity) => write(userId, productId, quantity, 'add');
const setQuantity = (userId, productId, quantity) => write(userId, productId, quantity, 'set');

async function removeItem(userId, productId) {
  const removed = await store(client => client.hDel(key(userId), productId));
  if (!removed) throw failure(404, 'NOT_FOUND');
  return getCart(userId);
}

// Compare-and-clear: a line added to or edited after the checkout snapshot stays.
async function clearPurchased(userId, lines) {
  await store(client => client.eval(CLEAR_PURCHASED, {
    keys: [key(userId)],
    arguments: lines.flatMap(({ productId, revision }) => [productId, revision]),
  }));
  return getCart(userId);
}

module.exports = { getCart, addItem, setQuantity, removeItem, clearPurchased, MAX_LINES, MAX_QUANTITY };
