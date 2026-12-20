const db = require("../config/phase2-db");
const monitoring = require("./monitoring.service");

async function getDashboard() {
  const [[statistics]] = await db.execute(`
    SELECT
      (
        SELECT COUNT(*)
        FROM souqhub_auth.users
        WHERE role = 'merchant'
      ) AS merchants,

      (
        SELECT COUNT(*)
        FROM shopdb.products
      ) AS products,

      (
        SELECT COUNT(*)
        FROM shopdb.orders
      ) AS orders,

      (
        SELECT COUNT(*)
        FROM shopdb.customers
      ) AS customers
  `);

  const weeklyOrders = await getWeeklyOrders();

  return {
    statistics,
    weeklyOrders,
  };
}

async function getWeeklyOrders() {
  const [rows] = await db.execute(`
    WITH RECURSIVE days AS (
      SELECT CURRENT_DATE - INTERVAL 6 DAY AS day

      UNION ALL

      SELECT day + INTERVAL 1 DAY
      FROM days
      WHERE day < CURRENT_DATE
    )

    SELECT
      DATE_FORMAT(d.day, '%Y-%m-%d') AS date,
      DATE_FORMAT(d.day, '%a') AS day,
      COALESCE(o.orders, 0) AS orders

    FROM days d

    LEFT JOIN (
      SELECT
        DATE(created_at) AS order_date,
        COUNT(*) AS orders

      FROM shopdb.orders

      WHERE created_at >= CURRENT_DATE - INTERVAL 6 DAY
        AND created_at < CURRENT_DATE + INTERVAL 1 DAY

      GROUP BY DATE(created_at)
    ) o ON o.order_date = d.day

    ORDER BY d.day
  `);

  return rows;
}

async function getMerchants(limit = 50, offset = 0) {
  const [rows] = await db.execute(`
    SELECT
      CAST(u.id AS CHAR) AS id,
      CONCAT(u.first_name, ' ', u.last_name) AS name,
      u.email,
      u.status,
      u.created_at,
      (
        SELECT COUNT(*)
        FROM souqhub_auth.merchant_store_access m
        WHERE m.user_id = u.id
      ) AS stores

    FROM souqhub_auth.users u

    WHERE u.role = 'merchant'

    ORDER BY u.id DESC

    LIMIT ? OFFSET ?
  `, [limit, offset]);

  const [[result]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM souqhub_auth.users
    WHERE role = 'merchant'
  `);

  return {
    merchants: rows,
    total: result.total,
    limit,
    offset,
  };
}

async function getMerchantById(id) {
  const [[merchant]] = await db.execute(`
    SELECT
      CAST(id AS CHAR) AS id,
      first_name AS firstName,
      last_name AS lastName,
      email,
      status,
      created_at

    FROM souqhub_auth.users

    WHERE id = ?
      AND role = 'merchant'
  `, [id]);

  if (!merchant) {
    return null;
  }

  const [stores] = await db.execute(`
    SELECT
      tenant_id AS tenantId,
      store_id AS storeId

    FROM souqhub_auth.merchant_store_access

    WHERE user_id = ?

    ORDER BY store_id
  `, [id]);

  return {
    ...merchant,
    stores,
  };
}

async function updateMerchantStatus(id, status) {
  await db.execute(`
    UPDATE souqhub_auth.users

    SET status = ?

    WHERE id = ?
      AND role = 'merchant'
  `, [status, id]);

  return getMerchantById(id);
}

async function getOrdersSummary() {
  const [rows] = await db.execute(`
    SELECT
      status,
      currency,
      COUNT(*) AS orderCount,
      COALESCE(SUM(total), 0) AS totalAmount

    FROM shopdb.orders

    GROUP BY status, currency

    ORDER BY status, currency
  `);

  return rows;
}

async function getSystemHealth() {
  return monitoring.getSystemHealth();
}

module.exports = {
  getDashboard,
  getWeeklyOrders,
  getMerchants,
  getMerchantById,
  updateMerchantStatus,
  getOrdersSummary,
  getSystemHealth,
};