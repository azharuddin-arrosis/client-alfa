import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../components/ConfirmModal'
import { DataTable } from '../../components/DataTable'
import { LoadingOverlay } from '../../components/LoadingOverlay'
import { Drawer } from '../../components/Drawer'
import { SearchSelect } from '../../components/SearchSelect'
import { Toast } from '../../components/Toast'
import { useDebounced } from '../../components/filters'
import { number } from '../../lib/format'
import { inventoryApi, WASTE_REASONS } from '../../lib/inventory'
import type { StockRow, Warehouse } from '../../lib/inventory'
import './inventory.css'
import { InventoryTabs } from '../../components/InventoryTabs'

type ActionKind = 'adjust' | 'waste'

interface StockAction {
  kind: ActionKind
  row: StockRow
}

const reasonLabel = (value: string) =>
  WASTE_REASONS.find((reason) => reason.value === value)?.label ?? value

export function StockPage() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [warehouseId, setWarehouseId] = useState('')
  const [rows, setRows] = useState<StockRow[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [action, setAction] = useState<StockAction | null>(null)
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState<string>(WASTE_REASONS[0].value)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  const debouncedQuery = useDebounced(query, 350)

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

  const load = useCallback(async () => {
    if (!warehouseId) {
      setRows([])
      return
    }

    setLoading(true)
    setError(null)
    try {
      const response = await inventoryApi.stock.list({
        warehouseId: Number(warehouseId),
        q: debouncedQuery.trim() || undefined,
      })
      setRows(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat stok gudang.')
    } finally {
      setLoading(false)
    }
  }, [warehouseId, debouncedQuery])

  useEffect(() => {
    void load()
  }, [load])

  const warehouseOptions = useMemo(
    () =>
      warehouses.map((warehouse) => ({
        value: String(warehouse.id),
        label: `${warehouse.code} · ${warehouse.name}`,
        hint: warehouse.type,
      })),
    [warehouses],
  )

  const selectedWarehouse = warehouses.find((item) => String(item.id) === warehouseId)
  const lowCount = rows.filter((row) => row.low_stock).length

  const openAction = (kind: ActionKind, row: StockRow) => {
    setAction({ kind, row })
    setQty(kind === 'adjust' ? String(row.qty) : '')
    setNote('')
    setReason(WASTE_REASONS[0].value)
    setConfirming(false)
    setError(null)
  }

  const closeAction = () => {
    setAction(null)
    setConfirming(false)
  }

  const requestConfirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!action) return
    const value = Number(qty)

    if (!Number.isFinite(value) || value < 0 || (action.kind === 'waste' && value <= 0)) {
      setError(
        action.kind === 'waste'
          ? 'Qty waste harus lebih dari 0.'
          : 'Qty penyesuaian tidak boleh negatif.',
      )
      return
    }

    setError(null)
    setConfirming(true)
  }

  const runAction = async () => {
    if (!action || !warehouseId) return
    const value = Number(qty)

    setBusy(true)
    setError(null)
    try {
      if (action.kind === 'adjust') {
        await inventoryApi.stock.adjust({
          warehouse_id: Number(warehouseId),
          item_id: action.row.item_id,
          qty: value,
          note: note.trim() || undefined,
        })
        setToast(`Stok ${action.row.name} disesuaikan`)
      } else {
        await inventoryApi.stock.waste({
          warehouse_id: Number(warehouseId),
          item_id: action.row.item_id,
          qty: value,
          reason_code: reason,
          note: note.trim() || undefined,
        })
        setToast(`Waste ${action.row.name} tercatat`)
      }
      closeAction()
      void load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan mutasi stok.')
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<StockRow, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => <span className="inv-mono strong">{row.original.code}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama bahan',
        cell: ({ row }) => (
          <Link to={`/admin/inventory/${row.original.item_id}`} className="strong dt-link">
            {row.original.name}
          </Link>
        ),
      },
      {
        accessorKey: 'qty',
        header: 'Stok saat ini',
        enableSorting: false,
        cell: ({ row }) => (
          <div className={`inv-stock-qty ${row.original.low_stock ? 'is-low' : ''}`}>
            <strong>
              {number(row.original.qty)} {row.original.base_uom}
            </strong>
            <small>min {number(row.original.min_stock)} {row.original.base_uom}</small>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.low_stock ? (
            <span className="inv-low">Stok kritis</span>
          ) : (
            <span className="pill ok">Aman</span>
          ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-actions">
            <button
              type="button"
              className="btn-ghost inv-btn-sm"
              onClick={() => openAction('adjust', row.original)}
            >
              Sesuaikan
            </button>
            <button
              type="button"
              className="btn-ghost inv-btn-sm inv-btn-waste"
              onClick={() => openAction('waste', row.original)}
            >
              Waste
            </button>
          </div>
        ),
      },
    ],
    [],
  )

  const actionQty = Number(qty)
  const actionDelta = action ? actionQty - action.row.qty : 0

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory" className="back-link">
            ← Kembali ke bahan baku
          </Link>
          <h1>Stok gudang</h1>
          <p>Sesuaikan hasil hitung fisik atau catat bahan terbuang per gudang.</p>
        </div>
        <Link to="/admin/inventory/mutations" className="btn-ghost">
          Riwayat mutasi
        </Link>
      </div>

      <InventoryTabs />


      {selectedWarehouse && (
        <div className="inv-toolbar-note" style={{ marginBottom: 12 }}>
          <span>
            {selectedWarehouse.name} · {rows.length} item
          </span>
          {lowCount > 0 && <span className="inv-low">{lowCount} stok kritis</span>}
        </div>
      )}

      {error && !action && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable        query={query}
        onQueryChange={setQuery}
        placeholder="Cari kode atau nama bahan…"
          toolbarExtra={
            <>
          <div className="inv-warehouse">
            <SearchSelect
              label="Gudang"
              value={warehouseId}
              onChange={setWarehouseId}
              options={warehouseOptions}
              placeholder="Pilih gudang…"
              emptyText="Belum ada gudang."
            />
          </div>
            </>
          }
          rowNumber
          columns={columns}
          data={rows}
          loading={loading}
          emptyText={warehouseId ? 'Tidak ada stok pada filter ini.' : 'Pilih gudang dulu.'}
        />

      {action && (
        <Drawer
          title={action.kind === 'adjust' ? 'Sesuaikan stok' : 'Catat waste'}
          subtitle={`${action.row.code} · ${action.row.name}`}
          onClose={closeAction}
        >
          <form onSubmit={requestConfirm}>
            <div className="inv-summary" style={{ marginBottom: 16 }}>
              <div className="inv-summary-row">
                <span>Stok tercatat</span>
                <strong>
                  {number(action.row.qty)} {action.row.base_uom}
                </strong>
              </div>
              <div className="inv-summary-row">
                <span>Stok minimum</span>
                <strong>
                  {number(action.row.min_stock)} {action.row.base_uom}
                </strong>
              </div>
            </div>

            {error && (
              <p className="form-error" role="alert" style={{ marginBottom: 12 }}>
                {error}
              </p>
            )}

            <div className="inv-field">
              <label htmlFor="stock-qty">
                {action.kind === 'adjust' ? 'Stok akhir (qty fisik)' : 'Qty terbuang'}
              </label>
              <input
                id="stock-qty"
                required
                autoFocus
                inputMode="decimal"
                value={qty}
                onChange={(event) => setQty(event.target.value)}
                placeholder="0"
              />
              <p className="inv-hint">
                {action.kind === 'adjust'
                  ? 'Masukkan jumlah hasil hitung fisik; selisih dicatat sebagai penyesuaian.'
                  : `Dalam ${action.row.base_uom}. Stok berkurang sesuai qty ini.`}
              </p>
            </div>

            {action.kind === 'waste' && (
              <div className="inv-field">
                <label>Alasan waste</label>
                <div className="inv-reason-grid">
                  {WASTE_REASONS.map((item) => (
                    <label
                      key={item.value}
                      className={`inv-reason ${reason === item.value ? 'is-active' : ''}`}
                    >
                      <input
                        type="radio"
                        name="waste-reason"
                        value={item.value}
                        checked={reason === item.value}
                        onChange={() => setReason(item.value)}
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="inv-field">
              <label htmlFor="stock-note">Catatan (opsional)</label>
              <textarea
                id="stock-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Contoh: stok opname pagi, kemasan rusak"
              />
            </div>

            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={closeAction}>
                Batal
              </button>
              <button type="submit" className="btn-primary">
                Lanjut konfirmasi
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {action && confirming && (
        <ConfirmModal
          title={action.kind === 'adjust' ? 'Konfirmasi penyesuaian stok?' : 'Konfirmasi catat waste?'}
          description="Aksi ini mengubah stok gudang dan tercatat di riwayat mutasi."
          confirmLabel={action.kind === 'adjust' ? 'Ya, sesuaikan' : 'Ya, catat waste'}
          tone={action.kind === 'waste' ? 'danger' : 'primary'}
          loading={busy}
          onConfirm={runAction}
          onClose={() => setConfirming(false)}
        >
          <div className="inv-summary">
            <div className="inv-summary-row">
              <span>Stok tercatat</span>
              <strong>
                {number(action.row.qty)} {action.row.base_uom}
              </strong>
            </div>
            <div className="inv-summary-row">
              <span>{action.kind === 'adjust' ? 'Stok akhir' : 'Qty waste'}</span>
              <strong>
                {number(Number(qty) || 0)} {action.row.base_uom}
              </strong>
            </div>
            {action.kind === 'adjust' && (
              <div className="inv-summary-row">
                <span>Selisih</span>
                <strong className={`inv-delta ${actionDelta >= 0 ? 'is-pos' : 'is-neg'}`}>
                  {actionDelta > 0 ? '+' : ''}
                  {number(actionDelta)} {action.row.base_uom}
                </strong>
              </div>
            )}
            {action.kind === 'waste' && (
              <div className="inv-summary-row">
                <span>Alasan</span>
                <strong>{reasonLabel(reason)}</strong>
              </div>
            )}
          </div>
        </ConfirmModal>
      )}

      <LoadingOverlay show={busy} label="Menyimpan mutasi stok…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
