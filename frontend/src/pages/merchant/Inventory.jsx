import { useState } from 'react'

function level(qty) {
  if (qty === 0) return 'Sold out'
  return qty <= 5 ? 'Low stock' : 'In stock'
}

export default function Inventory({ rows, save }) {
  const [filter, setFilter] = useState('All')
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const levels = ['In stock', 'Low stock', 'Sold out']
  const visible = rows.filter(p =>
    (filter === 'All' || level(p.stock_qty) === filter) &&
    [p.title, p.sku, p.category].some(x => x.toLowerCase().includes(query.trim().toLowerCase())))
  async function update(event, product) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const qty = Number(form.get('quantity'))
    const mode = form.get('mode')
    const change = mode === 'set' ? {stock_qty:qty,expected_stock_qty:product.stock_qty}
      : {delta:mode === 'add' ? qty : -qty}
    setBusy(true)
    try {
      const updated = await save(change, product.id)
      if (updated) setMessage(product.title + ' updated to ' + updated.stock_qty + ' units.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setBusy(false)
    }
  }
  return <>
    <h1>Inventory</h1>
    <div className="metrics">
      <section>Total units<b>{rows.reduce((sum,p) => sum + p.stock_qty, 0)}</b></section>
      {levels.map(label => <section key={label}>{label}
        <b>{rows.filter(p => level(p.stock_qty) === label).length}</b>
      </section>)}
    </div>
    <div className="note">Includes inactive products. Low stock means 1–5 units. Dashboard alerts also include sold-out items and only cover active products.</div>
    <section>
      <div className="row filters">
        <input type="search" aria-label="Search inventory" placeholder="Name, SKU or category"
          value={query} onChange={e => setQuery(e.target.value)}/>
        <select aria-label="Stock level" value={filter} onChange={e => setFilter(e.target.value)}>
          {['All', ...levels].map(label => <option key={label}>{label}</option>)}
        </select>
        {visible.length} of {rows.length}
      </div>
      <div role="status">{message}</div>
      <div className="scroll"><table>
        <thead><tr><th>Product</th><th>Listing</th><th>Units</th><th>Stock level</th><th>Adjust stock</th></tr></thead>
        <tbody>{visible.map(p => <tr key={p.id}>
          <td><b>{p.title}</b><br/>{p.sku}</td>
          <td>{p.is_active ? 'Active' : 'Inactive'}</td>
          <td>{p.stock_qty}</td>
          <td className={p.stock_qty === 0 ? 'empty' : p.stock_qty <= 5 ? 'warn' : ''}>{level(p.stock_qty)}</td>
          <td><form className="row quantity" key={p.stock_qty} onSubmit={event => update(event,p)}>
            <select name="mode" aria-label={'Action for '+p.title} onChange={e=>{
              const field=e.target.form.elements.quantity
              field.min=e.target.value==='set'?'0':'1'
              field.value=e.target.value==='set'?p.stock_qty:1
            }}><option value="set">Set</option><option value="add">Add (+)</option><option value="remove">Remove (−)</option></select>
            <input aria-label={'Quantity for ' + p.title} type="number" required min="0" max="2147483647"
              step="1" name="quantity" defaultValue={p.stock_qty}/>
            <button className="primary" disabled={busy}>Save</button>
          </form></td>
        </tr>)}</tbody>
      </table></div>
      {!visible.length && <div>No matching products.</div>}
    </section>
  </>
}
