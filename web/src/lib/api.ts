import { clearSession, getActiveSurface, getSession } from './tokenStore'
import type { AuthSession, User } from './types'
import type { OrderSplit, TableSession, VariantGroup } from './menu'

const BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TIMEOUT_MS = 5000

export class ApiError extends Error {
  status: number
  /** Error validasi per-field dari server (422). */
  errors?: Record<string, string[]>

  constructor(message: string, status: number, errors?: Record<string, string[]>) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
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
      throw new ApiError(message, response.status, data?.errors)
    }
    return data as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError('Server tidak terjangkau.', 0)
  } finally {
    clearTimeout(timer)
  }
}

async function authorized<T>(path: string, init: RequestInit = {}): Promise<T> {
  const session = await getSession()

  if (!session) {
    redirectToLogin()
    throw new ApiError('Sesi berakhir. Silakan masuk lagi.', 401)
  }

  try {
    return await request<T>(path, init, session.token)
  } catch (error) {
    // Token kedaluwarsa / dicabut: langsung keluar, jangan biarkan user menatap "Unauthenticated".
    if (error instanceof ApiError && error.status === 401) {
      await clearSession(getActiveSurface())
      redirectToLogin()
    }

    throw error
  }
}

function redirectToLogin() {
  if (typeof window === 'undefined') return
  const surface = getActiveSurface()
  const target = surface === 'pos' ? '/pos/open' : surface === 'waiter' ? '/waiter/open' : surface === 'kds' ? '/kds/open' : '/login'
  if (window.location.pathname.startsWith(target)) return
  window.location.assign(target)
}

const json = (body: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body),
})

const patch = (body: unknown): RequestInit => ({
  method: 'PATCH',
  body: JSON.stringify(body),
})

export interface SplitPayload {
  type: 'item' | 'seat' | 'custom'
  items?: { item_id: number; qty: number; label?: string }[]
  seats?: { seat_no: number; label: string }[]
  custom?: { label: string; amount: number }[]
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

  categories: {
    list: () => authorized<{ data: unknown[] }>('/menu/categories'),
    create: (body: unknown) => authorized('/menu/categories', json(body)),
    update: (id: number, body: unknown) => authorized(`/menu/categories/${id}`, patch(body)),
    remove: (id: number) => authorized<void>(`/menu/categories/${id}`, { method: 'DELETE' }),
  },

  menuItems: {
    list: (params?: {
      categoryId?: number
      q?: string
      page?: number
      perPage?: number
      sort?: string
      direction?: 'asc' | 'desc'
      available?: boolean
      branchId?: number
      promo?: 'yes' | 'no'
      bestseller?: boolean
      priceMin?: number
      priceMax?: number
    }) => {
      const search = new URLSearchParams()
      if (params?.categoryId) search.set('category_id', String(params.categoryId))
      if (params?.q) search.set('q', params.q)
      if (params?.page) search.set('page', String(params.page))
      if (params?.perPage) search.set('per_page', String(params.perPage))
      if (params?.sort) search.set('sort', params.sort)
      if (params?.direction) search.set('direction', params.direction)
      if (params?.available !== undefined) search.set('available', params.available ? '1' : '0')
      if (params?.branchId) search.set('branch_id', String(params.branchId))
      if (params?.promo) search.set('promo', params.promo)
      if (params?.bestseller !== undefined) search.set('bestseller', params.bestseller ? '1' : '0')
      if (params?.priceMin) search.set('price_min', String(params.priceMin))
      if (params?.priceMax) search.set('price_max', String(params.priceMax))
      const suffix = search.toString() ? `?${search.toString()}` : ''
      return authorized<{ data: unknown[]; meta: unknown }>(`/menu/items${suffix}`)
    },
    get: (id: number) => authorized<{ data: unknown }>(`/menu/items/${id}`),
    create: (body: unknown) => authorized('/menu/items', json(body)),
    update: (id: number, body: unknown) => authorized(`/menu/items/${id}`, patch(body)),
    setAvailability: (id: number, isAvailable: boolean) =>
      authorized(`/menu/items/${id}/availability`, patch({ is_available: isAvailable })),
    remove: (id: number) => authorized<void>(`/menu/items/${id}`, { method: 'DELETE' }),
  },

  menuImages: {
    upload: (itemId: number, files: File[]) => {
      const body = new FormData()
      files.forEach((file) => body.append('images[]', file))
      return authorized(`/menu/items/${itemId}/images`, { method: 'POST', body })
    },
    remove: (imageId: number) =>
      authorized(`/menu/images/${imageId}`, { method: 'DELETE' }),
    setPrimary: (imageId: number) =>
      authorized(`/menu/images/${imageId}/primary`, { method: 'PATCH' }),
  },

  branches: {
    list: () => authorized<{ data: unknown[] }>('/branches'),
    create: (body: unknown) => authorized('/branches', json(body)),
    update: (id: number, body: unknown) => authorized(`/branches/${id}`, patch(body)),
    tables: (id: number) => authorized<{ data: unknown[] }>(`/branches/${id}/tables`),
  },

