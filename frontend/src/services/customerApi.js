const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/$/, '')

const messages = {
  INVALID_INPUT: 'Some of the details are not valid. Check them and try again.',
  UNAUTHORIZED: 'Your session expired. Sign in again.',
  ACCOUNT_DISABLED: 'This account is disabled. Contact your administrator.',
  FORBIDDEN: 'This page is for customer accounts.',
  NOT_FOUND: 'We could not find what you were looking for.',
  PRODUCT_UNAVAILABLE: 'This product is no longer available.',
  INSUFFICIENT_STOCK: 'There is not enough stock for that quantity.',
  CART_FULL: 'Your cart already holds 100 different products. Remove one to add another.',
  CART_UNAVAILABLE: 'Your cart is temporarily unavailable. Try again in a moment.',
  SEARCH_UNAVAILABLE: 'Search is temporarily unavailable. You can still browse all products.',
  ORDER_LIMIT_EXCEEDED: 'This order is too large. Reduce the quantities and try again.',
  CUSTOMER_LINK_CONFLICT: 'A store already has a customer with your email. Contact support to link your account.',
  CUSTOMER_NAME_TOO_LONG: 'Your name is too long for this store (60 characters at most).',
  IDEMPOTENCY_CONFLICT: 'This checkout changed after it was sent. Start again from your cart.',
  CHECKOUT_BUSY: 'Checkout is busy. Try again.',
  CHECKOUT_UNCONFIRMED: 'We could not confirm your order. Try again: it will not be placed twice.',
  INTERNAL_ERROR: 'Something went wrong on the server. Try again later.',
}

export class ApiError extends Error {
  constructor(code, status = 0, details = {}) {
    super(code === 'INSUFFICIENT_STOCK' && details.available !== undefined
      ? `Only ${details.available} in stock.`
      : messages[code] || 'Could not reach SouqHub. Check your connection and try again.')
    this.code = code
    this.status = status
  }
}

async function request(path, { method = 'GET', body, token, signal, headers } = {}) {
  let response
  const timeout = AbortSignal.timeout(15000)
  try {
    response = await fetch(base + path, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: 'Bearer ' + token }),
        ...headers,
      },
      body: body && JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch {
    throw new ApiError('NETWORK')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const { code = 'INTERNAL_ERROR', ...details } = data?.error || {}
    throw new ApiError(code, response.status, details)
  }
  return data
}

function query(params) {
  const entries = Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  return entries.length ? '?' + new URLSearchParams(entries) : ''
}

// Public catalogue
export const getProducts = (params, signal) => request('/products' + query(params), { signal })
export const getProductsByIds = (ids, signal) => request('/products' + query({ ids: ids.join(',') }), { signal })
export const getProduct = (id, signal) => request('/products/' + encodeURIComponent(id), { signal })
export const getFilters = signal => request('/products/filters', { signal })
export const searchProducts = (params, signal) => request('/search/products' + query(params), { signal })

// Signed-in customer
export const getCart = token => request('/cart', { token })
export const addCartItem = (token, productId, quantity) =>
  request('/cart/items', { method: 'POST', token, body: { productId, quantity } })
export const updateCartItem = (token, productId, quantity) =>
  request('/cart/items/' + productId, { method: 'PATCH', token, body: { quantity } })
export const removeCartItem = (token, productId) =>
  request('/cart/items/' + productId, { method: 'DELETE', token })
export const clearPurchased = (token, items) =>
  request('/cart/purchased', { method: 'POST', token, body: { items } })

// Orders API (Suha)
export const placeOrder = (token, key, body) =>
  request('/orders', { method: 'POST', token, body, headers: { 'Idempotency-Key': key } })
export const getOrders = (token, params, signal) => request('/orders/my' + query(params), { token, signal })
export const getOrder = (token, id, signal) =>
  request('/orders/' + encodeURIComponent(id), { token, signal })
