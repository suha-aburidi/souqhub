const pool = require("../config/db");

const scope = "o.tenant_id = ? AND o.store_id = ?";
const customer = "CONCAT(c.first_name, ' ', c.last_name)";
const joinCustomer = `LEFT JOIN customers c ON c.id = o.customer_id
  AND c.store_id = o.store_id AND c.tenant_id = o.tenant_id`;
const fields = `CAST(o.id AS CHAR) AS id, o.order_number, o.status, o.channel,
  o.currency, o.total, o.item_count, o.shipping_city, o.shipping_country,
  DATE_FORMAT(o.created_at,'%Y-%m-%d %H:%i:%s') AS created_at, ${customer} AS customer`;
const paid = "o.status IN ('paid','fulfilled','shipped','delivered')";

function filters({tenantId, storeId}, {from, to, status, q, currency}) {
  const parts = [scope];
  const args = [tenantId, storeId];
  if (from) { parts.push("o.created_at >= ?"); args.push(from); }
  if (to) { parts.push("o.created_at < DATE_ADD(?, INTERVAL 1 DAY)"); args.push(to); }
  if (status) { parts.push("o.status = ?"); args.push(status); }
  if (currency) { parts.push("o.currency = ?"); args.push(currency); }
  if (q) {
    parts.push(`(LOCATE(?,o.order_number) OR LOCATE(?,o.shipping_city) OR LOCATE(?,${customer}))`);
    args.push(q,q,q);
  }
  return { where:parts.join(" AND "), args };
}

// Use one snapshot for counts, detail rows and aggregates.
async function snapshot(read) {
  const db = await pool.getConnection();
  try {
    await db.query("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY");
    const result = await read(db);
    await db.commit();
    return result;
  } catch (err) {
    await db.rollback();
    throw err;
  } finally {
    db.release();
  }
}

function listOrders(auth, options) {
  const {page,limit,q} = options;
  const {where,args} = filters(auth,options);
  return snapshot(async db => {
    const [[{total}]] = await db.execute(
      `SELECT COUNT(*) AS total FROM orders o ${q ? joinCustomer : ""} WHERE ${where}`, args);
    const [orders] = await db.execute(
      `SELECT ${fields} FROM orders o ${joinCustomer} WHERE ${where}
       ORDER BY o.created_at DESC,o.id DESC LIMIT ? OFFSET ?`,
      [...args, String(limit), String((page-1)*limit)]);
    return {orders,total,page,limit};
  });
}

function orderDetails({tenantId,storeId},id) {
  return snapshot(async db => {
    const args = [tenantId,storeId,id];
    const [[order]] = await db.execute(
      `SELECT ${fields},o.subtotal,o.shipping_fee,o.discount
       FROM orders o ${joinCustomer} WHERE ${scope} AND o.id = ?`, args);
    if (!order) return null;
    const [items] = await db.execute(
      `SELECT CAST(i.product_id AS CHAR) AS product_id,p.title,p.sku,
       i.quantity,i.unit_price,i.line_total FROM orders o
       JOIN order_items i ON i.order_id=o.id AND i.tenant_id=o.tenant_id
       LEFT JOIN products p ON p.id=i.product_id AND p.tenant_id=o.tenant_id AND p.store_id=o.store_id
       WHERE ${scope} AND o.id=? ORDER BY i.id`, args);
    return {...order,items};
  });
}

async function changeStatus({tenantId,storeId},id,expected,status) {
  const args = [tenantId,storeId,id];
  const [result] = await pool.execute(
    `UPDATE orders SET status=?, updated_at=NOW()
     WHERE tenant_id=? AND store_id=? AND id=? AND status=?`, [status,...args,expected]);
  if (result.affectedRows) return {id,status};
  const [rows] = await pool.execute("SELECT id FROM orders o WHERE "+scope+" AND o.id=?",args);
  return rows.length ? {conflict:true} : null;
}

function sales(auth, options) {
  return snapshot(async db => {
    const [[store]] = await db.execute(
      "SELECT currency FROM stores WHERE tenant_id=? AND id=?", [auth.tenantId,auth.storeId]);
    if (!store) return null;
    const currency = options.currency || store.currency;
    const {where,args} = filters(auth,{...options,currency});
    const [groups] = await db.execute(
      `SELECT DATE_FORMAT(o.created_at,'%Y-%m-%d') AS day_key,o.status,COUNT(*) AS n,
        SUM(IF(${paid},o.total,0)) AS revenue,
        SUM(IF(o.status='refunded',o.total,0)) AS refunds
       FROM orders o WHERE ${where} GROUP BY day_key,o.status ORDER BY day_key`,args);
    const [top] = await db.execute(
      `SELECT p.title,p.sku,CAST(SUM(i.quantity) AS UNSIGNED) AS units
       FROM orders o JOIN order_items i ON i.order_id=o.id AND i.tenant_id=o.tenant_id
       JOIN products p ON p.id=i.product_id AND p.tenant_id=o.tenant_id AND p.store_id=o.store_id
       WHERE ${where} AND ${paid} GROUP BY p.id,p.title,p.sku ORDER BY units DESC,p.id LIMIT 5`,args);
    const counts = {};
    const days = new Map();
    let count=0, cents=0, refunded=0;
    for (const row of groups) {
      const date = row.day_key;
      const day = days.get(date) || {date,orders:0,sales:0,refunds:0};
      const amount = Math.round(Number(row.revenue)*100);
      const refund = Math.round(Number(row.refunds)*100);
      day.orders += row.n;
      day.sales += amount;
      day.refunds += refund;
      days.set(date,day);
      count += row.n;
      cents += amount;
      refunded += refund;
      counts[row.status] = (counts[row.status] || 0)+row.n;
    }
    const paidCount = ['paid','fulfilled','shipped','delivered'].reduce((n,s)=>n+(counts[s]||0),0);
    return {currency,count,counts,revenue:cents/100,refunds:refunded/100,
      average:paidCount ? Math.round(cents/paidCount)/100 : 0,top,
      days:[...days.values()].map(d=>({...d,sales:d.sales/100,refunds:d.refunds/100}))};
  });
}

// Keep the dashboard independent of the best-seller join and the paginated catalogue.
function dashboard({tenantId, storeId}) {
  return snapshot(async db => {
    const args = [tenantId, storeId];
    const [[store]] = await db.execute(
      "SELECT currency FROM stores WHERE tenant_id=? AND id=?", args);
    if (!store) return null;
    const [[inventory]] = await db.execute(
      `SELECT COUNT(*) AS active, COUNT(CASE WHEN stock_qty<=5 THEN 1 END) AS low
       FROM products WHERE tenant_id=? AND store_id=? AND is_active=1`, args);
    const [alerts] = await db.execute(
      `SELECT id, title, category, sku, price, stock_qty FROM products
       WHERE tenant_id=? AND store_id=? AND is_active=1 AND stock_qty<=5
       ORDER BY stock_qty,id LIMIT 6`, args);
    const [days] = await db.execute(
      `SELECT CAST(d AS CHAR) AS date, orders, sales FROM (
         SELECT DATE(o.created_at) AS d, COUNT(*) AS orders,
                SUM(IF(${paid},o.total,0)) AS sales
         FROM orders o WHERE ${scope} AND o.currency=?
         GROUP BY d
       ) AS daily ORDER BY d`, [...args, store.currency]);
    return { ...inventory, alerts, currency:store.currency,
      days:days.map(d => ({...d, sales:Number(d.sales)})) };
  });
}

module.exports = { listOrders, orderDetails, changeStatus, sales, dashboard };
