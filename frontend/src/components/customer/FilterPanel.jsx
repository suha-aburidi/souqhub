import { useFilters } from './hooks'

export default function FilterPanel({ params, setFilter, facets, search }) {
  const { data } = useFilters()
  const get = name => params.get(name) || ''
  const store = data?.stores.find(entry => String(entry.id) === get('storeId'))
  const currency = store?.currency || get('currency')
  const counts = facets && new Map(facets.categories.map(entry => [entry.name, entry.products]))
  const active = ['category', 'storeId', 'currency', 'minPrice', 'maxPrice'].some(name => params.has(name))

  function applyPrice(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    let [min, max] = ['minPrice', 'maxPrice'].map(name => form.get(name))
    if (min && max && Number(min) > Number(max)) [min, max] = [max, min]
    setFilter({ minPrice: min, maxPrice: max })
  }

  // Prices are only comparable within one currency.
  const resetPrice = { minPrice: '', maxPrice: '', sort: '' }

  return (
    <aside className="shop-filters" aria-label="Filters">
      <label>Category
        <select value={get('category')} onChange={event => setFilter({ category: event.target.value })}>
          <option value="">All categories</option>
          {data?.categories.map(({ name }) => (
            <option key={name} value={name}>{name}{counts && ` (${counts.get(name) || 0})`}</option>
          ))}
        </select>
      </label>
      <label>Store
        <select value={get('storeId')}
          onChange={event => setFilter({ storeId: event.target.value, currency: '', ...resetPrice })}>
          <option value="">All stores</option>
          {data?.stores.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>Currency
        <select value={currency} disabled={!!store}
          onChange={event => setFilter({ currency: event.target.value, ...resetPrice })}>
          <option value="">All currencies</option>
          {data?.currencies.map(code => <option key={code}>{code}</option>)}
        </select>
      </label>
      <form onSubmit={applyPrice} key={get('minPrice') + '-' + get('maxPrice')}>
        <fieldset disabled={!currency}>
          <legend>Price{currency && ` (${currency})`}</legend>
          <div className="shop-range">
            <input name="minPrice" type="number" min="0" max="99999999" step="0.01" placeholder="Min"
              aria-label="Minimum price" defaultValue={get('minPrice')} />
            <input name="maxPrice" type="number" min="0" max="99999999" step="0.01" placeholder="Max"
              aria-label="Maximum price" defaultValue={get('maxPrice')} />
            <button className="shop-button quiet">Apply</button>
          </div>
        </fieldset>
      </form>
      <label>Sort by
        <select value={get('sort')} onChange={event => setFilter({ sort: event.target.value })}>
          <option value="">{search ? 'Best match' : 'Newest'}</option>
          <option value="price_asc" disabled={!currency}>Price, low to high</option>
          <option value="price_desc" disabled={!currency}>Price, high to low</option>
        </select>
      </label>
      {!currency && <p className="shop-note">Choose a store or currency to filter or sort by price.</p>}
      {active && <button className="shop-link" onClick={() => setFilter(null)}>Clear filters</button>}
    </aside>
  )
}
