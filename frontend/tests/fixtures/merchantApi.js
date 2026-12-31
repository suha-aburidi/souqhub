// Demo only. Replace this adapter once authenticated merchant APIs are agreed.
const key = 'souqhub.demo.bana.v1'
const sample = [
  ['Olive wood bowl', 'BW-01', 'Kitchen', 38, 3],
  ['Linen table runner', 'LN-02', 'Textiles', 46, 0],
  ['Stoneware mug', 'MG-03', 'Kitchen', 18, 12],
  ['Amber glass vase', 'VA-04', 'Decor', 52, 5],
  ['Cotton throw', 'CT-05', 'Textiles', 64, 9],
  ['Brass candle holder', 'BR-06', 'Decor', 29, 2],
].map(([title, sku, category, price, stock_qty], i) =>
  ({ id: i + 1, title, sku, category, price, stock_qty, is_active: i !== 5 }))

const storeKey = 'souqhub.demo.store.v1'
const defaults = { store:'Olive & Clay', slug:'olive-and-clay', currency:'USD', created_at:'2024-02-03' }
export const currencies = ['USD','ILS','EUR','JOD']

export const storeIds = [1,181]
function scoped(base,id) {
  if (!storeIds.includes(id)) throw Error('Unknown demo store')
  return id === 1 ? base : base + '.' + id
}
export async function getOverview(id=1) {
  return JSON.parse(localStorage.getItem(scoped(storeKey,id))) ?? (id === 1 ? defaults : {store:"Cedar Studio",slug:"cedar-studio",currency:"USD",created_at:"2025-01-10"})
}

export async function saveStore({store,slug,currency},id=1) {
  const name = store.trim()
  if (!name || name.length > 120) throw Error('Enter a store name up to 120 characters.')
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120)
    throw Error('Use a valid slug with up to 120 characters.')
  if (!currencies.includes(currency)) throw Error('Unsupported currency.')
  const other = await getOverview(id === 1 ? 181 : 1)
  if (other.slug === slug) throw Error('Slug already in use.')
  const saved = {...await getOverview(id),store:name,slug,currency}
  localStorage.setItem(scoped(storeKey,id),JSON.stringify(saved))
  return saved
}

function readProducts(storeId) {
  return JSON.parse(localStorage.getItem(scoped(key,storeId))) ?? (storeId === 1 ? sample : sample.slice(2,5).map((p,i)=>({...p,stock_qty:[21,4,0][i]})))
}

export async function listProducts(storeId=1) {
  return readProducts(storeId)
}

export async function saveProduct(input, id, storeId=1) {
  const rows = readProducts(storeId)
  const old = rows.find(row => row.id === id)
  if (id != null && !old) throw Error('Product no longer exists.')
  if (input.expected_stock_qty !== undefined && old?.stock_qty !== input.expected_stock_qty)
    throw Error("Stock changed. Refresh before saving.")
  const data = { ...old, ...input }
  if (input.delta !== undefined) {
    if (!old || !Number.isInteger(input.delta) || !input.delta || Object.keys(input).length !== 1)
      throw Error('Enter a non-zero whole number.')
    data.stock_qty = old.stock_qty + input.delta
    if (data.stock_qty < 0) throw Error('Not enough units in stock.')
  }
  const title = data.title?.trim()
  const sku = data.sku?.trim().toUpperCase()
  const category = data.category?.trim()
  if (!title || !sku || !category) throw Error('Enter a name, SKU and category.')
  if ([...title].length > 200 || [...sku].length > 40 || [...category].length > 60)
    throw Error("Maximum lengths: name 200, SKU 40, category 60.")
  if (rows.some(row => row.id !== id && row.sku === sku)) throw Error('SKU already in use.')
  const price = Number(data.price)
  const stock_qty = Number(data.stock_qty)
  if (!/^\d+(\.\d{1,2})?$/.test(data.price) || price > 99999999.99)
    throw Error('Enter a non-negative price with up to two decimals.')
  if (!/^\d+$/.test(data.stock_qty) || stock_qty > 2147483647)
    throw Error('Stock must be a non-negative whole number.')
  const product = { id: id ?? Math.max(0, ...rows.map(row => row.id)) + 1,
    title, sku, category, price, stock_qty, is_active: data.is_active ?? true }
  const next = old ? rows.map(row => row.id === id ? product : row) : [product, ...rows]
  localStorage.setItem(scoped(key,storeId), JSON.stringify(next))
  return next
}
