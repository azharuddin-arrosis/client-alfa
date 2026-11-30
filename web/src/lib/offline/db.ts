// Wrapper IndexedDB native (tanpa dependency) untuk kebutuhan offline-first.
// Menyimpan antrean tulis (outbox) dan cache data master (catalog).
import type { OutboxEntry } from './outbox'

const DB_NAME = 'resto-offline'
const DB_VERSION = 1

const STORE_OUTBOX = 'outbox'
const STORE_CATALOG = 'catalog'

let connection: IDBDatabase | null = null

/** Buka (sekali) koneksi database offline dan buat object store bila belum ada. */
export function openOfflineDb(): Promise<IDBDatabase> {
  if (connection) return Promise.resolve(connection)

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: 'client_uuid' })
      }
      if (!db.objectStoreNames.contains(STORE_CATALOG)) {
        db.createObjectStore(STORE_CATALOG, { keyPath: 'key' })
      }
      if (!db.objectStoreNames.contains('queues')) {
        db.createObjectStore('queues', { keyPath: 'key' })
      }
    }

    request.onsuccess = () => {
      connection = request.result
      // Koneksi bisa ditutup browser saat versi naik: lupakan cache agar dibuka ulang.
      connection.onclose = () => {
        connection = null
      }
      resolve(connection)
    }
    request.onerror = () => reject(request.error)
  })
}

/** Jalankan satu transaksi pada satu object store. */
async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const db = await openOfflineDb()
  return new Promise<T>((resolve, reject) => {
    const request = run(db.transaction(storeName, mode).objectStore(storeName))
    request.onsuccess = () => resolve(request.result as T)
    request.onerror = () => reject(request.error)
  })
}

export function putOutbox(entry: OutboxEntry): Promise<void> {
  return withStore<void>(STORE_OUTBOX, 'readwrite', (store) => store.put(entry))
}

export async function listOutbox(): Promise<OutboxEntry[]> {
  const rows = await withStore<OutboxEntry[]>(STORE_OUTBOX, 'readonly', (store) => store.getAll())
  // Urutkan berdasarkan waktu dibuat agar order selalu terkirim sebelum pembayarannya.
  return rows.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export function deleteOutbox(id: string): Promise<void> {
  return withStore<void>(STORE_OUTBOX, 'readwrite', (store) => store.delete(id))
}

export async function countOutbox(): Promise<number> {
  return withStore<number>(STORE_OUTBOX, 'readonly', (store) => store.count())
}

/** Simpan potongan data master (menu/harga/promo) ke cache lokal. */
export function putCache(key: string, value: unknown): Promise<void> {
  return withStore<void>(STORE_CATALOG, 'readwrite', (store) => store.put({ key, value }))
}

export async function getCache<T = unknown>(key: string): Promise<T | null> {
  const row = await withStore<{ key: string; value: T } | undefined>(
    STORE_CATALOG,
    'readonly',
    (store) => store.get(key),
  )
  return row ? row.value : null
}
