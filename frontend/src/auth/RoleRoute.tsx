import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthContext'

export default function RoleRoute({ roles }: { roles: string[] }) {
  const { selectedMembership } = useAuth()
  return selectedMembership && roles.includes(selectedMembership.role_code) ? <Outlet /> : <Navigate to="/app" replace />
}
