import type { AuthSession } from './types'

// Token sengaja disimpan di IndexedDB, bukan localStorage (batasan keamanan proyek).
const DB_NAME = 'resto-app'
const STORE = 'session'
const KEY = 'auth'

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

export async function getSession(): Promise<AuthSession | null> {
  try {
    const value = await withStore<AuthSession | undefined>('readonly', (store) => store.get(KEY))
    return value ?? null
  } catch {
    return null
  }
}

export async function saveSession(session: AuthSession): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.put(session, KEY))
  } catch {
    // Penyimpanan lokal tidak tersedia: sesi tetap hidup di memori sampai reload.
  }
}

export async function clearSession(): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.delete(KEY))
  } catch {
    // abaikan
  }
}
