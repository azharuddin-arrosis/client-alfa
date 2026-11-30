import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { Drawer } from '../../../../components/Drawer'
import { Toast } from '../../../../components/Toast'
import { rupiah } from '../../../../lib/format'
import { inventoryApi } from '../../../../lib/inventory'
import type { Warehouse } from '../../../../lib/inventory'
import { purchaseApi } from '../../../../lib/purchase'
import type { PurchaseOrder } from '../../../../lib/purchase'
import { PurchasePill, dateLabel } from './shared'
import { Select } from '../../../../components/Select'
import '../purchase.css'

interface ReceiveLine {
  inventory_item_id: number
  name: string
  uom: string
  remaining: number
  qty: string
  unit_cost: string
  expiry_date: string
}

export function PurchaseDetailPage() {
  const { id } = useParams()
  const orderId = Number(id)

  const [order, setOrder] = useState<PurchaseOrder | null>(null)
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [receiving, setReceiving] = useState(false)
  const [warehouseId, setWarehouseId] = useState('')
  const [receivedAt, setReceivedAt] = useState(new Date().toISOString().slice(0, 10))
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<ReceiveLine[]>([])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await purchaseApi.orders.get(orderId)
      setOrder(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat PO.')
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    void load()
    inventoryApi.warehouses.list().then((response) => {
      setWarehouses(response.data)
      setWarehouseId((current) => current || (response.data[0] ? String(response.data[0].id) : ''))
    }).catch(() => setWarehouses([]))
  }, [load])

  const openReceive = () => {
    if (!order?.items) return
    setLines(
      order.items
        .filter((item) => item.qty - item.received_qty > 0.0001)
        .map((item) => ({
          inventory_item_id: item.inventory_item_id,
          name: item.item?.name ?? `Item #${item.inventory_item_id}`,
          uom: item.item?.base_uom ?? item.uom,
          remaining: item.qty - item.received_qty,
          qty: String(item.qty - item.received_qty),
          unit_cost: String(item.unit_price),
          expiry_date: '',
        })),
    )
    setNote('')
    setError(null)
    setReceiving(true)
  }

  const runAction = async (action: 'submit' | 'approve' | 'cancel') => {
    if (!order) return
    setBusy(true)
    setError(null)
    try {
      const response =
        action === 'submit'
          ? await purchaseApi.orders.submit(order.id)
          : action === 'approve'
            ? await purchaseApi.orders.approve(order.id)
            : await purchaseApi.orders.cancel(order.id)
      setOrder(response.data)
      setToast(
        action === 'submit' ? 'PO diajukan' : action === 'approve' ? 'PO disetujui' : 'PO dibatalkan',
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aksi gagal diproses.')
    } finally {
      setBusy(false)
    }
  }

  const receive = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!order) return

    const payload = lines
      .filter((line) => Number(line.qty) > 0)
      .map((line) => ({
        inventory_item_id: line.inventory_item_id,
        qty: Number(line.qty),
        unit_cost: Number(line.unit_cost) || 0,
        expiry_date: line.expiry_date || null,
      }))

    if (!warehouseId || payload.length === 0) {
      setError('Pilih gudang dan isi qty diterima.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      const response = await purchaseApi.orders.receive(order.id, {
        warehouse_id: Number(warehouseId),
        received_at: receivedAt,
        note: note.trim() || undefined,
        items: payload,
      })
      setOrder(response.data)
      setReceiving(false)
      setToast('Penerimaan tercatat, stok bertambah')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menerima PO.')
    } finally {
      setBusy(false)
    }
  }

  const totalRemaining = useMemo(
    () => order?.items?.reduce((sum, item) => sum + Math.max(0, item.qty - item.received_qty), 0) ?? 0,
    [order],
  )

  if (loading) return <LoadingOverlay show label="Memuat PO…" />
  if (!order) {
    return (
      <div className="page-head">
        <div>
          <Link to="/admin/inventory/purchase" className="back-link">
            ← Kembali ke daftar PO
          </Link>
          <h1>PO tidak ditemukan</h1>
          <p>{error ?? 'Data tidak tersedia.'}</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory/purchase" className="back-link">
            ← Kembali ke daftar PO
          </Link>
          <h1>{order.code}</h1>
          <p>
            {order.supplier?.name ?? 'Supplier'} · {dateLabel(order.order_date)} ·{' '}
            {order.branch?.name ?? 'Cabang'}
          </p>
        </div>
        <div className="pur-head-actions">
          <PurchasePill status={order.status} />
          {order.status === 'draft' && (
            <>
              <button type="button" className="btn-ghost" onClick={() => void runAction('cancel')}>
                Batalkan
              </button>
              <button type="button" className="btn-primary" onClick={() => void runAction('submit')}>
                Ajukan
              </button>
            </>
          )}
          {(order.status === 'submitted' || order.status === 'draft') && (
            <button type="button" className="btn-primary" onClick={() => void runAction('approve')}>
              Setujui
            </button>
          )}
          {(order.status === 'approved' || order.status === 'submitted') && totalRemaining > 0 && (
            <button type="button" className="btn-primary" onClick={openReceive}>
              Terima barang
            </button>
          )}
        </div>
      </div>

      {error && !receiving && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card pur-card">
        <div className="pur-summary">
          <div>
            <span>Supplier</span>
            <strong>{order.supplier?.name ?? '—'}</strong>
          </div>
          <div>
            <span>Perkiraan datang</span>
            <strong>{dateLabel(order.expected_date)}</strong>
          </div>
          <div>
            <span>Subtotal</span>
            <strong>{rupiah(order.subtotal)}</strong>
          </div>
          <div>
            <span>Pajak</span>
            <strong>{rupiah(order.tax_total)}</strong>
          </div>
          <div>
            <span>Total</span>
            <strong>{rupiah(order.total)}</strong>
          </div>
        </div>
        {order.note && <p className="pur-note">{order.note}</p>}
      </section>

      <section className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty PO</th>
              <th>Diterima</th>
              <th>Harga</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {(order.items ?? []).map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="inv-cell">
                    <span className="strong">{item.item?.name ?? `Item #${item.inventory_item_id}`}</span>
                    <small>{item.item?.code ?? '—'}</small>
                  </div>
                </td>
                <td>
                  {item.qty} {item.uom}
                </td>
                <td>
                  <span className={`pill ${item.received_qty >= item.qty ? 'ok' : 'neutral'}`}>
                    {item.received_qty} / {item.qty}
                  </span>
                </td>
                <td>{rupiah(item.unit_price)}</td>
                <td className="inv-num strong">{rupiah(item.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {receiving && (
        <Drawer title="Terima barang" subtitle={order.code} onClose={() => setReceiving(false)} size="lg">
          <form onSubmit={receive}>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="pur-grid-2">
              <div className="inv-field">
                <label htmlFor="recv-warehouse">Gudang penerima</label>
                <Select
                  id="recv-warehouse"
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
              <div className="inv-field">
                <label htmlFor="recv-date">Tanggal terima</label>
                <input
                  id="recv-date"
                  type="date"
                  required
                  value={receivedAt}
                  onChange={(event) => setReceivedAt(event.target.value)}
                />
              </div>
            </div>

            <table className="table pur-receive-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Sisa PO</th>
                  <th>Qty diterima</th>
                  <th>Harga satuan</th>
                  <th>Kedaluwarsa</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={line.inventory_item_id}>
                    <td>
                      {line.name} <small className="inv-muted">({line.uom})</small>
                    </td>
                    <td>{line.remaining}</td>
                    <td>
                      <input
                        className="pur-inline-input"
                        inputMode="decimal"
                        value={line.qty}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((entry, i) =>
                              i === index ? { ...entry, qty: event.target.value } : entry,
                            ),
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="pur-inline-input"
                        inputMode="numeric"
                        value={line.unit_cost}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((entry, i) =>
                              i === index ? { ...entry, unit_cost: event.target.value } : entry,
                            ),
                          )
                        }
                      />
                    </td>
                    <td>
                      <input
                        className="pur-inline-input"
                        type="date"
                        value={line.expiry_date}
                        onChange={(event) =>
                          setLines((current) =>
                            current.map((entry, i) =>
                              i === index ? { ...entry, expiry_date: event.target.value } : entry,
                            ),
                          )
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="inv-field">
              <label htmlFor="recv-note">Catatan (opsional)</label>
              <input id="recv-note" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>

            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={() => setReceiving(false)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                Simpan penerimaan
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <LoadingOverlay show={busy} label="Memproses…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
