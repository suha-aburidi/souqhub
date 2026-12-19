const { createHash, randomBytes } = require('node:crypto');
const { failure } = require('./auth');
const { transaction } = require('./transaction');
const { summaries } = require('./orders');

const money = cents => (cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');

async function insertedId(db) {
  const [[row]] = await db.query('SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
  return row.id;
}

async function customerFor(db, user, group, shippingCountry) {
  const { tenantId, storeId } = group;
  const [[link]] = await db.execute(
    `SELECT CAST(c.id AS CHAR) AS customerId FROM souqhub_auth.customer_store_links l
     LEFT JOIN shopdb.customers c ON c.id=l.customer_id AND c.tenant_id=l.tenant_id
       AND c.store_id=l.store_id AND c.tenant_id=?
     WHERE l.user_id=CAST(? AS UNSIGNED) AND l.store_id=? FOR SHARE`,
    [tenantId, user.id, storeId]
  );
  if (link) {
    if (!link.customerId) throw failure(409, 'CUSTOMER_LINK_CONFLICT');
    return link.customerId;
  }
  if ([...user.first_name].length > 60 || [...user.last_name].length > 60) {
    throw failure(409, 'CUSTOMER_NAME_TOO_LONG');
  }
  try {
    await db.execute(
      `INSERT INTO shopdb.customers
       (tenant_id,store_id,email,first_name,last_name,country_code,created_at)
       VALUES (?,?,?,?,?,?,UTC_TIMESTAMP())`,
      [tenantId, storeId, user.email, user.first_name, user.last_name, shippingCountry]
    );
    const customerId = await insertedId(db);
    await db.execute(
      `INSERT INTO souqhub_auth.customer_store_links (user_id,tenant_id,store_id,customer_id)
       VALUES (CAST(? AS UNSIGNED),?,?,CAST(? AS UNSIGNED))`,
      [user.id, tenantId, storeId, customerId]
    );
    return customerId;
  } catch (err) {
    if (err.errno !== 1062) throw err;
    // Another checkout may just have created a verified link. Never claim an email match.
    const [[winner]] = await db.execute(
      'SELECT 1 FROM souqhub_auth.customer_store_links WHERE user_id=CAST(? AS UNSIGNED) AND store_id=? FOR SHARE',
      [user.id, storeId]
    );
    if (winner) throw Object.assign(err, { retryCheckout: true });
    throw failure(409, 'CUSTOMER_LINK_CONFLICT');
  }
}

async function lockProducts(db, items) {
  const rows = [];
  for (const item of items) {
    const [[product]] = await db.execute(
      `SELECT p.tenant_id AS tenantId, p.store_id AS storeId, p.price, p.stock_qty, p.is_active, s.currency
       FROM shopdb.products p JOIN shopdb.stores s ON s.id=p.store_id AND s.tenant_id=p.tenant_id
       JOIN shopdb.tenants t ON t.id=s.tenant_id
       WHERE p.id=CAST(? AS UNSIGNED) FOR UPDATE OF p FOR SHARE OF s,t`,
      [item.productId]
    );
    rows.push({ item, product });
  }
  return rows;
}

function groupProducts(rows) {
  const groups = new Map();
  for (const { item, product } of rows) {
    if (!product || product.is_active !== 1 || product.price.startsWith('-')) {
      throw failure(409, 'PRODUCT_UNAVAILABLE');
    }
    if (product.stock_qty < item.quantity) throw failure(409, 'INSUFFICIENT_STOCK');
    const { tenantId, storeId, currency, price } = product;
    const group = groups.get(storeId) || { tenantId, storeId, currency, lines: [], cents: 0n, count: 0 };
    const cents = BigInt(price.replace('.', '')) * BigInt(item.quantity);
    group.cents += cents;
    group.count += item.quantity;
    if (group.cents > 999999999999n || group.count > 65535) throw failure(400, 'ORDER_LIMIT_EXCEEDED');
    group.lines.push({ ...item, price, lineTotal: money(cents) });
    groups.set(storeId, group);
  }
  return [...groups.values()].sort((a, b) => a.storeId - b.storeId);
}

async function createOrder(db, group, customerId, cart) {
  const { tenantId, storeId, currency, cents, count, lines } = group;
  const total = money(cents);
  await db.execute(
    `INSERT INTO shopdb.orders
     (tenant_id,store_id,customer_id,order_number,status,channel,currency,subtotal,total,item_count,
      shipping_city,shipping_country,created_at,updated_at)
     VALUES (?,?,CAST(? AS UNSIGNED),?,'pending','web',?,?,?,?,?,?,UTC_TIMESTAMP(),UTC_TIMESTAMP())`,
    [tenantId, storeId, customerId, randomBytes(12).toString('hex'), currency, total, total, count,
      cart.shippingCity, cart.shippingCountry]
  );
  const orderId = await insertedId(db);
  for (const line of lines) {
    const [result] = await db.execute(
      `UPDATE shopdb.products SET stock_qty=stock_qty-?
       WHERE id=CAST(? AS UNSIGNED) AND tenant_id=? AND store_id=? AND is_active=1 AND stock_qty>=?`,
      [line.quantity, line.productId, tenantId, storeId, line.quantity]
    );
    if (result.affectedRows !== 1) throw failure(409, 'INSUFFICIENT_STOCK');
    await db.execute(
      `INSERT INTO shopdb.order_items (tenant_id,order_id,product_id,quantity,unit_price,line_total)
       VALUES (?,CAST(? AS UNSIGNED),CAST(? AS UNSIGNED),?,?,?)`,
      [tenantId, orderId, line.productId, line.quantity, line.price, line.lineTotal]
    );
  }
  return orderId;
}

function checkout(userId, key, cart) {
  const digest = createHash('sha256').update(JSON.stringify(cart)).digest();
  return transaction(async db => {
    const [[user]] = await db.execute(
      'SELECT email,first_name,last_name,role,status FROM souqhub_auth.users WHERE id=CAST(? AS UNSIGNED) FOR SHARE',
      [userId]
    );
    if (!user || user.role !== 'customer') throw failure(403, 'FORBIDDEN');
    if (user.status !== 'active') throw failure(403, 'ACCOUNT_DISABLED');
    user.id = userId;

    // All prior reads are locking reads. Take the first consistent snapshot after
    // waiting for overlapping carts, before checking remaining stock on a replay.
    const rows = await lockProducts(db, cart.items);
    const [[receipt]] = await db.execute(
      'SELECT request_digest,order_ids FROM souqhub_auth.checkout_receipts WHERE user_id=CAST(? AS UNSIGNED) AND request_key=?',
      [userId, key]
    );
    if (receipt) {
      if (!digest.equals(receipt.request_digest)) throw failure(409, 'IDEMPOTENCY_CONFLICT');
      return { replayed: true, orders: await summaries(db, userId, receipt.order_ids) };
    }

    const ids = [];
    for (const group of groupProducts(rows)) {
      const customerId = await customerFor(db, user, group, cart.shippingCountry);
      ids.push(await createOrder(db, group, customerId, cart));
    }
    try {
      await db.execute(
        `INSERT INTO souqhub_auth.checkout_receipts (user_id,request_key,request_digest,order_ids)
         VALUES (CAST(? AS UNSIGNED),?,?,?)`, [userId, key, digest, JSON.stringify(ids)]
      );
    } catch (err) {
      // Disjoint baskets can race on the same key. Roll the loser back before rereading.
      if (err.errno === 1062) err.retryCheckout = true;
      throw err;
    }
    return { replayed: false, orders: await summaries(db, userId, ids) };
  });
}

module.exports = { checkout };
