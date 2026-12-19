import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../auth/session'
import { Failure, Loading } from '../../components/customer/Feedback'
import { formatDate, formatMoney, plural } from '../../components/customer/format'
import { useFilters, useLoad, useSessionGuard } from '../../components/customer/hooks'
import OrderStatus from '../../components/customer/OrderStatus'
import { getOrders } from '../../services/customerApi'

export default function OrdersPage() {
  const { accessToken } = useAuth()
  const guard = useSessionGuard()
  const { state } = useLocation()
  const { data: filters } = useFilters()
  const [more, setMore] = useState({ orders: [] })
  const [pending, setPending] = useState(false)
  const load = (before, signal) => guard(getOrders(accessToken, { limit: 20, before }, signal))
  const first = useLoad('orders', signal => load(undefined, signal))

  const orders = first.data && [...first.data.orders, ...more.orders]
  const next = (more.last || first.data)?.nextBefore
  const storeName = id => filters?.stores.find(store => store.id === id)?.name || `Store ${id}`

  async function loadMore() {
    setPending(true)
    try {
      const page = await load(next)
      setMore({ orders: [...more.orders, ...page.orders], last: page })
    } catch (error) {
      setMore({ ...more, error })
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="shop">
      {state?.placed && <p className="shop-banner" role="status">
        Thank you. {state.placed === 1 ? 'Your order is placed.' : `Your ${state.placed} orders are placed.`}
      </p>}
      {state?.placed && !state.cartCleared && <p className="shop-banner error" role="alert">
        We could not empty your cart. Remove the products you just bought before your next checkout.
      </p>}
      <h1>My orders</h1>
      {first.loading && <Loading>Loading your orders…</Loading>}
      {first.error && <Failure error={first.error} retry={first.retry} />}
      {orders?.length === 0 && <div className="shop-state">
        <p>You have not ordered anything yet.</p>
        <Link className="shop-button" to="/products">Browse products</Link>
      </div>}
      {orders?.length > 0 && <ul className="shop-orders shop-section">
        {orders.map(order => (
          <li key={order.id}>
            <div>
              <Link to={'/orders/' + order.id}>{storeName(order.storeId)}</Link>
              <p className="shop-note">{formatDate(order.createdAt)}, {plural(order.itemCount, 'item')}</p>
            </div>
            <OrderStatus status={order.status} />
            <p className="shop-amount">{formatMoney(order.total, order.currency)}</p>
          </li>
        ))}
      </ul>}
      {next && <div className="shop-more">
        <button className="shop-button quiet" onClick={loadMore} disabled={pending}>
          {pending ? 'Loading…' : 'Show older orders'}
        </button>
        {more.error && <p className="shop-inline-error" role="alert">{more.error.message}</p>}
      </div>}
    </main>
  )
}
