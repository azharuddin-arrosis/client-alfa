import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../../components/ConfirmModal'
import { DataTable } from '../../../../components/DataTable'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { ListToolbar } from '../../../../components/ListToolbar'
import { Toast } from '../../../../components/Toast'
import { useAuth } from '../../../../lib/authContext'
import { rupiah, number } from '../../../../lib/format'
import { inventoryApi } from '../../../../lib/inventory'
import type { StockRow } from '../../../../lib/inventory'
import { OPNAME_STATUS_LABEL, opnameApi } from '../../../../lib/opname'
import type { OpnameDetail, OpnameStatus } from '../../../../lib/opname'
import './opname.css'

interface CountRow {
  itemId: number
  code: string
  name: string
  baseUom: string
  systemQty: number
  unitCost: number
  savedNote: string | null
}

const STATUS_TONE: Record<OpnameStatus, string> = {
  draft: 'neutral',
  counting: 'warn',
  submitted: 'warn',
  approved: 'ok',
}

const fmtQty = (value: number) => number(Number(value.toFixed(3)))

export function OpnameDetailPage() {
  const { id } = useParams<{ id: string }>()
  const opnameId = Number(id)
  const { user } = useAuth()

  const canOpname = user?.permissions.includes('stock.opname') ?? false

  const [detail, setDetail] = useState<OpnameDetail | null>(null)
  const [stockRows, setStockRows] = useState<StockRow[]>([])
  const [counts, setCounts] = useState<Record<number, string>>({})
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<'submit' | 'approve' | null>(null)

  const load = useCallback(async () => {
    if (!Number.isFinite(opnameId)) return
    setLoading(true)
    setError(null)
    try {
      const response = await opnameApi.get(opnameId)
      setDetail(response.data)

      const saved = new Map(response.data.items.map((item) => [item.inventory_item_id, item]))
      const stock = await inventoryApi.stock.list({ warehouseId: response.data.warehouse_id })
      setStockRows(stock.data)

      const next: Record<number, string> = {}
      for (const row of stock.data) {
        const item = saved.get(row.item_id)
        next[row.item_id] = item?.counted_qty !== null && item?.counted_qty !== undefined
          ? String(item.counted_qty)
          : ''
      }
      // Item yang pernah dihitung tapi stoknya tidak muncul (mis. baris stok terhapus).
      for (const item of response.data.items) {
        if (next[item.inventory_item_id] === undefined) {
          next[item.inventory_item_id] = item.counted_qty === null ? '' : String(item.counted_qty)
        }
      }
      setCounts(next)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat opname.')
    } finally {
      setLoading(false)
    }
  }, [opnameId])

  useEffect(() => {
    void load()
  }, [load])

  const editable = detail?.status === 'draft' || detail?.status === 'counting'

  const rows = useMemo<CountRow[]>(() => {
    if (!detail) return []

    const saved = new Map(detail.items.map((item) => [item.inventory_item_id, item]))
    const list: CountRow[] = stockRows.map((row) => {
      const item = saved.get(row.item_id)
      return {
        itemId: row.item_id,
        code: row.code,
        name: row.name,
        baseUom: row.base_uom,
        systemQty: row.qty,
        unitCost: item?.unit_cost ?? 0,
        savedNote: item?.note ?? null,
      }
    })

    for (const item of detail.items) {
      if (list.some((row) => row.itemId === item.inventory_item_id)) continue
      list.push({
        itemId: item.inventory_item_id,
        code: item.item?.code ?? '—',
        name: item.item?.name ?? 'Item tidak dikenal',
        baseUom: item.item?.base_uom ?? '',
        systemQty: item.system_qty,
        unitCost: item.unit_cost,
        savedNote: item.note,
      })
    }

    return list.sort((a, b) => a.name.localeCompare(b.name))
  }, [detail, stockRows])

  const visibleRows = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter(
      (row) => row.code.toLowerCase().includes(term) || row.name.toLowerCase().includes(term),
    )
  }, [rows, query])

  const countedValue = (row: CountRow) => {
    const raw = counts[row.itemId]
    if (raw === undefined || raw.trim() === '') return null
    const value = Number(raw)
    return Number.isFinite(value) ? value : null
  }

  const variance = useMemo(() => {
    let value = 0
    let qty = 0
    let filled = 0
    for (const row of rows) {
      const counted = countedValue(row)
      if (counted === null) continue
      filled += 1
      const diff = counted - row.systemQty
      qty += diff
      value += diff * row.unitCost
    }
    return { value: Math.round(value), qty, filled, total: rows.length }
  }, [rows, counts])

  const savedVariance = useMemo(() => {
    if (!detail) return { value: 0, qty: 0, items: 0 }
    return detail.items.reduce(
      (acc, item) => ({
        value: acc.value + item.value_difference,
        qty: acc.qty + Number(item.difference),
        items: acc.items + 1,
      }),
      { value: 0, qty: 0, items: 0 },
    )
  }, [detail])

  const saveDraft = async () => {
    if (!detail) return
    const payload: { inventory_item_id: number; counted_qty: number; note?: string }[] = []
    for (const row of rows) {
      const counted = countedValue(row)
      if (counted === null) continue
      payload.push({
        inventory_item_id: row.itemId,
        counted_qty: counted,
        ...(row.savedNote ? { note: row.savedNote } : {}),
      })
    }

    if (payload.length === 0) {
      setError('Isi minimal satu qty hitung fisik sebelum menyimpan.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      await opnameApi.saveItems(detail.id, payload)
      setToast('Hitung fisik disimpan sebagai draft')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan hitung fisik.')
    } finally {
      setBusy(false)
    }
  }

  const runSubmit = async () => {
    if (!detail) return
    setBusy(true)
    setError(null)
    try {
      await opnameApi.submit(detail.id)
      setConfirm(null)
      setToast('Opname diajukan untuk persetujuan')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengajukan opname.')
      setConfirm(null)
    } finally {
      setBusy(false)
    }
  }

  const runApprove = async () => {
    if (!detail) return
    setBusy(true)
    setError(null)
    try {
      await opnameApi.approve(detail.id)
      setConfirm(null)
      setToast('Opname disetujui, stok disesuaikan')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyetujui opname.')
      setConfirm(null)
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<CountRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => <span className="inv-mono strong">{row.original.code}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Bahan',
        cell: ({ row }) => (
          <div className="inv-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.baseUom}</small>
          </div>
        ),
      },
      {
        id: 'system',
        header: 'Stok sistem',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-num">
            {fmtQty(row.original.systemQty)} {row.original.baseUom}
          </span>
        ),
      },
      {
        id: 'counted',
        header: 'Hitung fisik',
        enableSorting: false,
        cell: ({ row }) => {
          const counted = countedValue(row.original)
          const diff = counted === null ? 0 : counted - row.original.systemQty
          return (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <input
                className={`opn-count ${diff !== 0 ? 'has-diff' : ''}`}
                inputMode="decimal"
                placeholder="0"
                disabled={!editable || !canOpname}
                aria-label={`Hitung fisik ${row.original.name}`}
                value={counts[row.original.itemId] ?? ''}
                onChange={(event) =>
                  setCounts((current) => ({ ...current, [row.original.itemId]: event.target.value }))
                }
              />
              <span className="opn-uom">{row.original.baseUom}</span>
            </div>
          )
        },
      },
      {
        id: 'difference',
        header: 'Selisih',
        enableSorting: false,
        cell: ({ row }) => {
          const counted = countedValue(row.original)
          if (counted === null) return <span className="inv-muted">—</span>
          const diff = counted - row.original.systemQty
          const value = Math.round(diff * row.original.unitCost)
          return (
            <div className="inv-cell">
              <span className={`opn-var ${diff > 0 ? 'is-pos' : diff < 0 ? 'is-neg' : 'is-zero'}`}>
                {diff > 0 ? '+' : diff < 0 ? '−' : ''}
                {fmtQty(Math.abs(diff))} {row.original.baseUom}
              </span>
              <small className={`opn-var ${value > 0 ? 'is-pos' : value < 0 ? 'is-neg' : 'is-zero'}`}>
                {value > 0 ? '+' : value < 0 ? '−' : ''}
                {rupiah(Math.abs(value))}
              </small>
            </div>
          )
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [counts, editable, canOpname],
  )

  if (!Number.isFinite(opnameId)) {
    return <p className="form-error">Opname tidak ditemukan.</p>
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory/opname" className="back-link">
            ← Daftar opname
          </Link>
          <h1 className="opn-detail-head">
            {detail?.code ?? 'Memuat opname…'}
            {detail && (
              <span className={`pill ${STATUS_TONE[detail.status]}`}>
                {OPNAME_STATUS_LABEL[detail.status]}
              </span>
            )}
          </h1>
          <p>
            {detail?.warehouse
              ? `${detail.warehouse.code} · ${detail.warehouse.name}`
              : 'Hitung fisik lalu simpan, ajukan, dan setujui.'}
          </p>
        </div>
        <Link to="/admin/inventory/opname" className="btn-ghost">
          Semua opname
        </Link>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="opn-bar">
        <div>
          <span className="opn-bar-label">Terisi</span>{' '}
          <strong>
            {variance.filled}/{variance.total}
          </strong>
        </div>
        <div>
          <span className="opn-bar-label">Selisih qty</span>{' '}
          <strong className={variance.qty > 0 ? 'opn-var is-pos' : variance.qty < 0 ? 'opn-var is-neg' : 'opn-var is-zero'}>
            {variance.qty > 0 ? '+' : variance.qty < 0 ? '−' : ''}
            {fmtQty(Math.abs(variance.qty))}
          </strong>
        </div>
        <div>
          <span className="opn-bar-label">Selisih rupiah</span>{' '}
          <strong className={variance.value > 0 ? 'opn-var is-pos' : variance.value < 0 ? 'opn-var is-neg' : 'opn-var is-zero'}>
            {variance.value > 0 ? '+' : variance.value < 0 ? '−' : ''}
            {rupiah(Math.abs(variance.value))}
          </strong>
        </div>
        {detail?.status === 'approved' && (
          <div>
            <span className="opn-bar-label">Tersimpan</span>{' '}
            <strong>
              {savedVariance.items} item · {rupiah(savedVariance.value)}
            </strong>
          </div>
        )}
        <span className="opn-bar-spacer" />
        <div className="opn-bar-actions">
          {editable && canOpname && (
            <button type="button" className="btn-ghost" onClick={() => void saveDraft()} disabled={busy}>
              Simpan draft
            </button>
          )}
          {editable && canOpname && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy || savedVariance.items === 0}
              onClick={() => setConfirm('submit')}
              title={savedVariance.items === 0 ? 'Simpan draft dulu sebelum mengajukan' : undefined}
            >
              Ajukan
            </button>
          )}
          {detail?.status === 'submitted' && canOpname && (
            <button type="button" className="btn-primary" disabled={busy} onClick={() => setConfirm('approve')}>
              Setujui & sesuaikan stok
            </button>
          )}
        </div>
      </div>

      {detail?.note && <p className="opn-note" style={{ marginBottom: 12 }}>Catatan: {detail.note}</p>}

      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Cari kode atau nama bahan…"
      />

      <section className="card">
        <DataTable
          rowNumber
          columns={columns}
          data={visibleRows}
          loading={loading}
          emptyText="Tidak ada item stok pada gudang ini."
        />
      </section>

      {confirm === 'submit' && (
        <ConfirmModal
          title="Ajukan opname untuk persetujuan?"
          description="Setelah diajukan, hitung fisik tidak bisa diubah sampai disetujui."
          confirmLabel="Ya, ajukan"
          loading={busy}
          onConfirm={runSubmit}
          onClose={() => setConfirm(null)}
        >
          <div className="inv-summary">
            <div className="inv-summary-row">
              <span>Item dihitung</span>
              <strong>{savedVariance.items}</strong>
            </div>
            <div className="inv-summary-row">
              <span>Selisih rupiah</span>
              <strong>{rupiah(savedVariance.value)}</strong>
            </div>
          </div>
        </ConfirmModal>
      )}

      {confirm === 'approve' && (
        <ConfirmModal
          title="Setujui opname dan sesuaikan stok?"
          description="Aksi ini mengubah stok gudang permanen dan tercatat sebagai mutasi opname."
          confirmLabel="Ya, setujui"
          tone="danger"
          loading={busy}
          onConfirm={runApprove}
          onClose={() => setConfirm(null)}
        >
          <div className="inv-summary">
            <div className="inv-summary-row">
              <span>Selisih qty</span>
              <strong>
                {savedVariance.qty > 0 ? '+' : ''}
                {fmtQty(savedVariance.qty)}
              </strong>
            </div>
            <div className="inv-summary-row">
              <span>Selisih rupiah</span>
              <strong>{rupiah(savedVariance.value)}</strong>
            </div>
          </div>
        </ConfirmModal>
      )}

      <LoadingOverlay show={busy} label="Menyimpan…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
