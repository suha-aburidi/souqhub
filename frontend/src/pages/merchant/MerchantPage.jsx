import Sales, { SalesChart } from './Sales'
import StoreSettings from './StoreSettings'
import { useAuth } from '../../auth/session'
import { merchantClient } from '../../services/merchantLive'
import Inventory from './Inventory'
import Orders from './Orders'
import Icon from '../../components/merchant/Icon'
import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useLocation, Link, NavLink, Routes, Route } from 'react-router-dom'

import ProductForm from '../../components/merchant/ProductForm'
import Products from './Products'
import './merchant.css'

function Dashboard({ api, currency, edit, money }) {
  const [from,setFrom] = useState("")
  const [report,setReport] = useState(null)
  const [error,setError] = useState('')
  useEffect(()=>{
    const controller=new AbortController()
    api.request('dashboard','GET',undefined,controller.signal).then(setReport)
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    return ()=>controller.abort()
  },[api])
  if (!report) return <div className="merchant-loading" role="status">{error || 'Loading dashboard…'}</div>
  const low=report.alerts
  const dates=report.days.map(d=>d.date).reverse()
  const days=report.days.filter(d=>d.date>=from)
  const revenue=days.reduce((n,d)=>n+Math.round(d.sales*100),0)/100
  const count=days.reduce((n,d)=>n+d.orders,0)
  return <>
    <div className="row heading"><h1>Store overview</h1>
      <div className="row">
        <Link to="/merchant/sales">Sales reports →</Link>
        <select aria-label="Sales and orders period" value={from} onChange={e=>setFrom(e.target.value)}>
          <option value="">All dates</option>
          {dates.slice(0,-1).map(date => <option key={date} value={date}>Since {date}</option>)}
        </select>
      </div>
    </div>
    <div className="metrics">
      {[
        ['sales','Total sales',money(revenue)], ['orders','Orders',count],
        ['products','Active products',report.active],
        ['stock','Low stock',report.low],
      ].map(([icon,label,value]) => <section key={icon}>
        <div className="row">{label}<span className={'tile '+icon}><Icon name={icon}/></span></div>
        <b>{value}</b>
      </section>)}
    </div>
    <div className="panels">
      <SalesChart report={{days}} money={money} currency={currency}/>
      <section><h2>Stock alerts</h2>Active products with 5 units or fewer
        {!low.length && <div className="line">All stocked up.</div>}
        {low.slice(0,6).map(p => <div className="row line" key={p.id}>
          <button className="plain" onClick={() => edit(p)}>{p.title}</button>
          <span className="warn">{p.stock_qty ? p.stock_qty+' left' : 'Sold out'}</span>
        </div>)}
        <Link to="/merchant/products">View all products →</Link>
      </section>
    </div>
  </>
}

export default function MerchantPage() {
  const {accessToken}=useAuth()
  const navigate=useNavigate()
  const {pathname}=useLocation()
  const [stores,setStores]=useState(null)
  const [selected,select]=useState(null)
  const [error,setError]=useState('')
  useEffect(()=>{
    const controller=new AbortController()
    merchantClient(accessToken).request('stores','GET',undefined,controller.signal)
      .then(data=>setStores(data.stores))
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    return ()=>controller.abort()
  },[accessToken])
  if (!stores) return <div className="merchant-loading" role="status">{error || 'Loading permitted stores…'}</div>
  if (!stores.length) return <div className="merchant-loading" role="status">No store access assigned. Contact your administrator.</div>
  const storeId=selected ?? stores[0].id
  function switchStore(id) {
    if (pathname.includes('/orders')) navigate('/merchant/orders')
    select(id)
  }
  function updateList(store) {
    setStores(prev=>prev.map(s=>String(s.id)===String(store.id) ? store : s))
  }
  return <Workspace key={storeId} {...{accessToken,storeId,switchStore,stores,updateList}}/>
}

