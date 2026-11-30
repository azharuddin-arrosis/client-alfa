import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import type { IconName } from '../../components/Icon'
import { useAuth } from '../../lib/authContext'
import { branches, roleLabels } from '../../lib/mock'
import { FLOOR_ROLES, KDS_ROLES, POS_ROLES } from '../../lib/roles'

interface NavItem {
  label: string
  icon: IconName
  to?: string
  end?: boolean
  soon?: boolean
}

const pageTitles: Record<string, string> = {
  '/admin': 'Ringkasan grup',
  '/admin/users': 'Pengguna',
  '/admin/menu': 'Menu & harga',
  '/admin/branches': 'Cabang',
  '/admin/orders': 'Transaksi',
  '/admin/floor-plan': 'Denah meja',
  '/admin/inventory': 'Inventory',
  '/admin/inventory/stock': 'Stok gudang',
  '/admin/inventory/mutations': 'Mutasi stok',
  '/admin/sync': 'Sinkronisasi',
}

export function AdminLayout() {
  const { user, logout, demo } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  if (!user) return null

  const canOpenPos = user.roles.some((role) => POS_ROLES.includes(role))
  const canOpenKds = user.roles.some((role) => KDS_ROLES.includes(role))
  const canOpenFloor = user.roles.some((role) => FLOOR_ROLES.includes(role))
  const roleName = roleLabels[user.roles[0]] ?? 'Pengguna'
  const pageTitle =
    pageTitles[location.pathname] ??
    (location.pathname.startsWith('/admin/menu/')
      ? 'Menu & harga'
      : location.pathname.startsWith('/admin/inventory/')
        ? 'Inventory'
        : 'Dashboard')
  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')

  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: 'Operasional',
      items: [
        { label: 'Dashboard', icon: 'dashboard', to: '/admin', end: true },
        { label: 'POS', icon: 'pos', to: canOpenPos ? '/pos' : undefined, soon: !canOpenPos },
        { label: 'Transaksi', icon: 'receipt', to: '/admin/orders' },
        { label: 'KDS', icon: 'pos', to: '/kds', soon: !canOpenKds },
        { label: 'Siap diantar', icon: 'receipt', to: '/service', soon: !canOpenPos },
        { label: 'Denah meja', icon: 'branch', to: '/admin/floor-plan', soon: !canOpenFloor },
      ],
    },
    {
      label: 'Master data',
      items: [
        { label: 'Cabang', icon: 'branch', to: '/admin/branches' },
        { label: 'Pengguna', icon: 'users', to: '/admin/users' },
        { label: 'Menu', icon: 'menu', to: '/admin/menu' },
        { label: 'Inventory', icon: 'inventory', to: '/admin/inventory' },
        { label: 'Stok', icon: 'inventory', to: '/admin/inventory/stock' },
        { label: 'Mutasi', icon: 'report', to: '/admin/inventory/mutations' },
      ],
    },
    {
      label: 'Analisis',
      items: [
        { label: 'Laporan', icon: 'report', soon: true },
        { label: 'Sinkronisasi', icon: 'settings', to: '/admin/sync' },
        { label: 'Pengaturan', icon: 'settings', soon: true },
      ],
    },
  ]

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="admin">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">S</span>
          <div>
            <span className="brand-word">SAJI</span>
            <span className="brand-tag">Manajemen</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navigasi utama">
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map((item) =>
                item.to ? (
                  <NavLink
                    key={item.label}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `nav-item${isActive ? ' is-active' : ''}`}
                  >
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                  </NavLink>
                ) : (
                  <span key={item.label} className="nav-item is-disabled" aria-disabled="true">
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                    {item.soon && <em className="soon-pill">Soon</em>}
                  </span>
                ),
              )}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <span className="avatar">{initials}</span>
          <div className="sidebar-user">
            <strong>{user.name}</strong>
            <span>{roleName}</span>
          </div>
          <button type="button" className="icon-btn" onClick={handleLogout} aria-label="Keluar">
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="topbar-eyebrow">Ruang kerja</span>
            <strong>{pageTitle}</strong>
          </div>

          <div className="topbar-controls">
            {demo && <span className="demo-pill">Mode demo</span>}

            <label className="select-control">
              <span className="sr-only">Cabang</span>
              <select defaultValue={user.branch_id ?? 'all'}>
                <option value="all">Semua cabang</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="select-control">
              <span className="sr-only">Periode</span>
              <select defaultValue="today">
                <option value="today">Hari ini</option>
                <option value="7d">7 hari</option>
                <option value="30d">30 hari</option>
                <option value="mtd">Bulan berjalan</option>
              </select>
            </label>

            <details className="user-menu">
              <summary aria-label={`Menu akun ${user.name}`}>
                <span className="avatar">{initials}</span>
                <span className="user-menu-name">{user.name}</span>
                <Icon name="chevron" size={16} />
              </summary>
              <div className="user-menu-pop">
                <p className="user-menu-role">{roleName}</p>
                <p className="user-menu-email">{user.email}</p>
                <button type="button" onClick={handleLogout}>
                  <Icon name="logout" size={16} /> Keluar
                </button>
              </div>
            </details>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
