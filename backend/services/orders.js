const { failure } = require('./auth');

const fields = `CAST(o.id AS CHAR) AS id, o.order_number AS orderNumber,
  o.store_id AS storeId, o.status, o.currency, o.subtotal, o.shipping_fee AS shippingFee,
  o.discount, o.total, o.item_count AS itemCount, DATE_FORMAT(o.created_at,'%Y-%m-%dT%H:%i:%s') AS createdAt`;

const owned = `FROM souqhub_auth.customer_store_links l
  JOIN shopdb.customers c ON c.id=l.customer_id AND c.store_id=l.store_id AND c.tenant_id=l.tenant_id
  JOIN shopdb.stores s ON s.id=c.store_id AND s.tenant_id=c.tenant_id
  JOIN shopdb.tenants t ON t.id=s.tenant_id
  JOIN shopdb.orders o ON o.customer_id=c.id AND o.store_id=s.id AND o.tenant_id=t.id`;

const scope = "l.user_id=CAST(? AS UNSIGNED) AND l.user_role='customer'";

async function summaries(db, userId, ids) {
  const marks = ids.map(() => 'CAST(? AS UNSIGNED)').join(',');
  const [orders] = await db.execute(
    `SELECT ${fields} ${owned} WHERE ${scope} AND o.id IN (${marks}) ORDER BY o.store_id FOR SHARE`,
    [userId, ...ids]
  );
  if (orders.length !== ids.length) throw failure(409, 'CUSTOMER_LINK_CONFLICT');
  return orders;
}

async function history(userId, limit, before) {
  const pool = require('../config/phase2-db');
  const [orders] = await pool.execute(
    `SELECT ${fields} ${owned} WHERE ${scope}
     ${before ? 'AND o.id < CAST(? AS UNSIGNED)' : ''}
     ORDER BY o.id DESC LIMIT ?`,
    [userId, ...(before ? [before] : []), limit + 1]
  );
  const more = orders.length > limit;
  if (more) orders.pop();
  return { orders, nextBefore: more ? orders.at(-1).id : null };
}

async function detail(userId, id) {
  const pool = require('../config/phase2-db');
  // One snapshot for both ownership and lines. Never join to current prices.
  const [rows] = await pool.execute(
    `SELECT ${fields}, o.shipping_city AS shippingCity, o.shipping_country AS shippingCountry,
       CAST(i.product_id AS CHAR) AS productId, i.quantity, i.unit_price AS unitPrice, i.line_total AS lineTotal
     ${owned}
     LEFT JOIN shopdb.order_items i ON i.order_id=o.id AND i.tenant_id=o.tenant_id
     WHERE ${scope} AND o.id=CAST(? AS UNSIGNED) ORDER BY i.id`, [userId, id]
  );
  if (!rows.length) throw failure(404, 'NOT_FOUND');
  const { productId, quantity, unitPrice, lineTotal, ...order } = rows[0];
  order.items = rows.filter(row => row.productId !== null).map(
    ({ productId, quantity, unitPrice, lineTotal }) => ({ productId, quantity, unitPrice, lineTotal })
  );
  return { order };
}

module.exports = { history, detail, summaries };
