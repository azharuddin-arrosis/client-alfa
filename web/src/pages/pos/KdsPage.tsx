import { useCallback, useEffect, useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Spinner } from '../../components/LoadingOverlay'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/authContext'
import { useNavigate } from 'react-router-dom'
import { clock } from '../../lib/format'
import type { KitchenItem, KitchenOrder } from '../../lib/menu'

const REFRESH_MS = 10_000

const STATUS_LABEL: Record<string, string> = {
  queued: 'Antre',
  cooking: 'Dimasak',
  ready: 'Siap',
  served: 'Disajikan',
}

const NEXT_LABEL: Record<string, string> = {
  cooking: 'Mulai masak',
  ready: 'Tandai siap',
  served: 'Sudah disajikan',
}

const formatTimer = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

const agingTone = (seconds: number) => (seconds > 900 ? 'late' : seconds > 480 ? 'warn' : 'fresh')

export function KdsPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const branchId = user?.branch_id ?? undefined

  const [orders, setOrders] = useState<KitchenOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyItem, setBusyItem] = useState<number | null>(null)
  const [station, setStation] = useState<'all' | 'kitchen' | 'bar'>('all')
  const [tick, setTick] = useState(0)
  const [ending, setEnding] = useState(false)

  const load = useCallback(async () => {
    try {
      const response = await api.kitchen.queue(branchId)
      setOrders(response.data as KitchenOrder[])
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat antrean dapur.')
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [load])

  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  const advance = async (item: KitchenItem) => {
    if (!item.next_status) return
    setBusyItem(item.id)
    try {
      await api.kitchen.advance(item.id, item.next_status)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memindahkan status.')
    } finally {
      setBusyItem(null)
    }
  }

  const visible = useMemo(
    () =>
      orders
        .map((order) => ({
          ...order,
          items: order.items.filter((item) => station === 'all' || item.station === station),
        }))
        .filter((order) => order.items.length > 0),
    [orders, station],
  )

  const totalItems = visible.reduce((sum, order) => sum + order.items.length, 0)
  const lateOrders = visible.filter((order) => order.aging_seconds + tick > 900).length
  const counts = useMemo(() => {
    const all = visible.flatMap((order) => order.items)
    return {
      queued: all.filter((item) => item.kitchen_status === 'queued').length,
      cooking: all.filter((item) => item.kitchen_status === 'cooking').length,
      ready: all.filter((item) => item.kitchen_status === 'ready').length,
      kitchen: all.filter((item) => item.station === 'kitchen').length,
      bar: all.filter((item) => item.station === 'bar').length,
    }
  }, [visible])

  return (
    <div className="kds">
      <header className="kds-head">
        <div>
          <p className="eyebrow">Kitchen Display System</p>
          <h1>Antrean dapur</h1>
          <p className="kds-sub">
            {totalItems} item aktif · {visible.length} pesanan
            {lateOrders > 0 ? ` · ${lateOrders} pesanan lewat 15 menit` : ''}
          </p>
        </div>

        <div className="kds-controls">
          <span className="kds-user">
            <Icon name="users" size={14} /> {user?.name} · {user?.branch ? String(user.branch) : 'Cabang'}
          </span>
          <div className="seg seg-light" role="group" aria-label="Stasiun">
            {(['all', 'kitchen', 'bar'] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={station === value ? 'is-active' : ''}
                onClick={() => setStation(value)}
              >
                {value === 'all' ? 'Semua' : value === 'kitchen' ? 'Dapur' : 'Bar'}
              </button>
            ))}
          </div>
          <button type="button" className="btn-ghost" onClick={() => void load()}>
            Muat ulang
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={ending}
            onClick={async () => {
              setEnding(true)
              try {
                await api.kitchen.endSession()
              } catch {
                // Token mungkin sudah dicabut — tetap keluar.
              }
              await logout()
              navigate('/kds/open', { replace: true })
            }}
          >
            {ending ? 'Menutup…' : 'Selesai tugas'}
          </button>
        </div>
      </header>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="kds-summary" aria-label="Ringkasan antrean">
        <span className="pill neutral">{counts.queued} antre</span>
        <span className="pill warn">{counts.cooking} dimasak</span>
        <span className="pill ok">{counts.ready} siap</span>
        <span className="kds-summary-sep" />
        <span className="pill neutral">Dapur {counts.kitchen}</span>
        <span className="pill neutral">Bar {counts.bar}</span>
        {lateOrders > 0 && <span className="pill danger">{lateOrders} lewat SLA</span>}
      </section>

      {loading ? (
        <p className="kds-empty">
          <Spinner size={18} /> Memuat antrean…
        </p>
      ) : visible.length === 0 ? (
        <p className="kds-empty">Tidak ada pesanan di antrean. Dapur bersih 🎉</p>
      ) : (
        <div className="kds-grid">
          {visible.map((order) => {
            const aging = order.aging_seconds + tick

            return (
              <article className={`kds-card is-${agingTone(aging)}`} key={order.order_id}>
                <header className="kds-card-head">
                  <div>
                    <strong>{order.code}</strong>
                    <small>
                      {order.table ? `Meja ${order.table.code}` : order.type.replace('_', '-')} ·{' '}
                      {order.guest_count} tamu
                    </small>
                  </div>
                  <span className={`kds-timer is-${agingTone(aging)}`}>
                    <Icon name="alert" size={13} /> {formatTimer(aging)}
                  </span>
                </header>

                <ul className="kds-items">
                  {order.items.map((item) => (
                    <li key={item.id} className={`kds-item is-${item.kitchen_status}`}>
                      <div className="kds-item-main">
                        <span className="kds-qty">{item.qty}×</span>
                        <span className="kds-name">
                          {item.name}
                          {item.note && <small>{item.note}</small>}
                        </span>
                        <span className={`kds-station is-${item.station}`}>
                          {item.station === 'bar' ? 'Bar' : 'Dapur'}
                        </span>
                      </div>
                      <div className="kds-item-foot">
                        <span className={`pill ${item.kitchen_status === 'ready' ? 'ok' : item.kitchen_status === 'cooking' ? 'warn' : 'neutral'}`}>
                          {STATUS_LABEL[item.kitchen_status]}
                        </span>
                        <small className="kds-item-timer">{formatTimer(item.timer_seconds + tick)}</small>
                        {item.next_status && (
                          <button
                            type="button"
                            className="btn-primary kds-btn"
                            disabled={busyItem === item.id}
                            onClick={() => advance(item)}
                          >
                            {busyItem === item.id ? '…' : NEXT_LABEL[item.next_status]}
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                <footer className="kds-card-foot">
                  Masuk {clock(new Date(order.ordered_at))} · {order.items.length} item
                </footer>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
