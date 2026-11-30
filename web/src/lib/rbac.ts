import { clearSession, getSession } from './tokenStore'

// Klien API modul RBAC admin. Mandiri (tidak menyentuh api.ts) supaya modul ini
// bisa berjalan paralel tanpa konflik file.
const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 8000

export { getSession }

export class RbacError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'RbacError'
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
      throw new RbacError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof RbacError) throw error
    throw new RbacError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

export async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new RbacError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    if (error instanceof RbacError && error.status === 401) {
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

const send = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
})

export interface RbacRole {
  id: number
  name: string
  is_default: boolean
  users_count: number
  permissions: string[]
}

export interface RbacPermissionGroup {
  key: string
  label: string
  permissions: string[]
}

export interface RbacMatrix {
  permissions: RbacPermissionGroup[]
  roles: RbacRole[]
}

export interface RbacUser {
  id: number
  name: string
  email: string
  branch_id: number | null
  branch: { id: number; name: string; code?: string } | null
  is_active: boolean
  roles: string[]
}

export interface RbacUserDetail {
  user: RbacUser
  roles: string[]
  direct_permissions: string[]
  permissions: string[]
}

export const rbac = {
  roles: () => authorized<{ data: RbacRole[] }>('/rbac/roles'),
  permissions: () => authorized<{ data: RbacPermissionGroup[] }>('/rbac/permissions'),
  matrix: () => authorized<{ data: RbacMatrix }>('/rbac/matrix'),
  createRole: (body: { name: string; permissions: string[] }) =>
    authorized<{ data: RbacRole }>('/rbac/roles', json(body)),
  updateRole: (id: number, permissions: string[]) =>
    authorized<{ data: RbacRole }>(`/rbac/roles/${id}`, send('PATCH', { permissions })),
  deleteRole: (id: number) =>
    authorized<{ data: { deleted: boolean } }>(`/rbac/roles/${id}`, { method: 'DELETE' }),
  users: () => authorized<{ data: RbacUser[] }>('/users'),
  user: (id: number) => authorized<{ data: RbacUserDetail }>(`/rbac/users/${id}`),
  updateUserRoles: (id: number, roles: string[]) =>
    authorized<{ data: { user_id: number; roles: string[] } }>(
      `/rbac/users/${id}/roles`,
      send('PUT', { roles }),
    ),
}
