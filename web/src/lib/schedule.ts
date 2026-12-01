import { clearSession, getSession } from './tokenStore'

const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class ScheduleError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ScheduleError'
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
      throw new ScheduleError(
        data && typeof data.message === 'string' ? data.message : 'Permintaan gagal diproses.',
        response.status,
      )
    }
    return data as T
  } catch (error) {
    if (error instanceof ScheduleError) throw error
    throw new ScheduleError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession('admin')
  if (!session) throw new ScheduleError('Sesi berakhir. Silakan masuk lagi.', 401)
  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof ScheduleError && error.status === 401) await clearSession('admin')
    throw error
  }
}

const query = (params: Record<string, string | number | undefined | null>): string => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const suffix = search.toString()
  return suffix ? `?${suffix}` : ''
}

export interface WorkShift {
  id: number
  name: string
  start_time: string
  end_time: string
  crosses_midnight: boolean
}

export interface ScheduleEmployee {
  id: number
  name: string
  employee_code: string | null
  roles: string[]
}

export interface ScheduleRow {
  id: number
  user_id: number
  date: string
  status: 'scheduled' | 'off' | 'leave'
  note: string | null
  work_shift: { id: number; name: string; start_time: string; end_time: string } | null
}

export interface ScheduleBoard {
  branch_id: number
  date_from: string
  date_to: string
  employees: ScheduleEmployee[]
  schedules: ScheduleRow[]
}

export interface OnDutyRow {
  user_id: number
  name: string
  employee_code: string | null
  shift: string
  start_time: string
  end_time: string
}

export interface OffDutyRow {
  user_id: number
  name: string
  employee_code: string | null
  reason: string
}

export interface DutyNow {
  branch_id: number
  at: string
  on_duty: OnDutyRow[]
  off_duty: OffDutyRow[]
}

export interface ScheduleReportRow {
  date: string
  user_id: number
  name: string
  employee_code: string | null
  shift: string | null
  actual_status: string | null
  opened_at: string | null
  difference: number
}

export const scheduleApi = {
  shifts: (branchId?: number) =>
    authorized<{ data: WorkShift[] }>(`/work-shifts${query({ branch_id: branchId })}`).then(
      (response) => response.data,
    ),

  board: (params: { branchId?: number; dateFrom?: string; dateTo?: string }) =>
    authorized<{ data: ScheduleBoard }>(
      `/shift-schedules${query({
        branch_id: params.branchId,
        date_from: params.dateFrom,
        date_to: params.dateTo,
      })}`,
    ).then((response) => response.data),

  save: (body: {
    user_id: number
    date: string
    status: 'scheduled' | 'off' | 'leave'
    work_shift_id?: number | null
    note?: string | null
  }) => authorized<{ data: { id: number } }>('/shift-schedules', {
    method: 'POST',
    body: JSON.stringify(body),
  }),

  remove: (id: number) => authorized<void>(`/shift-schedules/${id}`, { method: 'DELETE' }),

  now: (branchId?: number) =>
    authorized<{ data: DutyNow }>(`/shift-schedules/now${query({ branch_id: branchId })}`).then(
      (response) => response.data,
    ),

  report: (params: { branchId?: number; dateFrom: string; dateTo: string }) =>
    authorized<{ data: ScheduleReportRow[] }>(
      `/shift-schedules/report${query({
        branch_id: params.branchId,
        date_from: params.dateFrom,
        date_to: params.dateTo,
      })}`,
    ).then((response) => response.data),
}
