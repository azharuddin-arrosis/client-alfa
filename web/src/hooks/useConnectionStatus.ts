// Hook status koneksi + jumlah antrean outbox (poll ringan 5 detik).
import { useCallback, useEffect, useState } from 'react'
import { pendingCount } from '../lib/offline/outbox'

export interface ConnectionStatus {
  online: boolean
  pending: number
  refresh: () => void
}

const POLL_MS = 5_000

export function useConnectionStatus(): ConnectionStatus {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )
  const [pending, setPending] = useState(0)

  const refresh = useCallback(() => {
    void pendingCount()
      .then(setPending)
      .catch(() => {
        // Abaikan: IndexedDB mungkin belum siap / diblokir.
      })
  }, [])

  useEffect(() => {
    const handleOnline = () => setOnline(true)
    const handleOffline = () => setOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    refresh()

    const timer = setInterval(refresh, POLL_MS)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      clearInterval(timer)
    }
  }, [refresh])

  return { online, pending, refresh }
}
