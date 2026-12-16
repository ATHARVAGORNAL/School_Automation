import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginPage, RegisterPage } from './AuthPages'

const authMocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading',
}))

vi.mock('./AuthContext', () => ({
  useAuth: () => ({ status: authMocks.status, login: authMocks.login, register: authMocks.register }),
}))

function renderPage(element: React.ReactNode) {
  return render(<MemoryRouter>{element}</MemoryRouter>)
}

describe('authentication forms', () => {
  beforeEach(() => {
    authMocks.login.mockReset()
    authMocks.register.mockReset()
    authMocks.status = 'anonymous'
  })

  it('shows login validation and does not submit invalid values', async () => {
    const user = userEvent.setup()
    renderPage(<LoginPage />)
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
    expect(authMocks.login).not.toHaveBeenCalled()
  })

  it('submits valid login credentials and displays server errors', async () => {
    const user = userEvent.setup()
    authMocks.login.mockRejectedValue(new Error('Account unavailable'))
    renderPage(<LoginPage />)
    await user.type(screen.getByLabelText('Email address'), 'admin@example.com')
    await user.type(screen.getByLabelText('Password'), 'valid-password')
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    await waitFor(() => expect(authMocks.login).toHaveBeenCalledWith({ email: 'admin@example.com', password: 'valid-password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to sign in right now.')
  })

  it('requires a 12 character password before workspace registration', async () => {
    const user = userEvent.setup()
    renderPage(<RegisterPage />)
    await user.type(screen.getByLabelText('School name'), 'North Campus')
    await user.type(screen.getByLabelText('Administrator name'), 'Asha Admin')
    await user.type(screen.getByLabelText('Email address'), 'admin@example.com')
    await user.type(screen.getByLabelText(/Password/), 'too-short')
    await user.click(screen.getByRole('button', { name: /create workspace/i }))
    expect(await screen.findAllByText('Use at least 12 characters.')).toHaveLength(2)
    expect(authMocks.register).not.toHaveBeenCalled()
  })
})
