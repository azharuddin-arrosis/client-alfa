import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '../../../../components/DataTable'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { Drawer } from '../../../../components/Drawer'
import { Toast } from '../../../../components/Toast'
import { useDebounced } from '../../../../components/filters'
import { rupiah } from '../../../../lib/format'
import { inventoryApi } from '../../../../lib/inventory'
import type { InventoryItem, Warehouse } from '../../../../lib/inventory'
import { purchaseApi } from '../../../../lib/purchase'
import type { GoodsReceipt, PageMeta, Supplier } from '../../../../lib/purchase'
import { ItemsEditor, dateLabel, emptyLine, today } from './shared'
import type { LineDraft } from './shared'
import '../purchase.css'
import { PurchaseTabs } from '../../../../components/PurchaseTabs'
import { Select } from '../../../../components/Select'

const PER_PAGE = 10

export function ReceiptsPage() {
  const [receipts, setReceipts] = useState<GoodsReceipt[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])

  const [supplierId, setSupplierId] = useState('')
  const [warehouseId, setWarehouseId] = useState('')
  const [receivedAt, setReceivedAt] = useState(today())
  const [note, setNote] = useState('')
  const [photoPath, setPhotoPath] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()])

  const debouncedQuery = useDebounced(query, 350)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await purchaseApi.receipts.list({
        q: debouncedQuery.trim() || undefined,
        type: type || undefined,
        page,
        perPage: PER_PAGE,
      })
      setReceipts(response.data)
      setMeta(response.meta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat penerimaan.')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, type, page])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    purchaseApi.suppliers.list({ activeOnly: true }).then((response) => setSuppliers(response.data)).catch(() => setSuppliers([]))
    inventoryApi.warehouses.list().then((response) => {
      setWarehouses(response.data)
      setWarehouseId((current) => current || (response.data[0] ? String(response.data[0].id) : ''))
    }).catch(() => setWarehouses([]))
    inventoryApi.items.list({ perPage: 100 }).then((response) => setItems(response.data)).catch(() => setItems([]))
  }, [])

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const validLines = lines.filter(
      (line) => line.inventory_item_id && Number(line.qty) > 0,
    )

    if (!supplierId || !warehouseId || validLines.length === 0) {
      setError('Lengkapi supplier, gudang, dan minimal satu item.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      await purchaseApi.receipts.create({
        type: 'dsd',
        supplier_id: Number(supplierId),
        warehouse_id: Number(warehouseId),
        received_at: receivedAt,
        note: note.trim() || null,
        photo_path: photoPath.trim() || null,
        items: validLines.map((line) => ({
          inventory_item_id: Number(line.inventory_item_id),
          qty: Number(line.qty),
          unit_cost: Number(line.unit_price) || 0,
          expiry_date: null,
        })),
      })
      setToast('Penerimaan DSD tercatat')
      setCreating(false)
      setLines([emptyLine()])
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan penerimaan.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<GoodsReceipt, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode GRN',
        cell: ({ row }) => <span className="inv-mono strong">{row.original.code}</span>,
      },
      {
        id: 'type',
        header: 'Tipe',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${row.original.type === 'po' ? 'neutral' : 'warn'}`}>
            {row.original.type === 'po' ? 'PO' : 'DSD'}
          </span>
        ),
      },
      {
        id: 'supplier',
        header: 'Supplier',
        enableSorting: false,
        cell: ({ row }) => row.original.supplier?.name ?? '—',
      },
      {
        id: 'warehouse',
        header: 'Gudang',
        enableSorting: false,
        cell: ({ row }) => row.original.warehouse?.name ?? '—',
      },
      {
        id: 'total',
        header: 'Nilai',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-num">
            {rupiah(
              (row.original.items ?? []).reduce(
                (sum, item) => sum + item.qty * item.unit_cost,
                0,
              ),
            )}
          </span>
        ),
      },
      {
        id: 'received_at',
        header: 'Diterima',
        enableSorting: false,
        cell: ({ row }) => dateLabel(row.original.received_at),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory/purchase" className="back-link">
            ← Kembali ke purchase order
          </Link>
          <h1>Penerimaan barang</h1>
          <p>Riwayat GRN dari PO dan penerimaan langsung supplier (DSD).</p>
        </div>
        <div className="pur-head-actions">
          <Link to="/admin/inventory/suppliers" className="btn-ghost">
            Supplier
          </Link>
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            Catat DSD
          </button>
        </div>
      </div>

      <PurchaseTabs />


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
        placeholder="Cari kode GRN atau supplier…"
          toolbarExtra={
            <>
          <Select
            className="pur-filter"
            value={type}
            onChange={(event) => {
              setType(event.target.value)
              setPage(1)
            }}
          >
            <option value="">Semua tipe</option>
            <option value="po">PO</option>
            <option value="dsd">DSD</option>
          </Select>
            </>
          }
          rowNumber
          columns={columns}
          data={receipts}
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
          emptyText="Belum ada penerimaan."
        />

      {creating && (
        <Drawer
          title="Catat penerimaan DSD"
          subtitle="Barang datang langsung dari supplier tanpa PO."
          onClose={() => setCreating(false)}
          size="lg"
        >
          <form onSubmit={create}>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="pur-grid-2">
              <div className="inv-field">
                <label htmlFor="dsd-supplier">Supplier</label>
                <Select
                  id="dsd-supplier"
                  required
                  value={supplierId}
                  onChange={(event) => setSupplierId(event.target.value)}
                >
                  <option value="">Pilih supplier…</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.code} · {supplier.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="inv-field">
                <label htmlFor="dsd-warehouse">Gudang</label>
                <Select
                  id="dsd-warehouse"
                  required
                  value={warehouseId}
                  onChange={(event) => setWarehouseId(event.target.value)}
                >
                  <option value="">Pilih gudang…</option>
                  {warehouses.map((warehouse) => (
                    <option key={warehouse.id} value={warehouse.id}>
                      {warehouse.code} · {warehouse.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="pur-grid-2">
              <div className="inv-field">
                <label htmlFor="dsd-date">Tanggal terima</label>
                <input
                  id="dsd-date"
                  type="date"
                  required
                  value={receivedAt}
                  onChange={(event) => setReceivedAt(event.target.value)}
                />
              </div>
              <div className="inv-field">
                <label htmlFor="dsd-photo">Foto nota (URL, opsional)</label>
                <input
                  id="dsd-photo"
                  value={photoPath}
                  onChange={(event) => setPhotoPath(event.target.value)}
                  placeholder="https://…"
                />
              </div>
            </div>

            <div className="inv-field">
              <label>Item diterima</label>
              <ItemsEditor lines={lines} items={items} onChange={setLines} />
            </div>

            <div className="inv-field">
              <label htmlFor="dsd-note">Catatan (opsional)</label>
              <textarea id="dsd-note" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>

            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={() => setCreating(false)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                Simpan penerimaan
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <LoadingOverlay show={busy} label="Menyimpan penerimaan…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
