import { useMemo, useState } from 'react'
import { Sheet } from './Sheet'
import {
  cartLineTotal,
  cartSubtotal,
  createPublicOrder,
  formatRupiah,
  isValidPhone,
  orderTypeLabel,
  saveOrderToken,
} from '../../lib/publicOrder'
import type {
  CartLine,
  CreatePublicOrderPayload,
  PublicOrderChannel,
  PublicOrderType,
} from '../../lib/publicOrder'

interface CheckoutSheetProps {
  open: boolean
  onClose: () => void
  cart: CartLine[]
  onQtyChange: (key: string, delta: number) => void
  onRemove: (key: string) => void
  branchId: number
  tableCode: string
  channel: PublicOrderChannel
  orderType: PublicOrderType
  onOrderTypeChange: (type: PublicOrderType) => void
  onSubmitted: (token: string) => void
}

export function CheckoutSheet({
  open,
  onClose,
  cart,
  onQtyChange,
  onRemove,
  branchId,
  tableCode,
  channel,
  orderType,
  onOrderTypeChange,
  onSubmitted,
}: CheckoutSheetProps) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [note, setNote] = useState('')
  const [touched, setTouched] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const subtotal = useMemo(() => cartSubtotal(cart), [cart])
  const isDelivery = orderType === 'delivery'

  const nameError = touched && name.trim().length < 2
  const phoneError = touched && !isValidPhone(phone)
  const addressError = touched && isDelivery && address.trim().length < 6

  const valid =
    name.trim().length >= 2 && isValidPhone(phone) && (!isDelivery || address.trim().length >= 6)

  const submit = async () => {
    setTouched(true)
    setError(null)
    if (!valid || cart.length === 0 || submitting) return

    const itemNote = note.trim()

    const payload: CreatePublicOrderPayload = {
      branch_id: branchId,
      table_code: tableCode || undefined,
      channel,
      name: name.trim(),
      phone: phone.trim(),
      type: orderType,
      items: cart.map((line) => ({
        menu_item_id: line.item.id,
        qty: line.qty,
        note: [line.note, itemNote].filter(Boolean).join(' · ').slice(0, 200) || undefined,
        variant_option_ids: line.optionIds.length > 0 ? line.optionIds : undefined,
      })),
      address: isDelivery ? address.trim() : undefined,
      scheduled_at: isDelivery && scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
    }

    setSubmitting(true)
    try {
      const order = await createPublicOrder(payload)
      saveOrderToken(order.token)
      onSubmitted(order.token)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Pesanan gagal dibuat.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      eyebrow="Langkah terakhir"
      title="Data pemesan"
      footer={
        <button
          type="button"
          className="po-btn po-btn-primary po-btn-block"
          onClick={() => void submit()}
          disabled={submitting || cart.length === 0}
        >
          {submitting ? 'Mengirim pesanan…' : `Kirim pesanan · ${formatRupiah(subtotal)}`}
        </button>
      }
    >
      {channel === 'online' && (
        <div className="po-field">
          <span>Jenis pesanan</span>
          <div className="po-segmented">
            {(['dine_in', 'takeaway', 'delivery'] as PublicOrderType[]).map((type) => (
              <button
                key={type}
                type="button"
                className={orderType === type ? 'is-active' : ''}
                aria-pressed={orderType === type}
                onClick={() => onOrderTypeChange(type)}
              >
                {orderTypeLabel[type]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="po-summary">
        <p className="po-eyebrow">Ringkasan</p>
        {cart.length === 0 && <p className="po-muted">Keranjang kosong.</p>}
        {cart.map((line) => (
          <div key={line.key} className="po-summary-line">
            <div className="po-summary-main">
              <strong>{line.item.name}</strong>
              {line.optionLabel && <span className="po-muted">{line.optionLabel}</span>}
              {line.note && <span className="po-muted">“{line.note}”</span>}
              <div className="po-stepper po-stepper-sm">
                <button
                  type="button"
                  onClick={() => onQtyChange(line.key, -1)}
                  aria-label={`Kurangi ${line.item.name}`}
                >
                  −
                </button>
                <output>{line.qty}</output>
                <button
                  type="button"
                  onClick={() => onQtyChange(line.key, 1)}
                  aria-label={`Tambah ${line.item.name}`}
                >
                  +
                </button>
              </div>
            </div>
            <div className="po-summary-side">
              <span className="po-numeric">{formatRupiah(cartLineTotal(line))}</span>
              <button type="button" className="po-link" onClick={() => onRemove(line.key)}>
                Hapus
              </button>
            </div>
          </div>
        ))}
        <div className="po-summary-total">
          <span>Subtotal</span>
          <strong className="po-numeric">{formatRupiah(subtotal)}</strong>
        </div>
        <p className="po-hint">Pajak & biaya layanan dihitung saat pesanan dibuat.</p>
      </div>

      <label className={`po-field${nameError ? ' is-invalid' : ''}`}>
        <span>Nama pemesan *</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nama lengkap"
          maxLength={100}
          autoComplete="name"
          data-autofocus
        />
        {nameError && <em className="po-error">Nama minimal 2 karakter.</em>}
      </label>

      <label className={`po-field${phoneError ? ' is-invalid' : ''}`}>
        <span>Nomor HP *</span>
        <input
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="08xx xxxx xxxx"
          inputMode="tel"
          autoComplete="tel"
          maxLength={30}
        />
        {phoneError && <em className="po-error">Masukkan nomor HP yang valid (min. 6 digit).</em>}
      </label>

      {isDelivery && (
        <>
          <label className={`po-field${addressError ? ' is-invalid' : ''}`}>
            <span>Alamat pengantaran *</span>
            <textarea
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="Nama jalan, nomor rumah, patokan"
              rows={3}
              maxLength={300}
            />
            {addressError && <em className="po-error">Alamat minimal 6 karakter.</em>}
          </label>

          <label className="po-field">
            <span>Jadwal diantar (opsional)</span>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
            />
          </label>
        </>
      )}

      <label className="po-field">
        <span>Catatan pesanan (opsional)</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Alergi, permintaan khusus, dll."
          rows={2}
          maxLength={150}
        />
      </label>

      {error && <p className="po-error po-error-box">{error}</p>}
    </Sheet>
  )
}
