import { NavLink } from 'react-router-dom'
import { useCan } from '../lib/useCan'

const TABS: { to: string; label: string; end?: boolean; permission?: string }[] = [
  { to: '/admin/inventory/suppliers', label: 'Supplier', permission: 'supplier.manage' },
  { to: '/admin/inventory/purchase', label: 'Purchase order', end: true, permission: 'po.create' },
  { to: '/admin/inventory/purchase/receipts', label: 'Penerimaan (GRN)', permission: 'grn.create' },
  { to: '/admin/inventory/transfer', label: 'Transfer cabang', permission: 'stock.transfer' },
]

/** Navigasi tab untuk modul Purchasing & transfer. */
export function PurchaseTabs() {
  const can = useCan()
  const tabs = TABS.filter((tab) => can(tab.permission))

  if (tabs.length <= 1) return null

  return (
    <nav className="dt-tabs" aria-label="Navigasi purchasing">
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
