import { NavLink } from 'react-router-dom'
import { useCan } from '../lib/useCan'

const TABS: { to: string; label: string; end?: boolean; permission?: string }[] = [
  { to: '/admin/inventory', label: 'Bahan baku', end: true, permission: 'stock.read' },
  { to: '/admin/inventory/stock', label: 'Stok', permission: 'stock.read' },
  { to: '/admin/inventory/mutations', label: 'Mutasi', permission: 'stock.read' },
  { to: '/admin/inventory/recipes', label: 'Resep & HPP', permission: 'menu.read' },
  { to: '/admin/inventory/opname', label: 'Opname', permission: 'stock.opname' },
  { to: '/admin/inventory/staff-meal', label: 'Makan karyawan', permission: 'stock.waste' },
  { to: '/admin/inventory/reports', label: 'Laporan', permission: 'report.inventory' },
]

/** Navigasi tab untuk modul Inventory. */
export function InventoryTabs() {
  const can = useCan()
  const tabs = TABS.filter((tab) => can(tab.permission))

  if (tabs.length <= 1) return null

  return (
    <nav className="dt-tabs" aria-label="Navigasi inventory">
      {tabs.map((tab) => (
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
