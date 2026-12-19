import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AuthContext, destinations, useAuth } from './session'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!session?.user) return
    function expire() {
      if (Date.now() < session.expiresAt) return
      setSession({ expired: true })
      navigate('/login', { replace: true })
    }
    const timer = setTimeout(expire, Math.max(0, session.expiresAt - Date.now()))
    window.addEventListener('focus', expire)
    document.addEventListener('visibilitychange', expire)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', expire)
      document.removeEventListener('visibilitychange', expire)
    }
  }, [session, navigate])

  function logout() {
    setSession(null)
    navigate('/login', { replace: true })
  }

  return (
    <AuthContext.Provider value={{ user: session?.user, accessToken: session?.accessToken, expired: session?.expired, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function ProtectedRoute({ role, children }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={destinations[user.role]} replace />
  return children
}

export function AccountControl() {
  const { user, logout } = useAuth()
  if (!user) return <Link to="/login">Login</Link>
  return (
    <span className="auth-account">
      <Link to={destinations[user.role]}>{user.firstName}</Link>
      <button type="button" onClick={logout}>Log out</button>
    </span>
  )
}
