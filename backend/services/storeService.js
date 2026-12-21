const pool = require("../config/db");

async function readStore({ tenantId, storeId }) {
  const [[store]] = await pool.execute(
    "SELECT id, name, slug, currency, created_at FROM stores WHERE tenant_id = ? AND id = ?",
    [tenantId, storeId]
  );
  return store;
}

async function updateStore({ tenantId, storeId }, changes) {
  const columns = ["name", "slug", "currency"].filter(k => Object.hasOwn(changes, k));
  const [result] = await pool.execute(
    "UPDATE stores SET " + columns.map(k => k + " = ?").join(", ") +
    " WHERE tenant_id = ? AND id = ?",
    [...columns.map(k => changes[k].trim()), tenantId, storeId]
  );
  return result.affectedRows;
}

module.exports = { readStore, updateStore };
