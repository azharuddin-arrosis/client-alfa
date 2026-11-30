import { clearSession, getSession } from './tokenStore'

// Klien API opname, staff meal, dan laporan inventory. Mandiri (pola sama
// dengan lib/inventory.ts) agar tidak menyentuh api.ts bersama.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class OpnameError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'OpnameError'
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
      throw new OpnameError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof OpnameError) throw error
    throw new OpnameError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new OpnameError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof OpnameError && error.status === 401) {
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
  last_page: number
  total: number
  per_page?: number
}

export type OpnameStatus = 'draft' | 'counting' | 'submitted' | 'approved'

export interface OpnameWarehouse {
  id: number
  code: string
  name: string
}

export interface OpnameRow {
  id: number
  branch_id: number
  warehouse_id: number
  code: string
  status: OpnameStatus
  note: string | null
  counted_by: number | null
  approved_by: number | null
  approved_at: string | null
  items_count: number
  variance_value: number
  variance_qty: number
  warehouse: OpnameWarehouse | null
  branch: { id: number; code: string; name: string } | null
  counted_by_name: string | null
  approved_by_name: string | null
  created_at: string
}

export interface OpnameItem {
  id: number
  inventory_item_id: number
  system_qty: number
  counted_qty: number | null
  difference: number
  unit_cost: number
  value_difference: number
  note: string | null
  item: {
    id: number
    code: string
    name: string
    base_uom: string
    average_cost: number
  } | null
}

export interface OpnameDetail extends OpnameRow {
  items: OpnameItem[]
}

export interface OpnameVariance {
  summary: {
    items: number
    counted: number
    qty_net: number
    qty_abs: number
    value_net: number
    value_abs: number
  }
  items: OpnameItem[]
}

export interface StaffMealRow {
  id: number
  branch_id: number
  inventory_item_id: number
  qty: number
  unit_cost: number
  value: number
  note: string | null
  item: { id: number; code: string; name: string; base_uom: string } | null
  user: { id: number; name: string } | null
  created_at: string
}

export interface ValuationRow {
  warehouse_id: number
  warehouse: string | null
  warehouse_code: string | null
  item_id: number
  code: string | null
  name: string | null
  base_uom: string | null
  qty: number
  average_cost: number
  value: number
}

export interface LowStockRow {
  warehouse_id: number
  warehouse: string | null
  warehouse_code: string | null
  item_id: number
  code: string | null
  name: string | null
  base_uom: string | null
  qty: number
  min_stock: number
  deficit: number
}

export interface MutationSummaryRow {
  type: string
  count: number
  qty_net: number
  qty_abs: number
  value: number
}

export interface VarianceReportRow {
  id: number
  code: string
  warehouse: string | null
  items_count: number
  variance_qty: number
  variance_value: number
  approved_at: string | null
}

export const OPNAME_STATUS_LABEL: Record<OpnameStatus, string> = {
  draft: 'Draft',
  counting: 'Menghitung',
  submitted: 'Diajukan',
  approved: 'Disetujui',
}

export const opnameApi = {
  list: (params: { q?: string; status?: string; page?: number }) =>
    authorized<{ data: OpnameRow[]; meta: PageMeta }>(
      `/opnames${query({ q: params.q, status: params.status, page: params.page })}`,
    ),
  get: (id: number) => authorized<{ data: OpnameDetail }>(`/opnames/${id}`),
  create: (body: { warehouse_id: number; note?: string }) =>
    authorized<{ data: OpnameRow }>('/opnames', json(body)),
  updateNote: (id: number, note: string) =>
    authorized<{ data: OpnameRow }>(`/opnames/${id}`, patch({ note })),
  saveItems: (
    id: number,
    items: { inventory_item_id: number; counted_qty: number; note?: string }[],
  ) => authorized<{ data: OpnameDetail }>(`/opnames/${id}/items`, json({ items })),
  submit: (id: number) => authorized<{ data: OpnameRow }>(`/opnames/${id}/submit`, json({})),
  approve: (id: number) => authorized<{ data: OpnameRow }>(`/opnames/${id}/approve`, json({})),
  variance: (id: number) => authorized<{ data: OpnameVariance }>(`/opnames/${id}/variance`),
}

export const staffMealApi = {
  list: (params: { page?: number; inventoryItemId?: number; dateFrom?: string; dateTo?: string }) =>
    authorized<{ data: StaffMealRow[]; meta: PageMeta }>(
      `/staff-meals${query({
        page: params.page,
        inventory_item_id: params.inventoryItemId,
        date_from: params.dateFrom,
        date_to: params.dateTo,
      })}`,
    ),
  create: (body: {
    inventory_item_id: number
    qty: number
    note?: string
    warehouse_id?: number
  }) => authorized<{ data: StaffMealRow }>('/staff-meals', json(body)),
}

export const inventoryReportApi = {
  valuation: (branchId?: number) =>
    authorized<{ data: ValuationRow[]; meta: { total_value: number; total_items: number } }>(
      `/reports/inventory/valuation${query({ branch_id: branchId })}`,
    ),
  lowStock: (branchId?: number) =>
    authorized<{ data: LowStockRow[]; meta: { total_items: number } }>(
      `/reports/inventory/low-stock${query({ branch_id: branchId })}`,
    ),
  mutations: (params: { dateFrom?: string; dateTo?: string; type?: string }) =>
    authorized<{ data: MutationSummaryRow[]; meta: { qty_abs: number; value: number } }>(
      `/reports/inventory/mutations${query({
        date_from: params.dateFrom,
        date_to: params.dateTo,
        type: params.type,
      })}`,
    ),
  variance: (params: { dateFrom?: string; dateTo?: string }) =>
    authorized<{ data: VarianceReportRow[]; meta: { total: number; variance_value: number } }>(
      `/reports/inventory/variance${query({
        date_from: params.dateFrom,
        date_to: params.dateTo,
      })}`,
    ),
}
