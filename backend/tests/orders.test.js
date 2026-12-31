const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const pool = require("../config/db");
const router = require("../routes/merchantRoutes");
const isolated = { skip:process.env.DB_NAME !== "souqhub_disposable_test" };
const merchant = {role:"merchant",tenantId:1,storeId:7,userId:3};
const fulfillment = {expected_status:"paid",status:"fulfilled"};

async function client(t,auth) {
  const app = express();
  app.use(express.json());
  app.use((req,res,next)=>{ req.auth=auth; next(); });
  app.use("/api/merchant",router);
  const server = app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  return async (path,expected,body) => {
    const response = await fetch("http://127.0.0.1:"+server.address().port+"/api/merchant/"+path,{
      method:body ? "PATCH" : "GET", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body)
    });
    const data = await response.json();
    if (expected) assert.equal(response.status,expected,JSON.stringify(data));
    return expected ? data : response.status;
  };
}

test("no unverified access, invalid dates, scope overrides or arbitrary status", async t=>{
  const anon = await client(t,null);
  const read = await client(t,merchant);
  for (const path of ["orders","orders/10","sales","dashboard"]) await anon(path,401);
  await read("dashboard?tenant_id=2",400);
  await read("dashboard?store_id=1",400);
  await anon("orders/10/status",401,fulfillment);
  for (const path of ["orders?tenant_id=2","sales?store_id=1","orders?limit=101",
    "orders?status=unknown","sales?from=2026-02-30","orders?to=2025-01-01&from=2025-01-02",
    "orders/0","sales?currency=XXX1","orders?status=paid&status=pending"]) await read(path,400);
  await read("orders/10/status",400,{expected_status:"pending",status:"paid"});
  await read("orders/10/status",400,{...fulfillment,store_id:1});
});

test("MySQL order list, details, sales, isolation and racing transitions",isolated,async t=>{
  t.after(()=>pool.end());
  const read = await client(t,merchant);
  const list = await read("orders?limit=2&page=2",200);
  assert.equal(list.total,4);
  assert.deepEqual(list.orders.map(o=>o.id),["11","10"]);
  for (const q of ["Maya","Nablus","OC10"]) {
    assert.equal((await read("orders?status=paid&q="+q,200)).total,1);
  }
  const detail = await read("orders/10",200);
  assert.equal(detail.customer,"Maya Test");
  assert.equal(detail.items.length,1);
  assert.equal(detail.items[0].unit_price,"10.75");
  for (const id of [14,15]) {
    await read("orders/"+id,404);
    await read("orders/"+id+"/status",404,fulfillment);
  }
  const mismatch = await client(t,{...merchant,tenantId:2});
  await mismatch("orders/10",404);
  await mismatch("orders/10/status",404,fulfillment);
  await mismatch("sales",404);
  await mismatch("dashboard",404);
  const summary = await read("dashboard",200);
  assert.equal(summary.currency,"USD");
  assert.equal(summary.active,1);
  assert.equal(summary.low,1);
  assert.deepEqual(summary.alerts.map(item=>item.sku),["MUG"]);
  assert.deepEqual(summary.days,[
    { date:"2026-12-01",orders:1,sales:21.5 },
    { date:"2026-12-02",orders:2,sales:0 }
  ]);
  const report = await read("sales",200);
  assert.equal(report.count,3);
  assert.equal(report.revenue,21.5);
  assert.equal(summary.days.reduce((n,d)=>n+d.orders,0),report.count);
  assert.equal(report.average,21.5);
  assert.equal(report.refunds,8);
  assert.deepEqual(report.top,[{title:"Mug",sku:"MUG",units:2}]);
  assert.equal((await read("sales?currency=ILS",200)).revenue,30);
  assert.equal((await read("sales?from=2026-12-01&to=2026-12-01",200)).count,1);
  assert.equal((await read("sales?from=2027-01-01",200)).average,0);
  const update = ()=>read("orders/10/status",null,fulfillment);
  assert.deepEqual((await Promise.all([update(),update()])).sort(),[200,409]);
  for (const [expected_status,status] of [["fulfilled","shipped"],["shipped","delivered"]]) {
    await read("orders/10/status",200,{expected_status,status});
  }
  assert.equal((await read("orders/10",200)).status,"delivered");
  await read("orders/12/status",200,{expected_status:"pending",status:"cancelled"});
});
