import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { reportCsv } from '../../services/sales'
import Icon from '../../components/merchant/Icon'

export function SalesChart({report, money, currency}) {
  const peak = Math.max(1,...report.days.slice(-14).map(d => d.sales))
  const [focus,setFocus] = useState(null)
  const active = report.days.slice(-14).find(d => d.date === focus) ?? report.days.at(-1)
  return <section className="sales-chart">
    <h2>Sales overview</h2><small>Latest 14 days with orders</small>
    {active ? <>
      <div aria-live="polite">{active.date} · {money(active.sales)} {currency} · {active.orders} orders</div>
      <div className="bars">{report.days.slice(-14).map(d =>
        <button key={d.date} type="button" className="sales-day"
          aria-label={d.date+' '+money(d.sales)+' '+d.orders+' orders'}
          aria-pressed={active.date === d.date} onFocus={() => setFocus(d.date)}
          onClick={() => setFocus(d.date)} onMouseEnter={() => setFocus(d.date)}>
          <span className="bar-space"><i style={{height:100*d.sales/peak+'%'}}/></span>
          <span className="bar-date">{d.date.slice(5)}</span>
        </button>)}</div>
    </> : 'No orders in this period.'}
  </section>
}

export default function Sales({api,money,currency}) {
  const [from,setFrom] = useState('')
  const [to,setTo] = useState('')
  const invalid = from && to && from > to
  const [data,setData] = useState(null)
  const [error,setError] = useState('')
  const path='sales?currency='+currency+(from?'&from='+from:'')+(to?'&to='+to:'')
  useEffect(()=>{
    if (invalid) return
    const controller=new AbortController()
    api.request(path,'GET',undefined,controller.signal).then(value=>{setData({path,value});setError('')})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message)})
    return ()=>controller.abort()
  },[api,path,invalid])
  const report=data?.path===path ? data.value : null
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([reportCsv(report,currency)],{type:'text/csv;charset=utf-8'}))
    link.download = 'sales-'+(from || 'start')+'-'+(to || 'end')+'.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href),1000)
  }
  return <>
    <div className="row heading"><h1>Sales reports</h1>
      <button onClick={download} disabled={invalid || !report?.count}>↓ Export CSV</button></div>
    <section className="row date-range">
      <label>From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
      <button onClick={()=>{setFrom('');setTo('')}}>All dates</button>
    </section>
    {invalid ? <div role="alert">Start date must be on or before the end date.</div> : !report ? <div role="status">{error || "Loading report…"}</div> : <>
      <div className="metrics">
        {[
          ['Sales',money(report.revenue),'sales'],['Orders',report.count,'orders'],
          ['Avg. paid order',money(report.average),'products'],['Refunds',money(report.refunds),'sales']
        ].map(([label,value,icon]) => <section key={label}><div className="row">{label}
          <span className="tile"><Icon name={icon}/></span></div><b>{value}</b></section>)}
      </div>
      <div className="note">Sales include shipping after discounts for paid, fulfilled, shipped and delivered orders. Refunds are shown separately by order date.</div>
      <div className="panels">
        <SalesChart {...{report,money,currency}}/>
        <section><h2>Best sellers</h2>Ranked by units sold
          {report.top.slice(0,5).map(p => <div className="row line" key={p.sku}>
            <b>{p.title}</b><span className="badge live">{p.units} units</span></div>)}
          {!report.top.length && <div className="line">No sales in this period.</div>}
        </section>
      </div>
      <section><h2>Order status</h2>
        {!report.count && 'No matching orders.'}
        {Object.entries(report.counts).map(([status,n]) => <div className="distribution" key={status}>
          <b>{status}</b><progress value={n} max={report.count} aria-label={status}/>{n}
        </div>)}
        <Link to="/merchant/orders">View all orders →</Link>
      </section>
    </>}
  </>
}
