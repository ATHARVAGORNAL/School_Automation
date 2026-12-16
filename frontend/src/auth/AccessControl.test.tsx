import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { navForRole } from './AppShell'
import ProtectedRoute from './ProtectedRoute'
import RoleRoute from './RoleRoute'

const authMocks = vi.hoisted(() => ({
  status: 'authenticated' as 'anonymous' | 'authenticated' | 'loading',
  selectedMembership: { role_code: 'TEACHER' } as { role_code: string } | null,
}))

vi.mock('./AuthContext', () => ({ useAuth: () => authMocks }))

describe('route and navigation access', () => {
  beforeEach(() => {
    authMocks.status = 'authenticated'
    authMocks.selectedMembership = { role_code: 'TEACHER' }
  })

  it('redirects anonymous users away from protected routes', () => {
    authMocks.status = 'anonymous'
    render(<MemoryRouter initialEntries={['/private']}><Routes>
      <Route element={<ProtectedRoute />}><Route path="/private" element={<p>Private workspace</p>} /></Route>
      <Route path="/login" element={<p>Sign in page</p>} />
    </Routes></MemoryRouter>)
    expect(screen.getByText('Sign in page')).toBeInTheDocument()
  })

  it('redirects a teacher away from administrator-only routes', () => {
    render(<MemoryRouter initialEntries={['/staff']}><Routes>
      <Route path="/app" element={<p>Dashboard</p>} />
      <Route element={<RoleRoute roles={['SCHOOL_ADMIN']} />}><Route path="/staff" element={<p>Staff directory</p>} /></Route>
    </Routes></MemoryRouter>)
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
  })

  it('shows role-specific navigation items', () => {
    expect(navForRole('SCHOOL_ADMIN').map((item) => item.label)).toContain('Staff')
    expect(navForRole('TEACHER').map((item) => item.label)).toContain('Academic access')
    expect(navForRole('FEE_ADMINISTRATOR').map((item) => item.label)).toContain('Fee access')
    expect(navForRole('ADMISSIONS_COORDINATOR').map((item) => item.label)).toContain('Admissions access')
    expect(navForRole('TEACHER').map((item) => item.label)).not.toContain('Staff')
  })
})
