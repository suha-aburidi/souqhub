import { createContext, useCallback, useContext, useEffect, useEffectEvent, useState } from 'react'
import { useAuth } from '../../auth/session'
import { getFilters } from '../../services/customerApi'

export const CartContext = createContext(null)
export const useCart = () => useContext(CartContext)

// Ends the local session when the API rejects the token, then rethrows.
export function useSessionGuard() {
  const { setSession } = useAuth()
  return useCallback(async promise => {
    try {
      return await promise
    } catch (err) {
      if (err.code === 'UNAUTHORIZED' || err.code === 'ACCOUNT_DISABLED') setSession({ expired: true })
      throw err
    }
  }, [setSession])
}

// Loads again whenever `key` changes and ignores answers to older keys.
export function useLoad(key, load) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({})
  const id = key + '#' + attempt
  const run = useEffectEvent(load)
  useEffect(() => {
    const controller = new AbortController()
    run(controller.signal).then(
      data => { if (!controller.signal.aborted) setState({ id, data }) },
      error => { if (!controller.signal.aborted) setState({ id, error }) },
    )
    return () => controller.abort()
  }, [id])
  const current = state.id === id ? state : {}
  return {
    data: current.data,
    error: current.error,
    loading: state.id !== id,
    retry: () => setAttempt(attempt + 1),
  }
}

// Categories, stores and currencies rarely change, so pages share one request.
let filters
export function useFilters() {
  return useLoad('filters', () => {
    filters ??= getFilters().catch(err => {
      filters = undefined
      throw err
    })
    return filters
  })
}
