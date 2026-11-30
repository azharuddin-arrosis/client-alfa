import type { InventoryItem } from '../../../../lib/inventory'
import { rupiah } from '../../../../lib/format'
import type { PurchaseStatus, TransferStatus } from '../../../../lib/purchase'
import { Select } from '../../../../components/Select'

export interface LineDraft {
  key: string
  inventory_item_id: string
  qty: string
  uom: string
  unit_price: string
}

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`

export const emptyLine = (): LineDraft => ({
  key: newKey(),
  inventory_item_id: '',
  qty: '',
  uom: '',
  unit_price: '',
})

export function ItemsEditor({
  lines,
  items,
  onChange,
  withPrice = true,
}: {
  lines: LineDraft[]
  items: InventoryItem[]
  onChange: (lines: LineDraft[]) => void
  withPrice?: boolean
}) {
  const update = (key: string, patch: Partial<LineDraft>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)))

  const total = lines.reduce(
    (sum, line) => sum + (Number(line.qty) || 0) * (Number(line.unit_price) || 0),
    0,
  )

  return (
    <div className="pur-lines">
      <div className={`pur-line pur-line-head ${withPrice ? '' : 'is-no-price'}`}>
        <span>Item</span>
        <span>Qty</span>
        {withPrice && <span>Harga satuan</span>}
        {withPrice && <span>Subtotal</span>}
        <span />
      </div>

      {lines.map((line) => {
        const item = items.find((entry) => String(entry.id) === line.inventory_item_id)

        return (
          <div key={line.key} className={`pur-line ${withPrice ? '' : 'is-no-price'}`}>
            <Select
              value={line.inventory_item_id}
              onChange={(event) => {
                const next = items.find((entry) => String(entry.id) === event.target.value)
                update(line.key, {
                  inventory_item_id: event.target.value,
                  uom: next?.base_uom ?? line.uom,
                  unit_price: line.unit_price || String(next?.average_cost ?? ''),
                })
              }}
            >
              <option value="">Pilih item…</option>
              {items.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.code} · {entry.name}
                </option>
              ))}
            </Select>
            <div className="pur-qty">
              <input
                inputMode="decimal"
                value={line.qty}
                onChange={(event) => update(line.key, { qty: event.target.value })}
                placeholder="0"
              />
              <small>{item?.base_uom ?? (line.uom || '—')}</small>
            </div>
            {withPrice && (
              <input
                inputMode="numeric"
                value={line.unit_price}
                onChange={(event) => update(line.key, { unit_price: event.target.value })}
                placeholder="0"
              />
            )}
            {withPrice && (
              <span className="pur-line-total">
                {rupiah((Number(line.qty) || 0) * (Number(line.unit_price) || 0))}
              </span>
            )}
            <button
              type="button"
              className="icon-btn icon-btn-light"
              onClick={() => onChange(lines.filter((entry) => entry.key !== line.key))}
              aria-label="Hapus baris"
            >
              ×
            </button>
          </div>
        )
      })}

      <div className="pur-lines-foot">
        <button type="button" className="btn-ghost inv-btn-sm" onClick={() => onChange([...lines, emptyLine()])}>
          + Tambah baris
        </button>
        {withPrice && <strong>Subtotal {rupiah(total)}</strong>}
      </div>
    </div>
  )
}

const PO_TONE: Record<PurchaseStatus, string> = {
  draft: 'neutral',
  submitted: 'warn',
  approved: 'ok',
  received: 'ok',
  cancelled: 'danger',
}

const PO_LABEL: Record<PurchaseStatus, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  approved: 'Disetujui',
  received: 'Diterima',
  cancelled: 'Dibatalkan',
}

export function PurchasePill({ status }: { status: PurchaseStatus }) {
  return <span className={`pill ${PO_TONE[status]}`}>{PO_LABEL[status]}</span>
}

const TRANSFER_TONE: Record<TransferStatus, string> = {
  draft: 'neutral',
  in_transit: 'warn',
  received: 'ok',
  cancelled: 'danger',
}

const TRANSFER_LABEL: Record<TransferStatus, string> = {
  draft: 'Draft',
  in_transit: 'Dalam perjalanan',
  received: 'Diterima',
  cancelled: 'Dibatalkan',
}

export function TransferPill({ status }: { status: TransferStatus }) {
  return <span className={`pill ${TRANSFER_TONE[status]}`}>{TRANSFER_LABEL[status]}</span>
}

export const today = () => new Date().toISOString().slice(0, 10)

export const dateLabel = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
