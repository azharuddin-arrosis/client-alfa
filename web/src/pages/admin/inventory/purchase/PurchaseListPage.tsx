import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { DataTable } from '../../../../components/DataTable'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { Drawer } from '../../../../components/Drawer'
import { Toast } from '../../../../components/Toast'
import { useDebounced } from '../../../../components/filters'
import { rupiah } from '../../../../lib/format'
import { inventoryApi } from '../../../../lib/inventory'
import type { InventoryItem } from '../../../../lib/inventory'
import { purchaseApi } from '../../../../lib/purchase'
import type {
  BranchOption,
  PageMeta,
  PurchaseOrder,
  Supplier,
} from '../../../../lib/purchase'
import { ItemsEditor, PurchasePill, dateLabel, emptyLine, today } from './shared'
import type { LineDraft } from './shared'
import '../purchase.css'
import { PurchaseTabs } from '../../../../components/PurchaseTabs'
import { Select } from '../../../../components/Select'

const PER_PAGE = 10

export function PurchaseListPage() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])

  const [supplierId, setSupplierId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [orderDate, setOrderDate] = useState(today())
  const [expectedDate, setExpectedDate] = useState('')
  const [taxTotal, setTaxTotal] = useState('0')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()])

  const debouncedQuery = useDebounced(query, 350)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await purchaseApi.orders.list({
        q: debouncedQuery.trim() || undefined,
        status: status || undefined,
        page,
        perPage: PER_PAGE,
      })
      setOrders(response.data)
      setMeta(response.meta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat PO.')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, status, page])

  useEffect(() => {
    void load()
  }, [load])

  const loadReferences = useCallback(() => {
    purchaseApi.suppliers.list({ activeOnly: true }).then((response) => setSuppliers(response.data)).catch(() => setSuppliers([]))
    purchaseApi.branches.list().then((response) => {
      setBranches(response.data)
      setBranchId((current) => current || (response.data[0] ? String(response.data[0].id) : ''))
    }).catch(() => setBranches([]))
    inventoryApi.items.list({ perPage: 100 }).then((response) => setItems(response.data)).catch(() => setItems([]))
  }, [])

  useEffect(() => {
    loadReferences()
  }, [loadReferences])

  const subtotal = lines.reduce(
    (sum, line) => sum + (Number(line.qty) || 0) * (Number(line.unit_price) || 0),
    0,
  )
  const total = subtotal + (Number(taxTotal) || 0)

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validLines = lines.filter(
      (line) => line.inventory_item_id && Number(line.qty) > 0 && Number(line.unit_price) >= 0,
    )

    if (!supplierId || validLines.length === 0) {
      setError('Pilih supplier dan isi minimal satu baris item.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const response = await purchaseApi.orders.create({
        branch_id: branchId ? Number(branchId) : undefined,
        supplier_id: Number(supplierId),
        order_date: orderDate,
        expected_date: expectedDate || null,
        tax_total: Number(taxTotal) || 0,
        note: note.trim() || null,
        items: validLines.map((line) => ({
          inventory_item_id: Number(line.inventory_item_id),
          qty: Number(line.qty),
          uom: line.uom || items.find((item) => item.id === Number(line.inventory_item_id))?.base_uom || 'pcs',
          unit_price: Number(line.unit_price) || 0,
        })),
      })
      setToast('PO dibuat')
      setCreating(false)
      navigate(`/admin/inventory/purchase/${response.data.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat PO.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<PurchaseOrder, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode PO',
        cell: ({ row }) => (
          <Link to={`/admin/inventory/purchase/${row.original.id}`} className="inv-mono strong dt-link">
            {row.original.code}
          </Link>
        ),
      },
      {
        id: 'supplier',
        header: 'Supplier',
        enableSorting: false,
        cell: ({ row }) => row.original.supplier?.name ?? '—',
      },
      {
        id: 'branch',
        header: 'Cabang',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="chip chip-muted">{row.original.branch?.name ?? '—'}</span>
        ),
      },
      {
        accessorKey: 'order_date',
        header: 'Tanggal',
        cell: ({ row }) => dateLabel(row.original.order_date),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => <PurchasePill status={row.original.status} />,
      },
      {
        accessorKey: 'total',
        header: 'Total',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num strong">{rupiah(row.original.total)}</span>,
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <Link to={`/admin/inventory/purchase/${row.original.id}`} className="btn-ghost inv-btn-sm">
            Detail
          </Link>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Purchase order</h1>
          <p>PO ke supplier, persetujuan, dan penerimaan barang.</p>
        </div>
        <div className="pur-head-actions">
          <Link to="/admin/inventory/purchase/receipts" className="btn-ghost">
            Penerimaan (GRN)
          </Link>
          <Link to="/admin/inventory/suppliers" className="btn-ghost">
            Supplier
          </Link>
          <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
            Buat PO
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
        placeholder="Cari kode PO atau supplier…"
          toolbarExtra={
            <>
          <Select
            className="pur-filter"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
          >
            <option value="">Semua status</option>
            <option value="draft">Draft</option>
            <option value="submitted">Diajukan</option>
            <option value="approved">Disetujui</option>
            <option value="received">Diterima</option>
            <option value="cancelled">Dibatalkan</option>
          </Select>
            </>
          }
          rowNumber
          columns={columns}
          data={orders}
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
          emptyText="Belum ada purchase order."
        />

      {creating && (
        <Drawer
          title="Buat purchase order"
          subtitle="PO draft bisa diajukan lalu disetujui manager."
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
                <label htmlFor="po-supplier">Supplier</label>
                <Select
                  id="po-supplier"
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
                <label htmlFor="po-branch">Cabang</label>
                <Select
                  id="po-branch"
                  value={branchId}
                  onChange={(event) => setBranchId(event.target.value)}
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="pur-grid-3">
              <div className="inv-field">
                <label htmlFor="po-date">Tanggal PO</label>
                <input
                  id="po-date"
                  type="date"
                  required
                  value={orderDate}
                  onChange={(event) => setOrderDate(event.target.value)}
                />
              </div>
              <div className="inv-field">
                <label htmlFor="po-expected">Perkiraan datang</label>
                <input
                  id="po-expected"
                  type="date"
                  value={expectedDate}
                  onChange={(event) => setExpectedDate(event.target.value)}
                />
              </div>
              <div className="inv-field">
                <label htmlFor="po-tax">Pajak (Rp)</label>
                <input
                  id="po-tax"
                  inputMode="numeric"
                  value={taxTotal}
                  onChange={(event) => setTaxTotal(event.target.value)}
                />
              </div>
            </div>

            <div className="inv-field">
              <label>Item PO</label>
              <ItemsEditor lines={lines} items={items} onChange={setLines} />
            </div>

            <div className="pur-total">
              <span>Subtotal {rupiah(subtotal)}</span>
              <strong>Total {rupiah(total)}</strong>
            </div>

            <div className="inv-field">
              <label htmlFor="po-note">Catatan (opsional)</label>
              <textarea id="po-note" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>

            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={() => setCreating(false)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                Simpan draft PO
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <LoadingOverlay show={busy} label="Menyimpan PO…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
