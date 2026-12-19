import { Link, useParams } from 'react-router-dom'
import AddToCart from '../../components/customer/AddToCart'
import { Failure, Loading } from '../../components/customer/Feedback'
import { formatMoney } from '../../components/customer/format'
import { useLoad } from '../../components/customer/hooks'
import ProductArt from '../../components/customer/ProductArt'
import { ProductGrid } from '../../components/customer/ProductCard'
import { getProduct, getProducts } from '../../services/customerApi'

function MoreFromStore({ product }) {
  const { data } = useLoad(product.id, signal => getProducts({ storeId: product.store.id, limit: 5 }, signal))
  const products = data?.products.filter(other => other.id !== product.id).slice(0, 4)
  if (!products?.length) return null
  return (
    <section className="shop-section">
      <div className="shop-heading">
        <h2>More from this store</h2><Link to={'/products?storeId=' + product.store.id}>See all</Link>
      </div>
      <ProductGrid products={products} />
    </section>
  )
}

export default function ProductPage() {
  const { id } = useParams()
  const { data, error, loading, retry } = useLoad(id, signal => getProduct(id, signal))
  const product = data?.product

  return (
    <main className="shop">
      <Link to="/products">All products</Link>
      {loading && <Loading />}
      {error && (error.status === 404 || error.status === 400
        ? <p className="shop-state">This product does not exist or is no longer sold.</p>
        : <Failure error={error} retry={retry} />)}
      {product && <>
        <article className="shop-product">
          <ProductArt category={product.category} />
          <div>
            <h1>{product.title}</h1>
            <p className="shop-price">{formatMoney(product.price, product.currency)}</p>
            <AddToCart key={product.id} product={product} withQuantity />
            <dl>
              <dt>Sold by</dt><dd><Link to={'/products?storeId=' + product.store.id}>{product.store.name}</Link></dd>
              <dt>Category</dt><dd><Link to={'/products?' + new URLSearchParams({ category: product.category })}>{product.category}</Link></dd>
              <dt>Availability</dt><dd>{product.inStock ? `${product.stock.toLocaleString('en')} in stock` : 'Out of stock'}</dd>
              <dt>SKU</dt><dd>{product.sku}</dd>
            </dl>
          </div>
        </article>
        <MoreFromStore product={product} />
      </>}
    </main>
  )
}
