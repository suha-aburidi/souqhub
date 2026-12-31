// Offline, read-only benchmark for the course lab. Never exposed over HTTP.
const pool = require("../config/db");
const api = require("../services/merchantOrders");
const assert = require("node:assert/strict");

async function run() {
  if (process.env.DB_NAME !== "shopdb") throw Error("Expected the course lab shopdb");
  for (const storeId of [181,1]) {
    const auth = {tenantId:1,storeId};
    const start = Date.now();
    const list = await api.listOrders(auth,{page:1,limit:20});
    const detail = await api.orderDetails(auth,list.orders[0].id);
    assert.ok(detail.items.length);
    const timer = Date.now();
    const report = await api.sales(auth,{});
    const salesMs = Date.now()-timer;
    const [[check]] = await pool.execute(
      `SELECT COUNT(*) AS n,
        SUM(IF(status IN ('paid','fulfilled','shipped','delivered'),total,0)) AS sales,
        SUM(IF(status='refunded',total,0)) AS refunds
       FROM orders WHERE tenant_id=? AND store_id=? AND currency=?`,[1,storeId,report.currency]);
    assert.equal(check.n,report.count);
    assert.equal(Number(check.sales),report.revenue);
    assert.equal(Number(check.refunds),report.refunds);
    console.log({storeId,orders:list.total,listAndDetailMs:timer-start,salesMs,
      currency:report.currency,sales:report.revenue,refunds:report.refunds,verified:true});
  }
}

run().catch(error => {console.error(error.message);process.exitCode=1;}).finally(()=>pool.end());
