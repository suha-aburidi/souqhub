import test from 'node:test'
import assert from 'node:assert/strict'
import { getOverview, saveStore, listProducts, saveProduct } from './fixtures/merchantApi.js'
import { listOrders, changeOrderStatus } from './fixtures/demoOrders.js'

test('demo stores keep separate quantities, settings and orders', async () => {
  const storage = new Map()
  Object.defineProperty(globalThis,'localStorage',{ configurable:true,value:{
    getItem:key=>storage.get(key) ?? null,setItem:(key,value)=>storage.set(key,value)
  }})
  const original = await listProducts(1)
  const [item] = await listProducts(181)
  await saveProduct({delta:5},item.id,181)
  await saveProduct({delta:-2},item.id,181)
  assert.equal((await listProducts(181))[0].stock_qty,item.stock_qty+3)
  await assert.rejects(saveProduct({delta:-1000},item.id,181))
  assert.deepEqual(await listProducts(1),original)
  const store = await getOverview(181)
  await assert.rejects(saveStore({...store,slug:'olive-and-clay'},181))
  const orders = await listOrders(1)
  await assert.rejects(changeOrderStatus(orders[0].id,'paid','fulfilled',181))
  assert.deepEqual(await listOrders(1),orders)
})
