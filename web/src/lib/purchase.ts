import { clearSession, getSession } from './tokenStore'

// Klien API Purchasing + transfer. Mandiri agar tidak bentrok dengan modul lain.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 10000

export class PurchaseError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'PurchaseError'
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
      throw new PurchaseError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof PurchaseError) throw error
    throw new PurchaseError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new PurchaseError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof PurchaseError && error.status === 401) {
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

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})

const patch = (body: unknown): RequestInit => ({
  method: 'PATCH',
  body: JSON.stringify(body),
})

const del = (): RequestInit => ({ method: 'DELETE' })

const query = (params: Record<string, string | number | boolean | undefined | null>): string => {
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

export interface BranchOption {
  id: number
  code: string
  name: string
}

export interface Supplier {
  id: number
  code: string
  name: string
  phone: string
  email: string | null
  address: string | null
  payment_term_days: number
  is_active: boolean
  branch_id: number | null
}

export interface SupplierPayload {
  code: string
  name: string
  phone: string
  email: string | null
  address: string | null
  payment_term_days: number
  is_active: boolean
  branch_id: number | null
}

export type PurchaseStatus = 'draft' | 'submitted' | 'approved' | 'received' | 'cancelled'

export interface PurchaseOrderItem {
  id: number
  inventory_item_id: number
  item: { name: string; code: string; base_uom: string } | null
  qty: number
  uom: string
  unit_price: number
  line_total: number
  received_qty: number
}

export interface PurchaseOrder {
  id: number
  code: string
  branch_id: number
  branch?: { id: number; name: string } | null
  supplier_id: number
  supplier?: { id: number; name: string } | null
  status: PurchaseStatus
  order_date: string
  expected_date: string | null
  subtotal: number
  tax_total: number
  total: number
  note: string | null
  items_count?: number
  items?: PurchaseOrderItem[]
  created_at?: string
}

export interface PurchaseLineInput {
  inventory_item_id: number
  qty: number
  uom: string
  unit_price: number
}

export interface PurchaseOrderPayload {
  branch_id?: number
  supplier_id: number
  order_date: string
  expected_date?: string | null
  tax_total?: number
  note?: string | null
  items: PurchaseLineInput[]
}

export interface GoodsReceiptItem {
  id: number
  inventory_item_id: number
  item: { name: string | null; base_uom: string | null } | null
  qty: number
  unit_cost: number
  expiry_date: string | null
}

export interface GoodsReceipt {
  id: number
  code: string
  purchase_order_id: number | null
  branch_id: number
  warehouse_id: number
  warehouse?: { id: number; name: string } | null
  supplier_id: number | null
  supplier?: { id: number; name: string } | null
  type: 'po' | 'dsd'
  received_at: string | null
  note: string | null
  photo_path: string | null
  items?: GoodsReceiptItem[]
  created_at?: string
}

export interface ReceiptPayload {
  type: 'po' | 'dsd'
  purchase_order_id?: number | null
  supplier_id?: number | null
  warehouse_id: number
  received_at?: string | null
  note?: string | null
  photo_path?: string | null
  items: {
    inventory_item_id: number
    qty: number
    unit_cost: number
    expiry_date?: string | null
  }[]
}

export type TransferStatus = 'draft' | 'in_transit' | 'received' | 'cancelled'

export interface StockTransferItem {
  id: number
  inventory_item_id: number
  item: { name: string | null; base_uom: string | null } | null
  qty: number
  unit_cost: number
  received_qty: number
}

export interface StockTransfer {
  id: number
  code: string
  from_branch_id: number
  to_branch_id: number
  from_branch: string | null
  to_branch: string | null
  status: TransferStatus
  sent_at: string | null
  received_at: string | null
  note: string | null
  items?: StockTransferItem[]
  created_at?: string
}

export interface TransferPayload {
  from_branch_id: number
  to_branch_id: number
  note?: string | null
  items: { inventory_item_id: number; qty: number; unit_cost?: number }[]
}

export const purchaseApi = {
  branches: {
    list: () => authorized<{ data: BranchOption[] }>('/branches'),
  },

  suppliers: {
    list: (params: { q?: string; activeOnly?: boolean; page?: number; perPage?: number } = {}) =>
      authorized<{ data: Supplier[]; meta?: PageMeta }>(
        `/suppliers${query({
          q: params.q,
          is_active: params.activeOnly ? 1 : undefined,
          page: params.page,
          per_page: params.perPage,
        })}`,
      ),
    create: (body: SupplierPayload) => authorized<{ data: Supplier }>('/suppliers', post(body)),
    update: (id: number, body: SupplierPayload) =>
      authorized<{ data: Supplier }>(`/suppliers/${id}`, patch(body)),
    remove: (id: number) => authorized(`/suppliers/${id}`, del()),
  },

  orders: {
    list: (params: { q?: string; status?: string; page?: number; perPage?: number } = {}) =>
      authorized<{ data: PurchaseOrder[]; meta: PageMeta }>(
        `/purchase-orders${query({
          q: params.q,
          status: params.status,
          page: params.page,
          per_page: params.perPage,
        })}`,
      ),
    get: (id: number) => authorized<{ data: PurchaseOrder }>(`/purchase-orders/${id}`),
    create: (body: PurchaseOrderPayload) =>
      authorized<{ data: PurchaseOrder }>('/purchase-orders', post(body)),
    update: (id: number, body: PurchaseOrderPayload) =>
      authorized<{ data: PurchaseOrder }>(`/purchase-orders/${id}`, patch(body)),
    submit: (id: number) =>
      authorized<{ data: PurchaseOrder }>(`/purchase-orders/${id}/submit`, post()),
    approve: (id: number) =>
      authorized<{ data: PurchaseOrder }>(`/purchase-orders/${id}/approve`, post()),
    cancel: (id: number) =>
      authorized<{ data: PurchaseOrder }>(`/purchase-orders/${id}/cancel`, post()),
    receive: (
      id: number,
      body: {
        warehouse_id: number
        received_at?: string
        note?: string
        items?: { inventory_item_id: number; qty: number; unit_cost?: number }[]
      },
    ) => authorized<{ data: PurchaseOrder }>(`/purchase-orders/${id}/receive`, post(body)),
  },

  receipts: {
    list: (params: { q?: string; type?: string; page?: number; perPage?: number } = {}) =>
      authorized<{ data: GoodsReceipt[]; meta: PageMeta }>(
        `/goods-receipts${query({
          q: params.q,
          type: params.type,
          page: params.page,
          per_page: params.perPage,
        })}`,
      ),
    create: (body: ReceiptPayload) =>
      authorized<{ data: GoodsReceipt }>('/goods-receipts', post(body)),
  },

  transfers: {
    list: (params: { status?: string } = {}) =>
      authorized<{ data: StockTransfer[] }>(
        `/transfers${query({ status: params.status })}`,
      ),
    get: (id: number) => authorized<{ data: StockTransfer }>(`/transfers/${id}`),
    create: (body: TransferPayload) =>
      authorized<{ data: StockTransfer }>('/transfers', post(body)),
    submit: (id: number, warehouseId: number) =>
      authorized<{ data: StockTransfer }>(
        `/transfers/${id}/submit`,
        post({ warehouse_id: warehouseId }),
      ),
    send: (id: number, warehouseId: number) =>
      authorized<{ data: StockTransfer }>(
        `/transfers/${id}/send`,
        post({ warehouse_id: warehouseId }),
      ),
    receive: (
      id: number,
      warehouseId: number,
      items?: { stock_transfer_item_id: number; received_qty: number }[],
    ) =>
      authorized<{ data: StockTransfer }>(
        `/transfers/${id}/receive`,
        post({ warehouse_id: warehouseId, items }),
      ),
    cancel: (id: number) =>
      authorized<{ data: StockTransfer }>(`/transfers/${id}/cancel`, post()),
  },
}

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  approved: 'Disetujui',
  received: 'Diterima',
  cancelled: 'Dibatalkan',
}

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  draft: 'Draft',
  in_transit: 'Dalam perjalanan',
  received: 'Diterima',
  cancelled: 'Dibatalkan',
}

export const PO_APPROVAL_THRESHOLD = 5_000_000
