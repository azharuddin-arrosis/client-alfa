import { clearSession, getSession } from './tokenStore'
import type { PageMeta } from './inventory'

// Klien API modul CRM & reservasi (pelanggan, loyalty ledger, reservasi,
// waiting list, absensi). Mandiri supaya tidak menyentuh api.ts.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class CrmError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'CrmError'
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
      throw new CrmError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof CrmError) throw error
    throw new CrmError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new CrmError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof CrmError && error.status === 401) {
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

const post = (body: unknown = {}): RequestInit => ({
  method: 'POST',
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

export interface Customer {
  id: number
  name: string
  phone: string
  email: string | null
  birth_date?: string | null
  notes?: string | null
  loyalty_points: number
  is_active: boolean
  created_at: string | null
  total_spend?: number
  visits?: number
  loyalty_ledger?: LoyaltyEntry[]
}

export interface LoyaltyEntry {
  id: number
  customer_id?: number
  order_id?: number | null
  type: string
  points: number
  balance_after: number
  note?: string | null
  created_at: string | null
}

export interface CustomerPayload {
  name: string
  phone: string
  email?: string | null
  is_active?: boolean
}

export interface Reservation {
  id: number
  branch_id: number
  customer_name: string
  phone: string
  pax: number
  slot_start: string | null
  slot_end: string | null
  status: 'pending' | 'confirmed' | 'seated' | 'no_show' | 'cancelled'
  deposit_required: number
  deposit_paid: number
  deposit_method?: 'tunai' | 'qris' | 'card' | 'transfer' | null
  deposit_paid_at?: string | null
  deposit_refunded_at?: string | null
  notes?: string | null
  created_at?: string | null
}

export interface ReservationPayload {
  branch_id: number
  customer_name: string
  phone: string
  pax: number
  slot_start: string
  notes?: string | null
}

export interface WaitingEntry {
  id: number
  branch_id: number
  name: string
  phone: string
  pax: number
  status: 'waiting' | 'notified' | 'seated' | 'cancelled'
  joined_at: string | null
  notified_at?: string | null
  note?: string | null
}

export interface AttendanceRow {
  id: number
  branch_id: number
  user_id: number
  type: 'in' | 'out'
  method: 'pin' | 'qr' | 'gps'
  at: string | null
  device: string | null
  lat?: number | null
  lng?: number | null
}

export interface QrToken {
  token: string
  branch_id: number
  expires_at: string | null
}

export const crmApi = {
  customers: {
    list: (params: { q?: string; page?: number; perPage?: number }) =>
      authorized<{ data: Customer[]; meta?: PageMeta }>(
        `/customers${query({ q: params.q, page: params.page, per_page: params.perPage })}`,
      ),
    get: (id: number) => authorized<{ data: Customer }>(`/customers/${id}`),
    create: (body: CustomerPayload) => authorized<{ data: Customer }>('/customers', json(body)),
    update: (id: number, body: Partial<CustomerPayload>) =>
      authorized<{ data: Customer }>(`/customers/${id}`, patch(body)),
  },

  reservations: {
    list: (params: { branchId?: number; date?: string }) =>
      authorized<{ data: Reservation[] }>(
        `/reservations${query({ branch_id: params.branchId, date: params.date })}`,
      ),
    create: (body: ReservationPayload) =>
      authorized<{ data: Reservation }>('/reservations', json(body)),
    confirm: (id: number, depositPaid: number) =>
      authorized<{ data: Reservation }>(`/reservations/${id}/confirm`, json({ deposit_paid: depositPaid })),
    seat: (id: number) => authorized<{ data: Reservation }>(`/reservations/${id}/seat`, post()),
    cancel: (id: number) => authorized<{ data: Reservation }>(`/reservations/${id}/cancel`, post()),
    deposit: (id: number, body: { amount: number; method: string; reference?: string }) =>
      authorized<{ data: Reservation }>(`/reservations/${id}/deposit`, json(body)),
    refund: (id: number, reason?: string) =>
      authorized<{ data: Reservation }>(`/reservations/${id}/refund`, json({ reason })),
  },

  waitingList: {
    list: (branchId: number) =>
      authorized<{ data: WaitingEntry[] }>(`/waiting-list${query({ branch_id: branchId })}`),
    create: (body: { branch_id: number; name: string; phone: string; pax: number; note?: string }) =>
      authorized<{ data: WaitingEntry }>('/waiting-list', json(body)),
    notify: (id: number) =>
      authorized<{ data: WaitingEntry; notification?: unknown }>(`/waiting-list/${id}/notify`, post()),
    seat: (id: number) => authorized<{ data: WaitingEntry }>(`/waiting-list/${id}/seat`, post()),
    cancel: (id: number) => authorized<{ data: WaitingEntry }>(`/waiting-list/${id}/cancel`, post()),
  },

  attendance: {
    list: (params: { branchId?: number; date?: string }) =>
      authorized<{ data: AttendanceRow[] }>(
        `/attendance${query({ branch_id: params.branchId, date: params.date })}`,
      ),
    qrToken: (branchId: number) =>
      authorized<{ data: QrToken }>('/attendance/qr-token', json({ branch_id: branchId })),
  },
}
