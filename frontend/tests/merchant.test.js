import test from 'node:test'
import assert from 'node:assert/strict'
import { listProducts, saveProduct } from './fixtures/merchantApi.js'

test('demo catalog persists edits and rejects invalid changes', async () => {
  const storage = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value:{
    getItem:key => storage.get(key) ?? null,
    setItem:(key,value) => storage.set(key,value),
  }})
  const initial = await listProducts()
  const [item] = await saveProduct({title:'Cup', category:'Home', sku:' cup ', price:'2.50', stock_qty:'0', tenant_id:99})
  assert.equal(item.sku, 'CUP')
  assert.equal(item.tenant_id, undefined)
  await assert.rejects(saveProduct({...item, sku:'cup'}), /SKU/)
  await assert.rejects(saveProduct({price:-1}, item.id), /price/)
  await assert.rejects(saveProduct({stock_qty:1.5}, item.id), /Stock/)
  await saveProduct({stock_qty:8, is_active:false}, item.id)
  const [updated,...rest] = await listProducts()
  assert.deepEqual(updated, {...item, stock_qty:8, is_active:false})
  assert.deepEqual(rest, initial)
})
