import { clearSession, getSession } from './tokenStore'

// Klien API modul inventory. Sengaja mandiri (tidak menyentuh api.ts) supaya
// pekerjaan modul ini bisa berjalan paralel tanpa konflik file.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class InventoryError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'InventoryError'
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const response = await fetch(BASE + path, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    })

    if (response.status === 204) return undefined as T

    const data = await response.json().catch(() => null)
    if (!response.ok) {
      const message =
        data && typeof data.message === 'string' && data.message
          ? data.message
          : 'Permintaan gagal diproses.'
      throw new InventoryError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof InventoryError) throw error
    throw new InventoryError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new InventoryError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof InventoryError && error.status === 401) {
      await clearSession()
      redirectToLogin()
    }
    throw error
  }
}

function redirectToLogin() {
  if (typeof window === 'undefined') return
  if (window.location.pathname.startsWith('/login')) return
  window.location.assign('/login?expired=1')
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body),
})

const patch = (body: unknown): RequestInit => ({
  method: 'PATCH',
  body: JSON.stringify(body),
})

const query = (params: Record<string, string | number | undefined | null>): string => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const suffix = search.toString()
  return suffix ? `?${suffix}` : ''
}

export interface PageMeta {
  current_page: number
  last_page: number
  total: number
  per_page?: number
}

export interface InventoryUom {
  id?: number
  uom: string
  factor: number
  is_base: boolean
}

export interface InventoryItem {
  id: number
  code: string
  name: string
  category_id: number | null
  category: string | null
  base_uom: string
  yield_pct: number
  min_stock: number
  average_cost: number
  is_active: boolean
  shelf_life_days?: number | null
  uoms: InventoryUom[]
}

export interface InventoryItemPayload {
  code: string
  name: string
  category_id: number
  base_uom: string
  yield_pct: number
  min_stock: number
  shelf_life_days: number | null
  is_active: boolean
  uoms: { uom: string; factor: number; is_base: boolean }[]
}

export interface InventoryCategory {
  id: number
  name: string
}

export interface Warehouse {
  id: number
  code: string
  name: string
  type: string
  is_active: boolean
}

export interface StockRow {
  item_id: number
  code: string
  name: string
  base_uom: string
  qty: number
  min_stock: number
  low_stock: boolean
}

export interface StockMutation {
  id: number
  item: { name: string; base_uom: string }
  warehouse: { name: string }
  type: string
  qty: number
  qty_before: number
  qty_after: number
  note: string | null
  created_at: string
}

export const inventoryApi = {
  items: {
    list: (params: { q?: string; categoryId?: number; page?: number; perPage?: number }) =>
      authorized<{ data: InventoryItem[]; meta: PageMeta }>(
        `/inventory/items${query({
          q: params.q,
          category_id: params.categoryId,
          page: params.page,
          per_page: params.perPage,
        })}`,
      ),
    get: (id: number) => authorized<{ data: InventoryItem }>(`/inventory/items/${id}`),
    create: (body: InventoryItemPayload) =>
      authorized<{ data: InventoryItem }>('/inventory/items', json(body)),
    update: (id: number, body: InventoryItemPayload) =>
      authorized<{ data: InventoryItem }>(`/inventory/items/${id}`, patch(body)),
  },

  categories: {
    list: () => authorized<{ data: InventoryCategory[] }>('/inventory/categories'),
  },

  warehouses: {
    list: () => authorized<{ data: Warehouse[] }>('/inventory/warehouses'),
  },

  stock: {
    list: (params: { warehouseId: number; q?: string }) =>
      authorized<{ data: StockRow[] }>(
        `/inventory/stock${query({ warehouse_id: params.warehouseId, q: params.q })}`,
      ),
    adjust: (body: { warehouse_id: number; item_id: number; qty: number; note?: string }) =>
      authorized('/inventory/stock/adjust', json(body)),
    waste: (body: {
      warehouse_id: number
      item_id: number
      qty: number
      reason_code: string
      note?: string
    }) => authorized('/inventory/stock/waste', json(body)),
  },

  mutations: {
    list: (params: { warehouseId?: number; itemId?: number; type?: string; page?: number }) =>
      authorized<{ data: StockMutation[]; meta: PageMeta }>(
        `/inventory/mutations${query({
          warehouse_id: params.warehouseId,
          item_id: params.itemId,
          type: params.type,
          page: params.page,
        })}`,
      ),
  },
}

export const WASTE_REASONS = [
  { value: 'basi_kedaluwarsa', label: 'Basi / kedaluwarsa' },
  { value: 'gosong_gagal_masak', label: 'Gosong / gagal masak' },
  { value: 'jatuh_tumpah', label: 'Jatuh / tumpah' },
  { value: 'complimentary_tester', label: 'Complimentary / tester' },
  { value: 'void', label: 'Void' },
  { value: 'lainnya', label: 'Lainnya' },
] as const

export const MUTATION_TYPES = [
  { value: 'grn_in', label: 'Penerimaan' },
  { value: 'stock_out', label: 'Keluar' },
  { value: 'adjust', label: 'Penyesuaian' },
  { value: 'opname_adjust', label: 'Opname' },
  { value: 'waste_out', label: 'Waste' },
  { value: 'staff_meal_out', label: 'Makan karyawan' },
  { value: 'transfer_in', label: 'Transfer masuk' },
  { value: 'transfer_out', label: 'Transfer keluar' },
  { value: 'production_in', label: 'Produksi masuk' },
  { value: 'production_out', label: 'Produksi keluar' },
] as const
