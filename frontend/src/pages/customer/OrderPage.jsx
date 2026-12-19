import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/session'
import { Failure, Loading } from '../../components/customer/Feedback'
import { formatDate, formatMoney } from '../../components/customer/format'
import { useFilters, useLoad, useSessionGuard } from '../../components/customer/hooks'
import { OrderTracking } from '../../components/customer/OrderStatus'
import ProductArt from '../../components/customer/ProductArt'
import { getOrder, getProductsByIds } from '../../services/customerApi'

export default function OrderPage() {
  const { id } = useParams()
  const { accessToken } = useAuth()
  const guard = useSessionGuard()
  const { data: filters } = useFilters()
  const { data, error, loading, retry } = useLoad(id, async signal => {
    const { order } = await guard(getOrder(accessToken, id, signal))
    // The Orders API returns product ids only. Titles are a convenience, so the
    // order still shows when they cannot be loaded or a product was withdrawn.
    const ids = order.items.map(item => item.productId)
    const products = ids.length
      ? await getProductsByIds(ids, signal).then(result => result.products, () => []) : []
    return { order, products: new Map(products.map(product => [product.id, product])) }
  })
  const order = data?.order
  const store = filters?.stores.find(entry => entry.id === order?.storeId)

  return (
    <main className="shop">
      <Link to="/orders">My orders</Link>
      {loading && <Loading>Loading your order…</Loading>}
      {error && (error.status === 404 || error.status === 400
        ? <p className="shop-state">We could not find this order in your account.</p>
        : <Failure error={error} retry={retry} />)}
      {order && <>
        <h1>{store ? `Order from ${store.name}` : 'Order'}</h1>
        <p className="shop-note">Placed {formatDate(order.createdAt)}. Reference {order.orderNumber}</p>
        <OrderTracking status={order.status} />
        <div className="shop-split">
          <ul className="shop-lines">
            {order.items.map(item => {
              const product = data.products.get(item.productId)
              return (
                <li key={item.productId}>
                  <ProductArt category={product?.category} />
                  <div>
                    {product ? <Link to={'/products/' + product.id}>{product.title}</Link>
                      : <strong>Product {item.productId} (no longer sold)</strong>}
                    <p className="shop-note">{item.quantity} × {formatMoney(item.unitPrice, order.currency)}</p>
                  </div>
                  <p className="shop-amount">{formatMoney(item.lineTotal, order.currency)}</p>
                </li>
              )
            })}
          </ul>
          <aside className="shop-summary">
            <h2>Summary</h2>
            <dl>
              <dt>Subtotal</dt><dd>{formatMoney(order.subtotal, order.currency)}</dd>
              <dt>Shipping</dt><dd>{formatMoney(order.shippingFee, order.currency)}</dd>
              {Number(order.discount) > 0 && <><dt>Discount</dt><dd>−{formatMoney(order.discount, order.currency)}</dd></>}
              <dt>Total</dt><dd>{formatMoney(order.total, order.currency)}</dd>
              <dt>Ships to</dt><dd>{[order.shippingCity, order.shippingCountry].filter(Boolean).join(', ')}</dd>
            </dl>
          </aside>
        </div>
      </>}
    </main>
  )
}
