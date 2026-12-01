import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { ConfirmModal } from '../../components/ConfirmModal'
import { Icon } from '../../components/Icon'
import { Spinner } from '../../components/LoadingOverlay'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/authContext'
import { rupiah } from '../../lib/format'
import type { FloorTable } from '../../lib/menu'

const REFRESH_MS = 15_000
const FloorPlan3D = lazy(() => import('../../components/FloorPlan3D'))

const STATUS_META: Record<
  FloorTable['status'],
  { label: string; tone: 'ok' | 'warn' | 'danger' | 'neutral'; hint: string }
> = {
  available: { label: 'Kosong', tone: 'ok', hint: 'Siap dipakai' },
  occupied: { label: 'Terisi', tone: 'warn', hint: 'Tamu sedang makan' },
  bill_printed: { label: 'Bill dicetak', tone: 'neutral', hint: 'Menunggu pembayaran' },
  dirty: { label: 'Kotor', tone: 'danger', hint: 'Perlu dibersihkan' },
}

const elapsed = (iso: string | null, now: number) => {
  if (!iso) return null
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000))
  return minutes
}

export function FloorPlanPage() {
  const { user } = useAuth()
  const branchId = user?.branch_id ?? undefined

  const [tables, setTables] = useState<FloorTable[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const [occupyTarget, setOccupyTarget] = useState<FloorTable | null>(null)
  const [pax, setPax] = useState(2)
  const [zone, setZone] = useState<'all' | string>('all')
  const [now, setNow] = useState(Date.now())
  const [display, setDisplay] = useState(false)
  const [view, setView] = useState<'3d' | 'kartu'>('3d')
  const [selected, setSelected] = useState<FloorTable | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await api.floorPlan.list(branchId)
      setTables(response.data as FloorTable[])
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat denah meja.')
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
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  const zones = useMemo(
    () => Array.from(new Set(tables.map((table) => table.area ?? 'Tanpa area'))),
    [tables],
  )

  const summary = useMemo(
    () => ({
      available: tables.filter((table) => table.status === 'available').length,
      occupied: tables.filter((table) => table.status === 'occupied').length,
      bill: tables.filter((table) => table.status === 'bill_printed').length,
      dirty: tables.filter((table) => table.status === 'dirty').length,
    }),
    [tables],
  )

  const visible = tables.filter(
    (table) => zone === 'all' || (table.area ?? 'Tanpa area') === zone,
  )

  const grouped = useMemo(() => {
    const map = new Map<string, FloorTable[]>()
    for (const table of visible) {
      const key = table.area ?? 'Tanpa area'
      map.set(key, [...(map.get(key) ?? []), table])
    }
    return Array.from(map.entries())
  }, [visible])

  const act = async (table: FloorTable, action: 'occupy' | 'release' | 'clean' | 'bill') => {
    setBusy(table.id)
    setError(null)
    try {
      if (action === 'occupy') {
        await api.floorPlan.occupy(table.id, pax)
        setOccupyTarget(null)
        setToast(`Meja ${table.code} ditandai terisi (${pax} tamu)`)
      } else if (action === 'bill') {
        await api.floorPlan.update(table.id, { status: 'bill_printed' })
        setToast(`Bill meja ${table.code} dicetak`)
      } else if (action === 'clean') {
        await api.floorPlan.clean(table.id)
        setToast(`Meja ${table.code} siap dipakai`)
      } else {
        await api.floorPlan.release(table.id)
        setToast(`Meja ${table.code} perlu dibersihkan`)
      }
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aksi meja gagal.')
    } finally {
      setBusy(null)
    }
  }

  const toggleDisplay = async () => {
    try {
      if (!display) {
        await document.documentElement.requestFullscreen?.()
        setDisplay(true)
      } else {
        await document.exitFullscreen?.().catch(() => undefined)
        setDisplay(false)
      }
    } catch {
      setDisplay((current) => !current)
    }
  }

  return (
    <div className={`standalone-page floor-page ${display ? 'is-display' : ''}`}>
      <header className="floor-head">
        <div className="floor-brand">
          <span className="floor-brand-mark">S</span>
          <div>
            <p className="eyebrow">Denah &amp; status meja</p>
            <h1>{display ? 'Status Meja' : 'Denah meja'}</h1>
            <p className="floor-sub">
              {tables.length} meja · {typeof user?.branch === 'string' ? user.branch : 'Semua cabang'}
            </p>
          </div>
        </div>

        <div className="floor-clock" aria-live="polite">
          <strong>
            {new Date(now).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </strong>
          <span>
            {new Date(now).toLocaleDateString('id-ID', {
              weekday: 'long',
              day: '2-digit',
              month: 'long',
            })}
          </span>
        </div>

        <div className="floor-controls" hidden={display}>
          <div className="seg seg-light" role="group" aria-label="Zona">
            <button
              type="button"
              className={zone === 'all' ? 'is-active' : ''}
              onClick={() => setZone('all')}
            >
              Semua zona
            </button>
            {zones.map((item) => (
              <button
                key={item}
                type="button"
                className={zone === item ? 'is-active' : ''}
                onClick={() => setZone(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <button type="button" className="btn-ghost" onClick={() => void load()}>
            Muat ulang
          </button>
          <div className="seg seg-light" role="group" aria-label="Tampilan denah">
            <button type="button" className={view === '3d' ? 'is-active' : ''} onClick={() => setView('3d')}>
              3D
            </button>
            <button type="button" className={view === 'kartu' ? 'is-active' : ''} onClick={() => setView('kartu')}>
              Kartu
            </button>
          </div>
          <button type="button" className="btn-ghost floor-display-btn" onClick={() => void toggleDisplay()}>
            <Icon name="pos" size={15} /> Mode layar
          </button>
        </div>

        {display && (
          <button type="button" className="btn-ghost floor-exit-btn" onClick={() => void toggleDisplay()}>
            Keluar mode layar
          </button>
        )}
      </header>

      <section className="floor-summary" aria-label="Ringkasan meja">
        {(
          [
            ['available', summary.available, 'Kosong', 'ok'],
            ['occupied', summary.occupied, 'Terisi', 'warn'],
            ['bill_printed', summary.bill, 'Bill dicetak', 'neutral'],
            ['dirty', summary.dirty, 'Perlu dibersihkan', 'danger'],
          ] as const
        ).map(([key, total, label, tone]) => (
          <article key={key} className={`floor-stat is-${tone}`}>
            <span className="floor-stat-dot" />
            <strong>{total}</strong>
            <span>{label}</span>
          </article>
        ))}
      </section>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)', display: 'flex', gap: 8 }}>
          <Spinner size={16} /> Memuat denah…
        </p>
      ) : view === '3d' ? (
        <>
          <Suspense
            fallback={
              <p style={{ color: 'var(--muted)', display: 'flex', gap: 8 }}>
                <Spinner size={16} /> Menyiapkan tampilan 3D…
              </p>
            }
          >
            <FloorPlan3D
              tables={visible}
              display={display}
              onSelect={(table) => setSelected(table)}
            />
          </Suspense>

          {!display && <p className="fp3d-hint">Geser untuk memutar · scroll untuk zoom · klik meja untuk aksi</p>}

          {selected && !display && (
            <aside className="fp3d-panel">
              <header>
                <strong>{selected.code}</strong>
                <button type="button" className="icon-btn" onClick={() => setSelected(null)} aria-label="Tutup">
                  <Icon name="close" size={16} />
                </button>
              </header>
              <p>
                {STATUS_META[selected.status].label} · {selected.pax ?? 0}/{selected.capacity} tamu
              </p>
              {selected.bill_total ? <p className="floor-bill">{rupiah(selected.bill_total)}</p> : null}
              <div className="fp3d-panel-actions">
                {selected.status === 'available' && (
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      setOccupyTarget(selected)
                      setPax(2)
                      setSelected(null)
                    }}
                  >
                    Buka meja
                  </button>
                )}
                {selected.status === 'occupied' && (
                  <>
                    <button type="button" className="btn-ghost btn-sm" disabled={busy === selected.id} onClick={() => void act(selected, 'bill')}>
                      Cetak bill
                    </button>
                    <button type="button" className="btn-ghost btn-sm" disabled={busy === selected.id} onClick={() => void act(selected, 'release')}>
                      Kosongkan
                    </button>
                  </>
                )}
                {selected.status === 'bill_printed' && (
                  <button type="button" className="btn-ghost btn-sm" disabled={busy === selected.id} onClick={() => void act(selected, 'release')}>
                    Selesai &amp; kosongkan
                  </button>
                )}
                {selected.status === 'dirty' && (
                  <button type="button" className="btn-primary btn-sm" disabled={busy === selected.id} onClick={() => void act(selected, 'clean')}>
                    Sudah bersih
                  </button>
                )}
              </div>
            </aside>
          )}
        </>
      ) : (
        grouped.map(([area, rows]) => (
          <section className="floor-zone" key={area}>
            <header className="floor-zone-head">
              <h2>{area}</h2>
              <span className="hint">{rows.length} meja</span>
            </header>

            <div className="floor-room">
              <div className="floor-room-tag">{area}</div>
              <div className="floor-grid">
              {rows.map((table) => {
                const meta = STATUS_META[table.status]
                const minutes = elapsed(table.occupied_at, now)

                return (
                  <article
                    key={table.id}
                    className={`floor-tile is-${table.status} ${table.capacity <= 4 ? 'is-round' : ''}`}
                  >
                    <header>
                      <strong>{table.code}</strong>
                      <span className={`pill ${meta.tone}`}>{meta.label}</span>
                    </header>

                    <div className="floor-meta">
                      <span>
                        <Icon name="users" size={13} /> {table.pax ?? 0}/{table.capacity} tamu
                      </span>
                      {minutes !== null && <span>{minutes} menit</span>}
                      {!display && table.current_order_code && <span>{table.current_order_code}</span>}
                      {!display && (table.bill_total ?? 0) > 0 && (
                        <span className="floor-bill">
                          {rupiah(table.bill_total ?? 0)} · {table.bill_items ?? 0} item
                        </span>
                      )}
                    </div>

                    <p className="floor-hint">{meta.hint}</p>

                    <div className="floor-actions" hidden={display}>
                      {table.status === 'available' && (
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          disabled={busy === table.id}
                          onClick={() => {
                            setOccupyTarget(table)
                            setPax(2)
                          }}
                        >
                          Buka meja
                        </button>
                      )}

                      {table.status === 'occupied' && (
                        <>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy === table.id}
                            onClick={() => act(table, 'bill')}
                          >
                            Cetak bill
                          </button>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            disabled={busy === table.id}
                            onClick={() => act(table, 'release')}
                          >
                            Kosongkan
                          </button>
                        </>
                      )}

                      {table.status === 'bill_printed' && (
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          disabled={busy === table.id}
                          onClick={() => act(table, 'release')}
                        >
                          Selesai & kosongkan
                        </button>
                      )}

                      {table.status === 'dirty' && (
                        <button
                          type="button"
                          className="btn-primary btn-sm"
                          disabled={busy === table.id}
                          onClick={() => act(table, 'clean')}
                        >
                          Sudah bersih
                        </button>
                      )}
                    </div>
                  </article>
                )
              })}
              </div>
            </div>
          </section>
        ))
      )}

      {grouped.length === 0 && !loading && (
        <p style={{ color: 'var(--muted)' }}>Belum ada meja pada zona ini.</p>
      )}

      {occupyTarget && (
        <ConfirmModal
          title={`Buka meja ${occupyTarget.code}?`}
          description="Meja akan ditandai terisi. Jumlah tamu bisa diubah kapan saja."
          confirmLabel="Buka meja"
          onClose={() => setOccupyTarget(null)}
          onConfirm={() => void act(occupyTarget, 'occupy')}
          loading={busy === occupyTarget.id}
        >
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="floor-pax">Jumlah tamu</label>
            <input
              id="floor-pax"
              type="number"
              min={1}
              max={30}
              value={pax}
              onChange={(event) => setPax(Math.max(1, Number(event.target.value) || 1))}
            />
          </div>
        </ConfirmModal>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  )
}
