import { useState, useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
const transitions={pending:['cancelled'],paid:['fulfilled'],fulfilled:['shipped'],shipped:['delivered'],delivered:[],cancelled:[],refunded:[]}
const format=currency=>new Intl.NumberFormat('en-US',{style:'currency',currency}).format

function Badge({status}) {
  return <span className={'badge order-state '+status}>{status}</span>
}

function OrderDetails({api,order, money, updated, back}) {
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const next = transitions[order?.status]?.[0]
  async function advance() {
    if (!window.confirm('Change '+order.order_number+' from '+order.status+' to '+next+'?')) return
    setBusy(true)
    try {
      await api.request('orders/'+order.id+'/status','PATCH',{expected_status:order.status,status:next})
      updated({...order,status:next})
      setMessage('Order updated to '+next+'.')
    } catch (err) {
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }
  return <>
    <div className="order-back"><Link to={back}>← Back to orders</Link></div>
    {!order ? <h1>Order not found</h1> : <>
      <div className="row heading">
        <h1>Order #{order.order_number} <Badge status={order.status}/></h1>
        {next && <button disabled={busy} className="primary" onClick={advance}>
          {next === 'cancelled' ? 'Cancel order' : 'Mark as '+next}
        </button>}
      </div>
      <div role="status">{message}</div>
      <div className="panels order-detail">
        <section><h2>Order items ({order.item_count})</h2>
          <div className="scroll"><table>
            <thead><tr><th>Product</th><th>Unit price</th><th>Qty</th><th>Total</th></tr></thead>
            <tbody>{order.items.map(item => <tr key={item.product_id}>
              <td><b>{item.title}</b><br/>{item.sku}</td><td>{money(item.unit_price)}</td>
              <td>{item.quantity}</td><td>{money(item.line_total)}</td>
            </tr>)}</tbody>
          </table></div>
          <div className="receipt">
            <div className="row">Subtotal <span>{money(order.subtotal)}</span></div>
            <div className="row">Shipping <span>{money(order.shipping_fee)}</span></div>
            <div className="row">Discount <span>{money(-order.discount || 0)}</span></div>
            <b className="row">Order total <span>{money(order.total)}</span></b>
          </div>
        </section>
        <section><h2>Customer & delivery</h2>
          <div className="line row">Customer <b>{order.customer}</b></div>
          <div className="line row">Destination <b>{order.shipping_city}, {order.shipping_country}</b></div>
          <div className="line row">Order date <b>{order.created_at}</b></div>
          <div className="line row">Status <Badge status={order.status}/></div>
          <div className="order-note">Changes only update the order status. Payments and inventory stay unchanged.</div>
        </section>
      </div>
    </>}
  </>
}

export default function Orders({api}) {
  const {id}=useParams()
  const [params,setParams]=useSearchParams()
  const suffix=params.size?'?'+params.toString():''
  const query=params.get('q') || ''
  const status=params.get('status') || ''
  const page=Number(params.get('page')) || 1
  const [data,setData]=useState(null)
  const [failure,setFailure]=useState(null)
  const path=id ? 'orders/'+encodeURIComponent(id) : 'orders'+suffix
  useEffect(()=>{
    const controller=new AbortController()
    const timer=setTimeout(()=>{
      api.request(path,'GET',undefined,controller.signal)
        .then(value=>{if(!controller.signal.aborted){setData({path,value});setFailure(null)}})
        .catch(err=>{if(!controller.signal.aborted)setFailure({path,message:err.message})})
    },query && !id ? 300 : 0)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[api,path,query,id])
  const result=data?.path===path ? data.value : null
  const message=failure?.path===path ? failure.message : 'Loading orders…'
  if(id) return result ? <OrderDetails api={api} key={id} order={result}
    money={format(result.currency)} updated={value=>setData({path,value})} back={'/merchant/orders'+suffix}/>
    : <div role="status">{message} <Link to="/merchant/orders">Back to orders</Link></div>
  const visible=result?.orders || []
  function filter(name,value) {
    const next=new URLSearchParams(params)
    if(name!=='page') next.delete('page')
    if(value) next.set(name,value)
    else next.delete(name)
    setParams(next,{replace:true})
  }
  return <>
    <h1>Orders</h1>
    <section>
      <div className="row filters">
        <input type="search" aria-label="Search orders" placeholder="Order number, customer or city"
          value={query} onChange={e => filter('q',e.target.value)}/>
        <select aria-label="Order status" value={status} onChange={e => filter('status',e.target.value)}>
          <option value="">All statuses</option>
          {Object.keys(transitions).map(s => <option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}
        </select>
        {result && <span>{result.total.toLocaleString()} orders</span>}
      </div>
      <div className="scroll"><table className="orders-table">
        <thead><tr>{['Order','Customer','Date','Units','Status','Total','Details'].map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{visible.map(o => <tr key={o.id}>
          <td><b>#{o.order_number}</b></td><td>{o.customer}<br/>{o.shipping_city}</td>
          <td>{o.created_at}</td><td>{o.item_count}</td><td><Badge status={o.status}/></td>
          <td><b>{format(o.currency)(o.total)}</b></td>
          <td><Link aria-label={'View '+o.order_number} to={'/merchant/orders/'+o.id+suffix}>View →</Link></td>
        </tr>)}</tbody>
      </table></div>
      {!result && <div role="status">{message}</div>}
      {result && !visible.length && <div className="row line">No matching orders.
        <button onClick={() => setParams({})}>Clear filters</button></div>}
      {result && <div className="row line">
        <button disabled={page<=1} onClick={()=>filter('page',page-1)}>Previous</button>
        Page {page} of {Math.max(1,Math.ceil(result.total/result.limit))}
        <button disabled={page*result.limit>=result.total} onClick={()=>filter('page',page+1)}>Next</button>
      </div>}
    </section>
  </>
}
