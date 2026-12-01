export interface ApiCategory {
  id: number
  name: string
  sort_order: number
  is_active: boolean
  items_count?: number
}

export interface ApiMenuItem {
  id: number
  category_id: number
  category: string | null
  name: string
  description: string | null
  price: number
  promo_type: 'percent' | 'nominal' | null
  promo_value: number | null
  promo_label: string | null
  promo_start: string | null
  promo_end: string | null
  promo_price: number | null
  effective_price: number
  image: string | null
  images?: { id: number; url: string; is_primary: boolean }[]
  is_available: boolean
  is_bestseller: boolean
  variant_groups?: VariantGroup[]
  branches?: { id: number; code: string; name: string; is_available: boolean }[]
  updated_at?: string
}

export interface PageMeta {
  current_page: number
  per_page: number
  last_page: number
  total: number
}

export interface ApiBranch {
  id: number
  code: string
  name: string
  area: string | null
  timezone: string
  is_active: boolean
}

export interface ApiUser {
  id: number
  name: string
  email: string
  branch_id: number | null
  branch: { id: number; name: string; code?: string } | null
  roles: string[]
  is_active: boolean
  last_login_at: string | null
}

export const IMAGE_OPTIONS = [
  '/products/nasi-goreng.jpg',
  '/products/nasi-ayam-bakar.jpg',
  '/products/nasi-rendang.jpg',
  '/products/nasi-uduk.jpg',
  '/products/mie-goreng.jpg',
  '/products/mie-bakso.jpg',
  '/products/kwetiau.jpg',
  '/products/ayam-geprek.jpg',
  '/products/ayam-penyet.jpg',
  '/products/ayam-bakar-madu.jpg',
  '/products/sate-ayam.jpg',
  '/products/sate-taichan.jpg',
  '/products/es-teh.jpg',
  '/products/es-jeruk.jpg',
  '/products/air-mineral.jpg',
  '/products/lemon-tea.jpg',
  '/products/kopi-susu.jpg',
  '/products/americano.jpg',
  '/products/cappuccino.jpg',
  '/products/pisang-goreng.jpg',
  '/products/es-campur.jpg',
  '/products/klepon.jpg',
]


export interface PosAddon {
  id: number
  name: string
  price: number
  image: string | null
}

export interface VariantOption {
  id: number
  name: string
  price_delta: number
  is_default: boolean
}

export interface VariantGroup {
  id: number
  name: string
  required: boolean
  min_select: number
  max_select: number
  options: VariantOption[]
}

export interface PosCatalogItem {
  id: number
  name: string
  price: number
  price_final: number
  promo_label: string | null
  is_bestseller: boolean
  image: string | null
  images?: { url: string; is_primary: boolean }[]
  addons: PosAddon[]
  /** Belum tentu dikirim katalog; boleh kosong. */
  variant_groups?: VariantGroup[]
}

export interface OrderSplit {
  id: number
  label: string
  type: 'item' | 'seat' | 'custom'
  amount: number
  paid_total: number
  status: 'open' | 'paid'
}

export interface TableSession {
  id: number
  branch_id: number
  table_id: number
  pax: number
  status: 'open' | 'closed'
}

export interface PosCatalogCategory {
  id: number
  name: string
  items: PosCatalogItem[]
}

export interface PosShiftSummary {
  orders_count: number
  paid_count: number
  void_count: number
  gross_sales: number
  by_method: Record<string, number>
  cash_in: number
  cash_out: number
  expected_cash: number
}

export interface PosShift {
  deposit_amount?: number
  left_cash?: number
  handover_to?: number | null
  handover_to_name?: string | null
  id: number
  branch_id: number
  branch_name?: string | null
  service_rate?: number
  tax_rate?: number
  rounding_to?: number
  tax_label?: string | null
  status: 'open' | 'closed'
  opening_float: number
  opened_at: string
  closed_at: string | null
  counted_cash: number | null
  expected_cash: number | null
  difference: number | null
  summary: PosShiftSummary
}

export interface PosOrder {
  id: number
  code: string
  status: string
  grand_total: number
  subtotal: number
  service_total: number
  tax_total: number
  discount_total: number
  voucher_code: string | null
  voucher_discount: number
  manual_discount: number
  manual_discount_reason: string | null
  paid_total: number
  table_session_id?: number | null
  items?: {
    id: number
    name: string
    qty: number
    unit_price: number
    split_id: number | null
    variant_summary: string | null
  }[]
  payments: { id: number; method: string; amount: number; change_amount: number }[]
}

export interface ApiTable {
  id: number
  code: string
  capacity: number
  area: string | null
  is_active: boolean
  status?: 'available' | 'occupied' | 'bill_printed' | 'dirty'
  pax?: number | null
}


export interface AdminOrder {
  id: number
  code: string
  branch_id: number
  type: string
  status: 'open' | 'paid' | 'void'
  table: string | null
  guest_count: number
  cashier: string | null
  created_at: string
  subtotal: number
  discount_total: number
  voucher_code: string | null
  voucher_discount: number
  manual_discount: number
  manual_discount_reason: string | null
  service_total: number
  tax_total: number
  rounding_total: number
  grand_total: number
  paid_total: number
  methods: string[]
  items: { id: number; name: string; qty: number; unit_price: number; line_total: number; note: string | null }[]
  payments: { id: number; method: string; amount: number; change_amount: number }[]
}


export interface KitchenItem {
  id: number
  name: string
  qty: number
  note: string | null
  station: 'kitchen' | 'bar'
  kitchen_status: 'queued' | 'cooking' | 'ready' | 'served'
  next_status: 'cooking' | 'ready' | 'served' | null
  timer_seconds: number
}

export interface KitchenOrder {
  order_id: number
  code: string
  type: string
  status: string
  guest_count: number
  table: { id: number; code: string; area: string | null } | null
  ordered_at: string
  aging_seconds: number
  items: KitchenItem[]
}

export interface FloorTable {
  id: number
  branch_id: number
  code: string
  area: string | null
  capacity: number
  status: 'available' | 'occupied' | 'bill_printed' | 'dirty'
  pax: number | null
  occupied_at: string | null
  current_order_code: string | null
  bill_total?: number
  bill_items?: number
}


export interface ReadyItem {
  id: number
  name: string
  qty: number
  note: string | null
  station: 'kitchen' | 'bar'
  ready_at: string | null
  waiting_seconds: number
  order: {
    id: number | null
    code: string | null
    type: string | null
    status: string | null
    table: string | null
    area: string | null
  }
}


export interface ServedItem {
  id: number
  name: string
  qty: number
  served_at: string | null
  served_by: string
  order_code: string | null
  table: string | null
}
