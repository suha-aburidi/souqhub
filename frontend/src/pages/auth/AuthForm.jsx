import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { destinations, requestAuth, startSession, useAuth } from '../../auth/session'
import './auth.css'

function validate(data, register) {
  const issues = {}
  if (register) {
    for (const key of ['firstName', 'lastName']) {
      if (!data[key] || [...data[key]].length > 100 || /\p{Cc}/u.test(data[key])) {
        issues[key] = 'Enter a name between 1 and 100 characters.'
      }
    }
  }
  if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(data.email) ||
      data.email.length > 190 || data.email.split('@')[0].length > 64) {
    issues.email = 'Enter a valid email address.'
  }
  if (!data.password.trim()) issues.password = 'Enter your password.'
  else if (register && [...data.password].length < 12) issues.password = 'Use at least 12 characters.'
  else if (new TextEncoder().encode(data.password).length > 512) issues.password = 'Password exceeds 512 bytes.'
  return issues
}

export default function AuthForm({ register = false }) {
  const { user, expired, setSession } = useAuth()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [issues, setIssues] = useState({})
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [visible, setVisible] = useState(false)
  const request = useRef(null)
  useEffect(() => () => request.current?.abort(), [])

  if (user) return <Navigate to={destinations[user.role]} replace />

  async function submit(event) {
    event.preventDefault()
    if (request.current) return
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    data.email = data.email.trim().toLowerCase()
    if (register) {
      data.firstName = data.firstName.trim()
      data.lastName = data.lastName.trim()
    }
    setError('')
    const invalid = validate(data, register)
    setIssues(invalid)
    if (Object.keys(invalid).length) {
      form.elements.namedItem(Object.keys(invalid)[0]).focus()
      return
    }
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setPending(true)
    try {
      if (register) {
        const result = await requestAuth('register', { body: data, signal })
        if (!result.user?.id) throw new Error('Could not confirm registration. Try signing in.')
        if (!signal.aborted) navigate('/login', { replace: true, state: { registered: true } })
      } else {
        const session = await startSession(data, signal)
        if (!signal.aborted) setSession(session)
      }
    } catch (err) {
      if (!signal.aborted) setError(err.message)
    } finally {
      request.current = null
      if (!signal.aborted) setPending(false)
    }
  }

  function field(name, label, autoComplete, type = 'text') {
    const password = name === 'password'
    const hint = issues[name] || (password && register && 'Use at least 12 characters.')
    return (
      <div className="auth-field">
        <label htmlFor={name}>{label}</label>
        <div className="auth-input">
          <input id={name} name={name} type={password && visible ? 'text' : type}
            autoComplete={autoComplete} required readOnly={pending}
            aria-invalid={!!issues[name]} aria-describedby={hint ? name + '-hint' : undefined}
            onChange={() => {
              if (issues[name]) setIssues({ ...issues, [name]: '' })
              setError('')
            }} />
          {password && <button type="button" onClick={() => setVisible(!visible)}
            aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? 'Hide' : 'Show'}</button>}
        </div>
        {hint && <small id={name + '-hint'} role={issues[name] ? 'alert' : undefined}>{hint}</small>}
      </div>
    )
  }

  return (
    <main className="auth-screen">
      <div className="auth-panel">
        <div className="auth-art" aria-hidden="true">
          <div className="auth-brand"><span>✳</span> SouqHub</div>
        </div>
        <form onSubmit={submit} noValidate aria-busy={pending}>
          <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
          <p>{register ? 'Register as a customer to shop on SouqHub.' : 'Sign in to your SouqHub account.'}</p>
          {!error && !register && state?.registered && <p role="status">Account created. You can sign in now.</p>}
          {!error && !register && expired && !state?.registered && <p role="status">Your session expired. Sign in again.</p>}
          {register && <div className="auth-names">
            {field('firstName', 'First name', 'given-name')}
            {field('lastName', 'Last name', 'family-name')}
          </div>}
          {field('email', 'Email address', register ? 'email' : 'username', 'email')}
          {field('password', 'Password', register ? 'new-password' : 'current-password', 'password')}
          {error && <p role="alert">{error}</p>}
          <button className="auth-submit" disabled={pending}>
            {pending ? (register ? 'Creating account…' : 'Signing in…') : (register ? 'Create account' : 'Sign in')}
          </button>
          <p className="auth-switch">
            {register ? 'Already have an account? ' : 'New to SouqHub? '}
            <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link>
          </p>
        </form>
      </div>
    </main>
  )
}
