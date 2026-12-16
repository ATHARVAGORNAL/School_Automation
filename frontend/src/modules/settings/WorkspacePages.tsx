import { useCallback, useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import type { SchoolDetails } from '../dashboard/types'
import { apiRequest, ApiError } from '../../lib/api'

type MembershipRow = { id: string; user_id: string; user_name: string; email: string; role_code: string; role_name: string; status: string }
type PermissionData = { school_id: string; role_code: string; permissions: string[] }

function useWorkspaceApi() {
  const { accessToken, selectedSchoolId } = useAuth()
  return useCallback(async <T,>(path: string, init?: RequestInit) => {
    if (!accessToken || !selectedSchoolId) throw new Error('Choose a school workspace first.')
    return apiRequest<T>(path, init, accessToken, selectedSchoolId)
  }, [accessToken, selectedSchoolId])
}

export function StaffPage() {
  const workspaceApi = useWorkspaceApi()
  const [members, setMembers] = useState<MembershipRow[]>([])
  const [email, setEmail] = useState('')
  const [roleCode, setRoleCode] = useState('TEACHER')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = async () => {
    setLoading(true)
    try { setMembers(await workspaceApi<MembershipRow[]>('/schools/current/memberships')) }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : 'Could not load school staff.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void load() }, [])

  const addMember = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(''); setMessage(''); setSaving(true)
    try {
      await workspaceApi<MembershipRow>('/schools/current/memberships', { method: 'POST', body: JSON.stringify({ email, role_code: roleCode }) })
      setEmail(''); setMessage('Staff membership added.'); await load()
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : 'Could not add this staff member.') }
    finally { setSaving(false) }
  }

  return <section className="module-page">
    <div className="welcome"><div><p className="eyebrow">SCHOOL ADMINISTRATION</p><h1>Staff and memberships</h1><p className="muted">Grant an existing account access to this school with a specific role.</p></div></div>
    <div className="lower-grid module-grid">
      <article className="panel"><div className="panel-heading"><div><h2>Add a staff member</h2><p>Users must register before they can be added.</p></div></div>
        <form className="auth-form compact-form" onSubmit={addMember}>
          <label className="auth-field">Account email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="auth-field">School role<select value={roleCode} onChange={(event) => setRoleCode(event.target.value)}><option value="ADMISSIONS_COORDINATOR">Admissions Coordinator</option><option value="TEACHER">Teacher</option><option value="FEE_ADMINISTRATOR">Fee Administrator</option></select></label>
          {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="success-message" role="status">{message}</p>}
          <button className="primary-button auth-submit" disabled={saving}>{saving ? 'Adding…' : 'Add membership'} <span>→</span></button>
        </form>
      </article>
      <article className="panel"><div className="panel-heading"><div><h2>School members</h2><p>Memberships are scoped to this school.</p></div></div>
        {loading ? <p className="muted">Loading members…</p> : error && !members.length ? <p className="form-error" role="alert">{error}</p> : <div className="member-list">{members.map((member) => <div className="member-row" key={member.id}><div className="profile-avatar">{member.user_name.slice(0, 1).toUpperCase()}</div><div><b>{member.user_name}</b><small>{member.email}</small></div><span className="member-role">{member.role_name}</span></div>)}</div>}
      </article>
    </div>
  </section>
}

export function SchoolSettingsPage() {
  const workspaceApi = useWorkspaceApi()
  const { school, setSchool } = useOutletContext<{ school: SchoolDetails | null; setSchool: (school: SchoolDetails | null) => void }>()
  const [form, setForm] = useState({ name: '', email: '', phone: '', address: '', timezone: 'UTC', academic_year: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    workspaceApi<SchoolDetails>('/schools/current').then((data) => {
      if (!active) return
      setSchool(data)
      setForm({ name: data.name, email: data.email ?? '', phone: data.phone ?? '', address: data.address ?? '', timezone: data.timezone, academic_year: data.academic_year ?? '' })
    }).catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : 'Could not load school settings.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [workspaceApi, setSchool])

  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(''); setMessage('')
    try {
      const updated = await workspaceApi<SchoolDetails>('/schools/current', { method: 'PATCH', body: JSON.stringify({ ...form, email: form.email || null, academic_year: form.academic_year || null }) })
      setSchool(updated); setMessage('School settings saved.')
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : 'Could not save school settings.') }
    finally { setSaving(false) }
  }

  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }))
  return <section className="module-page"><div className="welcome"><div><p className="eyebrow">SCHOOL ADMINISTRATION</p><h1>School settings</h1><p className="muted">Update this workspace’s profile.</p></div></div>
    <article className="panel settings-panel">{loading ? <p className="muted">Loading school settings…</p> : <form className="settings-form" onSubmit={save}>
      <label className="auth-field">School name<input required minLength={2} value={form.name} onChange={(event) => update('name', event.target.value)} /></label>
      <label className="auth-field">School email<input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} /></label>
      <label className="auth-field">Phone<input value={form.phone} onChange={(event) => update('phone', event.target.value)} /></label>
      <label className="auth-field">Address<input value={form.address} onChange={(event) => update('address', event.target.value)} /></label>
      <label className="auth-field">Timezone<input required value={form.timezone} onChange={(event) => update('timezone', event.target.value)} /></label>
      <label className="auth-field">Academic year<input placeholder="2026–2027" value={form.academic_year} onChange={(event) => update('academic_year', event.target.value)} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="success-message" role="status">{message}</p>}
      <button className="primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button>
      {school && <p className="muted">Workspace address: <b>{school.slug}</b> · Workspace IDs cannot be changed here.</p>}
    </form>}</article>
  </section>
}

export function AccessPage() {
  const workspaceApi = useWorkspaceApi()
  const { selectedMembership } = useAuth()
  const [data, setData] = useState<PermissionData | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    workspaceApi<PermissionData>('/schools/current/permissions').then((result) => { if (active) setData(result) }).catch((cause) => { if (active) setError(cause instanceof ApiError ? cause.message : 'Could not load permissions.') })
    return () => { active = false }
  }, [workspaceApi])
  return <section className="module-page"><div className="welcome"><div><p className="eyebrow">ROLE-BASED ACCESS</p><h1>{selectedMembership?.role_name ?? 'Workspace'} permissions</h1><p className="muted">The backend resolves your membership for the selected school on each request.</p></div></div>
    <article className="panel permission-panel"><div className="panel-heading"><div><h2>Available permissions</h2><p>Permissions are assigned by school role.</p></div></div>{error ? <p className="form-error" role="alert">{error}</p> : !data ? <p className="muted">Loading permissions…</p> : <ul className="permission-list">{data.permissions.map((permission) => <li key={permission}><span className="connection-dot success"/>{permission}</li>)}</ul>}</article>
  </section>
}
