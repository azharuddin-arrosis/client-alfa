import { useCallback, useEffect, useMemo, useState } from 'react'
import { ConfirmModal } from '../../components/ConfirmModal'
import { Icon } from '../../components/Icon'
import { Spinner } from '../../components/LoadingOverlay'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/authContext'
import type { FloorTable } from '../../lib/menu'

const REFRESH_MS = 15_000

const STATUS_LABEL: Record<FloorTable['status'], string> = {
  available: 'Kosong',
  occupied: 'Terisi',
  bill_printed: 'Bill dicetak',
  dirty: 'Perlu dibersihkan',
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

  const zones = useMemo(
    () => Array.from(new Set(tables.map((table) => table.area ?? 'Tanpa area'))),
    [tables],
  )

  const visible = tables.filter(
    (table) => zone === 'all' || (table.area ?? 'Tanpa area') === zone,
  )

  const summary = useMemo(
    () => ({
      total: tables.length,
      occupied: tables.filter((table) => table.status === 'occupied').length,
      dirty: tables.filter((table) => table.status === 'dirty').length,
      available: tables.filter((table) => table.status === 'available').length,
    }),
    [tables],
  )

  const act = async (table: FloorTable, action: 'occupy' | 'release' | 'clean' | 'bill') => {
    setBusy(table.id)
    setError(null)
    try {
      if (action === 'occupy') {
        await api.floorPlan.occupy(table.id, pax)
        setOccupyTarget(null)
        setToast(`Meja ${table.code} ditandai terisi`)
      } else if (action === 'bill') {
        await api.floorPlan.update(table.id, { status: 'bill_printed' })
        setToast(`Bill meja ${table.code} dicetak`)
      } else if (action === 'clean') {
        await api.floorPlan.clean(table.id)
        setToast(`Meja ${table.code} siap dipakai`)
      } else {
        await api.floorPlan.release(table.id)
        setToast(`Meja ${table.code} ditandai perlu dibersihkan`)
      }
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aksi meja gagal.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="standalone-page">
      <div className="page-head">
        <div>
          <h1>Denah meja</h1>
          <p>Status meja real-time: kosong, terisi, bill dicetak, atau perlu dibersihkan.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <span className="pill ok">{summary.available} kosong</span>
          <span className="pill warn">{summary.occupied} terisi</span>
          <span className="pill neutral">{summary.dirty} kotor</span>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="toolbar">
        <div className="seg seg-light" role="group" aria-label="Zona">
          <button
            type="button"
            className={zone === 'all' ? 'is-active' : ''}
            onClick={() => setZone('all')}
          >
            Semua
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
      </div>

      {loading ? (
        <p style={{ color: 'var(--muted)', display: 'flex', gap: 8 }}>
          <Spinner size={16} /> Memuat denah…
        </p>
      ) : (
        <div className="floor-grid">
          {visible.map((table) => (
            <article key={table.id} className={`floor-tile is-${table.status}`}>
              <header>
                <strong>{table.code}</strong>
                <span className="floor-status">{STATUS_LABEL[table.status]}</span>
              </header>

              <div className="floor-meta">
                <span>
                  <Icon name="users" size={13} /> {table.pax ?? 0}/{table.capacity}
                </span>
                {table.area && <span>{table.area}</span>}
                {table.current_order_code && <span>{table.current_order_code}</span>}
              </div>

              <div className="floor-actions">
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
                    Tandai terisi
                  </button>
                )}

                {(table.status === 'occupied' || table.status === 'bill_printed') && (
                  <>
                    {table.status === 'occupied' && (
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={busy === table.id}
                        onClick={() => act(table, 'bill')}
                      >
                        Cetak bill
                      </button>
                    )}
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
          ))}

          {visible.length === 0 && (
            <p style={{ color: 'var(--muted)' }}>Belum ada meja pada zona ini.</p>
          )}
        </div>
      )}

      {occupyTarget && (
        <ConfirmModal
          title={`Buka meja ${occupyTarget.code}?`}
          description="Meja akan ditandai terisi. Jumlah tamu bisa diubah kapan saja."
          confirmLabel="Tandai terisi"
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
