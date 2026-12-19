import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Failure, Loading } from '../../components/customer/Feedback'
import FilterPanel from '../../components/customer/FilterPanel'
import { plural } from '../../components/customer/format'
import { useFilters, useLoad } from '../../components/customer/hooks'
import { ProductGrid } from '../../components/customer/ProductCard'
import { getProducts, searchProducts } from '../../services/customerApi'

const names = ['category', 'storeId', 'currency', 'minPrice', 'maxPrice', 'sort']

// One page for /products (MySQL) and /search (Elasticsearch). The address holds
// every filter, so a filtered view can be shared and the Back button works.
export default function CataloguePage({ search = false }) {
  const [params, setParams] = useSearchParams()
  const q = search ? (params.get('q') || '').trim() : ''

  function setFilter(changes) {
    const next = new URLSearchParams(params)
    const entries = changes ? Object.entries(changes) : names.map(name => [name, ''])
    for (const [name, value] of entries) value ? next.set(name, value) : next.delete(name)
    setParams(next)
  }

  const filters = Object.fromEntries(names.map(name => [name, params.get(name)]))
  const key = JSON.stringify([search, q, filters])
  if (search && !q) {
    return <main className="shop"><h1>Search</h1><p className="shop-state">Type what you are looking for in the search field above.</p></main>
  }
  return <Results key={key} {...{ search, q, filters, params, setFilter }} />
}

function Results({ search, q, filters, params, setFilter }) {
  const { data: options } = useFilters()
  const [more, setMore] = useState({ products: [] })
  const [pending, setPending] = useState(false)

  const load = (next, signal) => search
    ? searchProducts({ q, ...filters, page: next }, signal)
    : getProducts({ ...filters, cursor: next }, signal)
  const first = useLoad('first', signal => load(undefined, signal))

  const last = more.last || first.data
  const next = search ? last?.hasMore && last.page + 1 : last?.nextCursor
  const seen = new Set(first.data?.products.map(product => product.id))
  const products = first.data && [...first.data.products, ...more.products.filter(product => !seen.has(product.id))]

  async function loadMore() {
    setPending(true)
    try {
      const page = await load(next)
      setMore({ products: [...more.products, ...page.products], last: page })
    } catch (error) {
      setMore({ ...more, error })
    } finally {
      setPending(false)
    }
  }

  const store = options?.stores.find(entry => String(entry.id) === filters.storeId)
  const title = search ? `Results for “${q}”` : store?.name || filters.category || 'All products'

  return (
    <main className="shop">
      <h1>{title}</h1>
      {search && first.data && <p className="shop-note">
        {/* The index counts matches. Unavailable products are removed when they are shown. */}
        {plural(filters.category ? first.data.facets.categories.find(c => c.name === filters.category)?.products || 0 : first.data.total, 'match').replace('matchs', 'matches')}
      </p>}
      <div className="shop-browse">
        <FilterPanel params={params} setFilter={setFilter} facets={first.data?.facets} search={search} />
        <section aria-label="Products" aria-busy={first.loading}>
          {first.loading && <Loading>Loading products…</Loading>}
          {first.error && <Failure error={first.error} retry={first.retry}>
            {search && <Link to="/products">Browse all products</Link>}
          </Failure>}
          {products?.length === 0 && <p className="shop-state">
            {search ? 'Nothing matches. Check the spelling or clear some filters.' : 'No products match these filters.'}
          </p>}
          {products?.length > 0 && <ProductGrid products={products} />}
          {next && <div className="shop-more">
            <button className="shop-button quiet" onClick={loadMore} disabled={pending}>
              {pending ? 'Loading…' : 'Show more products'}
            </button>
            {more.error && <p className="shop-inline-error" role="alert">{more.error.message}</p>}
          </div>}
        </section>
      </div>
    </main>
  )
}
