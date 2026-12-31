const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const pool = require("../config/db");
const router = require("../routes/merchantRoutes");
const { once } = require("node:events");

async function client(t, storeId = 1) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.auth = { userId: 12, role: "merchant", tenantId: 1, storeId };
    next();
  });
  app.use(router);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return async (body, status, path = "/store", selected = storeId) => {
    const res = await fetch("http://127.0.0.1:" + server.address().port + path, {
      method: body ? "PATCH" : "GET", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-Store-Id": String(selected) }
    });
    const result = await res.json();
    assert.equal(res.status, status, JSON.stringify(result));
    return result;
  };
}

test("rejects forged store selection and invalid adjustments before SQL", async t => {
  const send = await client(t);
  const execute = t.mock.method(pool, "execute", () => assert.fail());
  await send(undefined,403,"/store",181);
  for (const input of [{tenant_id:2},{id:2},{name:" "},{currency:"xxx"},{slug:"a b"}]) {
    await send(input,400);
  }
  for (const delta of [0,1.5,"2",2147483648]) await send({delta},400,"/products/1/stock");
  assert.equal(execute.mock.callCount(),0);
});

test("disposable MySQL store isolation and concurrent stock", {
  skip: process.env.DB_NAME !== "souqhub_disposable_test"
}, async t => {
  t.after(()=>pool.end());
  const send = await client(t,181);
  const mismatch = await client(t,2);
  assert.equal((await send(undefined,200)).name,"B");
  await mismatch(undefined,404);
  await mismatch({name:"Wrong"},404);
  await send({slug:"c"},409);
  assert.equal((await send({name:"Cedar",slug:"cedar",currency:"ILS"},200)).name,"Cedar");
  const [row] = await pool.execute("INSERT INTO products(tenant_id,store_id,title,sku,category,price,stock_qty,created_at) VALUES(1,181,'Cup','X2','Kitchen',3,10,NOW())");
  const path = "/products/" + row.insertId + "/stock";
  const sibling = await client(t,1);
  await sibling({delta:5},404,path);
  await Promise.all([
    send({delta:5},200,path),
    pool.execute("UPDATE products SET stock_qty=stock_qty-2 WHERE tenant_id=1 AND store_id=181 AND id=? AND stock_qty>=2 AND is_active=1",[row.insertId])
  ]);
  await send({delta:-14},409,path);
  await send({delta:-3},200,path);
  const [[product]] = await pool.execute("SELECT stock_qty FROM products WHERE id=? AND tenant_id=1 AND store_id=181",[row.insertId]);
  assert.equal(product.stock_qty,10);
});
