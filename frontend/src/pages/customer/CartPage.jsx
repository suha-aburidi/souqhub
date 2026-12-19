import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Failure, Loading } from '../../components/customer/Feedback'
import { formatMoney, plural } from '../../components/customer/format'
import { useCart } from '../../components/customer/hooks'
import ProductArt from '../../components/customer/ProductArt'
import Quantity from '../../components/customer/Quantity'

function CartLine({ item }) {
  const { update, remove } = useCart()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const { product, productId, quantity, issue } = item
  const name = product?.title || `Product ${productId}`

  async function change(action) {
    setPending(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <li aria-busy={pending}>
      <ProductArt category={product?.category} />
      <div>
        {product ? <Link to={'/products/' + productId}>{name}</Link> : <strong>{name}</strong>}
        {product && <p className="shop-note">{product.store.name}, {formatMoney(product.price, product.currency)} each</p>}
        <div className="shop-line-tools">
          {product && product.inStock && <Quantity value={quantity} max={product.stock} label={name} disabled={pending}
            onChange={next => change(() => update(productId, next))} />}
          <button className="shop-link" disabled={pending} aria-label={`Remove ${name}`}
            onClick={() => change(() => remove(productId))}>Remove</button>
        </div>
        {issue && <p className="shop-inline-error">
          {!product ? 'No longer available. Remove it to continue.'
            : product.inStock ? `Only ${product.stock} in stock. Reduce the quantity to continue.`
              : 'Out of stock. Remove it to continue.'}
        </p>}
        {error && <p className="shop-inline-error" role="alert">{error}</p>}
      </div>
      {product && <p className="shop-amount">{formatMoney(item.lineTotal, product.currency)}</p>}
    </li>
  )
}

export function Subtotals({ cart }) {
  return (
    <dl>
      {cart.subtotals.map(({ currency, amount }) => [
        <dt key={currency + '-label'}>{cart.subtotals.length > 1 ? `Subtotal in ${currency}` : 'Subtotal'}</dt>,
        <dd key={currency}>{formatMoney(amount, currency)}</dd>,
      ])}
    </dl>
  )
}

export default function CartPage() {
  const { cart, error, refresh } = useCart()
  return (
    <main className="shop">
      <h1>Your cart</h1>
      {!cart && !error && <Loading>Loading your cart…</Loading>}
      {!cart && error && <Failure error={error} retry={refresh} />}
      {cart?.items.length === 0 && <div className="shop-state">
        <p>Your cart is empty.</p>
        <Link className="shop-button" to="/products">Browse products</Link>
      </div>}
      {cart?.items.length > 0 && <div className="shop-split">
        <ul className="shop-lines">{cart.items.map(item => <CartLine key={item.productId} item={item} />)}</ul>
        <aside className="shop-summary">
          <h2>{plural(cart.itemCount, 'item')}</h2>
          <Subtotals cart={cart} />
          {cart.readyForCheckout
            ? <Link className="shop-button" to="/checkout">Go to checkout</Link>
            : <><button className="shop-button" disabled>Go to checkout</button>
              <p className="shop-inline-error">Fix the marked products first.</p></>}
          <p className="shop-note">Prices and stock are checked again when you place the order.</p>
        </aside>
      </div>}
    </main>
  )
}
