// Halaman diagnostik sinkronisasi: status koneksi, antrean outbox, dan aksi manual.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { SyncBadge } from '../../components/SyncBadge'
import { Toast } from '../../components/Toast'
import { useConnectionStatus } from '../../hooks/useConnectionStatus'
import { api } from '../../lib/api'
import { listOutbox } from '../../lib/offline/db'
import { clearFailed, flushOutbox, pendingCount } from '../../lib/offline/outbox'
import type { OutboxEntry } from '../../lib/offline/outbox'

const TYPE_LABEL: Record<OutboxEntry['type'], string> = {
  order: 'Order',
  payment: 'Pembayaran',
}

const formatTime = (iso: string) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString('id-ID')
}

// Pengirim default: order tanpa id server, pembayaran butuh order_id hasil sync order.
async function sendEntry(entry: OutboxEntry): Promise<void> {
  if (entry.type === 'order') {
    await api.pos.createOrder({ ...(entry.payload as Record<string, unknown>), client_uuid: entry.client_uuid })
    return
  }

  const payload = entry.payload as { order_id?: number } & Record<string, unknown>
  if (typeof payload.order_id !== 'number') {
    throw new Error('Pembayaran menunggu order_id dari server.')
  }
  await api.pos.payOrder(payload.order_id, { ...payload, client_uuid: entry.client_uuid })
}

export function SyncPage() {
  const { online, pending, refresh } = useConnectionStatus()
  const [entries, setEntries] = useState<OutboxEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await listOutbox()
      setEntries(rows)
      await pendingCount().then(refresh)
    } catch {
      setToast('Gagal membaca antrean lokal.')
    } finally {
      setLoading(false)
    }
  }, [refresh])

  useEffect(() => {
    void load()
  }, [load])

  const syncNow = async () => {
    setSyncing(true)
    try {
      const result = await flushOutbox(sendEntry)
      setToast(
        result.failed > 0
          ? `${result.sent} terkirim, ${result.failed} masih tertahan.`
          : `${result.sent} entri tersinkron.`,
      )
      await load()
    } finally {
      setSyncing(false)
    }
  }

  const removeFailed = async () => {
    const removed = await clearFailed()
    setToast(removed > 0 ? `${removed} entri gagal dihapus.` : 'Tidak ada entri gagal.')
    await load()
  }

  const columns = useMemo<ColumnDef<OutboxEntry, unknown>[]>(
    () => [
      {
        id: 'created_at',
        header: 'Waktu',
        cell: ({ row }) => formatTime(row.original.created_at),
      },
      {
        id: 'type',
        header: 'Tipe',
        cell: ({ row }) => TYPE_LABEL[row.original.type],
      },
      {
        id: 'client_uuid',
        header: 'Client UUID',
        cell: ({ row }) => (
          <code style={{ fontSize: 11.5 }}>{row.original.client_uuid.slice(0, 8)}…</code>
        ),
      },
      {
        id: 'attempts',
        header: 'Percobaan',
        cell: ({ row }) => row.original.attempts,
      },
      {
        id: 'last_error',
        header: 'Error terakhir',
        cell: ({ row }) => row.original.last_error ?? <span style={{ color: 'var(--muted)' }}>—</span>,
      },
    ],
    [],
  )

  const failedCount = entries.filter((entry) => entry.attempts > 0).length

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sinkronisasi</h1>
          <p>Pantau antrean tulis offline dan status koneksi perangkat ini.</p>
        </div>
        <SyncBadge online={online} pending={pending} syncing={syncing} onTrigger={syncNow} />
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-head">
          <h2>Ringkasan</h2>
          <span className="hint">{failedCount} entri gagal</span>
        </div>
        <div className="card-body" style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <span className={`pill ${online ? 'ok' : 'warn'}`}>{online ? 'Online' : 'Offline'}</span>
          <span className="pill neutral">{pending} antrean</span>
          <div style={{ flex: 1 }} />
          <button
            type="button"
            className="btn-ghost"
            onClick={syncNow}
            disabled={!online || syncing}
            aria-label="Coba sinkronkan antrean sekarang"
          >
            {syncing ? 'Menyinkron…' : 'Coba sinkron sekarang'}
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={removeFailed}
            disabled={failedCount === 0}
            aria-label="Hapus semua antrean yang gagal"
          >
            Hapus antrean gagal
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Entri outbox</h2>
          <span className="hint">Dikirim berurutan, idempoten via client_uuid</span>
        </div>
        <DataTable
          rowNumber
          columns={columns}
          data={entries}
          loading={loading}
          emptyText="Antrean kosong — semua transaksi sudah tersinkron."
        />
      </div>

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
