import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Spinner } from '../../components/LoadingOverlay'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/authContext'
import { clock } from '../../lib/format'
import type { ReadyItem, ServedItem } from '../../lib/menu'

const REFRESH_MS = 5000

const formatWaiting = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

const toneFor = (seconds: number) => (seconds > 300 ? 'late' : seconds > 120 ? 'warn' : 'fresh')

/** Bunyi singkat saat ada item baru siap diantar (tanpa file audio). */
function useBeep() {
  const contextRef = useRef<AudioContext | null>(null)

  return useCallback(() => {
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return

      contextRef.current = contextRef.current ?? new Ctor()
      const context = contextRef.current
      const oscillator = context.createOscillator()
      const gain = context.createGain()

      oscillator.type = 'sine'
      oscillator.frequency.value = 880
      gain.gain.value = 0.05
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start()
      oscillator.stop(context.currentTime + 0.18)
    } catch {
      // Audio diblokir browser sebelum interaksi user — abaikan.
    }
  }, [])
}

export function ServicePage() {
  const { user } = useAuth()
  const branchId = user?.branch_id ?? undefined

  const [items, setItems] = useState<ReadyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [soundOn, setSoundOn] = useState(true)
  const [history, setHistory] = useState<ServedItem[]>([])
  const [historyBy, setHistoryBy] = useState<Record<string, number>>({})
  const knownIds = useRef<Set<number>>(new Set())
  const beep = useBeep()

  const load = useCallback(async () => {
    try {
      const response = await api.service.ready(branchId)
      const rows = response.data as ReadyItem[]

      const incoming = rows.filter((row) => !knownIds.current.has(row.id))
      if (incoming.length > 0 && knownIds.current.size > 0 && soundOn) {
        beep()
        setToast(`${incoming.length} item siap diantar`)
      }

      knownIds.current = new Set(rows.map((row) => row.id))
      setItems(rows)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat daftar siap diantar.')
    } finally {
      setLoading(false)
    }
  }, [branchId, beep, soundOn])

  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  const loadHistory = useCallback(async () => {
    try {
      const response = await api.service.history()
      setHistory(response.data as ServedItem[])
      const meta = response.meta as { by_waiter?: Record<string, number> }
      setHistoryBy(meta.by_waiter ?? {})
    } catch {
      setHistory([])
    }
  }, [])

  useEffect(() => {
    void load()
    void loadHistory()
    const timer = setInterval(() => void load(), REFRESH_MS)
    return () => clearInterval(timer)
  }, [load, loadHistory])

  const served = async (item: ReadyItem) => {
    setBusy(item.id)
    try {
      const response = (await api.service.served(item.id)) as {
        data: { served_by?: string }
      }
      setItems((current) => current.filter((row) => row.id !== item.id))
      knownIds.current.delete(item.id)
      setToast(
        `${item.name} diantar oleh ${response.data.served_by ?? user?.name ?? 'pramusaji'}`,
      )
      void loadHistory()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menandai item.')
    } finally {
      setBusy(null)
    }
  }

  const grouped = useMemo(() => {
    const map = new Map<number, { code: string; table: string | null; items: ReadyItem[] }>()

    for (const item of items) {
      const key = item.order.id ?? 0
      const entry = map.get(key) ?? {
        code: item.order.code ?? 'Tanpa kode',
        table: item.order.table,
        items: [],
      }
      entry.items.push(item)
      map.set(key, entry)
    }

    return Array.from(map.entries()).map(([id, value]) => ({ id, ...value }))
  }, [items])

  return (
    <div className="kds">
      <header className="kds-head">
        <div>
          <p className="eyebrow">Papan pramusaji</p>
          <h1>Siap diantar</h1>
          <p className="kds-sub">
            {items.length} item siap · diperbarui otomatis tiap 5 detik
          </p>
        </div>

        <div className="kds-controls">
          <button
            type="button"
            className={`btn-ghost ${soundOn ? '' : 'is-muted'}`}
            onClick={() => setSoundOn((value) => !value)}
            aria-pressed={soundOn}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon name={soundOn ? 'check' : 'close'} size={14} /> Suara {soundOn ? 'aktif' : 'mati'}
            </span>
          </button>
          <button type="button" className="btn-ghost" onClick={() => void load()}>
            Muat ulang
          </button>
        </div>
      </header>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="kds-empty">
          <Spinner size={18} /> Memuat…
        </p>
      ) : grouped.length === 0 ? (
        <p className="kds-empty">Belum ada yang siap diantar. Item muncul di sini setelah dapur/bar menekan “Tandai siap”.</p>
      ) : (
        <div className="kds-grid">
          {grouped.map((group) => (
            <article className="kds-card is-fresh" key={group.id}>
              <header className="kds-card-head">
                <div>
                  <strong>{group.code}</strong>
                  <small>{group.table ? `Meja ${group.table}` : 'Takeaway / delivery'}</small>
                </div>
                <span className="kds-timer">{group.items.length} item</span>
              </header>

              <ul className="kds-items">
                {group.items.map((item) => {
                  const waiting = item.waiting_seconds + tick

                  return (
                    <li className={`kds-item is-ready is-${toneFor(waiting)}`} key={item.id}>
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
                        <span className={`kds-timer is-${toneFor(waiting)}`}>
                          <Icon name="alert" size={12} /> {formatWaiting(waiting)}
                        </span>
                        <button
                          type="button"
                          className="btn-primary kds-btn"
                          disabled={busy === item.id}
                          onClick={() => served(item)}
                        >
                          {busy === item.id ? '…' : 'Sudah diantar'}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>

              <footer className="kds-card-foot">
                Siap sejak {group.items[0].ready_at ? clock(new Date(group.items[0].ready_at)) : '—'}
              </footer>
            </article>
          ))}
        </div>
      )}

      <section className="card" style={{ marginTop: 20 }}>
        <div className="card-head">
          <h2>Riwayat diantar hari ini</h2>
          <span className="hint">
            {history.length} item
            {Object.entries(historyBy).length > 0
              ? ' · ' +
                Object.entries(historyBy)
                  .map(([name, total]) => `${name}: ${total}`)
                  .join(' · ')
              : ''}
          </span>
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>Item</th>
              <th>Order</th>
              <th>Meja</th>
              <th>Diantar oleh</th>
            </tr>
          </thead>
          <tbody>
            {history.map((row) => (
              <tr key={row.id}>
                <td>{row.served_at ? clock(new Date(row.served_at)) : '—'}</td>
                <td>
                  {row.qty}× {row.name}
                </td>
                <td>{row.order_code ?? '—'}</td>
                <td>{row.table ?? '—'}</td>
                <td>
                  <span className="role-chip">{row.served_by}</span>
                </td>
              </tr>
            ))}

            {history.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 20, textAlign: 'center', color: 'var(--muted)' }}>
                  Belum ada item yang diantar hari ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  )
}
