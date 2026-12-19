import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/session'
import * as api from '../../services/customerApi'
import { CartContext, useSessionGuard } from './hooks'

export function CartProvider({ children }) {
  const { user, accessToken } = useAuth()
  const guard = useSessionGuard()
  const [state, setState] = useState({})
  const queue = useRef(Promise.resolve())
  const token = user?.role === 'customer' ? accessToken : null

  // One request at a time, so a slow older answer cannot replace a newer cart.
  const send = useCallback(call => {
    const result = queue.current.then(async () => {
      const { cart } = await guard(call())
      setState({ token, cart })
      return cart
    })
    queue.current = result.catch(() => {})
    return result
  }, [guard, token])

  const refresh = useCallback(() => send(() => api.getCart(token))
    .catch(error => setState({ token, error })), [send, token])

  useEffect(() => {
    if (token) refresh()
  }, [token, refresh])

  const value = useMemo(() => {
    const current = token && state.token === token ? state : {}
    return {
      cart: current.cart,
      error: current.error,
      refresh,
      add: (id, quantity) => send(() => api.addCartItem(token, id, quantity)),
      update: (id, quantity) => send(() => api.updateCartItem(token, id, quantity)),
      remove: id => send(() => api.removeCartItem(token, id)),
      clearPurchased: items => send(() => api.clearPurchased(token, items)),
    }
  }, [state, token, refresh, send])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
