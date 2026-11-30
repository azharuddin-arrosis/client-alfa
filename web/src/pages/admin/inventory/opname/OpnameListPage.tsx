import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../../components/DataTable'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { Drawer } from '../../../../components/Drawer'
import { SearchSelect } from '../../../../components/SearchSelect'
import { Toast } from '../../../../components/Toast'
import { useDebounced } from '../../../../components/filters'
import { rupiah } from '../../../../lib/format'
import { inventoryApi } from '../../../../lib/inventory'
import type { Warehouse } from '../../../../lib/inventory'
import { OPNAME_STATUS_LABEL, opnameApi } from '../../../../lib/opname'
import type { OpnameRow, OpnameStatus, PageMeta } from '../../../../lib/opname'
import './opname.css'
import { InventoryTabs } from '../../../../components/InventoryTabs'
import { Select } from '../../../../components/Select'

const PER_PAGE = 20

const STATUS_TONE: Record<OpnameStatus, string> = {
  draft: 'neutral',
  counting: 'warn',
  submitted: 'warn',
  approved: 'ok',
}

const formatDate = (value: string) =>
  new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

export function OpnameListPage() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<OpnameRow[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [creating, setCreating] = useState(false)
  const [warehouseId, setWarehouseId] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const debouncedQuery = useDebounced(query, 350)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await opnameApi.list({
        q: debouncedQuery.trim() || undefined,
        status: status || undefined,
        page,
      })
      setRows(response.data)
      setMeta(response.meta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat daftar opname.')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, status, page])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    inventoryApi.warehouses
      .list()
      .then((response) => {
        setWarehouses(response.data)
        const first = response.data.find((item) => item.is_active) ?? response.data[0]
        setWarehouseId((current) => current || (first ? String(first.id) : ''))
      })
      .catch(() => setWarehouses([]))
  }, [])

  const warehouseOptions = useMemo(
    () =>
      warehouses.map((warehouse) => ({
        value: String(warehouse.id),
        label: `${warehouse.code} · ${warehouse.name}`,
        hint: warehouse.type,
      })),
    [warehouses],
  )

  const openCreate = () => {
    setCreating(true)
    setNote('')
    setError(null)
  }

  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!warehouseId) {
      setError('Pilih gudang dulu.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const response = await opnameApi.create({
        warehouse_id: Number(warehouseId),
        note: note.trim() || undefined,
      })
      setCreating(false)
      navigate(`/admin/inventory/opname/${response.data.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat opname.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<OpnameRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => (
          <Link to={`/admin/inventory/opname/${row.original.id}`} className="strong dt-link opn-code">
            {row.original.code}
          </Link>
        ),
      },
      {
        id: 'warehouse',
        header: 'Gudang',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-cell">
            <span className="strong">{row.original.warehouse?.name ?? '—'}</span>
            <small>{row.original.warehouse?.code}</small>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${STATUS_TONE[row.original.status]}`}>
            {OPNAME_STATUS_LABEL[row.original.status]}
          </span>
        ),
      },
      {
        id: 'items',
        header: 'Item',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num">{row.original.items_count}</span>,
      },
      {
        id: 'variance',
        header: 'Selisih',
        enableSorting: false,
        cell: ({ row }) => {
          const value = row.original.variance_value
          return (
            <span className={`opn-var ${value > 0 ? 'is-pos' : value < 0 ? 'is-neg' : 'is-zero'}`}>
              {value > 0 ? '+' : value < 0 ? '−' : ''}
              {rupiah(Math.abs(value))}
            </span>
          )
        },
      },
      {
        accessorKey: 'created_at',
        header: 'Dibuat',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-nowrap">{formatDate(row.original.created_at)}</span>,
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
          <h1>Stock opname</h1>
          <p>Hitung fisik gudang, bandingkan dengan stok sistem, setujui selisih.</p>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate}>
          + Buat opname
        </button>
      </div>

      <InventoryTabs />


      {error && !creating && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari kode opname…"
          toolbarExtra={
            <>
          <div className="inv-warehouse">
            <Select
              className="opn-filter"
              aria-label="Filter status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
              style={{ height: 38, padding: '0 10px', borderRadius: 9, border: '1px solid var(--line)', background: '#fff' }}
            >
              <option value="">Semua status</option>
              {(Object.keys(OPNAME_STATUS_LABEL) as OpnameStatus[]).map((key) => (
                <option key={key} value={key}>
                  {OPNAME_STATUS_LABEL[key]}
                </option>
              ))}
            </Select>
          </div>
            </>
          }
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
          emptyText="Belum ada opname. Buat opname baru untuk mulai menghitung."
        />

      {creating && (
        <Drawer
          title="Buat stock opname"
          subtitle="Pilih gudang yang akan dihitung fisik."
          onClose={() => setCreating(false)}
        >
          <form onSubmit={submitCreate}>
            {error && (
              <p className="form-error" role="alert" style={{ marginBottom: 12 }}>
                {error}
              </p>
            )}
            <div className="inv-field">
              <SearchSelect
                label="Gudang"
                value={warehouseId}
                onChange={setWarehouseId}
                options={warehouseOptions}
                placeholder="Pilih gudang…"
                emptyText="Belum ada gudang."
              />
            </div>
            <div className="inv-field">
              <label htmlFor="opname-note">Catatan (opsional)</label>
              <textarea
                id="opname-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Contoh: opname akhir bulan"
              />
            </div>
            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={() => setCreating(false)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                Buat & mulai hitung
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <LoadingOverlay show={busy} label="Membuat opname…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
