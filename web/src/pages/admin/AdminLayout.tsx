import { useEffect, useMemo, useState } from 'react'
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
  /** Halaman dengan layout berbeda (KDS/Service/Denah) → buka di tab baru. */
  external?: boolean
}

interface NavGroup {
  key: string
  label: string
  items: NavItem[]
}

const pageTitles: Record<string, string> = {
  '/admin': 'Ringkasan grup',
  '/admin/orders': 'Transaksi',
  '/admin/floor-plan': 'Denah meja',
  '/admin/branches': 'Cabang',
  '/admin/users': 'Pengguna',
  '/admin/menu': 'Menu & harga',
  '/admin/inventory': 'Bahan baku',
  '/admin/inventory/stock': 'Stok gudang',
  '/admin/inventory/mutations': 'Mutasi stok',
  '/admin/sync': 'Sinkronisasi',
  '/admin/devices': 'Perangkat POS',
  '/admin/channels': 'Kanal pesanan',
  '/admin/reports': 'Laporan penjualan',
  '/admin/reports/products': 'Produk terlaris',
  '/admin/reports/peak-hours': 'Jam sibuk',
  '/admin/reports/service': 'Service level',
  '/admin/reports/shifts': 'Shift & kas',
  '/admin/reports/outlets': 'Multi-outlet',
  '/admin/monitoring': 'Monitoring',
  '/admin/customers': 'Pelanggan',
  '/admin/reservations': 'Reservasi',
  '/admin/waiting-list': 'Waiting list',
  '/admin/attendance': 'Absensi',
  '/admin/tables': 'Meja & area',
  '/admin/promos': 'Promo & voucher',
  '/admin/settings': 'Pengaturan',
  '/admin/menu/trash': 'Recycle bin menu',
  '/admin/inventory/recipes': 'Resep & HPP',
  '/admin/inventory/opname': 'Stock opname',
  '/admin/inventory/staff-meal': 'Makan karyawan',
  '/admin/inventory/reports': 'Laporan inventory',
  '/admin/inventory/suppliers': 'Supplier',
  '/admin/inventory/purchase': 'Purchase order',
  '/admin/inventory/purchase/receipts': 'Penerimaan barang',
  '/admin/inventory/transfer': 'Transfer cabang',
  '/admin/rbac/roles': 'Role & permission',
  '/admin/rbac/users': 'Role pengguna',
  '/admin/rbac/matrix': 'Matriks RBAC',
}

const STORAGE_KEY = 'resto-nav-open-groups'

