const { readStore, updateStore } = require("../services/storeService");

function validChanges(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  if (!keys.length || keys.some(k => !["name", "slug", "currency"].includes(k))) return false;
  return keys.every(k => {
    const value = body[k];
    if (typeof value !== "string") return false;
    if (k === "currency") return ["USD", "ILS", "EUR", "JOD"].includes(value);
    if (k === "slug") return value.length <= 120 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
    return value.trim().length > 0 && [...value.trim()].length <= 120;
  });
}

async function storeRequest(req, res) {
  const patch = req.method === "PATCH";
  if (Object.keys(req.query).length || (patch && !validChanges(req.body))) {
    return res.status(400).json({ error: "Invalid store fields" });
  }
  try {
    if (patch && !await updateStore(req.auth, req.body)) {
      return res.status(404).json({ error: "Store not found" });
    }
    const store = await readStore(req.auth);
    if (!store) return res.status(404).json({ error: "Store not found" });
    res.json(store);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "Slug unavailable" });
    res.status(500).json({ error: "Store request failed" });
  }
}

async function listStores(req, res) {
  try {
    const db = require("../config/phase2-db");
    const [stores] = await db.execute(
      `SELECT s.id, s.name, s.slug, s.currency, DATE_FORMAT(s.created_at,'%Y-%m-%d') AS created_at
       FROM souqhub_auth.merchant_store_access m
       JOIN souqhub_auth.users u ON u.id=m.user_id AND u.role=m.user_role
       JOIN shopdb.stores s ON s.id=m.store_id AND s.tenant_id=m.tenant_id
       JOIN shopdb.tenants t ON t.id=s.tenant_id
       WHERE m.user_id=CAST(? AS UNSIGNED) AND u.role='merchant' AND u.status='active'
       ORDER BY s.id`, [req.auth.userId]);
    res.json({ stores });
  } catch {
    res.status(500).json({error:"Cannot load stores"});
  }
}

module.exports = { storeRequest, listStores };
