import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Spinner } from '../../components/LoadingOverlay'
import { Select } from '../../components/Select'
import { OfflineBanner } from '../../components/OfflineBanner'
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
  /** Sembunyikan menu bila user tidak punya permission ini. */
  permission?: string
  /** Sub-menu (halaman turunan) yang tampil di bawah item ini. */
  children?: { label: string; to: string; end?: boolean; permission?: string }[]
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
  '/admin/inventory': 'Inventory',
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
  '/admin/customers': 'Pelanggan & loyalty',
  '/admin/reservations': 'Reservasi',
  '/admin/waiting-list': 'Waiting list',
  '/admin/attendance': 'Absensi',
  '/admin/tables': 'Meja & area',
  '/admin/promos': 'Promo & voucher',
  '/admin/settings': 'Pengaturan',
  '/admin/security': 'Keamanan',
  '/admin/menu/trash': 'Recycle bin menu',
  '/admin/inventory/recipes': 'Resep & HPP',
  '/admin/inventory/opname': 'Stock opname',
  '/admin/inventory/staff-meal': 'Makan karyawan',
  '/admin/inventory/reports': 'Laporan inventory',
  '/admin/inventory/suppliers': 'Purchasing & transfer',
  '/admin/inventory/purchase': 'Purchase order',
  '/admin/inventory/purchase/receipts': 'Penerimaan barang',
  '/admin/inventory/transfer': 'Transfer cabang',
  '/admin/rbac/roles': 'Akses & role',
  '/admin/rbac/users': 'Akses & role',
  '/admin/rbac/matrix': 'Akses & role',
}

/** Permission minimum untuk tiap halaman admin (prefix path). */
const ROUTE_PERMISSIONS: Record<string, string> = {
  '/admin/orders': 'order.read',
  '/admin/floor-plan': 'order.read',
  '/admin/channels': 'order.read',
  '/admin/reservations': 'reservation.manage',
  '/admin/waiting-list': 'reservation.manage',
  '/admin/menu': 'menu.read',
  '/admin/promos': 'promo.manage',
  '/admin/tables': 'menu.manage',
  '/admin/inventory/reports': 'report.inventory',
  '/admin/inventory/recipes': 'menu.read',
  '/admin/inventory/opname': 'stock.opname',
  '/admin/inventory/staff-meal': 'stock.waste',
  '/admin/inventory/suppliers': 'supplier.manage',
  '/admin/inventory/purchase/receipts': 'grn.create',
  '/admin/inventory/purchase': 'po.create',
  '/admin/inventory/transfer': 'stock.transfer',
  '/admin/inventory': 'stock.read',
  '/admin/customers': 'customer.manage',
  '/admin/users': 'user.manage',
  '/admin/rbac': 'user.manage',
  '/admin/attendance': 'attendance.manage',
  '/admin/schedule': 'shift.open',
  '/admin/reports': 'report.sales',
  '/admin/branches': 'branch.manage',
  '/admin/settings': 'settings.manage',
  '/admin/security': 'settings.manage',
  '/admin/devices': 'settings.manage',
  '/admin/monitoring': 'settings.manage',
  '/admin/sync': 'settings.manage',
}

const STORAGE_KEY = 'resto-nav-open-groups'

