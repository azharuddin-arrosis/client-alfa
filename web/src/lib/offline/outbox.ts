// Antrean tulis (outbox): setiap mutasi ditulis lokal dulu lalu dikirim saat online.
// Idempotensi dijaga oleh `client_uuid` yang juga dikirim ke server.
import { countOutbox, deleteOutbox, listOutbox, putOutbox } from './db'

export type OutboxType = 'order' | 'payment'

export interface OutboxEntry {
  client_uuid: string
  type: OutboxType
  payload: unknown
  created_at: string
  attempts: number
  last_error?: string
}

export interface FlushResult {
  sent: number
  failed: number
}

/** Pengirim satu entri. Harus melempar error bila server menolak / tidak terjangkau. */
export type OutboxSender = (entry: OutboxEntry) => Promise<unknown>

/** Buat id unik global untuk idempotensi (fallback bila crypto.randomUUID tidak ada). */
function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  // Fallback sederhana untuk browser lama; tidak perlu kriptografis kuat.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** Masukkan satu mutasi ke antrean lokal. Mengembalikan entri yang tersimpan. */
export async function enqueue(type: OutboxType, payload: unknown): Promise<OutboxEntry> {
  const entry: OutboxEntry = {
    client_uuid: newUuid(),
    type,
    payload,
    created_at: new Date().toISOString(),
    attempts: 0,
  }
  await putOutbox(entry)
  return entry
}

/**
 * Kirim antrean secara berurutan.
 * - Sukses → entri dihapus.
 * - Gagal → `attempts` naik + `last_error` dicatat, lalu berhenti agar urutan tetap terjaga.
 */
export async function flushOutbox(send: OutboxSender): Promise<FlushResult> {
  const entries = await listOutbox()
  let sent = 0

  for (const entry of entries) {
    try {
      await send(entry)
      await deleteOutbox(entry.client_uuid)
      sent += 1
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Gagal mengirim antrean.'
      await putOutbox({
        ...entry,
        attempts: entry.attempts + 1,
        last_error: message,
      })
      return { sent, failed: entries.length - sent }
    }
  }

  return { sent, failed: 0 }
}

/** Jumlah antrean yang belum terkirim. */
export function pendingCount(): Promise<number> {
  return countOutbox()
}

/** Hapus entri yang pernah gagal (diagnostik/manual cleanup). */
export async function clearFailed(): Promise<number> {
  const entries = await listOutbox()
  const failed = entries.filter((entry) => entry.attempts > 0)
  await Promise.all(failed.map((entry) => deleteOutbox(entry.client_uuid)))
  return failed.length
}
