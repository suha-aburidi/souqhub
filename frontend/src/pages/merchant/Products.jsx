import Icon from '../../components/merchant/Icon'
import { useState } from 'react'

export default function Products({ rows, edit, toggle, money }) {
  const [query, search] = useState('')
  const [status, filter] = useState('All')

  const visible = rows.filter(p =>
    [p.title,p.sku,p.category].some(s => s.toLowerCase().includes(query.trim().toLowerCase()))
    && (status === 'All' || (status === 'Active') === p.is_active))
  return <>
    <h1>Products</h1>
    <section>
      <div className="row filters">
        <input type="search" aria-label="Search products" placeholder="Name, SKU or category"
          value={query} onChange={e => search(e.target.value)}/>
        <select aria-label="Product status" value={status} onChange={e => filter(e.target.value)}>
          <option>All</option><option>Active</option><option>Inactive</option>
        </select>
        {visible.length} of {rows.length}
      </div>
      <div className="scroll"><table>
        <thead><tr>{['Product','Category','Price','Stock','Status','Actions']
          .map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{visible.map(p => <tr key={p.id}>
          <td><b>{p.title}</b><br/>{p.sku}</td><td>{p.category}</td>
          <td>{money(p.price)}</td><td><span className={p.stock_qty === 0 ? "empty" : p.stock_qty <= 5 ? "warn" : ""}>{p.stock_qty || "Sold out"}</span></td>
          <td><span className={p.is_active ? "badge live" : "badge"}>{p.is_active ? "Active" : "Inactive"}</span></td>
          <td><button onClick={() => edit(p)}><Icon name="edit"/>Edit</button>{' '}
            <button onClick={() => toggle(p)}>{p.is_active ? 'Deactivate' : 'Activate'}</button></td>
        </tr>)}</tbody>
      </table></div>
      {!visible.length && <div role="status">No matching products.</div>}
    </section>
  </>
}
