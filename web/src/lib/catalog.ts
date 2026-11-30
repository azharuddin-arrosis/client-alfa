import { clearSession, getSession } from './tokenStore'
import type { ApiBranch, ApiMenuItem, PageMeta } from './menu'

// Klien API modul katalog: varian, meja, voucher/promo, recycle bin menu.
// Mandiri supaya tidak menyentuh api.ts.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class CatalogError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'CatalogError'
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
      throw new CatalogError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof CatalogError) throw error
    throw new CatalogError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new CatalogError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof CatalogError && error.status === 401) {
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

export interface VariantOption {
  id: number
  group_id?: number
  name: string
  price_delta: number
  is_default: boolean
  sort_order?: number
  is_active?: boolean
}

export interface VariantGroup {
  id: number
  menu_item_id?: number
  name: string
  required: boolean
  min_select: number
  max_select: number
  sort_order?: number
  is_active?: boolean
  options: VariantOption[]
}

export interface VariantGroupPayload {
  name: string
  required: boolean
  min_select: number
  max_select: number
}

export interface VariantOptionPayload {
  name: string
  price_delta: number
  is_default: boolean
}

export interface DiningTable {
  id: number
  branch_id: number
  code: string
  capacity: number
  area: string | null
  is_active: boolean
}

export interface DiningTablePayload {
  code: string
  capacity: number
  area: string | null
  is_active: boolean
}

export interface Voucher {
  id: number
  code: string
  label: string | null
  type: 'percent' | 'nominal'
  value: number
  min_purchase: number | null
  max_discount: number | null
  valid_from: string | null
  valid_to: string | null
  usage_limit: number | null
  used_count: number
  is_active: boolean
}

export interface VoucherPayload {
  code: string
  label: string
  type: 'percent' | 'nominal'
  value: number
  min_purchase: number | null
  max_discount: number | null
  valid_from: string | null
  valid_to: string | null
  usage_limit: number | null
  is_active: boolean
}

export interface TrashMeta {
  current_page: number
  last_page: number
  total: number
  per_page?: number
}

export const catalogApi = {
  menuItem: (id: number) => authorized<{ data: ApiMenuItem }>(`/menu/items/${id}`),

  variants: {
    list: (itemId: number) =>
      authorized<{ data: VariantGroup[] }>(`/menu/items/${itemId}/variant-groups`),
    createGroup: (itemId: number, body: VariantGroupPayload) =>
      authorized<{ data: VariantGroup }>(`/menu/items/${itemId}/variant-groups`, json(body)),
    updateGroup: (groupId: number, body: Partial<VariantGroupPayload>) =>
      authorized<{ data: VariantGroup }>(`/menu/variant-groups/${groupId}`, patch(body)),
    removeGroup: (groupId: number) =>
      authorized<void>(`/menu/variant-groups/${groupId}`, { method: 'DELETE' }),
    createOption: (groupId: number, body: VariantOptionPayload) =>
      authorized<{ data: VariantOption }>(`/menu/variant-groups/${groupId}/options`, json(body)),
    updateOption: (optionId: number, body: Partial<VariantOptionPayload>) =>
      authorized<{ data: VariantOption }>(`/menu/variant-options/${optionId}`, patch(body)),
    removeOption: (optionId: number) =>
      authorized<void>(`/menu/variant-options/${optionId}`, { method: 'DELETE' }),
  },

  tables: {
    list: (branchId: number) =>
      authorized<{ data: DiningTable[] }>(`/branches/${branchId}/tables`),
    create: (branchId: number, body: DiningTablePayload) =>
      authorized<{ data: DiningTable }>(`/branches/${branchId}/tables`, json(body)),
    update: (id: number, body: Partial<DiningTablePayload>) =>
      authorized<{ data: DiningTable }>(`/tables/${id}`, patch(body)),
    remove: (id: number) => authorized<void>(`/tables/${id}`, { method: 'DELETE' }),
  },

  vouchers: {
    list: () => authorized<{ data: Voucher[] }>('/vouchers'),
    create: (body: VoucherPayload) => authorized<{ data: Voucher }>('/vouchers', json(body)),
    update: (id: number, body: Partial<VoucherPayload>) =>
      authorized<{ data: Voucher }>(`/vouchers/${id}`, patch(body)),
    remove: (id: number) => authorized<void>(`/vouchers/${id}`, { method: 'DELETE' }),
  },

  /** `/promos` belum tentu ada → 404 dikembalikan sebagai daftar kosong. */
  promos: async (): Promise<{ data: ApiMenuItem[] }> => {
    try {
      return await authorized<{ data: ApiMenuItem[] }>('/promos')
    } catch (error) {
      if (error instanceof CatalogError && error.status === 404) return { data: [] }
      throw error
    }
  },

  trash: {
    list: (params: { page?: number; perPage?: number }) =>
      authorized<{ data: ApiMenuItem[]; meta?: TrashMeta }>(
        `/menu/items${query({ trashed: 'only', page: params.page, per_page: params.perPage })}`,
      ),
    restore: (id: number) =>
      authorized<void>(`/menu/items/${id}/restore`, { method: 'PATCH', body: '{}' }),
  },
}

export type { ApiBranch, ApiMenuItem, PageMeta }
