import { clearSession, getSession } from './tokenStore'

// Klien API modul reports & monitoring. Mandiri (tidak menyentuh api.ts) supaya
// pekerjaan modul ini bisa berjalan paralel tanpa konflik file.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class ReportsError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ReportsError'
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
      throw new ReportsError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof ReportsError) throw error
    throw new ReportsError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession('admin')

  if (!session) {
    redirectToLogin()
    throw new ReportsError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof ReportsError && error.status === 401) {
      await clearSession('admin')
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

const query = (params: Record<string, string | number | undefined | null>): string => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const suffix = search.toString()
  return suffix ? `?${suffix}` : ''
}

/* ------------------------------------------------------------------ */
/* Tipe                                                                */
/* ------------------------------------------------------------------ */

export interface PageMeta {
  current_page: number
  last_page: number
  total: number
  per_page?: number
}

export type RangePreset = 'today' | '7d' | '30d' | 'custom'

export interface ReportQuery {
  preset: RangePreset
  date_from?: string
  date_to?: string
  branch_id?: number
}

export interface ReportParams {
  branch_id?: number
  date_from?: string
  date_to?: string
}

export interface SalesSummary {
  gross: number
  orders: number
  aov: number
  discount: number
  void_count: number
  cash_total: number
  noncash_total: number
}

export interface SalesDay {
  date: string
  gross: number
  orders: number
}

export interface SalesChannel {
  channel: string
  orders: number
  gross: number
}

export interface SalesMethod {
  method: string
  total: number
}

export interface SalesReport {
  summary: SalesSummary
  by_day: SalesDay[]
  by_channel: SalesChannel[]
  by_method: SalesMethod[]
}

export interface TopProduct {
  name: string
  qty: number
  revenue: number
}

export interface PeakHour {
  hour: number
  orders: number
  gross: number
}

export interface ServiceLevel {
  avg_seconds: number
  p90_seconds: number
  by_station: { kitchen: number; bar: number }
  late_orders: number
}

export interface WaiterPerformance {
  name: string
  orders: number
  served_items: number
  avg_serve_seconds: number
  revenue: number
}

export interface ShiftRow {
  id: number
  date: string
  cashier: string
  branch: string
  opening_float: number
  expected_cash: number
  counted_cash: number
  difference: number
  status: string
}

export interface OutletRow {
  branch_code: string
  branch: string
  orders: number
  gross: number
  aov: number
}

export type MonitorLevel = 'debug' | 'info' | 'warning' | 'error' | 'critical'

export interface MonitorEvent {
  id: number
  level: MonitorLevel | string
  source: string
  message: string
  context: unknown
  user?: { id?: number; name?: string } | string | null
  url: string | null
  created_at: string
}

export interface MonitorStats {
  by_level: Record<string, number>
  today: number
}

export interface MonitorEventParams {
  level?: string
  source?: string
  date_from?: string
  date_to?: string
  q?: string
  page?: number
}



export interface SecuritySession {
  id: number
  device: string
  abilities: string[]
  created_at: string | null
  last_used_at: string | null
  expires_at: string | null
  is_current: boolean
  user: { id: number | null; name: string | null; email: string | null }
}

export interface SecurityEvent {
  id: number
  level: string
  source: string
  message: string
  context: unknown
  ip: string | null
  user: string | null
  created_at: string
}

export interface SecurityOverview {
  stats: {
    active_sessions: number
    users_logged_in: number
    failed_logins_7d: number
    security_events_7d: number
  }
  sessions: SecuritySession[]
  events: SecurityEvent[]
}

export interface DashboardBranchRow {
  id: number
  code: string
  name: string
  area: string | null
  manager: string | null
  orders_today: number
  revenue_today: number
  revenue_mtd: number
  orders_mtd: number
}

export interface DashboardAlert {
  key: string
  label: string
  detail: string
  count: number
  amount: number
  tone: 'warn' | 'danger' | 'info'
}

export interface DashboardData {
  kpis: {
    revenue_today: number
    orders_today: number
    revenue_mtd: number
    orders_mtd: number
    aov_today: number
    growth_pct: number | null
    void_today: number
    open_tables: number
    active_branches: number
    discount_mtd: number
  }
  branches: DashboardBranchRow[]
  alerts: DashboardAlert[]
  updated_at: string
}

