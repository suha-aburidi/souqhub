import { Link } from 'react-router-dom'
import AddToCart from './AddToCart'
import { formatMoney } from './format'
import ProductArt from './ProductArt'

export default function ProductCard({ product }) {
  return (
    <li className="shop-card">
      <Link to={'/products/' + product.id}>
        <ProductArt category={product.category} />
        <h3>{product.title}</h3>
      </Link>
      <Link className="shop-store" to={'/products?storeId=' + product.store.id}>{product.store.name}</Link>
      <p className="shop-price">{formatMoney(product.price, product.currency)}</p>
      <AddToCart product={product} />
    </li>
  )
}

export function ProductGrid({ products }) {
  return <ul className="shop-grid">{products.map(product => <ProductCard key={product.id} product={product} />)}</ul>
}
