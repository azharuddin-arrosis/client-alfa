import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Check,
  ChevronDown,
  CircleUserRound,
  ClipboardCheck,
  Columns3,
  Filter,
  Pencil,
  Trash2,
  Coins,
  CookingPot,
  CreditCard,
  Database,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Minus,
  Monitor,
  Package,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShoppingCart,
  Store,
  Truck,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type IconName =
  | 'dashboard'
  | 'branch'
  | 'users'
  | 'menu'
  | 'inventory'
  | 'pos'
  | 'report'
  | 'settings'
  | 'logout'
  | 'search'
  | 'plus'
  | 'minus'
  | 'close'
  | 'check'
  | 'chevron'
  | 'receipt'
  | 'alert'
  | 'sync'
  | 'money'
  | 'card'
  | 'supplier'
  | 'transfer'
  | 'kitchen'
  | 'table'
  | 'external'
  | 'clipboard'
  | 'user'
  | 'filter'
  | 'columns'
  | 'edit'
  | 'trash'

const icons: Record<IconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  branch: Store,
  users: Users,
  menu: UtensilsCrossed,
  inventory: Package,
  pos: Monitor,
  report: FileText,
  settings: Settings,
  logout: LogOut,
  search: Search,
  plus: Plus,
  minus: Minus,
  close: X,
  check: Check,
  chevron: ChevronDown,
  receipt: ReceiptText,
  alert: AlertTriangle,
  sync: RefreshCw,
  money: Coins,
  card: CreditCard,
  supplier: Truck,
  transfer: ArrowLeftRight,
  kitchen: CookingPot,
  table: Building2,
  external: ExternalLink,
  clipboard: ClipboardCheck,
  user: CircleUserRound,
  filter: Filter,
  columns: Columns3,
  edit: Pencil,
  trash: Trash2,
}

/**
 * Ikon dari Lucide (library yang dipakai shadcn/ui).
 * Nama internal dipertahankan agar seluruh halaman tidak perlu diubah.
 */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const Component = icons[name] ?? Database

  return (
    <Component
      className="icon"
      size={size}
      strokeWidth={1.75}
      aria-hidden="true"
      focusable="false"
    />
  )
}

export { ShoppingCart, Wallet }
