const DB_NAME = 'resto-app'
const STORE = 'session'
const KEY = 'pos-device'

const API = import.meta.env.VITE_API_BASE ?? '/api'

export interface PosDeviceInfo {
  token: string
  name: string
  mode?: string
  branch_id: number
  branch: string | null
  branch_code: string | null
}

export interface ShiftUser {
  id: number
  name: string
  employee_code: string | null
  roles: string[]
}

export class PosApiError extends Error {
  status: number
  payload: unknown

  constructor(message: string, status: number, payload?: unknown) {
    super(message)
    this.name = 'PosApiError'
    this.status = status
    this.payload = payload
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => resolve(request.result as T)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export async function getDevice(): Promise<PosDeviceInfo | null> {
  try {
    return (await withStore<PosDeviceInfo | undefined>('readonly', (store) => store.get(KEY))) ?? null
  } catch {
    return null
  }
}

export async function saveDevice(device: PosDeviceInfo): Promise<void> {
  await withStore('readwrite', (store) => store.put(device, KEY))
}

export async function clearDevice(): Promise<void> {
  await withStore('readwrite', (store) => store.delete(KEY))
}

export async function deviceRequest<T>(path: string, token: string, body?: unknown): Promise<T> {
  const response = await fetch(API + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Accept: 'application/json',
      'X-Pos-Device': token,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      (data && typeof data.message === 'string' && data.message) ||
      'Permintaan gagal diproses.'
    throw new PosApiError(message, response.status, data)
  }

  return data as T
}

export async function activateDevice(code: string, name?: string): Promise<PosDeviceInfo> {
  const response = await fetch(`${API}/pos/devices/activate`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, name }),
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    throw new PosApiError(
      (data && typeof data.message === 'string' && data.message) || 'Kode aktivasi tidak valid.',
      response.status,
    )
  }

  const payload = data.data as {
    token: string
    device: {
      name: string
      mode?: string
      branch_id: number
      branch: string | null
      branch_code: string | null
    }
  }

  const device: PosDeviceInfo = {
    token: payload.token,
    name: payload.device.name,
    mode: payload.device.mode,
    branch_id: payload.device.branch_id,
    branch: payload.device.branch,
    branch_code: payload.device.branch_code,
  }

  await saveDevice(device)

  return device
}

export function shiftUsers(token: string) {
  return deviceRequest<{ data: ShiftUser[]; meta: Record<string, unknown> }>(
    '/pos/shift-users',
    token,
  )
}

export interface OpenShiftResponse {
  token: string
  user: {
    id: number
    name: string
    employee_code: string | null
    branch_id: number
    branch: string | null
    roles: string[]
    permissions: string[]
  }
  data: Record<string, unknown>
}

export function openShiftByPin(
  token: string,
  payload: { employee_code: string; pin: string; opening_float: number },
) {
  return deviceRequest<OpenShiftResponse>('/pos/shifts/open', token, payload)
}

export function handoverShift(
  token: string,
  shiftId: number,
  payload: { counted_cash: number; employee_code: string; pin: string; opening_float: number },
) {
  return deviceRequest<OpenShiftResponse>(`/pos/shifts/${shiftId}/handover`, token, payload)
}
