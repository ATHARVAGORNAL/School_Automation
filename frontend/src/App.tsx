import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthContext'
import AppShell from './auth/AppShell'
import { LoginPage, RegisterPage } from './auth/AuthPages'
import ProtectedRoute from './auth/ProtectedRoute'
import RoleRoute from './auth/RoleRoute'
import DashboardPage from './modules/dashboard/App'
import { AccessPage, SchoolSettingsPage, StaffPage } from './modules/settings/WorkspacePages'

export default function App() {
  return <BrowserRouter><AuthProvider><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route element={<ProtectedRoute />}>
      <Route path="/app" element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="access" element={<AccessPage />} />
        <Route element={<RoleRoute roles={['SCHOOL_ADMIN']} />}>
          <Route path="staff" element={<StaffPage />} />
          <Route path="settings" element={<SchoolSettingsPage />} />
        </Route>
      </Route>
    </Route>
    <Route path="/" element={<Navigate to="/app" replace />} />
    <Route path="*" element={<Navigate to="/app" replace />} />
  </Routes></AuthProvider></BrowserRouter>
}
