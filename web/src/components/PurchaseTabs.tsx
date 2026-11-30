import { NavLink } from 'react-router-dom'

const TABS = [
  { to: '/admin/inventory/suppliers', label: 'Supplier' },
  { to: '/admin/inventory/purchase', label: 'Purchase order', end: true },
  { to: '/admin/inventory/purchase/receipts', label: 'Penerimaan (GRN)' },
  { to: '/admin/inventory/transfer', label: 'Transfer cabang' },
]

/** Navigasi tab untuk modul Purchasing & transfer. */
export function PurchaseTabs() {
  return (
    <nav className="dt-tabs" aria-label="Navigasi purchasing">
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
