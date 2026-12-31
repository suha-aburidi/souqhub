const key = 'souqhub.demo.orders.v1'
export const transitions = {
  pending: ['cancelled'], paid: ['fulfilled'], fulfilled: ['shipped'],
  shipped: ['delivered'], delivered: [], cancelled: [], refunded: []
}

const catalog = [
  ['Olive wood bowl','BW-01',38], ['Linen table runner','LN-02',46],
  ['Stoneware mug','MG-03',18], ['Amber glass vase','VA-04',52],
  ['Cotton throw','CT-05',64], ['Brass candle holder','BR-06',29]
]
const sample = [
  ['paid','Lina Omar','Ramallah',[[0,1],[2,2]],5],
  ['pending','Tala Ali','Hebron',[[3,1]]],
  ['shipped','Amir Khalil','Nablus',[[4,1],[1,1]],10],
  ['fulfilled','Maya Ahmad','Bethlehem',[[2,4]]],
  ['delivered','Nour Hasan','Jenin',[[0,2]]],
  ['paid','Karam Sami','Ramallah',[[4,1]]],
  ['refunded','Rana Sami','Jericho',[[5,2]]],
  ['cancelled','Adam Naser','Hebron',[[1,1]]]
].map(([status,customer,shipping_city,lines,discount=0],i) => {
  const items = lines.map(([index,quantity]) => {
    const [title,sku,unit_price] = catalog[index]
    return {title,sku,quantity,unit_price,line_total:unit_price*quantity}
  })
  const subtotal = items.reduce((sum,item) => sum + item.line_total,0)
  const shipping_fee = subtotal >= 100 ? 0 : 6
  const id = 1048-i
  return { id, order_number:'OC-'+id, customer, shipping_city, shipping_country:'PS',
    created_at:'2026-12-'+(17-Math.floor(i/2)), status, items, subtotal, shipping_fee, discount,
    total:subtotal + shipping_fee - discount,
    item_count:items.reduce((sum,item) => sum + item.quantity,0) }
})

function dataset(storeId) {
  if (storeId === 1) return { orders:sample, storage:key }
  if (storeId !== 181) throw Error('Unknown demo store')
  return { storage:key+'.181',orders:[sample[1],sample[3],sample[5]].map((o,i)=>({
    ...o, id:2010-i, order_number:'CS-'+(2010-i), customer:['Mira','Sami','Fadi'][i]
  })) }
}

export async function listOrders(storeId=1) {
  const {orders,storage} = dataset(storeId)
  const changes = JSON.parse(localStorage.getItem(storage) || '{}')
  return orders.map(order => ({...order,status:changes[order.id] ?? order.status}))
}

export async function changeOrderStatus(id, expected, next, storeId=1) {
  const {orders,storage} = dataset(storeId)
  const changes = JSON.parse(localStorage.getItem(storage) || '{}')
  const order = orders.find(o => o.id === id)
  if (!order || (changes[id] ?? order.status) !== expected)
    throw Error('Order changed. Refresh and try again.')
  if (!transitions[expected]?.includes(next)) throw Error('Invalid status change.')
  localStorage.setItem(storage,JSON.stringify({...changes,[id]:next}))
  return listOrders(storeId)
}
