import { clearSession, getSession } from './tokenStore'
import type { ApiBranch } from './menu'

// Klien API modul operasional (pengaturan, cabang, pengguna). Mandiri supaya
// tidak menyentuh api.ts dan bisa berjalan paralel.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export class OpsError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'OpsError'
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
      throw new OpsError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof OpsError) throw error
    throw new OpsError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new OpsError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof OpsError && error.status === 401) {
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

const put = (body: unknown): RequestInit => ({
  method: 'PUT',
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

export type SettingValueType = 'number' | 'boolean' | 'json' | 'string'

export interface SettingRow {
  key: string
  label: string
  group: string
  value: string
  valueType: SettingValueType
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const humanize = (key: string) =>
  key
    .replace(/[._]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (char) => char.toUpperCase())

function flattenSettings(input: unknown, prefix = ''): SettingRow[] {
  if (!isPlainObject(input)) return []

  const rows: SettingRow[] = []

  for (const [key, value] of Object.entries(input)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    const group = fullKey.includes('.') ? fullKey.split('.')[0] : 'umum'

    if (isPlainObject(value)) {
      rows.push(...flattenSettings(value, fullKey))
      continue
    }

    let valueType: SettingValueType = 'string'
    let text = ''

    if (Array.isArray(value) || (typeof value === 'object' && value !== null)) {
      valueType = 'json'
      text = JSON.stringify(value)
    } else if (typeof value === 'boolean') {
      valueType = 'boolean'
      text = value ? 'true' : 'false'
    } else if (typeof value === 'number') {
      valueType = 'number'
      text = String(value)
    } else if (value === null || value === undefined) {
      text = ''
    } else {
      text = String(value)
    }

    rows.push({ key: fullKey, label: humanize(key), group, value: text, valueType })
  }

  return rows
}

/** Ubah teks form kembali ke tipe asli supaya backend menyimpan angka/boolean benar. */
export function castSetting(row: SettingRow, text: string): unknown {
  if (row.valueType === 'number') {
    const parsed = Number(text)
    return Number.isFinite(parsed) ? parsed : text
  }
  if (row.valueType === 'boolean') return text === 'true' || text === '1'
  if (row.valueType === 'json') {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return text
}

export interface OpsUserRow {
  id: number
  name: string
  email?: string
}

export const opsApi = {
  branches: () => authorized<{ data: ApiBranch[] }>('/branches'),

  users: () => authorized<{ data: OpsUserRow[] }>('/users'),

  settings: {
    get: async (branchId?: number) => {
      const response = await authorized<unknown>(`/settings${query({ branch_id: branchId })}`)
      const payload =
        isPlainObject(response) && 'data' in response ? (response as { data: unknown }).data : response
      return flattenSettings(payload)
    },
    update: async (values: Record<string, unknown>, branchId?: number) =>
      authorized<unknown>(`/settings${query({ branch_id: branchId })}`, put(values)),
  },
}

export { json }
