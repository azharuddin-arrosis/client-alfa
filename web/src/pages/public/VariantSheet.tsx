import { useMemo, useState } from 'react'
import { Sheet } from './Sheet'
import {
  formatRupiah,
  unitPriceOf,
  variantGroupsOf,
  variantLabelOf,
} from '../../lib/publicOrder'
import type { CartLine, PublicMenuItem } from '../../lib/publicOrder'

interface VariantSheetProps {
  item: PublicMenuItem | null
  onClose: () => void
  onAdd: (line: CartLine) => void
}

const defaultSelection = (item: PublicMenuItem): Record<number, number[]> => {
  const selection: Record<number, number[]> = {}
  for (const group of variantGroupsOf(item)) {
    const defaults = group.options.filter((option) => option.is_default).map((option) => option.id)
    selection[group.id] = defaults.slice(0, Math.max(group.max_select, 1))
  }
  return selection
}

export function VariantSheet({ item, onClose, onAdd }: VariantSheetProps) {
  if (!item) return null

  return <VariantSheetInner key={item.id} item={item} onClose={onClose} onAdd={onAdd} />
}

function VariantSheetInner({ item, onClose, onAdd }: Omit<VariantSheetProps, 'item'> & { item: PublicMenuItem }) {
  const groups = variantGroupsOf(item)
  const [selection, setSelection] = useState<Record<number, number[]>>(() => defaultSelection(item))
  const [qty, setQty] = useState(1)
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)

  const optionIds = useMemo(() => Object.values(selection).flat(), [selection])
  const unitPrice = useMemo(() => unitPriceOf(item, optionIds), [item, optionIds])

  const missing = groups.filter((group) => {
    if (!group.required) return false
    const min = Math.max(group.min_select, 1)
    return (selection[group.id]?.length ?? 0) < min
  })

  const toggle = (groupId: number, optionId: number, maxSelect: number) => {
    setTouched(true)
    setSelection((current) => {
      const picked = current[groupId] ?? []
      if (maxSelect === 1) {
        return { ...current, [groupId]: picked[0] === optionId ? [] : [optionId] }
      }
      if (picked.includes(optionId)) {
        return { ...current, [groupId]: picked.filter((id) => id !== optionId) }
      }
      if (picked.length >= maxSelect) return current
      return { ...current, [groupId]: [...picked, optionId] }
    })
  }

  const submit = () => {
    if (missing.length > 0) {
      setTouched(true)
      return
    }
    onAdd({
      key: `${item.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      item,
      qty,
      note: note.trim(),
      optionIds,
      optionLabel: variantLabelOf(optionIds, item),
      unitPrice,
    })
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      eyebrow="Atur pesanan"
      title={item.name}
      footer={
        <button type="button" className="po-btn po-btn-primary po-btn-block" onClick={submit}>
          Tambah · {formatRupiah(unitPrice * qty)}
        </button>
      }
    >
      <div className="po-variant-item">
        {item.image && <img src={item.image} alt="" loading="lazy" />}
        <div>
          <p className="po-variant-price">
            {formatRupiah(item.price_final)}
            {item.promo_label && item.price_final < item.price && (
              <s>{formatRupiah(item.price)}</s>
            )}
          </p>
          {item.description && <p className="po-muted">{item.description}</p>}
        </div>
      </div>

      {groups.map((group) => {
        const picked = selection[group.id] ?? []
        const min = Math.max(group.min_select, 1)
        const isMissing = touched && group.required && picked.length < min

        return (
          <fieldset key={group.id} className={`po-variant-group${isMissing ? ' is-invalid' : ''}`}>
            <legend>
              {group.name}
              <span className="po-variant-rule">
                {group.required ? 'Wajib' : 'Opsional'}
                {group.max_select > 1 ? ` · maks ${group.max_select}` : ''}
              </span>
            </legend>
            {group.options.map((option) => {
              const active = picked.includes(option.id)
              return (
                <label key={option.id} className={`po-option${active ? ' is-active' : ''}`}>
                  <input
                    type={group.max_select === 1 ? 'radio' : 'checkbox'}
                    name={`group-${group.id}`}
                    checked={active}
                    onChange={() => toggle(group.id, option.id, group.max_select)}
                  />
                  <span className="po-option-name">{option.name}</span>
                  {option.price_delta !== 0 && (
                    <span className="po-option-delta">
                      {option.price_delta > 0 ? '+' : '−'}
                      {formatRupiah(Math.abs(option.price_delta))}
                    </span>
                  )}
                </label>
              )
            })}
            {isMissing && <p className="po-error">Pilih minimal {min} {group.name.toLowerCase()}.</p>}
          </fieldset>
        )
      })}

      <div className="po-qty-row">
        <span>Jumlah</span>
        <div className="po-stepper">
          <button
            type="button"
            onClick={() => setQty((value) => Math.max(1, value - 1))}
            disabled={qty <= 1}
            aria-label="Kurangi jumlah"
          >
            −
          </button>
          <output aria-live="polite">{qty}</output>
          <button
            type="button"
            onClick={() => setQty((value) => Math.min(99, value + 1))}
            aria-label="Tambah jumlah"
          >
            +
          </button>
        </div>
      </div>

      <label className="po-field">
        <span>Catatan (opsional)</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Contoh: tanpa sambal, nasi setengah"
          maxLength={200}
          rows={2}
          data-autofocus
        />
      </label>
    </Sheet>
  )
}
