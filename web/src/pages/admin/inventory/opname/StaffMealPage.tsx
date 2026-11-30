import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../../components/DataTable'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { SearchSelect } from '../../../../components/SearchSelect'
import { Toast } from '../../../../components/Toast'
import { useAuth } from '../../../../lib/authContext'
import { number, rupiah } from '../../../../lib/format'
import { inventoryApi } from '../../../../lib/inventory'
import type { InventoryItem } from '../../../../lib/inventory'
import { staffMealApi } from '../../../../lib/opname'
import type { PageMeta, StaffMealRow } from '../../../../lib/opname'
import './opname.css'
import { InventoryTabs } from '../../../../components/InventoryTabs'

const PER_PAGE = 20

const fmtQty = (value: number) => number(Number(value.toFixed(3)))

const formatDate = (value: string) =>
  new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

export function StaffMealPage() {
  const { user } = useAuth()
  const canRecord = user?.permissions.includes('stock.waste') ?? false

  const [items, setItems] = useState<InventoryItem[]>([])
  const [rows, setRows] = useState<StaffMealRow[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [itemId, setItemId] = useState('')
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await staffMealApi.list({ page })
      setRows(response.data)
      setMeta(response.meta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat riwayat makan karyawan.')
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  useEffect(() => {
    inventoryApi.items
      .list({ perPage: 100, q: undefined })
      .then((response) => {
        setItems(response.data)
        const first = response.data[0]
        setItemId((current) => current || (first ? String(first.id) : ''))
      })
      .catch(() => setItems([]))
  }, [])

  const itemOptions = useMemo(
    () =>
      items.map((item) => ({
        value: String(item.id),
        label: `${item.code} · ${item.name}`,
        hint: `${item.base_uom} · ${rupiah(item.average_cost)}/${item.base_uom}`,
      })),
    [items],
  )

  const selected = items.find((item) => String(item.id) === itemId)
  const qtyValue = Number(qty)
  const estimate =
    selected && Number.isFinite(qtyValue) && qtyValue > 0
      ? Math.round(qtyValue * selected.average_cost)
      : 0

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!itemId) {
      setError('Pilih bahan dulu.')
      return
    }
    const value = Number(qty)
    if (!Number.isFinite(value) || value <= 0) {
      setError('Qty harus lebih dari 0.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      await staffMealApi.create({
        inventory_item_id: Number(itemId),
        qty: value,
        note: note.trim() || undefined,
      })
      setQty('')
      setNote('')
      setToast('Makan karyawan tercatat, stok berkurang')
      setPage(1)
      await loadHistory()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mencatat makan karyawan.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<StaffMealRow, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Waktu',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-nowrap">{formatDate(row.original.created_at)}</span>,
      },
      {
        id: 'item',
        header: 'Bahan',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-cell">
            <span className="strong">{row.original.item?.name ?? '—'}</span>
            <small>{row.original.item?.code}</small>
          </div>
        ),
      },
      {
        id: 'qty',
        header: 'Qty',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-num">
            {fmtQty(row.original.qty)} {row.original.item?.base_uom}
          </span>
        ),
      },
      {
        id: 'value',
        header: 'Nilai',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num">{rupiah(row.original.value)}</span>,
      },
      {
        id: 'user',
        header: 'Karyawan',
        enableSorting: false,
        cell: ({ row }) => <span>{row.original.user?.name ?? '—'}</span>,
      },
      {
        id: 'note',
        header: 'Catatan',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.note ? (
            <span className="opn-note">{row.original.note}</span>
          ) : (
            <span className="inv-muted">—</span>
          ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory" className="back-link">
            ← Kembali ke bahan baku
          </Link>
          <h1>Makan karyawan</h1>
          <p>Catat konsumsi bahan untuk staff meal; stok langsung berkurang.</p>
        </div>
        <Link to="/admin/inventory/reports" className="btn-ghost">
          Laporan inventory
        </Link>
      </div>

      <InventoryTabs />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {canRecord ? (
        <section className="card" style={{ marginBottom: 16 }}>
          <form onSubmit={submit} className="card-body" style={{ display: 'grid', gap: 14 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(220px, 2fr) minmax(140px, 1fr) minmax(180px, 2fr)',
                gap: 14,
                alignItems: 'end',
              }}
            >
              <SearchSelect
                label="Bahan"
                value={itemId}
                onChange={setItemId}
                options={itemOptions}
                placeholder="Cari bahan…"
                emptyText="Belum ada bahan."
              />
              <div className="inv-field" style={{ margin: 0 }}>
                <label htmlFor="meal-qty">Qty</label>
                <input
                  id="meal-qty"
                  inputMode="decimal"
                  placeholder="0"
                  value={qty}
                  onChange={(event) => setQty(event.target.value)}
                  required
                />
                {selected && <p className="inv-hint">Dalam {selected.base_uom}</p>}
              </div>
              <div className="inv-field" style={{ margin: 0 }}>
                <label htmlFor="meal-note">Catatan</label>
                <input
                  id="meal-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Contoh: makan siang shift pagi"
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span className="inv-hint">
                {selected ? `Estimasi nilai ${rupiah(estimate)}` : 'Pilih bahan untuk melihat estimasi nilai.'}
              </span>
              <button type="submit" className="btn-primary" disabled={busy}>
                Catat makan karyawan
              </button>
            </div>
          </form>
        </section>
      ) : (
        <p className="opn-empty-inline" style={{ marginBottom: 16 }}>
          Anda tidak punya izin mencatat makan karyawan (perlu <code>stock.waste</code>).
        </p>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Riwayat</h2>
          <span className="hint">
            {meta ? `${number(meta.total)} catatan` : 'Memuat…'}
          </span>
        </div>
        <DataTable
          rowNumber
          columns={columns}
          data={rows}
          loading={loading}
          page={
            meta
              ? {
                  current: meta.current_page,
                  last: meta.last_page,
                  total: meta.total,
                  perPage: meta.per_page ?? PER_PAGE,
                }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Belum ada catatan makan karyawan."
        />
      </section>

      <LoadingOverlay show={busy} label="Mencatat makan karyawan…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
