const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const pool = require("../config/db");
const router = require("../routes/merchantRoutes");

async function request(t, auth, query = "") {
  const app = express();
  // Test fixture only. No HTTP input supplies the authenticated identity.
  app.use((req, res, next) => { req.auth = auth; next(); });
  app.use("/api/merchant", router);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await require("node:events").once(server, "listening");
  return fetch("http://127.0.0.1:" + server.address().port + "/api/merchant/products" + query);
}

const merchant = { role: "merchant", tenantId: 1, storeId: 1 };
test("requires authorized merchant and store", async t => {
  assert.equal((await request(t, null, "?tenant_id=1")).status, 401);
  for (const role of ["customer", "admin"]) {
    assert.equal((await request(t, { ...merchant, role })).status, 403);
  }
  assert.equal((await request(t, { ...merchant, storeId: null })).status, 403);
});

test("rejects scope overrides and invalid filters", async t => {
  for (const query of ["tenant_id=2", "store_id=181", "limit=101", "page=0", "status=x"]) {
    assert.equal((await request(t, merchant, "?" + query)).status, 400);
  }
});

test("scopes both count and page, binds filters and offset", async t => {
  const execute = t.mock.method(pool, "execute", async sql =>
    sql.includes("COUNT") ? [[{ total: 21 }]] : [[{ id: 77 }]]);
  const response = await request(t, merchant, "?page=2&status=active&q=Kitchen");
  assert.deepEqual(await response.json(), { products: [{ id: 77 }], page: 2, limit: 20, total: 21 });
  assert.equal(execute.mock.callCount(), 2);
  for (const [index, call] of execute.mock.calls.entries()) {
    const [sql, params] = call.arguments;
    assert.match(sql, /WHERE tenant_id = \? AND store_id = \? AND is_active = \?/);
    assert.deepEqual(params, [1, 1, 1, "Kitchen", "Kitchen", "Kitchen", ...(index ? ["20","20"] : [])]);
  }
});
