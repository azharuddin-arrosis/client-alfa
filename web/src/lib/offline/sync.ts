// Sync engine: mengirim outbox saat online secara periodik dan saat event `online`.
import { flushOutbox, pendingCount } from './outbox'
import type { OutboxSender } from './outbox'

export interface SyncStatus {
  online: boolean
  pending: number
  syncing: boolean
  lastSyncedAt: string | null
}

export interface SyncEngineOptions {
  send: OutboxSender
  onStatus?: (status: SyncStatus) => void
  /** Interval percobaan sync (default 15 detik). */
  intervalMs?: number
}

export interface SyncEngine {
  start: () => void
  stop: () => void
  /** Picu sync segera (mis. tombol "Sinkronkan"). */
  trigger: () => Promise<SyncStatus>
  getStatus: () => SyncStatus
}

const DEFAULT_INTERVAL = 15_000

export function createSyncEngine({
  send,
  onStatus,
  intervalMs = DEFAULT_INTERVAL,
}: SyncEngineOptions): SyncEngine {
  let timer: ReturnType<typeof setInterval> | null = null
  let active = false
  let status: SyncStatus = {
    online: typeof navigator === 'undefined' ? true : navigator.onLine,
    pending: 0,
    syncing: false,
    lastSyncedAt: null,
  }

  const publish = (patch: Partial<SyncStatus>) => {
    status = { ...status, ...patch }
    onStatus?.(status)
  }

  const refreshPending = async () => {
    try {
      publish({ pending: await pendingCount() })
    } catch {
      // IndexedDB tidak tersedia: biarkan angka terakhir.
    }
  }

  const trigger = async (): Promise<SyncStatus> => {
    if (status.syncing) return status
    const online = typeof navigator === 'undefined' ? true : navigator.onLine

    if (!online) {
      publish({ online: false })
      await refreshPending()
      return status
    }

    publish({ syncing: true, online: true })
    try {
      await flushOutbox(send)
      publish({ lastSyncedAt: new Date().toISOString() })
    } finally {
      publish({ syncing: false })
      await refreshPending()
    }
    return status
  }

  const handleOnline = () => {
    publish({ online: true })
    void trigger()
  }

  const handleOffline = () => {
    publish({ online: false })
  }

  const start = () => {
    if (active) return
    active = true
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    timer = setInterval(() => {
      void trigger()
    }, intervalMs)
    void refreshPending()
    void trigger()
  }

  const stop = () => {
    if (!active) return
    active = false
    window.removeEventListener('online', handleOnline)
    window.removeEventListener('offline', handleOffline)
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  return { start, stop, trigger, getStatus: () => status }
}
