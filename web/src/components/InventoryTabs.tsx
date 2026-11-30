import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/admin/inventory', label: 'Bahan baku', end: true },
  { to: '/admin/inventory/stock', label: 'Stok' },
  { to: '/admin/inventory/mutations', label: 'Mutasi' },
  { to: '/admin/inventory/recipes', label: 'Resep & HPP' },
  { to: '/admin/inventory/opname', label: 'Opname' },
  { to: '/admin/inventory/staff-meal', label: 'Makan karyawan' },
  { to: '/admin/inventory/reports', label: 'Laporan' },
]

/** Navigasi tab untuk modul Inventory. */
export function InventoryTabs() {
  return (
    <nav className="dt-tabs" aria-label="Navigasi inventory">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) => `dt-tab ${isActive ? 'is-active' : ''}`}
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
}
