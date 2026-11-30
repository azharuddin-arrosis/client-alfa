import type { AuthSession } from './types'

// Token sengaja disimpan di IndexedDB, bukan localStorage (batasan keamanan proyek).
const DB_NAME = 'resto-app'
const STORE = 'session'

/** Satu sesi per surface: admin | pos | waiter | kds */
export type AuthSurface = 'admin' | 'pos' | 'waiter' | 'kds'

const keyFor = (surface: AuthSurface) => `session-${surface}`

/**
 * Surface aktif untuk klien API. AuthProvider men-set ini saat mount,
 * supaya api.ts membaca token POS/waiter/KDS yang benar (bukan selalu admin).
 */
let activeSurface: AuthSurface = 'admin'

export function setActiveSurface(surface: AuthSurface): void {
  activeSurface = surface
}

export function getActiveSurface(): AuthSurface {
  return activeSurface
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

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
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

export async function getSession(surface: AuthSurface = activeSurface): Promise<AuthSession | null> {
  try {
    const value = await withStore<AuthSession | undefined>('readonly', (store) =>
      store.get(keyFor(surface)),
    )

    if (value) return value

    // Kompatibilitas: sesi lama tersimpan dengan kunci 'auth' → anggap admin.
    if (surface === 'admin') {
      const legacy = await withStore<AuthSession | undefined>('readonly', (store) => store.get('auth'))
      return legacy ?? null
    }

    return null
  } catch {
    return null
  }
}

export async function saveSession(
  session: AuthSession,
  surface: AuthSurface = 'admin',
): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.put(session, keyFor(surface)))
  } catch {
    // Penyimpanan lokal tidak tersedia: sesi tetap hidup di memori sampai reload.
  }
}

export async function clearSession(surface: AuthSurface = 'admin'): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.delete(keyFor(surface)))
  } catch {
    // abaikan
  }
}

/** Hapus SEMUA sesi (admin/POS/waiter/KDS) supaya bisa login ulang dari surface mana pun. */
export async function clearAllSessions(): Promise<void> {
  await Promise.all(
    (['admin', 'pos', 'waiter', 'kds'] as AuthSurface[]).map((surface) => clearSession(surface)),
  )

  try {
    await withStore('readwrite', (store) => store.delete('auth'))
  } catch {
    // abaikan
  }
}
