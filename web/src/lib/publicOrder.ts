/**
 * Klien publik (tanpa login) untuk QR self-order & online order.
 * Endpoint: GET /public/menu, POST /public/orders, GET /public/orders/{token}
 */

const BASE = import.meta.env.VITE_API_BASE ?? '/api'

export type PublicOrderChannel = 'qr' | 'online'
export type PublicOrderType = 'dine_in' | 'takeaway' | 'delivery'

export interface PublicVariantOption {
  id: number
  name: string
  price_delta: number
  is_default: boolean
}

export interface PublicVariantGroup {
  id: number
  name: string
  required: boolean
  min_select: number
  max_select: number
  options: PublicVariantOption[]
}

export interface PublicMenuItem {
  id: number
  name: string
  description?: string | null
  price: number
  price_final: number
  promo_label: string | null
  is_bestseller?: boolean
  image: string | null
  /** Backend mengirim `variants`; sebagian kontrak menyebut `variant_groups`. */
  variants?: PublicVariantGroup[]
  variant_groups?: PublicVariantGroup[]
}

export interface PublicMenuCategory {
  id: number
  name: string
  items: PublicMenuItem[]
}

export interface PublicOrderItem {
  id: number
  menu_item_id: number
  name: string
  qty: number
  unit_price: number
  line_total: number
  note: string | null
  variant_summary:
    | { group: string; option: string; price_delta: number }[]
    | string
    | null
}

export interface PublicOrder {
  id: number
  code: string
  token: string
  channel: PublicOrderChannel
  status: string
  branch_id: number
  type: PublicOrderType | 'drive_thru'
  table_id: number | null
  customer_name: string
  customer_phone: string
  subtotal: number
  discount_total: number
  service_total: number
  tax_total: number
  rounding_total: number
  grand_total: number
  created_at: string | null
  items: PublicOrderItem[]
}

export interface CreatePublicOrderPayload {
  branch_id: number
  table_code?: string
  channel: PublicOrderChannel
  name: string
  phone: string
  type: PublicOrderType
  items: {
    menu_item_id: number
    qty: number
    note?: string
    variant_option_ids?: number[]
  }[]
  address?: string
  scheduled_at?: string
}

/** Baris keranjang di sisi klien (satu baris = satu kombinasi varian). */
export interface CartLine {
  key: string
  item: PublicMenuItem
  qty: number
  note: string
  optionIds: number[]
  optionLabel: string
  unitPrice: number
}

export class PublicOrderError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PublicOrderError'
    this.status = status
  }
}

const TIMEOUT_MS = 15000

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(BASE + path, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    })

    const data = await response.json().catch(() => null)

    if (!response.ok) {
      const errors = (data as { errors?: Record<string, string[]> } | null)?.errors
      const firstError = errors ? Object.values(errors).flat()[0] : null
      const message =
        firstError ??
        (data && typeof (data as { message?: unknown }).message === 'string'
          ? (data as { message: string }).message
          : 'Permintaan gagal diproses.')

      throw new PublicOrderError(message, response.status)
    }

    return data as T
  } catch (error) {
    if (error instanceof PublicOrderError) throw error
    throw new PublicOrderError('Server tidak terjangkau. Periksa koneksi Anda.', 0)
  } finally {
    clearTimeout(timer)
  }
}

/** Varian menu — menerima `variants` maupun `variant_groups`. */
export const variantGroupsOf = (item: PublicMenuItem): PublicVariantGroup[] =>
  item.variants ?? item.variant_groups ?? []

export async function fetchPublicMenu(
  branchId: number,
  tableCode?: string,
): Promise<PublicMenuCategory[]> {
  const params = new URLSearchParams({ branch_id: String(branchId) })
  if (tableCode) params.set('table', tableCode)

  const response = await request<{ data: PublicMenuCategory[] }>(`/public/menu?${params}`)
  return response.data ?? []
}

export async function createPublicOrder(
  payload: CreatePublicOrderPayload,
): Promise<PublicOrder> {
  const response = await request<{ data: PublicOrder }>('/public/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return response.data
}

export async function fetchPublicOrder(token: string): Promise<PublicOrder> {
  const response = await request<{ data: PublicOrder }>(`/public/orders/${encodeURIComponent(token)}`)
  return response.data
}

/* ------------------------------- helpers ------------------------------- */

const idr = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
})

export const formatRupiah = (value: number) => idr.format(value)

export const formatDateTime = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const orderTypeLabel: Record<string, string> = {
  dine_in: 'Makan di tempat',
  takeaway: 'Bawa pulang',
  delivery: 'Diantar',
  drive_thru: 'Drive-thru',
}

export const orderStatusLabel: Record<string, string> = {
  open: 'Diterima',
  in_progress: 'Sedang disiapkan',
  ready: 'Siap disajikan',
  served: 'Disajikan',
  completed: 'Selesai',
  paid: 'Lunas',
  cancelled: 'Dibatalkan',
  void: 'Dibatalkan',
}

export const statusLabel = (status: string) =>
  orderStatusLabel[status] ?? status.replace(/_/g, ' ')

export const statusTone = (status: string): 'wait' | 'progress' | 'ready' | 'done' | 'off' => {
  if (['cancelled', 'void'].includes(status)) return 'off'
  if (['completed', 'paid', 'served'].includes(status)) return 'done'
  if (status === 'ready') return 'ready'
  if (['in_progress', 'preparing', 'processing', 'cooking'].includes(status)) return 'progress'
  return 'wait'
}

export const cartLineTotal = (line: CartLine) => line.unitPrice * line.qty

export const cartSubtotal = (lines: CartLine[]) =>
  lines.reduce((sum, line) => sum + cartLineTotal(line), 0)

export const cartCount = (lines: CartLine[]) => lines.reduce((sum, line) => sum + line.qty, 0)

export const variantLabelOf = (optionIds: number[], item: PublicMenuItem): string => {
  if (optionIds.length === 0) return ''
  const names: string[] = []
  for (const group of variantGroupsOf(item)) {
    for (const option of group.options) {
      if (optionIds.includes(option.id)) names.push(option.name)
    }
  }
  return names.join(' · ')
}

export const unitPriceOf = (item: PublicMenuItem, optionIds: number[]): number => {
  let delta = 0
  for (const group of variantGroupsOf(item)) {
    for (const option of group.options) {
      if (optionIds.includes(option.id)) delta += option.price_delta
    }
  }
  return item.price_final + delta
}

/** Nomor HP yang diterima backend: 6–30 karakter angka/+()/spasi/strip. */
export const isValidPhone = (phone: string) => /^[0-9+()\-\s]{6,30}$/.test(phone.trim())

export const TOKEN_KEY = 'public-order-token'

export const readOrderToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export const saveOrderToken = (token: string) => {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // localStorage tidak tersedia — halaman status akan menampilkan empty state.
  }
}
