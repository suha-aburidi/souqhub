const base = (import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/$/, '')
export const currencies = ['USD','ILS','EUR','JOD']
export function merchantClient(token, storeId) {
  async function request(path, method='GET', body, signal) {
    const headers = {Authorization:'Bearer '+token}
    if (storeId) headers['X-Store-Id']=String(storeId)
    if (body) headers['Content-Type']='application/json'
    const response = await fetch(base+'/merchant/'+path, {
      method,headers,body:JSON.stringify(body),signal,cache:'no-store',redirect:'error'
    })
    const data = await response.json().catch(()=>null)
    if (!response.ok || !data) {
      throw Error(typeof data?.error==='string' ? data.error :
        data?.error?.code || 'Request failed. Check your connection.')
    }
    return data
  }
  async function catalog(signal) {
    const rows=[]
    for(let page=1; ;page++) {
      const data=await request('products?limit=100&page='+page,'GET',undefined,signal)
      rows.push(...data.products.map(p=>({...p,is_active:Boolean(Number(p.is_active))})))
      if (rows.length>=data.total || !data.products.length) return rows
    }
  }
  async function save(fields,id) {
    if (!id) return request('products','POST',{...fields,stock_qty:Number(fields.stock_qty)})
    const suffix = 'is_active' in fields ? '/status' :
      ('delta' in fields || 'stock_qty' in fields) ? '/stock' : ''
    return request('products/'+id+suffix,'PATCH',fields)
  }
  return {request,catalog,save}
}