/* ------------------------------------------------------------------ */
/* Helper periode                                                      */
/* ------------------------------------------------------------------ */

const isoDate = (date: Date): string => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Rentang tanggal (YYYY-MM-DD) untuk preset periode laporan. */
export function rangeFromPreset(
  preset: Exclude<RangePreset, 'custom'> = '7d',
  base: Date = new Date(),
): { date_from: string; date_to: string } {
  const end = new Date(base)

  if (preset === 'today') {
    return { date_from: isoDate(end), date_to: isoDate(end) }
  }

  const start = new Date(end)
  if (preset === '7d') start.setDate(start.getDate() - 6)
  else if (preset === '30d') start.setDate(start.getDate() - 29)
  else start.setDate(1) // mtd: awal bulan berjalan

  return { date_from: isoDate(start), date_to: isoDate(end) }
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */

function reportQuery(params: ReportParams & { limit?: number }): string {
  return query({
    branch_id: params.branch_id,
    date_from: params.date_from,
    date_to: params.date_to,
    limit: params.limit,
  })
}

const unwrap = <T>(response: { data?: T } | T): T =>
  (response as { data?: T }).data !== undefined ? ((response as { data: T }).data) : (response as T)

export const reportsApi = {
  dashboard: (params: { branch_id?: number }) =>
    authorized<{ data: DashboardData }>(`/reports/dashboard${query({ branch_id: params.branch_id })}`).then(
      unwrap<DashboardData>,
    ),

  sales: (params: ReportParams) =>
    authorized<{ data: SalesReport }>(`/reports/sales${reportQuery(params)}`).then(unwrap<SalesReport>),

  topProducts: (params: ReportParams & { limit?: number }) =>
    authorized<{ data: TopProduct[] }>(`/reports/top-products${reportQuery(params)}`).then(
      unwrap<TopProduct[]>,
    ),

  peakHours: (params: ReportParams) =>
    authorized<{ data: PeakHour[] }>(`/reports/peak-hours${reportQuery(params)}`).then(
      unwrap<PeakHour[]>,
    ),

  serviceLevel: (params: ReportParams) =>
    authorized<{ data: ServiceLevel }>(`/reports/service-level${reportQuery(params)}`).then(
      unwrap<ServiceLevel>,
    ),

  waiterPerformance: (params: ReportParams) =>
    authorized<{ data: WaiterPerformance[] }>(
      `/reports/waiter-performance${reportQuery(params)}`,
    ).then(unwrap<WaiterPerformance[]>),

  shifts: (params: ReportParams) =>
    authorized<{ data: ShiftRow[] }>(`/reports/shifts${reportQuery(params)}`).then(
      unwrap<ShiftRow[]>,
    ),

  outlets: (params: Pick<ReportParams, 'date_from' | 'date_to'>) =>
    authorized<{ data: OutletRow[] }>(
      `/reports/outlets${query({ date_from: params.date_from, date_to: params.date_to })}`,
    ).then(unwrap<OutletRow[]>),
}

export const securityApi = {
  overview: () =>
    authorized<{ data: SecurityOverview }>('/security/overview').then(unwrap<SecurityOverview>),
  revokeSession: (id: number) =>
    authorized<{ message: string }>(`/security/sessions/${id}`, { method: 'DELETE' }),
  revokeOthers: () =>
    authorized<{ message: string; deleted: number }>('/security/sessions/revoke', {
      method: 'POST',
      body: JSON.stringify({ scope: 'others' }),
    }),
  revokeAll: () =>
    authorized<{ message: string; deleted: number }>('/security/sessions/revoke', {
      method: 'POST',
      body: JSON.stringify({ scope: 'all' }),
    }),
}

export const monitoringApi = {
  events: (params: MonitorEventParams) =>
    authorized<{ data: MonitorEvent[]; meta: PageMeta }>(
      `/monitoring/events${query({
        level: params.level,
        source: params.source,
        date_from: params.date_from,
        date_to: params.date_to,
        q: params.q,
        page: params.page,
      })}`,
    ),
  stats: () =>
    authorized<{ data: MonitorStats }>('/monitoring/stats').then(unwrap<MonitorStats>),
  /** Hapus event lebih lama dari 30 hari. */
  purge: () => authorized<{ deleted?: number }>('/monitoring/events', { method: 'DELETE' }),
}
