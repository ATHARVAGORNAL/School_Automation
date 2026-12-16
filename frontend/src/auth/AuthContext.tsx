import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../lib/api'
import type { AuthPayload, CurrentUser, SchoolMembership } from './types'

type AuthStatus = 'loading' | 'anonymous' | 'authenticated'
type Credentials = { email: string; password: string }
type Registration = Credentials & {
  full_name: string
  school_name: string
  school_slug?: string
  school_email?: string
  phone?: string
}

type AuthContextValue = {
  status: AuthStatus
  user: CurrentUser | null
  memberships: SchoolMembership[]
  accessToken: string | null
  selectedSchoolId: string | null
  selectedMembership: SchoolMembership | null
  login: (credentials: Credentials) => Promise<void>
  register: (input: Registration) => Promise<void>
  logout: () => Promise<void>
  selectSchool: (schoolId: string) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)
let refreshFlight: Promise<AuthPayload | null> | null = null
const csrfCookieName = import.meta.env.VITE_AUTH_CSRF_COOKIE_NAME ?? 'schoolflow_csrf'

function readCsrfCookie(): string | null {
  const key = `${csrfCookieName}=`
  const item = document.cookie.split('; ').find((cookie) => cookie.startsWith(key))
  return item ? decodeURIComponent(item.slice(key.length)) : null
}

function refreshSession(): Promise<AuthPayload | null> {
  const csrf = readCsrfCookie()
  if (!csrf) return Promise.resolve(null)
  if (!refreshFlight) {
    refreshFlight = apiRequest<AuthPayload>('/auth/refresh', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrf },
    }).catch(() => null).finally(() => { refreshFlight = null })
  }
  return refreshFlight
}

function preferredSchool(memberships: SchoolMembership[]): string | null {
  const saved = sessionStorage.getItem('schoolflow.selectedSchoolId')
  if (saved && memberships.some((membership) => membership.school_id === saved)) return saved
  return memberships[0]?.school_id ?? null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [memberships, setMemberships] = useState<SchoolMembership[]>([])
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)

  const applyPayload = useCallback((payload: AuthPayload) => {
    const schoolId = preferredSchool(payload.memberships)
    if (schoolId) sessionStorage.setItem('schoolflow.selectedSchoolId', schoolId)
    setUser(payload.user)
    setMemberships(payload.memberships)
    setAccessToken(payload.access_token)
    setSelectedSchoolId(schoolId)
    setStatus('authenticated')
  }, [])

  useEffect(() => {
    let active = true
    refreshSession().then((payload) => {
      if (!active) return
      if (payload) applyPayload(payload)
      else setStatus('anonymous')
    })
    return () => { active = false }
  }, [applyPayload])

  const login = useCallback(async (credentials: Credentials) => {
    const payload = await apiRequest<AuthPayload>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    })
    applyPayload(payload)
  }, [applyPayload])

  const register = useCallback(async (input: Registration) => {
    const payload = await apiRequest<AuthPayload>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    })
    applyPayload(payload)
  }, [applyPayload])

  const logout = useCallback(async () => {
    const csrf = readCsrfCookie()
    if (!csrf) throw new Error('Your session security token is missing. Reload and try again.')
    await apiRequest<void>('/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': csrf } }, accessToken ?? undefined)
    sessionStorage.removeItem('schoolflow.selectedSchoolId')
    setAccessToken(null)
    setUser(null)
    setMemberships([])
    setSelectedSchoolId(null)
    setStatus('anonymous')
  }, [accessToken])

  const selectSchool = useCallback((schoolId: string) => {
    if (!memberships.some((membership) => membership.school_id === schoolId)) return
    sessionStorage.setItem('schoolflow.selectedSchoolId', schoolId)
    setSelectedSchoolId(schoolId)
  }, [memberships])

  const selectedMembership = memberships.find((membership) => membership.school_id === selectedSchoolId) ?? null
  const value = useMemo<AuthContextValue>(() => ({
    status, user, memberships, accessToken, selectedSchoolId, selectedMembership,
    login, register, logout, selectSchool,
  }), [status, user, memberships, accessToken, selectedSchoolId, selectedMembership, login, register, logout, selectSchool])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
