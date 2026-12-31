const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");
const router = require("../routes/merchantRoutes");
const pool = require("../config/db");
const merchant = { role: "merchant", tenantId: 1, storeId: 1 };
const product = { sku: "A1", title: "Cup", category: "Kitchen", price: "12.50", stock_qty: 8 };

async function start(t, identity) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.auth = identity; next(); });
  app.use("/products-api", router);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  return async (path, body, expected) => {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/products-api/products" + path, {
      method: path ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await response.json();
    assert.equal(response.status, expected, JSON.stringify(result));
    return result;
  };
}

test("rejects invalid product writes before SQL", async t => {
  const execute = t.mock.method(pool, "execute", () => assert.fail("Unexpected SQL"));
  const anonymous = await start(t, null);
  await anonymous("", product, 401);
  const send = await start(t, merchant);
  for (const patch of [{ tenant_id: 2 }, { store_id: 181 }, { price: "1.234" },
    { stock_qty: -1 }, { title: " " }, { sku: "a".repeat(41) }]) {
    await send("", { ...product, ...patch }, 400);
  }
  await send("/1", { stock_qty: 2 }, 400);
  await send("/1/status", { is_active: "false" }, 400);
  await send("/1/stock", { stock_qty: 4 }, 400);
  await send("/1/stock", { stock_qty: 4.5, expected_stock_qty: 8 }, 400);
  await send("/0", { title: "new" }, 400);
  assert.equal(execute.mock.callCount(), 0);
});

test("binds trusted store and tenant on every write", async t => {
  const sync = t.mock.method(require("../services/search.service"), "syncProduct", async () => true);
  const execute = t.mock.method(pool, "execute", async () => [{ insertId: 9, affectedRows: 1 }]);
  const send = await start(t, merchant);
  await send("", product, 201);
  await send("/9", { title: "Plate" }, 200);
  await send("/9/status", { is_active: false }, 200);
  await send("/9/stock", { expected_stock_qty: 8, stock_qty: 2 }, 200);
  assert.deepEqual(sync.mock.calls.map(c => c.arguments), [["9"], ["9"], ["9"]]);
  const calls = execute.mock.calls.map(call => call.arguments);
  assert.match(calls[0][0], /FROM stores WHERE tenant_id = \? AND id = \?/);
  assert.deepEqual(calls[0][1].slice(-2), [1,1]);
  for (const [sql] of calls.slice(1)) assert.match(sql, /WHERE tenant_id = \? AND store_id = \? AND id = \?/);
  assert.deepEqual(calls[3][1], [2,1,1,"9",8]);
});

test("search outages preserve a committed change and rejected writes never sync", async t => {
  const sync = t.mock.method(require("../services/search.service"), "syncProduct", async () => false);
  let affectedRows = 1;
  t.mock.method(pool, "execute", async () => [{ affectedRows }]);
  const send = await start(t, merchant);
  await send("/9", { title: "Plate" }, 200);
  affectedRows = 0;
  await send("/10/status", { is_active: false }, 404);
  assert.deepEqual(sync.mock.calls.map(c => c.arguments), [["9"]]);
});

// Opt in only on a fresh, disposable test schema with stores (1,1), (181,1), (2,2).
test("MySQL product lifecycle and isolation", { skip: process.env.DB_NAME !== "souqhub_disposable_test" }, async t => {
  t.mock.method(require("../services/search.service"), "syncProduct", async () => true);
  t.after(() => pool.end());
  const send = await start(t, merchant);
  const other = await start(t, { ...merchant, tenantId: 2, storeId: 2 });
  const sibling = await start(t, { ...merchant, storeId: 181 });
  const mismatch = await start(t, { ...merchant, storeId: 2 });
  await mismatch("", product, 404);
  const { id } = await send("", product, 201);
  await send("", product, 409);
  await sibling("", product, 201);
  const path = "/" + id;
  for (const denied of [other, sibling]) {
    await denied(path, { title: "Wrong" }, 404);
    await denied(path + "/status", { is_active: false }, 404);
    await denied(path + "/stock", { stock_qty: 0, expected_stock_qty: 8 }, 404);
  }
  await send(path, { title: "Plate" }, 200);
  await send(path + "/status", { is_active: false }, 200);
  await send(path + "/stock", { stock_qty: 3, expected_stock_qty: 8 }, 200);
  await send(path + "/stock", { stock_qty: 9, expected_stock_qty: 8 }, 409);
  const [[row]] = await pool.execute("SELECT title, is_active, stock_qty FROM products WHERE tenant_id=1 AND store_id=1 AND id=?", [id]);
  assert.deepEqual(row, { title: "Plate", is_active: 0, stock_qty: 3 });
});