function Workspace({accessToken,storeId,switchStore,stores,updateList}) {
  const api=useMemo(()=>merchantClient(accessToken,storeId),[accessToken,storeId])
  const current=stores.find(s=>String(s.id)===String(storeId))
  const overview={...current,store:current.name}
  const {pathname}=useLocation()
  const needsCatalog=/\/(products|inventory)\/?$/i.test(pathname)
  const [retryCatalog,reload]=useState(0)
  const [revision,refresh]=useState(0)
  const [rows,setRows]=useState(null)
  const [editing,edit]=useState(null)
  const [error,setError]=useState('')
  useEffect(()=>{
    if (!needsCatalog) return
    const controller=new AbortController()
    const signal=controller.signal
    api.catalog(signal)
      .then(items=>{if (!signal.aborted) {setRows(items);setError('')}})
      .catch(e=>{if(!signal.aborted)setError(e.message)})
    return ()=>controller.abort()
  },[api,needsCatalog,retryCatalog])
  async function save(fields,id) {
    await api.save(fields,id)
    if (!needsCatalog) {
      refresh(value=>value+1)
      setRows(null)
      return
    }
    // The write already succeeded. Retry only the read if refreshing fails.
    try {
      const next=await api.catalog()
      setRows(next)
      setError('')
      return next.find(p=>p.id===id)
    } catch {
      setRows(null)
      setError('Changes saved. Reload the product list to see the latest quantities.')
    }
  }
  function updateStore(store) {
    updateList(store)
  }
  const money = new Intl.NumberFormat('en-US', {style:'currency', currency:overview.currency}).format

  const currency = overview.currency
  const props = { rows, money, edit }
  return <main className="merchant">
    <aside>
      <div className="brand"><Icon name="store"/> Merchant</div>
      <label className="store-switch">Select store
        <select value={storeId} onChange={e=>switchStore(Number(e.target.value))}>
          {stores.map(s=><option key={s.id} value={s.id}>#{s.id} · {s.name}</option>)}
        </select>
      </label>
      <nav aria-label="Merchant">
        <NavLink end to="/merchant"><Icon name="dashboard"/>Dashboard</NavLink>
        <NavLink to="/merchant/products"><Icon name="products"/>Products</NavLink>
        <NavLink to="/merchant/inventory"><Icon name="stock"/>Inventory</NavLink>
        <NavLink to="/merchant/orders"><Icon name="orders"/>Orders</NavLink>
        <NavLink to="/merchant/sales"><Icon name="sales"/>Sales reports</NavLink>
        <NavLink to="/merchant/settings"><Icon name="store"/>Store settings</NavLink>
      </nav>
    </aside>
    <div className="workspace">
    <header className="row"><div className="store-name"><span>Store #{storeId}</span>{overview.store}</div>
      <button className="primary" onClick={() => edit({})}><Icon name="plus"/>Add product</button></header>
    {error && <div role="alert">{error}</div>}
    {needsCatalog && !rows ? <div role="status">{error
      ? <button onClick={()=>{setError('');reload(n=>n+1)}}>Reload products</button>
      : 'Loading products…'}</div> : <Routes>
      <Route index element={<Dashboard key={revision} edit={edit} money={money} api={api} currency={currency}/>}/>
      <Route path="orders/:id?" element={<Orders {...{api}}/>}/>
      <Route path="sales" element={<Sales {...{api,money,currency}}/>}/>
      <Route path="settings" element={<StoreSettings api={api} store={overview} updated={updateStore}/>}/>
      <Route path="inventory" element={<Inventory rows={rows} save={save}/>}/>
      <Route path="products" element={<Products {...props}
        toggle={p => save({is_active:!p.is_active}, p.id).catch(err => setError(err.message))}/>}/>
      <Route path="*" element={<Link to="/merchant">Back to dashboard</Link>}/>
    </Routes>}
    {editing && <ProductForm currency={currency} product={editing} close={() => edit(null)} save={save}/>}
    </div>
  </main>
}
