import test from 'node:test'
import assert from 'node:assert/strict'
import { merchantClient } from '../src/services/merchantLive.js'

test('live adapter sends store selection only after listing permitted stores', async t => {
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    seen.push({url,...init})
    return Response.json({stores:[]})
  })
  await merchantClient('test').request('stores')
  await merchantClient('test',181).request('dashboard')
  assert.deepEqual(seen[0].headers,{Authorization:'Bearer test'})
  assert.deepEqual(seen[1].headers,{Authorization:'Bearer test','X-Store-Id':'181'})
  assert.ok(seen[1].url.endsWith('/merchant/dashboard'))
})

test('product writes use separate stock and status endpoints', async t => {
  const calls=[]
  t.mock.method(globalThis,'fetch', async (url,init)=>{
    calls.push([init.method,url.split('/merchant/')[1],JSON.parse(init.body)])
    return Response.json({id:12})
  })
  const api=merchantClient('test',1)
  await api.save({stock_qty:'5'})
  await api.save({title:'Cup'},12)
  await api.save({delta:-2},12)
  await api.save({is_active:false},12)
  assert.deepEqual(calls,[
    ['POST','products',{stock_qty:5}],
    ['PATCH','products/12',{title:'Cup'}],
    ['PATCH','products/12/stock',{delta:-2}],
    ['PATCH','products/12/status',{is_active:false}]
  ])
})

test('failed request surfaces the server error', async t => {
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:'Stock changed'},{status:409}))
  await assert.rejects(merchantClient('test',181).save({delta:-5},3),/Stock changed/)
})
