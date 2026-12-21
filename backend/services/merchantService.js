const pool = require("../config/db");

async function listProducts({ tenantId, storeId }, { page, limit, status, q }) {
  const conditions = ["tenant_id = ?", "store_id = ?"];
  const params = [tenantId, storeId];
  if (status !== "all") {
    conditions.push("is_active = ?");
    params.push(status === "active" ? 1 : 0);
  }
  if (q) {
    conditions.push("(LOCATE(?, title) OR LOCATE(?, sku) OR LOCATE(?, category))");
    params.push(q, q, q);
  }
  const where = conditions.join(" AND ");
  const [[{ total }]] = await pool.execute(
    "SELECT COUNT(*) AS total FROM products WHERE " + where, params
  );
  const [products] = await pool.execute(
    `SELECT id, sku, title, category, price, stock_qty, is_active, created_at
     FROM products WHERE ${where} ORDER BY id LIMIT ? OFFSET ?`,
    [...params, String(limit), String((page - 1) * limit)]
  );
  return { products, page, limit, total };
}

async function saveProduct({ tenantId, storeId }, id, data) {
  if (id === undefined) {
    const [result] = await pool.execute(
      `INSERT INTO products
        (tenant_id, store_id, sku, title, category, price, stock_qty, is_active, created_at)
       SELECT tenant_id, id, ?, ?, ?, ?, ?, 1, NOW()
       FROM stores WHERE tenant_id = ? AND id = ?`,
      [data.sku, data.title, data.category, data.price, data.stock_qty, tenantId, storeId]
    );
    return result.affectedRows ? { id: String(result.insertId) } : null;
  }

  const columns = ["sku", "title", "category", "price", "is_active", "stock_qty"]
    .filter(column => Object.hasOwn(data, column));
  const scope = [tenantId, storeId, id];
  const match = "tenant_id = ? AND store_id = ? AND id = ?";
  if (Object.hasOwn(data, "delta")) {
    // One conditional statement serializes with checkout on the same product row.
    const [result] = await pool.execute(
      `UPDATE products SET stock_qty = stock_qty + ? WHERE ${match}
       AND stock_qty BETWEEN ? AND ?`,
      [data.delta, ...scope, Math.max(0, -data.delta), 2147483647 - Math.max(0, data.delta)]
    );
    if (result.affectedRows) return { id };
    const [rows] = await pool.execute("SELECT id FROM products WHERE " + match, scope);
    return rows.length ? { conflict: true } : null;
  }
  const stock = columns.includes("stock_qty");
  // Compare and update in one statement so a checkout cannot be overwritten silently.
  const [result] = await pool.execute(
    `UPDATE products SET ${columns.map(column => column + " = ?").join(", ")}
     WHERE ${match}${stock ? " AND stock_qty = ?" : ""}`,
    [...columns.map(column => data[column]), ...scope, ...(stock ? [data.expected_stock_qty] : [])]
  );
  if (result.affectedRows) return { id };
  if (stock) {
    const [rows] = await pool.execute("SELECT id FROM products WHERE " + match, scope);
    if (rows.length) return { conflict: true };
  }
  return null;
}

module.exports = { listProducts, saveProduct };