  pos: {
    catalog: (branchId: number) =>
      authorized<{ data: unknown[] }>(`/pos/catalog?branch_id=${branchId}`),
    currentShift: () => authorized<{ data: unknown }>('/shifts/current'),
    openShift: (branchId: number, openingFloat: number) =>
      authorized('/shifts', json({ branch_id: branchId, opening_float: openingFloat })),
    closeShift: (
      shiftId: number,
      payload: {
        counted_cash: number
        deposit_amount?: number
        left_cash?: number
        handover_to?: number | null
        notes?: string
      },
    ) => authorized(`/shifts/${shiftId}/close`, json(payload)),
    cashMovement: (shiftId: number, type: 'in' | 'out', amount: number, reason: string) =>
      authorized(`/shifts/${shiftId}/cash-movements`, json({ type, amount, reason })),
    orders: (params: {
      page?: number
      perPage?: number
      q?: string
      status?: string
      method?: string
      type?: string
      branchId?: number
      shiftId?: number
      mine?: boolean
      channel?: string
      dateFrom?: string
      sort?: string
      direction?: 'asc' | 'desc'
    }) => {
      const search = new URLSearchParams()
      if (params.page) search.set('page', String(params.page))
      if (params.perPage) search.set('per_page', String(params.perPage))
      if (params.q) search.set('q', params.q)
      if (params.status) search.set('status', params.status)
      if (params.method) search.set('method', params.method)
      if (params.type) search.set('type', params.type)
      if (params.branchId) search.set('branch_id', String(params.branchId))
      if (params.shiftId) search.set('shift_id', String(params.shiftId))
      if (params.mine) search.set('mine', '1')
      if (params.channel) search.set('channel', params.channel)
      if (params.dateFrom) search.set('date_from', params.dateFrom)
      if (params.sort) search.set('sort', params.sort)
      if (params.direction) search.set('direction', params.direction)
      return authorized<{ data: unknown[]; meta: unknown }>(`/orders?${search.toString()}`)
    },
    order: (id: number) => authorized<{ data: unknown }>(`/orders/${id}`),
    checkVoucher: (code: string, subtotal: number) =>
      authorized<{ data: { code: string; label: string; discount: number } }>(
        '/vouchers/check',
        json({ code, subtotal }),
      ),
    createOrder: (body: unknown) => authorized('/orders', json(body)),
    payOrder: (orderId: number, body: unknown) =>
      authorized(`/orders/${orderId}/payments`, json(body)),
    splitOrder: (orderId: number, body: SplitPayload) =>
      authorized(`/orders/${orderId}/split`, json(body)),
    splits: (orderId: number) =>
      authorized<{ data: OrderSplit[] }>(`/orders/${orderId}/splits`),
    mergeOrders: (orderId: number, orderIds: number[]) =>
      authorized(`/orders/${orderId}/merge`, json({ order_ids: orderIds })),
    createTableSession: (body: { branch_id: number; table_id: number; pax: number }) =>
      authorized<{ data: TableSession }>('/table-sessions', json(body)),
    closeTableSession: (id: number) =>
      authorized(`/table-sessions/${id}/close`, json({})),
    menuItem: (id: number) =>
      authorized<{ data: { variant_groups?: VariantGroup[] } }>(`/menu/items/${id}`),
    voidOrder: (orderId: number, reason: string, approvalPin: string) =>
      authorized(`/orders/${orderId}/void`, json({ reason, approval_pin: approvalPin })),
  },

  kitchen: {
    queue: (branchId?: number) =>
      authorized<{ data: unknown[]; meta: unknown }>(
        `/kitchen/queue${branchId ? `?branch_id=${branchId}` : ''}`,
      ),
    advance: (itemId: number, status: 'queued' | 'cooking' | 'ready' | 'served') =>
      authorized(`/kitchen/items/${itemId}`, patch({ status })),
    endSession: () => authorized('/pos/kds/session/end', json({})),
  },

  service: {
    ready: (branchId?: number) =>
      authorized<{ data: unknown[]; meta: unknown }>(
        `/service/ready${branchId ? `?branch_id=${branchId}` : ''}`,
      ),
    served: (itemId: number) =>
      authorized(`/service/items/${itemId}/served`, patch({})),
    history: (date?: string) =>
      authorized<{ data: unknown[]; meta: unknown }>(
        `/service/history${date ? `?date=${date}` : ''}`,
      ),
  },

  floorPlan: {
    list: (branchId?: number) =>
      authorized<{ data: unknown[]; meta: unknown }>(
        `/floor-plan${branchId ? `?branch_id=${branchId}` : ''}`,
      ),
    occupy: (tableId: number, pax: number) =>
      authorized(`/floor-plan/tables/${tableId}/occupy`, json({ pax })),
    release: (tableId: number) =>
      authorized(`/floor-plan/tables/${tableId}/release`, json({})),
    clean: (tableId: number) =>
      authorized(`/floor-plan/tables/${tableId}/clean`, json({})),
    update: (tableId: number, body: unknown) =>
      authorized(`/floor-plan/tables/${tableId}`, patch(body)),
  },

  devices: {
    list: () => authorized<{ data: unknown[] }>('/pos-devices'),
    create: (body: unknown) => authorized('/pos-devices', json(body)),
    update: (id: number, body: unknown) => authorized(`/pos-devices/${id}`, patch(body)),
    regenerate: (id: number) =>
      authorized(`/pos-devices/${id}/regenerate`, { method: 'POST', body: '{}' }),
    revoke: (id: number) =>
      authorized(`/pos-devices/${id}/revoke`, { method: 'POST', body: '{}' }),
    remove: (id: number) => authorized<void>(`/pos-devices/${id}`, { method: 'DELETE' }),
  },

  userBranches: {
    get: (userId: number) =>
      authorized<{ data: { user_id: number; branches: unknown[] } }>(`/users/${userId}/branches`),
    update: (userId: number, body: unknown) =>
      authorized<{ data: unknown }>(`/users/${userId}/branches`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
  },

  users: {
    list: () => authorized<{ data: unknown[] }>('/users'),
    create: (body: unknown) => authorized('/users', json(body)),
    update: (id: number, body: unknown) => authorized(`/users/${id}`, patch(body)),
  },
}
