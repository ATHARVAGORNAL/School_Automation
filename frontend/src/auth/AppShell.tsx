import { BookOpen, ClipboardList, GraduationCap, LayoutDashboard, Settings, Users, Wallet } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from './AuthContext'
import type { SchoolMembership } from './types'
import { apiRequest, checkApiHealth } from '../lib/api'
import type { SchoolDetails } from '../modules/dashboard/types'

type NavItem = { label: string; to: string; icon: typeof LayoutDashboard }

export function navForRole(roleCode: string | undefined): NavItem[] {
  const dashboard: NavItem = { label: 'Dashboard', to: '/app', icon: LayoutDashboard }
  if (roleCode === 'SCHOOL_ADMIN') return [dashboard, { label: 'Staff', to: '/app/staff', icon: Users }, { label: 'School settings', to: '/app/settings', icon: Settings }, { label: 'Access overview', to: '/app/access', icon: ClipboardList }]
  if (roleCode === 'ADMISSIONS_COORDINATOR') return [dashboard, { label: 'Admissions access', to: '/app/access', icon: ClipboardList }, { label: 'School overview', to: '/app/access', icon: GraduationCap }]
  if (roleCode === 'TEACHER') return [dashboard, { label: 'Academic access', to: '/app/access', icon: BookOpen }, { label: 'School overview', to: '/app/access', icon: GraduationCap }]
  if (roleCode === 'FEE_ADMINISTRATOR') return [dashboard, { label: 'Fee access', to: '/app/access', icon: Wallet }, { label: 'School overview', to: '/app/access', icon: GraduationCap }]
  return [dashboard]
}

export default function AppShell() {
  const { user, memberships, selectedSchoolId, selectedMembership, accessToken, selectSchool, logout } = useAuth()
  const navigate = useNavigate()
  const [school, setSchool] = useState<SchoolDetails | null>(null)
  const [apiState, setApiState] = useState<'checking' | 'connected' | 'unavailable'>('checking')
  const [logoutError, setLogoutError] = useState('')
  const navItems = useMemo(() => navForRole(selectedMembership?.role_code), [selectedMembership?.role_code])

  useEffect(() => {
    let active = true
    checkApiHealth().then((ok) => { if (active) setApiState(ok ? 'connected' : 'unavailable') }).catch(() => { if (active) setApiState('unavailable') })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    if (!accessToken || !selectedSchoolId) return () => { active = false }
    apiRequest<SchoolDetails>('/schools/current', {}, accessToken, selectedSchoolId)
      .then((result) => { if (active) setSchool(result) })
      .catch(() => { if (active) setSchool(null) })
    return () => { active = false }
  }, [accessToken, selectedSchoolId])

  const doLogout = async () => {
    setLogoutError('')
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch {
      setLogoutError('Sign out could not reach the server. Check your connection and try again.')
    }
  }

  return <div className="app-shell min-h-screen">
    <aside className="sidebar">
      <Link to="/app" className="brand"><span className="brand-mark">S</span><span>SchoolFlow</span></Link>
      <div className="school-switch">
        <span className="school-avatar">{(school?.name ?? memberships.find((m) => m.school_id === selectedSchoolId)?.school_name ?? 'S').slice(0, 1).toUpperCase()}</span>
        {memberships.length > 1 ? <label className="school-select-wrap"><span className="sr-only">Select school workspace</span><select className="school-select" value={selectedSchoolId ?? ''} onChange={(event) => { selectSchool(event.target.value); setSchool(null) }}>
          {memberships.map((membership: SchoolMembership) => <option key={membership.school_id} value={membership.school_id}>{membership.school_name}</option>)}
        </select><small>{selectedMembership?.role_name ?? 'School workspace'}</small></label> : <span><b>{school?.name ?? selectedMembership?.school_name ?? 'School workspace'}</b><small>{selectedMembership?.role_name ?? 'Workspace'}</small></span>}
        <span className="chevron">⌄</span>
      </div>
      <p className="nav-caption">WORKSPACE</p>
      <nav className="workspace-nav">{navItems.map(({ label, to, icon: Icon }, index) => <Link className={index === 0 ? 'nav-item active' : 'nav-item'} to={to} key={`${to}-${label}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></Link>)}</nav>
      <div className="sidebar-bottom">
        <div className="help-card"><span className="help-icon">?</span><div><b>SchoolFlow help</b><small>Authentication and school workspaces are ready.</small></div></div>
        <div className="profile"><div className="profile-avatar">{user?.full_name.slice(0, 1).toUpperCase() ?? 'U'}</div><div className="profile-copy"><b>{user?.full_name ?? 'User'}</b><small>{selectedMembership?.role_name ?? user?.email}</small></div><button className="signout-button" onClick={doLogout} aria-label="Sign out">↗</button></div>
        {logoutError && <p className="sidebar-error" role="alert">{logoutError}</p>}
      </div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="breadcrumbs">Workspace <span>/</span> <b>{school?.name ?? 'Dashboard'}</b></div><div className="top-actions"><span className={`api-status ${apiState}`} data-state={apiState} role="status" aria-live="polite"><i /> API {apiState}</span><div className="top-avatar">{user?.full_name.slice(0, 1).toUpperCase() ?? 'U'}</div></div></header>
      <Outlet context={{ school, setSchool }} />
      <footer>SchoolFlow <span>·</span> A calmer school day starts here.</footer>
    </main>
  </div>
}
