import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/session'
import { useCart } from './hooks'
import Quantity from './Quantity'

export default function AddToCart({ product, withQuantity = false }) {
  const { user } = useAuth()
  const { add } = useCart()
  const [quantity, setQuantity] = useState(1)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState(null)

  if (!product.inStock) return <button className="shop-button" disabled>Out of stock</button>
  if (!user) return <Link className="shop-button quiet" to="/login">Sign in to buy</Link>
  if (user.role !== 'customer') return <p className="shop-note">Sign in with a customer account to buy.</p>

  async function submit() {
    setPending(true)
    setMessage(null)
    try {
      await add(product.id, quantity)
      setMessage({ text: 'Added to cart.' })
    } catch (err) {
      setMessage({ error: true, text: err.message })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="shop-add">
      {withQuantity && <Quantity value={quantity} max={product.stock} onChange={setQuantity} label={product.title} />}
      <button className="shop-button" onClick={submit} disabled={pending} aria-label={`Add ${product.title} to cart`}>
        {pending ? 'Adding…' : 'Add to cart'}
      </button>
      <span role="status" className={message?.error ? 'shop-inline-error' : 'shop-inline-ok'}>{message?.text}</span>
    </div>
  )
}