export function AdminLayout() {
  const { user, logout, demo } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [contentLoading, setContentLoading] = useState(false)
  const [subOpen, setSubOpen] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('resto-nav-sub-open')
      return saved ? (JSON.parse(saved) as string[]) : []
    } catch {
      return []
    }
  })

  const toggleSub = (key: string) =>
    setSubOpen((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
      try {
        localStorage.setItem('resto-nav-sub-open', JSON.stringify(next))
      } catch {
        // abaikan
      }
      return next
    })
  const navStartedAt = useRef(0)
  const renderedPath = useRef(location.pathname)
  const firstPaint = useRef(true)
  renderedPath.current = location.pathname
  const fetching = useIsFetching()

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

  const can = useCallback(
    (permission?: string) =>
      !permission || (user?.permissions.includes(permission) ?? false),
    [user],
  )

  const groups = useMemo<NavGroup[]>(
    () =>
      ([
      {
        key: 'operasional',
        label: 'Operasional Harian',
        items: [
          { label: 'Dashboard', icon: 'dashboard', to: '/admin', end: true },
          { label: 'POS (Kasir)', icon: 'pos', to: '/pos/open', external: true, permission: 'order.create' },
          { label: 'KDS Dapur & Bar', icon: 'pos', to: '/kds/open', external: true, permission: 'order.read' },
          { label: 'Siap Diantar', icon: 'receipt', to: canOpenPos ? '/service' : undefined, soon: !canOpenPos, external: true, permission: 'order.read' },
          { label: 'Waiter (handheld)', icon: 'users', to: '/waiter/open', external: true, permission: 'order.create' },
          { label: 'Denah Meja', icon: 'branch', to: canOpenFloor ? '/admin/floor-plan' : undefined, soon: !canOpenFloor, external: true, permission: 'order.read' },
        ],
      },
      {
        key: 'kasir',
        label: 'Kasir & Shift',
        items: [
          { label: 'Transaksi', icon: 'receipt', to: '/admin/orders', permission: 'order.read' },
          { label: 'Jadwal kasir', icon: 'receipt', to: '/admin/schedule', permission: 'shift.open' },
          { label: 'Rekap shift & kas', icon: 'report', to: '/admin/reports/shifts', permission: 'report.sales' },
        ],
      },
      {
        key: 'pelanggan-pesanan',
        label: 'Pesanan Pelanggan',
        items: [
          { label: 'QR & Online Order', icon: 'pos', to: '/admin/channels', permission: 'order.read' },
          { label: 'Reservasi', icon: 'receipt', to: '/admin/reservations', permission: 'reservation.manage' },
          { label: 'Waiting List', icon: 'users', to: '/admin/waiting-list', permission: 'reservation.manage' },
        ],
      },
      {
        key: 'katalog',
        label: 'Katalog & Harga',
        items: [
          {
            label: 'Menu & Foto',
            icon: 'menu',
            to: '/admin/menu',
            permission: 'menu.read',
            children: [
              { label: 'Menu & foto', to: '/admin/menu', end: true, permission: 'menu.read' },
              { label: 'Kategori menu', to: '/admin/menu/categories', permission: 'menu.manage' },
              { label: 'Varian & add-on', to: '/admin/menu/variants', permission: 'menu.manage' },
            ],
          },
          { label: 'Promo & Voucher', icon: 'receipt', to: '/admin/promos', permission: 'promo.manage' },
          { label: 'Meja & Area', icon: 'branch', to: '/admin/tables', permission: 'menu.manage' },
        ],
      },
      {
        key: 'inventory',
        label: 'Inventory & Biaya',
        items: [
          {
            label: 'Inventory',
            icon: 'inventory',
            to: '/admin/inventory',
            permission: 'stock.read',
            children: [
              { label: 'Bahan baku', to: '/admin/inventory', end: true, permission: 'stock.read' },
              { label: 'Stok gudang', to: '/admin/inventory/stock', permission: 'stock.read' },
              { label: 'Mutasi stok', to: '/admin/inventory/mutations', permission: 'stock.read' },
              { label: 'Resep & HPP', to: '/admin/inventory/recipes', permission: 'menu.read' },
              { label: 'Opname', to: '/admin/inventory/opname', permission: 'stock.opname' },
              { label: 'Makan karyawan', to: '/admin/inventory/staff-meal', permission: 'stock.waste' },
              { label: 'Laporan inventory', to: '/admin/inventory/reports', permission: 'report.inventory' },
            ],
          },
          {
            label: 'Purchasing & Transfer',
            icon: 'supplier',
            to: '/admin/inventory/suppliers',
            permission: 'po.create',
            children: [
              { label: 'Supplier', to: '/admin/inventory/suppliers', end: true, permission: 'supplier.manage' },
              { label: 'Purchase order', to: '/admin/inventory/purchase', end: true, permission: 'po.create' },
              { label: 'Penerimaan (GRN)', to: '/admin/inventory/purchase/receipts', permission: 'grn.create' },
              { label: 'Transfer cabang', to: '/admin/inventory/transfer', permission: 'stock.transfer' },
            ],
          },
        ],
      },
      {
        key: 'pelanggan',
        label: 'Pelanggan & Loyalty',
        items: [
          { label: 'Pelanggan', icon: 'users', to: '/admin/customers', permission: 'customer.manage' },
        ],
      },
      {
        key: 'tim',
        label: 'Tim & Performa',
        items: [
          { label: 'Pengguna', icon: 'users', to: '/admin/users', permission: 'user.manage' },
          {
            label: 'Akses & Role',
            icon: 'users',
            to: '/admin/users',
            permission: 'user.manage',
            children: [
              { label: 'Pengguna', to: '/admin/users', end: true, permission: 'user.manage' },
              { label: 'Role & permission', to: '/admin/rbac/roles', permission: 'user.manage' },
              { label: 'Role pengguna', to: '/admin/rbac/users', permission: 'user.manage' },
              { label: 'Matriks RBAC', to: '/admin/rbac/matrix', permission: 'user.manage' },
            ],
          },
          { label: 'Absensi', icon: 'check', to: '/admin/attendance', permission: 'attendance.manage' },
        ],
      },
      {
        key: 'laporan',
        label: 'Laporan',
        items: [
          {
            label: 'Laporan & Performa',
            icon: 'report',
            to: '/admin/reports',
            permission: 'report.sales',
            children: [
              { label: 'Penjualan', to: '/admin/reports', end: true, permission: 'report.sales' },
              { label: 'Produk terlaris', to: '/admin/reports/products', permission: 'report.sales' },
              { label: 'Jam sibuk', to: '/admin/reports/peak-hours', permission: 'report.sales' },
              { label: 'Service level', to: '/admin/reports/service', permission: 'report.sales' },
              { label: 'Shift & kas', to: '/admin/reports/shifts', permission: 'report.sales' },
              { label: 'Multi-outlet', to: '/admin/reports/outlets', permission: 'report.sales' },
            ],
          },
          { label: 'Laporan Inventory', icon: 'inventory', to: '/admin/inventory/reports', permission: 'report.inventory' },
        ],
      },
      {
        key: 'pengaturan',
        label: 'Pengaturan',
        items: [
          { label: 'Cabang & Pajak', icon: 'branch', to: '/admin/branches', permission: 'branch.manage' },
          { label: 'Harga & Pajak', icon: 'settings', to: '/admin/settings', permission: 'settings.manage' },
          { label: 'Keamanan', icon: 'settings', to: '/admin/security', permission: 'settings.manage' },
          { label: 'Perangkat POS', icon: 'pos', to: '/admin/devices', permission: 'settings.manage' },
          { label: 'Monitoring', icon: 'alert', to: '/admin/monitoring', permission: 'settings.manage' },
          { label: 'Sinkronisasi', icon: 'settings', to: '/admin/sync', permission: 'settings.manage' },
          { label: 'Recycle Bin', icon: 'inventory', to: '/admin/menu/trash', permission: 'menu.read' },
        ],
      },
      ] as NavGroup[])
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => can(item.permission)),
      }))
      .filter((group) => group.items.length > 0),
    [canOpenFloor, canOpenKds, canOpenPos, can],
  )

  useEffect(() => {
    if (firstPaint.current) {
      firstPaint.current = false
      return
    }
    navStartedAt.current = Date.now()
    setContentLoading(true)
  }, [location.pathname])

  useEffect(() => {
    if (!contentLoading || fetching > 0) return
    const elapsed = Date.now() - navStartedAt.current
    const timer = window.setTimeout(() => setContentLoading(false), Math.max(0, 300 - elapsed))
    return () => window.clearTimeout(timer)
  }, [contentLoading, fetching, location.pathname])

  // Watchdog: kalau SPA navigation macet (konten tidak berganti), fallback reload penuh.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.('a[data-spa-nav]') as HTMLAnchorElement | null
      if (!anchor || event.metaKey || event.ctrlKey || event.shiftKey || anchor.target === '_blank') return
      const target = new URL(anchor.href)
      if (target.origin !== window.location.origin) return
      window.setTimeout(() => {
        if (renderedPath.current !== target.pathname) {
          window.location.assign(target.href)
        }
      }, 1400)
    }

    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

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
  const blockedBy = useMemo(() => {
    // Prefix terpanjang menang: /admin/inventory/purchase/receipts sebelum /admin/inventory.
    const entry = Object.entries(ROUTE_PERMISSIONS)
      .sort(([a], [b]) => b.length - a.length)
      .find(
        ([prefix]) =>
          location.pathname === prefix || location.pathname.startsWith(`${prefix}/`),
      )
    if (!entry) return null
    const permission = entry[1]
    return can(permission) ? null : permission
  }, [can, location.pathname])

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
                    {group.items.map((item) => {
                      const hasChildren = (item.children?.length ?? 0) > 0
                      const subKey = `${group.key}:${item.label}`
                      const activePath = item.end
                        ? location.pathname === item.to
                        : item.to
                          ? location.pathname.startsWith(item.to)
                          : false
                      const childActive = (item.children ?? []).some((child) =>
                        child.end
                          ? location.pathname === child.to
                          : location.pathname === child.to ||
                            location.pathname.startsWith(`${child.to}/`),
                      )
                      const expanded = subOpen.includes(subKey) || childActive

                      const parentInner = (
                        <>
                          <Icon name={item.icon} />
                          <span>{item.label}</span>
                        </>
                      )

                      return (
                        <Fragment key={item.label}>
                          {hasChildren ? (
                            <div className={`nav-parent ${activePath ? 'has-active' : ''}`}>
                              {item.to ? (
                                <Link
                                  to={item.to}
                                  data-spa-nav
                                  className={`nav-item ${activePath ? 'is-active' : ''}`}
                                >
                                  {parentInner}
                                </Link>
                              ) : (
                                <span className="nav-item is-disabled">{parentInner}</span>
                              )}
                              <button
                                type="button"
                                className={`nav-subtoggle ${expanded ? 'is-open' : ''}`}
                                onClick={() => toggleSub(subKey)}
                                aria-label={expanded ? `Tutup submenu ${item.label}` : `Buka submenu ${item.label}`}
                                aria-expanded={expanded}
                              >
                                <Icon name="chevron" size={13} />
                              </button>
                            </div>
                          ) : item.to && item.external ? (
                            <a
                              href={item.to}
                              target="_blank"
                              rel="noreferrer"
                              className="nav-item"
                              title={`${item.label} — buka di tab baru`}
                            >
                              {parentInner}
                            </a>
                          ) : item.to ? (
                            <Link
                              to={item.to}
                              data-spa-nav
                              className={`nav-item ${activePath ? 'is-active' : ''}`}
                            >
                              {parentInner}
                            </Link>
                          ) : (
                            <span className="nav-item is-disabled" aria-disabled="true">
                              {parentInner}
                              {item.soon && <em className="soon-pill">Soon</em>}
                            </span>
                          )}

                          {hasChildren &&
                            expanded &&
                            (item.children ?? []).map((child) => (
                              <Link
                                key={`${item.label}-${child.to}`}
                                to={child.to}
                                data-spa-nav
                                className={`nav-subitem ${
                                  (child.end
                                    ? location.pathname === child.to
                                    : location.pathname === child.to ||
                                      location.pathname.startsWith(`${child.to}/`))
                                    ? 'is-active'
                                    : ''
                                }`}
                              >
                                <span className="nav-subdot" />
                                <span>{child.label}</span>
                              </Link>
                            ))}
                        </Fragment>
                      )
                    })}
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
        <OfflineBanner />

        <header className="topbar">
          <div className="topbar-title">
            <span className="topbar-eyebrow">Ruang kerja</span>
            <strong>{pageTitle}</strong>
          </div>

          <div className="topbar-controls">
            {demo && <span className="demo-pill">Mode demo</span>}

            <label className="select-control">
              <span className="sr-only">Cabang</span>
              <Select defaultValue={user.branch_id ?? 'all'} aria-label="Cabang">
                <option value="all">Semua cabang</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </label>

            <label className="select-control">
              <span className="sr-only">Periode</span>
              <Select defaultValue="today" aria-label="Periode">
                <option value="today">Hari ini</option>
                <option value="7d">7 hari</option>
                <option value="30d">30 hari</option>
                <option value="mtd">Bulan berjalan</option>
              </Select>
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
          {contentLoading && (
            <div className="content-loading" role="status" aria-live="polite">
              <Spinner size={22} />
              <span>Memuat halaman…</span>
            </div>
          )}
          {blockedBy ? (
            <section className="card" style={{ padding: 28, textAlign: 'center' }}>
              <h2 style={{ marginBottom: 6 }}>Akses ditolak</h2>
              <p style={{ color: 'var(--muted)', marginBottom: 16 }}>
                Role Anda tidak memiliki izin <code>{blockedBy}</code> untuk membuka halaman ini.
                Hubungi owner/admin bila memang perlu akses.
              </p>
              <button type="button" className="btn-primary" onClick={() => navigate('/admin')}>
                Kembali ke dashboard
              </button>
            </section>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  )
}
