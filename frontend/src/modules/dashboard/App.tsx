import { CalendarDays, GraduationCap } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import type { SchoolDetails } from './types'

export default function DashboardPage() {
  const { selectedMembership, memberships, user } = useAuth()
  const { school } = useOutletContext<{ school: SchoolDetails | null; setSchool: (school: SchoolDetails | null) => void }>()
  const isAdmin = selectedMembership?.role_code === 'SCHOOL_ADMIN'
  return <>
    <section className="welcome"><div><p className="eyebrow">SCHOOL WORKSPACE</p><h1>Welcome, {user?.full_name.split(' ')[0]} <span>✦</span></h1><p className="muted">{school?.name ?? selectedMembership?.school_name ?? 'Your school'} · {selectedMembership?.role_name}</p></div>{isAdmin && <Link className="primary-button" to="/app/settings">Configure school <span>→</span></Link>}</section>
    <section className="setup-banner"><div className="banner-icon"><GraduationCap size={22} /></div><div className="banner-copy"><b>Your school workspace is protected</b><p>Your account is a member of {memberships.length} school {memberships.length === 1 ? 'workspace' : 'workspaces'}. School access is checked by the API on every workspace request.</p></div></section>
    <section className="stats-grid" aria-label="Workspace summary">
      <article className="stat-card"><div className="stat-top"><span>Workspace</span><span className="stat-dot" /></div><strong>{school?.status === 'active' ? 'Active' : '—'}</strong><small>{school?.slug ?? 'School details loading'}</small></article>
      <article className="stat-card"><div className="stat-top"><span>Your role</span><span className="stat-dot" /></div><strong className="role-stat">{selectedMembership?.role_name ?? '—'}</strong><small>Permissions are enforced by the API</small></article>
      <article className="stat-card"><div className="stat-top"><span>School memberships</span><span className="stat-dot" /></div><strong>{memberships.length}</strong><small>Available to this account</small></article>
      <article className="stat-card"><div className="stat-top"><span>Academic year</span><span className="stat-dot" /></div><strong className="role-stat">{school?.academic_year ?? 'Not set'}</strong><small>School workspace setting</small></article>
    </section>
    <section className="lower-grid"><article className="panel setup-panel"><div className="panel-heading"><div><h2>Account security</h2><p>Current authentication status</p></div><span className="progress-label">JWT · HttpOnly refresh cookie</span></div><div className="security-summary"><span className="connection-dot success"/><span><b>Signed in as {user?.email}</b><small>Refresh tokens rotate on use. Sign out revokes this session.</small></span></div>{isAdmin && <Link className="secondary-button inline-action" to="/app/staff">Manage school staff</Link>}</article><article className="panel updates-panel"><div className="panel-heading"><div><h2>School calendar</h2><p>Your school calendar</p></div></div><div className="empty-state"><div className="calendar-icon"><CalendarDays size={22} /></div><b>Calendar module is not part of Phase 1</b><p>Authentication and workspace security are now available.</p></div></article></section>
  </>
}
