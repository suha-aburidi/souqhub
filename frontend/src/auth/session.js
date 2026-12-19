import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)
export const destinations = { customer: '/products', merchant: '/merchant', admin: '/admin' }

const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/$/, '')
const errors = {
  INVALID_INPUT: 'Check the details you entered and try again.',
  INVALID_CREDENTIALS: 'The email or password is incorrect.',
  UNAUTHORIZED: 'Your session expired. Sign in again.',
  ACCOUNT_DISABLED: 'This account is disabled. Contact your administrator.',
  EMAIL_IN_USE: 'An account already uses this email. Sign in instead.',
  AUTH_BUSY: 'Sign-in is busy. Wait a moment and try again.',
  BODY_TOO_LARGE: 'Your details are too long. Shorten them and try again.',
  NOT_FOUND: 'The authentication service is unavailable.',
  INTERNAL_ERROR: 'Something went wrong on the server. Try again later.',
}

export async function requestAuth(path, { body, token, signal }) {
  let response
  try {
    response = await fetch(base + '/auth/' + path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : { Authorization: 'Bearer ' + token },
      body: body && JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      cache: 'no-store',
      redirect: 'error',
    })
  } catch {
    throw new Error('Could not reach SouqHub. Check your connection and try again.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const code = data?.error?.code
    throw new Error(Object.hasOwn(errors, code) ? errors[code] : 'Unexpected server response. Try again later.')
  }
  return data
}

export async function startSession(credentials, signal) {
  const started = Date.now()
  const { accessToken, tokenType, expiresIn } = await requestAuth('login', { body: credentials, signal })
  if (tokenType !== 'Bearer' || typeof accessToken !== 'string' || !accessToken ||
      !Number.isInteger(expiresIn) || expiresIn <= 0) throw new Error('Could not verify your session.')
  const expiresAt = started + Math.min(expiresIn, 900) * 1000
  const { user } = await requestAuth('me', { token: accessToken, signal })
  if (Date.now() >= expiresAt) throw new Error(errors.UNAUTHORIZED)
  if (user?.status !== 'active' || !Object.hasOwn(destinations, user.role) ||
      typeof user.id !== 'string' || typeof user.firstName !== 'string') {
    throw new Error('Could not verify your account.')
  }
  return { user, accessToken, expiresAt }
}
