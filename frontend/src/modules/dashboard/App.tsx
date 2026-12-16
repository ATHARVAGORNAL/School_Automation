import { Activity, BookOpen, CalendarDays, GraduationCap, LayoutDashboard, MessageCircle, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { checkApiHealth } from '../../lib/api'

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard, active: true },
  { label: 'Admissions', icon: Users },
  { label: 'Students', icon: GraduationCap },
  { label: 'Academics', icon: BookOpen },
  { label: 'Communications', icon: MessageCircle },
  { label: 'Calendar', icon: CalendarDays },
]

export default function App() {
  const [apiState, setApiState] = useState<'checking' | 'connected' | 'unavailable'>('checking')

  useEffect(() => {
    let active = true
    checkApiHealth()
      .then((healthy) => { if (active) setApiState(healthy ? 'connected' : 'unavailable') })
      .catch(() => { if (active) setApiState('unavailable') })
    return () => { active = false }
  }, [])

  return <div className="app-shell min-h-screen">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">S</span><span>SchoolFlow</span></div>
      <div className="school-switch"><span className="school-avatar">M</span><span><b>My School</b><small>Workspace setup</small></span><span className="chevron">⌄</span></div>
      <p className="nav-caption">WORKSPACE</p>
      <nav>{navItems.map(({ label, icon: Icon, active }) => <a className={active ? 'nav-item active' : 'nav-item'} href="#" key={label}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></a>)}</nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-icon">?</span><div><b>Need a hand?</b><small>Explore the getting started guide</small></div></div><div className="profile"><div className="profile-avatar">A</div><div><b>School Admin</b><small>Administrator</small></div><span className="chevron">···</span></div></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="breadcrumbs">Workspace <span>/</span> <b>Dashboard</b></div><div className="top-actions"><span className="status-pill"><i /> Setup in progress</span><span className={`api-status ${apiState}`} role="status" aria-live="polite"><i /> API {apiState}</span><button className="icon-button" aria-label="Activity"><Activity size={18} /></button><div className="top-avatar">A</div></div></header>
      <section className="welcome"><div><p className="eyebrow">TUESDAY, DECEMBER 16, 2026</p><h1>Good morning, Admin <span>✦</span></h1><p className="muted">Your school at a glance. Let’s get your workspace ready.</p></div><button className="primary-button" onClick={() => window.location.assign('/docs')}>Get started <span>→</span></button></section>
      <section className="setup-banner"><div className="banner-icon"><GraduationCap size={22} /></div><div className="banner-copy"><b>Welcome to SchoolFlow</b><p>Your workspace is ready to configure. Start by adding your school details and inviting your team.</p></div><button onClick={() => window.location.assign('/docs')}>Set up your school <span>→</span></button></section>
      <section className="stats-grid" aria-label="School overview">
        {[['Students','—','Add your first students'],['Teaching staff','—','Invite your team'],['Open enquiries','—','Start tracking admissions'],['Messages this month','—','Connect WhatsApp']].map(([label, value, hint]) => <article className="stat-card" key={label}><div className="stat-top"><span>{label}</span><span className="stat-dot" /></div><strong>{value}</strong><small>{hint}</small></article>)}
      </section>
      <section className="lower-grid"><article className="panel setup-panel"><div className="panel-heading"><div><h2>Getting started</h2><p>Set up the essentials for your school</p></div><span className="progress-label">0 of 4 complete</span></div><div className="progress-track"><i /></div><div className="checklist">{[['01','Complete your school profile','Add your school name, address and academic year'],['02','Invite your staff','Bring your teachers and coordinators on board'],['03','Add classes and subjects','Organize the structure for this academic year'],['04','Import your students','Add student and guardian records']].map(([n,title,desc],i)=><div className="check-row" key={n}><span className={i===0?'step-number current':'step-number'}>{n}</span><div><b>{title}</b><small>{desc}</small></div><span className="row-arrow">→</span></div>)}</div></article><article className="panel updates-panel"><div className="panel-heading"><div><h2>Coming up</h2><p>Your school calendar</p></div><button className="text-button">View calendar →</button></div><div className="empty-state"><div className="calendar-icon"><CalendarDays size={22} /></div><b>No events scheduled</b><p>School events and reminders will show up here.</p><button className="secondary-button">Add an event</button></div><div className="connection-note"><span className="connection-dot"/><span><b>WhatsApp not connected</b><small>Connect your school account when you’re ready.</small></span><span className="row-arrow">→</span></div></article></section>
      <footer>SchoolFlow <span>·</span> A calmer school day starts here.</footer>
    </main>
  </div>
}
