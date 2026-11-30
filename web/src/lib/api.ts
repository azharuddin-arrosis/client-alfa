import type { AuthSession, User } from './types'

const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 5000

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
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
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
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
      throw new ApiError(message, response.status)
    }
    return data as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  // GET /auth/me dibungkus `data` oleh Laravel (UserResource), login tidak.
  me: (token: string) =>
    request<{ user?: User; data?: User }>('/auth/me', {}, token).then(
      (result) => (result.user ?? result.data) as User,
    ),
  logout: (token: string) => request<void>('/auth/logout', { method: 'POST' }, token),
}
