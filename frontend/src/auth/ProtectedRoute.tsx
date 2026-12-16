import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function ProtectedRoute() {
  const { status } = useAuth()
  if (status === 'loading') return <main className="auth-page"><div className="auth-card" role="status">Checking your session…</div></main>
  if (status === 'anonymous') return <Navigate to="/login" replace />
  return <Outlet />
}