export function AdminLayout() {
  const { user, logout, demo } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? (JSON.parse(saved) as string[]) : ['operasional']
    } catch {
      return ['operasional']
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(openGroups))
    } catch {
      // localStorage tidak tersedia — abaikan.
    }
  }, [openGroups])

  const canOpenPos = user?.roles.some((role) => POS_ROLES.includes(role)) ?? false
  const canOpenKds = user?.roles.some((role) => KDS_ROLES.includes(role)) ?? false
  const canOpenFloor = user?.roles.some((role) => FLOOR_ROLES.includes(role)) ?? false

  const groups = useMemo<NavGroup[]>(
    () => [
      {
        key: 'operasional',
        label: 'Operasional Harian',
        items: [
          { label: 'Dashboard', icon: 'dashboard', to: '/admin', end: true },
          { label: 'POS (Kasir)', icon: 'pos', to: '/pos/open', external: true },
          { label: 'Transaksi', icon: 'receipt', to: '/admin/orders' },
          { label: 'KDS Dapur & Bar', icon: 'pos', to: '/kds/open', external: true },
          { label: 'Siap Diantar', icon: 'receipt', to: canOpenPos ? '/service' : undefined, soon: !canOpenPos, external: true },
          { label: 'Waiter (handheld)', icon: 'users', to: '/waiter/open', external: true },
          { label: 'Denah Meja', icon: 'branch', to: canOpenFloor ? '/admin/floor-plan' : undefined, soon: !canOpenFloor, external: true },
        ],
      },
      {
        key: 'pelanggan-pesanan',
        label: 'Pesanan Pelanggan',
        items: [
          { label: 'QR Self-Order', icon: 'menu', to: '/admin/channels' },
          { label: 'Online Order', icon: 'pos', to: '/admin/channels' },
          { label: 'Reservasi', icon: 'receipt', to: '/admin/reservations' },
          { label: 'Waiting List', icon: 'users', to: '/admin/waiting-list' },
        ],
      },
      {
        key: 'katalog',
        label: 'Katalog & Harga',
        items: [
          { label: 'Menu & Foto', icon: 'menu', to: '/admin/menu' },
          { label: 'Varian & Add-on', icon: 'menu', soon: true },
          { label: 'Promo & Voucher', icon: 'receipt', to: '/admin/promos' },
          { label: 'Kategori Menu', icon: 'menu', to: '/admin/menu' },
          { label: 'Meja & Area', icon: 'branch', to: '/admin/tables' },
        ],
      },
      {
        key: 'inventory',
        label: 'Inventory & Biaya',
        items: [
          { label: 'Bahan Baku', icon: 'inventory', to: '/admin/inventory' },
          { label: 'Stok Gudang', icon: 'inventory', to: '/admin/inventory/stock' },
          { label: 'Mutasi Stok', icon: 'report', to: '/admin/inventory/mutations' },
          { label: 'Resep & HPP', icon: 'menu', to: '/admin/inventory/recipes' },
          { label: 'Opname & Variance', icon: 'check', to: '/admin/inventory/opname' },
          { label: 'Supplier', icon: 'inventory', to: '/admin/inventory/suppliers' },
          { label: 'Purchase Order', icon: 'receipt', to: '/admin/inventory/purchase' },
          { label: 'Penerimaan (GRN)', icon: 'inventory', to: '/admin/inventory/purchase/receipts' },
          { label: 'Transfer Cabang', icon: 'chevron', to: '/admin/inventory/transfer' },
          { label: 'Makan Karyawan', icon: 'alert', to: '/admin/inventory/staff-meal' },
          { label: 'Laporan Inventory', icon: 'report', to: '/admin/inventory/reports' },
        ],
      },
      {
        key: 'pelanggan',
        label: 'Pelanggan & Loyalty',
        items: [
          { label: 'Pelanggan', icon: 'users', to: '/admin/customers' },
          { label: 'Poin & Riwayat', icon: 'report', to: '/admin/customers' },
        ],
      },
      {
        key: 'tim',
        label: 'Tim & Performa',
        items: [
          { label: 'Pengguna', icon: 'users', to: '/admin/users' },
          { label: 'Role & Permission', icon: 'users', to: '/admin/rbac/roles' },
          { label: 'Role Pengguna', icon: 'users', to: '/admin/rbac/users' },
          { label: 'Matriks RBAC', icon: 'receipt', to: '/admin/rbac/matrix' },
          { label: 'Absensi', icon: 'check', to: '/admin/attendance' },
          { label: 'Performa Waiter', icon: 'report', to: '/admin/reports/service' },
          { label: 'Service Level', icon: 'report', to: '/admin/reports/service' },
          { label: 'Jam Sibuk', icon: 'report', to: '/admin/reports/peak-hours' },
        ],
      },
      {
        key: 'laporan',
        label: 'Laporan',
        items: [
          { label: 'Penjualan', icon: 'report', to: '/admin/reports' },
          { label: 'Produk Terlaris', icon: 'report', to: '/admin/reports/products' },
          { label: 'Shift & Kas', icon: 'receipt', to: '/admin/reports/shifts' },
          { label: 'Jam Sibuk', icon: 'report', to: '/admin/reports/peak-hours' },
          { label: 'Service Level', icon: 'report', to: '/admin/reports/service' },
          { label: 'Inventory', icon: 'inventory', soon: true },
          { label: 'Multi-Outlet', icon: 'branch', to: '/admin/reports/outlets' },
        ],
      },
      {
        key: 'pengaturan',
        label: 'Pengaturan',
        items: [
          { label: 'Cabang & Pajak', icon: 'branch', to: '/admin/branches' },
          { label: 'Harga & Pajak', icon: 'settings', to: '/admin/settings' },
          { label: 'Keamanan', icon: 'settings', soon: true },
          { label: 'Perangkat POS', icon: 'pos', to: '/admin/devices' },
          { label: 'Monitoring', icon: 'alert', to: '/admin/monitoring' },
          { label: 'Sinkronisasi', icon: 'settings', to: '/admin/sync' },
          { label: 'Recycle Bin', icon: 'inventory', to: '/admin/menu/trash' },
        ],
      },
    ],
    [canOpenFloor, canOpenKds, canOpenPos],
  )

  // Buka otomatis grup yang memuat halaman aktif.
  useEffect(() => {
    const active = groups.find((group) =>
      group.items.some(
        (item) => item.to && (location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)),
      ),
    )

    if (active && !openGroups.includes(active.key)) {
      setOpenGroups((current) => [...current, active.key])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  if (!user) return null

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

  const toggleGroup = (key: string) =>
    setOpenGroups((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    )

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
          {groups.map((group) => {
            const open = openGroups.includes(group.key)
            const hasActive = group.items.some(
              (item) =>
                item.to &&
                (location.pathname === item.to || location.pathname.startsWith(`${item.to}/`)),
            )

            return (
              <div className={`nav-group ${open ? 'is-open' : ''}`} key={group.key}>
                <button
                  type="button"
                  className={`nav-group-toggle ${hasActive ? 'has-active' : ''}`}
                  onClick={() => toggleGroup(group.key)}
                  aria-expanded={open}
                >
                  <span>{group.label}</span>
                  <Icon name="chevron" size={14} />
                </button>

                {open && (
                  <div className="nav-group-items">
                    {group.items.map((item) =>
                      item.to && item.external ? (
                        <a
                          key={item.label}
                          href={item.to}
                          target="_blank"
                          rel="noreferrer"
                          className="nav-item"
                          title={`${item.label} — buka di tab baru`}
                        >
                          <Icon name={item.icon} />
                          <span>{item.label}</span>
                        </a>
                      ) : item.to ? (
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
                )}
              </div>
            )
          })}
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
