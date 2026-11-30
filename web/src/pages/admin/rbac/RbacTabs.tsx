import { NavLink } from 'react-router-dom'
import { useCan } from '../../../lib/useCan'
import './rbac.css'

const TABS: { to: string; label: string; permission?: string }[] = [
  { to: '/admin/users', label: 'Pengguna', permission: 'user.manage' },
  { to: '/admin/rbac/roles', label: 'Role & permission', permission: 'user.manage' },
  { to: '/admin/rbac/users', label: 'Role pengguna', permission: 'user.manage' },
  { to: '/admin/rbac/matrix', label: 'Matriks', permission: 'user.manage' },
]

export function RbacTabs() {
  const can = useCan()
  const tabs = TABS.filter((tab) => can(tab.permission))

  if (tabs.length <= 1) return null

  return (
    <nav className="rbac-tabs" aria-label="Navigasi RBAC">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) => (isActive ? 'is-active' : undefined)}
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
