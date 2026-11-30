import { useEffect, useState } from 'react'
import { flushOutbox } from '../lib/offline/outbox'
import { sendOutboxEntry } from '../lib/offline/sender'
import { useConnectionStatus } from '../hooks/useConnectionStatus'

/**
 * Banner status koneksi global di area admin.
 * Saat koneksi kembali, antrean outbox POS dikirim otomatis sekali.
 */
export function OfflineBanner() {
  const { online, pending, refresh } = useConnectionStatus()
  const [syncing, setSyncing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!online || pending === 0) return

    let alive = true
    setSyncing(true)
    flushOutbox(sendOutboxEntry)
      .then((result) => {
        if (!alive) return
        if (result.sent > 0) {
          setMessage(`${result.sent} transaksi offline terkirim.`)
          refresh()
        }
      })
      .finally(() => {
        if (alive) setSyncing(false)
      })

    return () => {
      alive = false
    }
  }, [online, pending, refresh])

  if (online && pending === 0 && !message) return null

  return (
    <div className={`offline-banner ${online ? 'is-online' : 'is-offline'}`} role="status">
      <strong>{online ? 'Sinkronisasi' : 'Mode offline'}</strong>
      <span>
        {!online && 'Koneksi terputus. Transaksi POS disimpan di perangkat dan dikirim otomatis saat online.'}
        {online && pending > 0 && (syncing ? `Mengirim ${pending} transaksi tertunda…` : `${pending} transaksi menunggu dikirim.`)}
        {online && pending === 0 && message}
      </span>
      <button
        type="button"
        onClick={() => {
          setMessage(null)
          refresh()
        }}
        aria-label="Tutup pemberitahuan"
      >
        ✕
      </button>
    </div>
  )
}
