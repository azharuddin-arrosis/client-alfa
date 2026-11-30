import { useState } from 'react'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { rupiah } from '../lib/format'
import type { OrderSplit } from '../lib/menu'

export interface SplitLine {
  key: string
  menuId: number
  /** ID order_item dari server; dipakai endpoint split. */
  orderItemId?: number
  name: string
  price: number
  qty: number
}

export interface SplitDraft {
  type: 'item' | 'seat' | 'custom'
  label: string
  amount: number
  items?: { item_id: number; qty: number }[]
  seats?: { seat_no: number; label: string }[]
  custom?: { label: string; amount: number }[]
}

interface Props {
  lines: SplitLine[]
  grandTotal: number
  existing: OrderSplit[]
  busy: boolean
  onClose: () => void
  onSave: (drafts: SplitDraft[]) => Promise<void>
}

const tabs = [
  { id: 'item', label: 'Per item' },
  { id: 'seat', label: 'Per orang / seat' },
  { id: 'custom', label: 'Custom' },
] as const

type Tab = (typeof tabs)[number]['id']

export function SplitBillModal({ lines, grandTotal, existing, busy, onClose, onSave }: Props) {
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0)
  const factor = subtotal > 0 ? grandTotal / subtotal : 1

  const [tab, setTab] = useState<Tab>('item')
  const [drafts, setDrafts] = useState<SplitDraft[]>([])
  const [left, setLeft] = useState<Record<string, number>>(
    () => Object.fromEntries(lines.map((line) => [line.key, line.qty])),
  )
  const [picked, setPicked] = useState<Record<string, number>>(
    () => Object.fromEntries(lines.map((line) => [line.key, 1])),
  )
  const [seatLabel, setSeatLabel] = useState('Tamu 1')
  const [customLabel, setCustomLabel] = useState('')
  const [customAmount, setCustomAmount] = useState('')

  const allocated = drafts.reduce((sum, draft) => sum + draft.amount, 0)
  const remaining = grandTotal - allocated
  const anyLeft = lines.some((line) => (left[line.key] ?? 0) > 0)

  const pickQty = (line: SplitLine, value: number) =>
    setPicked((current) => ({
      ...current,
      [line.key]: Math.min(left[line.key] ?? 0, Math.max(1, value)),
    }))

  const addItemDraft = () => {
    const items = lines
      .map((line) => {
        const qty = Math.min(picked[line.key] ?? 0, left[line.key] ?? 0)
        return qty > 0 ? { line, qty } : null
      })
      .filter((entry): entry is { line: SplitLine; qty: number } => entry !== null)

    if (items.length === 0) return

    const amount = Math.round(items.reduce((sum, entry) => sum + entry.line.price * entry.qty, 0) * factor)

    setDrafts((current) => [
      ...current,
      {
        type: 'item',
        label: `Split ${current.length + 1} · ${items[0].line.name}${items.length > 1 ? ' +' + (items.length - 1) : ''}`,
        amount,
        items: items.map((entry) => ({ item_id: entry.line.orderItemId ?? entry.line.menuId, qty: entry.qty })),
      },
    ])

    setLeft((current) => {
      const next = { ...current }
      items.forEach((entry) => {
        next[entry.line.key] = (next[entry.line.key] ?? 0) - entry.qty
      })
      return next
    })
  }

  const addSeatDraft = () => {
    const label = seatLabel.trim()
    if (!label) return

    const items = lines
      .filter((line) => (left[line.key] ?? 0) > 0 && (picked[line.key] ?? 0) > 0)
      .map((line) => ({ line, qty: left[line.key] ?? 0 }))

    if (items.length === 0) return

    const seatNo = drafts.filter((draft) => draft.type === 'seat').length + 1
    const amount = Math.round(items.reduce((sum, entry) => sum + entry.line.price * entry.qty, 0) * factor)

    setDrafts((current) => [
      ...current,
      {
        type: 'seat',
        label,
        amount,
        seats: [{ seat_no: seatNo, label }],
        items: items.map((entry) => ({ item_id: entry.line.orderItemId ?? entry.line.menuId, qty: entry.qty })),
      },
    ])

    setLeft((current) => {
      const next = { ...current }
      items.forEach((entry) => {
        next[entry.line.key] = 0
      })
      return next
    })
    setSeatLabel(`Tamu ${seatNo + 1}`)
  }

  const addCustomDraft = () => {
    const label = customLabel.trim()
    const amount = Number(customAmount.replace(/\D/g, '') || 0)
    if (!label || amount <= 0) return

    setDrafts((current) => [
      ...current,
      { type: 'custom', label, amount, custom: [{ label, amount }] },
    ])
    setCustomLabel('')
    setCustomAmount('')
  }

  return (
    <Modal
      title="Split bill"
      subtitle={`Total ${rupiah(grandTotal)} · ${existing.length} split tersimpan`}
      onClose={onClose}
      size="lg"
    >
      <div className="split-tabs" role="tablist" aria-label="Jenis split">
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className={`split-tab ${tab === entry.id ? 'is-active' : ''}`}
            onClick={() => setTab(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {tab === 'item' && (
        <div className="split-pane">
          {!anyLeft && (
            <p className="split-hint">Semua item sudah terbagi. Simpan untuk mengirim split.</p>
          )}
          {lines.map((line) => (
            <div className="split-row" key={line.key}>
              <div className="split-row-main">
                <strong>{line.name}</strong>
                <small>
                  {rupiah(line.price)} · sisa {left[line.key] ?? 0} dari {line.qty}
                </small>
              </div>
              <div className="qty-row">
                <button
                  type="button"
                  className="qty-btn"
                  disabled={(left[line.key] ?? 0) === 0}
                  onClick={() => pickQty(line, (picked[line.key] ?? 1) - 1)}
                  aria-label={`Kurangi ${line.name}`}
                >
                  <Icon name="minus" size={14} />
                </button>
                <span className="qty-value">{picked[line.key] ?? 0}</span>
                <button
                  type="button"
                  className="qty-btn"
                  disabled={(left[line.key] ?? 0) === 0}
                  onClick={() => pickQty(line, (picked[line.key] ?? 1) + 1)}
                  aria-label={`Tambah ${line.name}`}
                >
                  <Icon name="plus" size={14} />
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="btn-ghost split-add" onClick={addItemDraft} disabled={!anyLeft}>
            + Tambah split item
          </button>
        </div>
      )}

      {tab === 'seat' && (
        <div className="split-pane">
          <label className="field" style={{ marginBottom: 0 }}>
            <span className="split-hint">Label tamu</span>
            <input
              value={seatLabel}
              onChange={(event) => setSeatLabel(event.target.value)}
              placeholder="Nama / nomor tamu"
            />
          </label>
          <p className="split-hint">Centang item yang menjadi bagian tamu ini.</p>
          {lines.map((line) => (
            <label className="split-row" key={line.key}>
              <span className="split-row-main">
                <strong>{line.name}</strong>
                <small>sisa {left[line.key] ?? 0}</small>
              </span>
              <input
                type="checkbox"
                className="split-check"
                checked={(picked[line.key] ?? 0) > 0 && (left[line.key] ?? 0) > 0}
                disabled={(left[line.key] ?? 0) === 0}
                onChange={(event) =>
                  setPicked((current) => ({
                    ...current,
                    [line.key]: event.target.checked ? 1 : 0,
                  }))
                }
              />
            </label>
          ))}
          <button type="button" className="btn-ghost split-add" onClick={addSeatDraft} disabled={!seatLabel.trim()}>
            + Tambah split tamu
          </button>
        </div>
      )}

      {tab === 'custom' && (
        <div className="split-pane">
          <div className="split-grid">
            <label className="field" style={{ marginBottom: 0 }}>
              <span className="split-hint">Label</span>
              <input
                value={customLabel}
                onChange={(event) => setCustomLabel(event.target.value)}
                placeholder="mis. Patungan A"
              />
            </label>
            <label className="field" style={{ marginBottom: 0 }}>
              <span className="split-hint">Nominal</span>
              <input
                inputMode="numeric"
                value={customAmount}
                onChange={(event) => setCustomAmount(event.target.value.replace(/\D/g, ''))}
                placeholder="0"
              />
            </label>
          </div>
          <button type="button" className="btn-ghost split-add" onClick={addCustomDraft}>
            + Tambah split nominal
          </button>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="split-drafts">
          {drafts.map((draft, index) => (
            <div className="split-draft" key={`${draft.label}-${index}`}>
              <span>{draft.label}</span>
              <strong className="numeric">{rupiah(draft.amount)}</strong>
              <button
                type="button"
                aria-label={`Hapus ${draft.label}`}
                onClick={() => setDrafts((current) => current.filter((_, i) => i !== index))}
              >
                <Icon name="close" size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      {existing.length > 0 && (
        <p className="split-hint">
          Tersimpan:{' '}
          {existing.map((split) => `${split.label} ${rupiah(split.amount)}`).join(' · ')}
        </p>
      )}

      <div className="split-foot">
        <div className="split-remaining">
          <span>Sisa belum terbagi</span>
          <strong className={remaining < 0 ? 'is-over' : ''}>{rupiah(remaining)}</strong>
        </div>
        <div className="split-foot-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Batal
          </button>
          <button
            type="button"
            className="btn-pay"
            disabled={drafts.length === 0 || busy}
            onClick={() => void onSave(drafts)}
          >
            {busy ? 'Menyimpan…' : 'Simpan split'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
