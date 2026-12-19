import { Link } from 'react-router-dom'
import { Failure, Loading } from '../../components/customer/Feedback'
import { plural } from '../../components/customer/format'
import { useFilters, useLoad } from '../../components/customer/hooks'
import ProductArt from '../../components/customer/ProductArt'
import { ProductGrid } from '../../components/customer/ProductCard'
import { getProducts } from '../../services/customerApi'

export default function HomePage() {
  const { data: filters } = useFilters()
  const newest = useLoad('newest', signal => getProducts({ limit: 8 }, signal))

  return (
    <main className="shop">
      <section className="shop-hero">
        <h1>One market, many stores.</h1>
        <p>Shop independent merchants in one place, with one cart and one account.</p>
        <Link className="shop-button" to="/products">Browse products</Link>
      </section>

      {filters && <section className="shop-section">
        <h2 className="shop-heading">Categories</h2>
        <ul className="shop-categories">
          {filters.categories.map(({ name }) => (
            <li key={name}>
              <Link to={'/products?' + new URLSearchParams({ category: name })}>
                <ProductArt category={name} />{name}
              </Link>
            </li>
          ))}
        </ul>
      </section>}

      <section className="shop-section">
        <div className="shop-heading"><h2>New arrivals</h2><Link to="/products">See all products</Link></div>
        {newest.loading && <Loading />}
        {newest.error && <Failure error={newest.error} retry={newest.retry} />}
        {newest.data && <ProductGrid products={newest.data.products} />}
      </section>

      {filters && <section className="shop-section">
        <h2 className="shop-heading">Largest stores</h2>
        <ul className="shop-stores">
          {filters.stores.slice(0, 12).map(store => (
            <li key={store.id}>
              <Link to={'/products?storeId=' + store.id}>{store.name}</Link>
              <p className="shop-note">{plural(store.products, 'product')}, prices in {store.currency}</p>
            </li>
          ))}
        </ul>
      </section>}
    </main>
  )
}
