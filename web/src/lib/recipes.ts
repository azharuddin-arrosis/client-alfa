import { clearSession, getSession } from './tokenStore'

// Klien API modul Resep & HPP. Mandiri (tidak menyentuh api.ts) agar modul
// bisa berjalan paralel tanpa konflik file.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class RecipeError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'RecipeError'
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
      throw new RecipeError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof RecipeError) throw error
    throw new RecipeError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new RecipeError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof RecipeError && error.status === 401) {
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

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })
const patch = (body: unknown): RequestInit => ({ method: 'PATCH', body: JSON.stringify(body) })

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
  per_page: number
  last_page: number
  total: number
}

export interface MenuItemLite {
  id: number
  category_id: number
  category: string | null
  name: string
  price: number
  effective_price: number
  is_available: boolean
  has_recipe?: boolean
  image?: string | null
  variant_groups?: {
    id: number
    name: string
    options: { id: number; name: string; price_delta: number }[]
  }[]
}

export interface InventoryUomLite {
  uom: string
  factor: number
  is_base: boolean
}

export interface InventoryItemLite {
  id: number
  code: string
  name: string
  base_uom: string
  average_cost: number
  yield_pct: number
  is_active: boolean
  uoms: InventoryUomLite[]
}

export interface RecipeLine {
  id: number
  inventory_item_id: number
  name: string | null
  code: string | null
  base_uom: string | null
  average_cost: number
  qty: number
  uom: string
  wastage_pct: number
  line_cost: number
}

export interface RecipeCosting {
  hpp: number
  food_cost_pct: number | null
  margin: number
  price: number
  batch_cost: number
}

export interface Recipe {
  variant_option_id?: number | null
  variant_option?: string | null
  id: number
  menu_item_id: number
  name: string
  yield_qty: number
  yield_uom: string
  is_active: boolean
  menu_item?: { id: number; name: string; price: number; effective_price: number }
  items: RecipeLine[]
  costing: RecipeCosting
}

export interface RecipePayload {
  menu_item_id?: number
  variant_option_id?: number | null
  name?: string
  yield_qty?: number
  yield_uom?: string
  is_active?: boolean
}

export interface RecipeLinePayload {
  inventory_item_id?: number
  qty?: number
  uom?: string
  wastage_pct?: number
}

export const recipesApi = {
  list: (params: { menuItemId?: number; isActive?: boolean } = {}) =>
    authorized<{ data: Recipe[] }>(
      `/recipes${query({
        menu_item_id: params.menuItemId,
        is_active: params.isActive === undefined ? undefined : params.isActive ? 1 : 0,
      })}`,
    ),
  get: (id: number) => authorized<{ data: Recipe }>(`/recipes/${id}`),
  create: (body: RecipePayload) => authorized<{ data: Recipe }>('/recipes', json(body)),
  update: (id: number, body: RecipePayload) =>
    authorized<{ data: Recipe }>(`/recipes/${id}`, patch(body)),
  remove: (id: number) => authorized<{ deleted: boolean }>(`/recipes/${id}`, { method: 'DELETE' }),

  addItem: (recipeId: number, body: RecipeLinePayload) =>
    authorized<{ data: Recipe; item_id: number }>(`/recipes/${recipeId}/items`, json(body)),
  updateItem: (itemId: number, body: RecipeLinePayload) =>
    authorized<{ data: Recipe }>(`/recipe-items/${itemId}`, patch(body)),
  removeItem: (itemId: number) =>
    authorized<{ deleted: boolean }>(`/recipe-items/${itemId}`, { method: 'DELETE' }),

  costing: (menuItemId: number) =>
    authorized<{ data: RecipeCosting & { recipe_id: number; menu_item_id: number } }>(
      `/recipes/costing${query({ menu_item_id: menuItemId })}`,
    ),

  // Data master lewat route yang sudah ada (menu & inventory).
  menuItems: (params: { q?: string; page?: number; perPage?: number } = {}) =>
    authorized<{ data: MenuItemLite[]; meta: PageMeta }>(
      `/menu/items${query({ q: params.q, page: params.page, per_page: params.perPage ?? 100 })}`,
    ),
  menuItem: (id: number) => authorized<{ data: MenuItemLite }>(`/menu/items/${id}`),
  inventoryItems: () =>
    authorized<{ data: InventoryItemLite[]; meta: PageMeta }>('/inventory/items?per_page=100'),
}

/** Konversi qty ke satuan dasar item memakai faktor uom. */
export function toBaseQty(item: InventoryItemLite, qty: number, uom: string): number {
  if (uom === item.base_uom) return qty
  const match = item.uoms.find((row) => row.uom === uom)
  return qty * (match?.factor ?? 1)
}

/** HPP baris = base qty × average cost × (1 + wastage%). */
export function lineCost(item: InventoryItemLite, qty: number, uom: string, wastagePct: number): number {
  return toBaseQty(item, qty, uom) * item.average_cost * (1 + wastagePct / 100)
}
