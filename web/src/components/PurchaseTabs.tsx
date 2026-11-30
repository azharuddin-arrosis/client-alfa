import { Link, useLocation } from 'react-router-dom'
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
  const location = useLocation()
  const tabs = TABS.filter((tab) => can(tab.permission))

  if (tabs.length <= 1) return null

  return (
    <nav className="dt-tabs" aria-label="Navigasi purchasing">
      {tabs.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          data-spa-nav
          className={`dt-tab ${
            (tab.end ? location.pathname === tab.to : location.pathname.startsWith(tab.to))
              ? 'is-active'
              : ''
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}
