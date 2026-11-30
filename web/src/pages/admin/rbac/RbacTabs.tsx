import { NavLink } from 'react-router-dom'
import './rbac.css'

const TABS = [
  { to: '/admin/rbac/roles', label: 'Role & permission' },
  { to: '/admin/rbac/users', label: 'Role pengguna' },
  { to: '/admin/rbac/matrix', label: 'Matriks' },
]

export function RbacTabs() {
  return (
    <nav className="rbac-tabs" aria-label="Navigasi RBAC">
      {TABS.map((tab) => (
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
