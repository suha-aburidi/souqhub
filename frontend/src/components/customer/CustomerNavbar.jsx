import { Link, NavLink } from 'react-router-dom'
import { AccountControl } from '../../auth/AuthProvider'
import { useAuth } from '../../auth/session'
import { useCart } from './hooks'
import SearchBar from './SearchBar'
import './customer.css'

export default function CustomerNavbar() {
  const { user } = useAuth()
  const { cart } = useCart()
  const count = cart?.itemCount || 0
  return (
    <header className="shop-nav">
      <Link to="/" className="shop-brand"><span aria-hidden="true">✳</span> SouqHub</Link>
      <SearchBar />
      <nav aria-label="Main">
        <NavLink to="/products">Products</NavLink>
        {(!user || user.role === 'merchant') && <NavLink to="/merchant">Merchant</NavLink>}
        {(!user || user.role === 'admin') && <NavLink to="/admin">Admin</NavLink>}
        {user?.role === 'customer' && <>
          <NavLink to="/orders">My orders</NavLink>
          <NavLink to="/cart" aria-label={`Cart, ${count} items`}>
            Cart{count > 0 && <span className="shop-count">{count > 999 ? '999+' : count}</span>}
          </NavLink>
        </>}
        <AccountControl />
      </nav>
    </header>
  )
}
