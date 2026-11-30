import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import type { FormEvent } from 'react'
import { DataTable } from '../../../../components/DataTable'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { Drawer } from '../../../../components/Drawer'
import { Toast } from '../../../../components/Toast'
import { inventoryApi } from '../../../../lib/inventory'
import type { InventoryItem, Warehouse } from '../../../../lib/inventory'
import { purchaseApi } from '../../../../lib/purchase'
import type { BranchOption, StockTransfer } from '../../../../lib/purchase'
import { ItemsEditor, TransferPill, dateLabel, emptyLine } from '../purchase/shared'
import type { LineDraft } from '../purchase/shared'
import '../purchase.css'
import { PurchaseTabs } from '../../../../components/PurchaseTabs'
import { Select } from '../../../../components/Select'

type WarehouseWithBranch = Warehouse & { branch_id?: number }

interface ReceiveLine {
  id: number
  name: string
  uom: string
  remaining: number
  qty: string
}

export function TransferPage() {
  const [transfers, setTransfers] = useState<StockTransfer[]>([])
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [warehouses, setWarehouses] = useState<WarehouseWithBranch[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [creating, setCreating] = useState(false)
  const [fromBranchId, setFromBranchId] = useState('')
  const [toBranchId, setToBranchId] = useState('')
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<LineDraft[]>([emptyLine()])

  const [action, setAction] = useState<{ kind: 'send' | 'receive'; transfer: StockTransfer } | null>(null)
  const [warehouseId, setWarehouseId] = useState('')
  const [receiveLines, setReceiveLines] = useState<ReceiveLine[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await purchaseApi.transfers.list()
      setTransfers(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat transfer.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    purchaseApi.branches.list().then((response) => {
      setBranches(response.data)
      setFromBranchId((current) => current || (response.data[0] ? String(response.data[0].id) : ''))
      setToBranchId((current) => current || (response.data[1] ? String(response.data[1].id) : ''))
    }).catch(() => setBranches([]))
    inventoryApi.warehouses.list().then((response) => setWarehouses(response.data as WarehouseWithBranch[])).catch(() => setWarehouses([]))
    inventoryApi.items.list({ perPage: 100 }).then((response) => setItems(response.data)).catch(() => setItems([]))
  }, [load])

  const warehousesFor = (branchId: number) =>
    warehouses.filter((warehouse) => warehouse.branch_id === branchId)

  const openSend = (transfer: StockTransfer) => {
    const list = warehousesFor(transfer.from_branch_id)
    setWarehouseId(list[0] ? String(list[0].id) : '')
    setError(null)
    setAction({ kind: 'send', transfer })
  }

  const openReceive = (transfer: StockTransfer) => {
    const list = warehousesFor(transfer.to_branch_id)
    setWarehouseId(list[0] ? String(list[0].id) : '')
    setReceiveLines(
      (transfer.items ?? [])
        .filter((item) => item.qty - item.received_qty > 0.0001)
        .map((item) => ({
          id: item.id,
          name: item.item?.name ?? `Item #${item.inventory_item_id}`,
          uom: item.item?.base_uom ?? '',
          remaining: item.qty - item.received_qty,
          qty: String(item.qty - item.received_qty),
        })),
    )
    setError(null)
    setAction({ kind: 'receive', transfer })
  }

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validLines = lines.filter((line) => line.inventory_item_id && Number(line.qty) > 0)

    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId || validLines.length === 0) {
      setError('Pilih cabang asal/tujuan berbeda dan isi minimal satu item.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      await purchaseApi.transfers.create({
        from_branch_id: Number(fromBranchId),
        to_branch_id: Number(toBranchId),
        note: note.trim() || null,
        items: validLines.map((line) => ({
          inventory_item_id: Number(line.inventory_item_id),
          qty: Number(line.qty),
        })),
      })
      setToast('Transfer dibuat')
      setCreating(false)
      setLines([emptyLine()])
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat transfer.')
    } finally {
      setBusy(false)
    }
  }

  const runAction = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    if (!action) return

    if (!warehouseId) {
      setError('Pilih gudang terlebih dahulu.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      if (action.kind === 'send') {
        await purchaseApi.transfers.send(action.transfer.id, Number(warehouseId))
        setToast('Transfer dikirim, stok keluar dicatat')
      } else {
        await purchaseApi.transfers.receive(
          action.transfer.id,
          Number(warehouseId),
          receiveLines
            .filter((line) => Number(line.qty) > 0)
            .map((line) => ({ stock_transfer_item_id: line.id, received_qty: Number(line.qty) })),
        )
        setToast('Transfer diterima, stok masuk dicatat')
      }
      setAction(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aksi transfer gagal.')
    } finally {
      setBusy(false)
    }
  }

  const cancel = async (transfer: StockTransfer) => {
    if (!window.confirm(`Batalkan transfer ${transfer.code}?`)) return
    setBusy(true)
    try {
      await purchaseApi.transfers.cancel(transfer.id)
      setToast('Transfer dibatalkan')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membatalkan transfer.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<StockTransfer, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode transfer',
        cell: ({ row }) => <span className="inv-mono strong">{row.original.code}</span>,
      },
      {
        id: 'route',
        header: 'Rute',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="pur-route">
            {row.original.from_branch ?? '—'} <span>→</span> {row.original.to_branch ?? '—'}
          </span>
        ),
      },
      {
        id: 'items',
        header: 'Item',
        enableSorting: false,
        cell: ({ row }) => `${row.original.items?.length ?? 0} baris`,
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => <TransferPill status={row.original.status} />,
      },
      {
        id: 'date',
        header: 'Dibuat / dikirim',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="pur-route">
            {dateLabel(row.original.created_at)} · {row.original.sent_at ? dateLabel(row.original.sent_at) : '—'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-actions">
            {row.original.status === 'draft' && (
              <>
                <button type="button" className="btn-ghost inv-btn-sm" onClick={() => void cancel(row.original)}>
                  Batal
                </button>
                <button type="button" className="btn-primary inv-btn-sm" onClick={() => openSend(row.original)}>
                  Kirim
                </button>
              </>
            )}
            {row.original.status === 'in_transit' && (
              <button type="button" className="btn-primary inv-btn-sm" onClick={() => openReceive(row.original)}>
                Terima
              </button>
            )}
          </div>
        ),
      },
    ],
    [warehouses],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Transfer antar cabang</h1>
          <p>Kirim stok dari gudang cabang asal, terima di gudang cabang tujuan.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setCreating(true)}>
          Buat transfer
        </button>
      </div>

      <PurchaseTabs />

      {error && !creating && !action && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
          rowNumber
          columns={columns}
          data={transfers}
          loading={loading}
          emptyText="Belum ada transfer antar cabang."
        />

      {creating && (
        <Drawer title="Buat transfer" subtitle="Stok baru berkurang setelah tombol Kirim." onClose={() => setCreating(false)} size="lg">
          <form onSubmit={create}>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="pur-grid-2">
              <div className="inv-field">
                <label htmlFor="trf-from">Dari cabang</label>
                <Select id="trf-from" value={fromBranchId} onChange={(event) => setFromBranchId(event.target.value)}>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="inv-field">
                <label htmlFor="trf-to">Ke cabang</label>
                <Select id="trf-to" value={toBranchId} onChange={(event) => setToBranchId(event.target.value)}>
                  <option value="">Pilih cabang…</option>
                  {branches
                    .filter((branch) => String(branch.id) !== fromBranchId)
                    .map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                </Select>
              </div>
            </div>

            <div className="inv-field">
              <label>Item transfer</label>
              <ItemsEditor lines={lines} items={items} onChange={setLines} withPrice={false} />
            </div>

            <div className="inv-field">
              <label htmlFor="trf-note">Catatan (opsional)</label>
              <textarea id="trf-note" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>

            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={() => setCreating(false)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                Simpan transfer
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {action && (
        <Drawer
          title={action.kind === 'send' ? 'Kirim transfer' : 'Terima transfer'}
          subtitle={`${action.transfer.code} · ${action.transfer.from_branch} → ${action.transfer.to_branch}`}
          onClose={() => setAction(null)}
        >
          <form onSubmit={runAction}>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="inv-field">
              <label htmlFor="trf-warehouse">
                {action.kind === 'send' ? 'Gudang asal' : 'Gudang tujuan'}
              </label>
              <Select
                id="trf-warehouse"
                required
                value={warehouseId}
                onChange={(event) => setWarehouseId(event.target.value)}
              >
                <option value="">Pilih gudang…</option>
                {warehousesFor(
                  action.kind === 'send' ? action.transfer.from_branch_id : action.transfer.to_branch_id,
                ).map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.code} · {warehouse.name}
                  </option>
                ))}
              </Select>
            </div>

            {action.kind === 'receive' && (
              <table className="table pur-receive-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Sisa</th>
                    <th>Qty diterima</th>
                  </tr>
                </thead>
                <tbody>
                  {receiveLines.map((line, index) => (
                    <tr key={line.id}>
                      <td>
                        {line.name} {line.uom && <small className="inv-muted">({line.uom})</small>}
                      </td>
                      <td>{line.remaining}</td>
                      <td>
                        <input
                          className="pur-inline-input"
                          inputMode="decimal"
                          value={line.qty}
                          onChange={(event) =>
                            setReceiveLines((current) =>
                              current.map((entry, i) =>
                                i === index ? { ...entry, qty: event.target.value } : entry,
                              ),
                            )
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={() => setAction(null)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {action.kind === 'send' ? 'Kirim sekarang' : 'Konfirmasi terima'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <LoadingOverlay show={busy} label="Memproses transfer…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
