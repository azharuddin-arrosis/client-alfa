import { useEffect, useState } from 'react'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { api, ApiError } from '../lib/api'
import { rupiah } from '../lib/format'
import type { AdminOrder } from '../lib/menu'

interface Props {
  branchId: number
  tableCode: string
  currentOrderId: number
  onClose: () => void
  onMerged: () => void
}

const unavailable = (cause: unknown) =>
  cause instanceof ApiError && (cause.status === 404 || cause.status === 405)

export function MergeBillModal({ branchId, tableCode, currentOrderId, onClose, onMerged }: Props) {
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true

    const load = async () => {
      try {
        const response = await api.pos.orders({ status: 'open', branchId, perPage: 50 })
        if (!alive) return
        const rows = (response.data as AdminOrder[]).filter(
          (order) => order.id !== currentOrderId && (!tableCode || order.table === tableCode),
        )
        setOrders(rows)
      } catch (cause) {
        if (!alive) return
        setError(
          unavailable(cause) ? 'Fitur belum tersedia di server.' : 'Gagal memuat bill terbuka.',
        )
      } finally {
        if (alive) setLoading(false)
      }
    }

    void load()
    return () => {
      alive = false
    }
  }, [branchId, currentOrderId, tableCode])

  const toggle = (id: number) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    )

  const merge = async () => {
    if (selected.length === 0) return
    setBusy(true)
    setError(null)
    try {
      await api.pos.mergeOrders(currentOrderId, selected)
      onMerged()
      onClose()
    } catch (cause) {
      setError(
        unavailable(cause) ? 'Fitur belum tersedia di server.' : 'Gagal menggabungkan bill.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Gabung bill"
      subtitle={tableCode ? `Order terbuka di meja ${tableCode}` : 'Order terbuka di cabang ini'}
      onClose={onClose}
      size="lg"
    >
      {loading && <p className="split-hint">Memuat bill terbuka…</p>}
      {error && <p className="form-error">{error}</p>}
      {!loading && orders.length === 0 && !error && (
        <p className="split-hint">Tidak ada bill lain yang terbuka di meja ini.</p>
      )}

      <div className="split-pane">
        {orders.map((order) => (
          <label className="split-row" key={order.id}>
            <span className="split-row-main">
              <strong>{order.code}</strong>
              <small>
                {order.items.length} item · {rupiah(order.grand_total)}
              </small>
            </span>
            <input
              type="checkbox"
              className="split-check"
              checked={selected.includes(order.id)}
              onChange={() => toggle(order.id)}
            />
          </label>
        ))}
      </div>

      <div className="split-foot">
        <span className="split-hint">{selected.length} bill dipilih</span>
        <div className="split-foot-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn-pay"
            disabled={selected.length === 0 || busy}
            onClick={() => void merge()}
          >
            {busy ? (
              'Menggabung…'
            ) : (
              <>
                <Icon name="sync" size={16} /> Gabung {selected.length || ''}
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  )
}
