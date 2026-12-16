import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'

const payload = {
  user: { id: 'user-1', full_name: 'Asha Admin', email: 'admin@example.com', phone: null, is_active: true, is_verified: false, last_login: null },
  memberships: [
    { id: 'membership-1', school_id: 'school-1', school_name: 'North Campus', school_slug: 'north-campus', role_code: 'SCHOOL_ADMIN', role_name: 'School Admin', status: 'active' },
    { id: 'membership-2', school_id: 'school-2', school_name: 'South Campus', school_slug: 'south-campus', role_code: 'TEACHER', role_name: 'Teacher', status: 'active' },
  ],
  access_token: 'short-lived-access-token',
  token_type: 'bearer',
  expires_in: 900,
}

function SessionProbe() {
  const auth = useAuth()
  return <div>
    <output data-testid="auth-status">{auth.status}</output>
    <output>{auth.user?.full_name ?? 'anonymous'}</output>
    <output>{auth.selectedSchoolId ?? 'no-school'}</output>
    <output>{auth.selectedMembership?.role_code ?? 'no-role'}</output>
    <button onClick={() => void auth.login({ email: 'admin@example.com', password: 'a-valid-password' })}>Log in</button>
    <button onClick={() => auth.selectSchool('school-2')}>Select second school</button>
    <button onClick={() => void auth.logout()}>Log out</button>
  </div>
}

describe('AuthProvider session state', () => {
  beforeEach(() => {
    sessionStorage.clear()
    document.cookie = 'schoolflow_csrf=csrf-token; path=/'
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/auth/login')) return new Response(JSON.stringify(payload), { status: 200 })
      if (url.endsWith('/auth/logout')) return new Response(null, { status: 204 })
      return new Response(JSON.stringify({ error: { message: 'unexpected request' } }), { status: 500 })
    }))
  })

  it('loads an in-memory access token, selects a school, and clears state on logout', async () => {
    render(<AuthProvider><SessionProbe /></AuthProvider>)
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(screen.getByText('Asha Admin')).toBeInTheDocument())
    expect(screen.getByText('school-1')).toBeInTheDocument()
    expect(screen.getByText('SCHOOL_ADMIN')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Select second school' }))
    expect(screen.getByText('school-2')).toBeInTheDocument()
    expect(screen.getByText('TEACHER')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'))
    expect(sessionStorage.getItem('schoolflow.selectedSchoolId')).toBeNull()
    const requests = vi.mocked(fetch).mock.calls
    const logoutRequest = requests.find(([url]) => String(url).endsWith('/auth/logout'))
    expect(new Headers(logoutRequest?.[1]?.headers).get('X-CSRF-Token')).toBe('csrf-token')
  })
})
