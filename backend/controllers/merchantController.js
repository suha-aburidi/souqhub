const { listProducts, saveProduct } = require("../services/merchantService");

async function getProducts(req, res) {
  const { page = "1", limit = "20", status = "all", q = "" } = req.query;
  const allowed = ["page", "limit", "status", "q"];
  const positive = value => typeof value === "string" && /^[1-9]\d*$/.test(value);
  if (Object.keys(req.query).some(key => !allowed.includes(key)) ||
      !positive(page) || Number(page) > 1000000 ||
      !positive(limit) || Number(limit) > 100 ||
      !["all", "active", "inactive"].includes(status) ||
      typeof q !== "string" || q.length > 100) {
    return res.status(400).json({ error: "Invalid product filters" });
  }
  try {
    const result = await listProducts(req.auth, {
      page: Number(page), limit: Number(limit), status, q: q.trim()
    });
    res.json(result);
  } catch (error) {
    console.error("Merchant product query failed", error.code);
    res.status(500).json({ error: "Could not load products" });
  }
}

const textLimits = { sku: 40, title: 200, category: 60 };
const details = [...Object.keys(textLimits), "price"];
const fields = {
  create: [...details, "stock_qty"],
  edit: details,
  status: ["is_active"],
  stock: ["stock_qty", "expected_stock_qty"]
};

function validatedFields(action, body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const keys = Object.keys(body);
  if (action === "stock" && keys.length === 1 && keys[0] === "delta") {
    const { delta } = body;
    return Number.isInteger(delta) && delta !== 0 && Math.abs(delta) <= 2147483647
      ? { delta } : null;
  }
  if (!keys.length || keys.some(key => !fields[action].includes(key))) return null;
  if (action !== "edit" && keys.length !== fields[action].length) return null;
  const data = {};
  for (const key of keys) {
    const value = body[key];
    if (Object.hasOwn(textLimits, key)) {
      if (typeof value !== "string" || !value.trim() ||
          [...value.trim()].length > textLimits[key]) return null;
      data[key] = value.trim();
    } else if (key === "price") {
      if (!["string", "number"].includes(typeof value) ||
          !/^[0-9]{1,8}(\.[0-9]{1,2})?$/.test(String(value))) return null;
      data.price = String(value);
    } else if (key === "is_active") {
      if (typeof value !== "boolean") return null;
      data.is_active = Number(value);
    } else {
      if (!Number.isInteger(value) || value < 0 || value > 2147483647) return null;
      data[key] = value;
    }
  }
  return data;
}

function writeProduct(action) {
  return async (req, res) => {
    const id = req.params.id;
    const data = validatedFields(action, req.body);
    if (!data || Object.keys(req.query).length ||
        (action !== "create" && (!/^[1-9]\d{0,19}$/.test(id) ||
         BigInt(id) > 18446744073709551615n))) {
      return res.status(400).json({ error: "Invalid product input" });
    }
    try {
      const result = await saveProduct(req.auth, id, data);
      if (!result) return res.status(404).json({ error: "Product or store not found" });
      if (result.conflict) return res.status(409).json({ error: "Stock changed or adjustment exceeds stock limits." });
      // saveProduct uses a single autocommitted statement. Stock is read from MySQL.
      if (action !== "stock") {
        try {
          const { syncProduct } = require("../services/search.service");
          if (!await syncProduct(result.id)) console.warn("Product needs reindex", result.id);
        } catch {
          console.warn("Product needs reindex", result.id);
        }
      }
      res.status(action === "create" ? 201 : 200).json(result);
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ error: "SKU already in use in this store" });
      }
      console.error("Merchant product write failed", error.code);
      res.status(500).json({ error: "Could not save product" });
    }
  };
}

module.exports = { getProducts, writeProduct };
