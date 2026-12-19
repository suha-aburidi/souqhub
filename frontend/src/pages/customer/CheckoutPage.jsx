import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/session'
import { Failure, Loading } from '../../components/customer/Feedback'
import { formatMoney } from '../../components/customer/format'
import { useCart, useSessionGuard } from '../../components/customer/hooks'
import { placeOrder } from '../../services/customerApi'
import { Subtotals } from './CartPage'

const regions = new Intl.DisplayNames(['en'], { type: 'region' })
// Two-letter codes the browser can name, without groupings such as EU and UN.
const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const countries = letters.flatMap(a => letters.map(b => a + b))
  .filter(code => !/^(X[A-JL-Z]|Q[M-Z]|ZZ|EU|EZ|UN|AN|BU|CS|DD|FX|NT|SU|TP|YD|YU|ZR|AA|AC|CP|DG|EA|IC|TA|CQ|HV|NH|RH|VD|DY|UK)$/.test(code))
  .map(code => ({ code, name: regions.of(code) }))
  .filter(({ code, name }) => name !== code)
  .sort((a, b) => a.name.localeCompare(b.name))

// An attempt is kept until the server gives a definite answer. Sending it again
// uses the same Idempotency-Key and body, so the purchase cannot happen twice.
const storage = {
  key: userId => 'souqhub.checkout.' + userId,
  read(userId) {
    try {
      return JSON.parse(sessionStorage.getItem(this.key(userId)))
    } catch {
      return null
    }
  },
  write(userId, attempt) {
    if (attempt) sessionStorage.setItem(this.key(userId), JSON.stringify(attempt))
    else sessionStorage.removeItem(this.key(userId))
  },
}

export default function CheckoutPage() {
  const { user, accessToken } = useAuth()
  const { cart, error: cartError, refresh, clearPurchased } = useCart()
  const guard = useSessionGuard()
  const navigate = useNavigate()
  const [attempt, setAttempt] = useState(() => storage.read(user.id))
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(false)

  function remember(next) {
    storage.write(user.id, next)
    setAttempt(next)
  }

  async function send(current) {
    remember(current)
    setPending(true)
    setError(null)
    let result
    try {
      result = await guard(placeOrder(accessToken, current.key, current.body))
    } catch (err) {
      // 4xx means nothing was saved. Anything else is unknown: keep the attempt.
      if (err.status >= 400 && err.status < 500) {
        remember(null)
        refresh()
      }
      setError(err)
      setPending(false)
      return
    }
    storage.write(user.id, null)
    // The order exists now. A failure to empty the cart must not look like a failed order.
    const cartCleared = await clearPurchased(current.lines).then(() => true, () => false)
    navigate('/orders', { replace: true, state: { placed: result.orders.length, cartCleared } })
  }

  function submit(event) {
    event.preventDefault()
    if (pending) return
    const form = new FormData(event.currentTarget)
    const shippingCity = form.get('city').trim()
    send({
      key: crypto.randomUUID(),
      body: {
        shippingCountry: form.get('country'),
        ...(shippingCity && { shippingCity }),
        items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })),
      },
      lines: cart.items.map(({ productId, revision }) => ({ productId, revision })),
    })
  }

  if (attempt && !pending) {
    return (
      <main className="shop">
        <h1>Finish your checkout</h1>
        <div className="shop-state">
          {error && <p className="shop-inline-error" role="alert">{error.message}</p>}
          <p>We did not receive a confirmation for your last order. Check again to finish it. It will not be placed twice.</p>
          <button className="shop-button" onClick={() => send(attempt)}>Check again</button>
          <p>Or look in <Link to="/orders">My orders</Link> first. If the order is not there, you can <button
            className="shop-link" onClick={() => { remember(null); setError(null); refresh() }}>start again from your cart</button>.</p>
        </div>
      </main>
    )
  }

  const stores = new Set(cart?.items.map(item => item.product?.store.id))
  return (
    <main className="shop">
      <h1>Checkout</h1>
      {!cart && !cartError && <Loading>Loading your cart…</Loading>}
      {!cart && cartError && <Failure error={cartError} retry={refresh} />}
      {cart && !cart.readyForCheckout && !pending && <div className="shop-state">
        {error && <p className="shop-inline-error" role="alert">{error.message}</p>}
        <p>{cart.items.length ? 'Some products in your cart need your attention.' : 'Your cart is empty.'}</p>
        <Link className="shop-button" to={cart.items.length ? '/cart' : '/products'}>
          {cart.items.length ? 'Review your cart' : 'Browse products'}
        </Link>
      </div>}
      {cart && (cart.readyForCheckout || pending) && <form className="shop-split" onSubmit={submit}>
        <div className="shop-form">
          <h2>Shipping</h2>
          <fieldset disabled={pending}>
            <label>Country
              <select name="country" defaultValue="PS" required>
                {countries.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
            <label>City (optional)
              <input name="city" maxLength={80} autoComplete="address-level2" />
            </label>
          </fieldset>
          {stores.size > 1 && <p className="shop-note">
            Your products come from {stores.size} stores, so you will get {stores.size} separate orders. They are placed together, or not at all.
          </p>}
          <p className="shop-note">No payment is taken. The order starts as pending and the stock is reserved for you.</p>
        </div>
        <aside className="shop-summary">
          <h2>Your order</h2>
          <dl>
            {cart.items.map(({ productId, product, quantity, lineTotal }) => [
              <dt key={productId + '-label'}>{quantity} × {product?.title}</dt>,
              <dd key={productId}>{product && formatMoney(lineTotal, product.currency)}</dd>,
            ])}
          </dl>
          <Subtotals cart={cart} />
          <button className="shop-button" disabled={pending}>{pending ? 'Placing order…' : 'Place order'}</button>
          {error && <p className="shop-inline-error" role="alert">{error.message}</p>}
          <Link to="/cart">Edit cart</Link>
        </aside>
      </form>}
    </main>
  )
}
