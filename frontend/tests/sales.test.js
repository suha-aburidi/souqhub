import test from 'node:test'
import assert from 'node:assert/strict'
import { listOrders } from './fixtures/demoOrders.js'
import { summarize, reportCsv } from '../src/services/sales.js'
import { getOverview, saveStore } from './fixtures/merchantApi.js'

test('sales exclude unpaid, cancelled and refunded orders, retain all counts', async () => {
  const storage = new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k => storage.get(k) ?? null,setItem:(k,v)=>storage.set(k,v)
  }})
  const orders = await listOrders()
  const report = summarize(orders)
  assert.equal(report.count,8)
  assert.equal(report.revenue,405)
  assert.equal(report.average,81)
  assert.equal(report.refunds,64)
  assert.equal(report.top[0].units,6)
  const day = summarize(orders,'2026-12-17','2026-12-17')
  assert.equal(day.count,2)
  assert.match(reportCsv(day,'USD'),/2026-12-17,2,75.00,0.00,USD/)
  assert.equal(summarize([]).average,0)
  const store = await getOverview()
  await assert.rejects(saveStore({...store,slug:'Bad slug'}))
  await saveStore({...store,store:'Bana Home',currency:'ILS'})
  assert.equal((await getOverview()).store,'Bana Home')
  assert.equal((await getOverview()).currency,'ILS')
  assert.deepEqual(await listOrders(),orders)
})
