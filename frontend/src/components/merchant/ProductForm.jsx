import { useEffect, useRef, useState } from 'react'

export default function ProductForm({ product, close, save, currency }) {
  const ref = useRef(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { ref.current.showModal() }, [])
  async function submit(event) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))

    setBusy(true)
    try {
      await save(fields, product.id)
      close()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return <dialog ref={ref} onCancel={close} aria-labelledby="product-title">
    <form onSubmit={submit}>
      <h2 id="product-title">{product.id ? 'Edit product' : 'Add product'}</h2>
      {Object.entries({title:'Product name', sku:'SKU', category:'Category',
        price:'Price ('+currency+')', stock_qty:'Units in stock'}).filter(([key])=>!product.id || key!=='stock_qty').map(([name, label]) =>
        <label key={name}>{label}
          <input name={name} defaultValue={product[name]} required
            type={['price','stock_qty'].includes(name) ? 'number' : 'text'}
            min="0" step={name === 'price' ? '0.01' : '1'} />
        </label>)}
      {product.id && <small>Use Inventory to adjust stock.</small>}
      {error && <div role="alert">{error}</div>}
      <div className="row"><button type="button" onClick={close}>Cancel</button>
        <button className="primary" disabled={busy}>Save product</button></div>
    </form>
  </dialog>
}
