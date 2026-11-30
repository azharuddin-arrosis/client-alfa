import { QrCode } from './QrCode'
import type { PosOrder } from '../lib/menu'

interface ThermalReceiptProps {
  order: PosOrder
  branchName?: string | null
  cashier?: string | null
  orderType?: string
  tableCode?: string | null
  guestCount?: number
  method?: string
  cashReceived?: number
  footerNote?: string
}

const METHOD_LABEL: Record<string, string> = {
  tunai: 'TUNAI',
  qris: 'QRIS',
  edc: 'KARTU / EDC',
  ewallet: 'E-WALLET',
}

const TYPE_LABEL: Record<string, string> = {
  dine_in: 'DINE IN',
  takeaway: 'TAKEAWAY',
  delivery: 'DELIVERY',
  drive_thru: 'DRIVE THRU',
}

const money = (value: number) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(value)

/**
 * Struk thermal 58mm (gaya printer nota).
 * Area ini yang dicetak saat window.print(); sisanya disembunyikan via CSS print.
 */
export function ThermalReceipt({
  order,
  branchName,
  cashier,
  orderType = 'dine_in',
  tableCode,
  guestCount,
  method,
  cashReceived,
  footerNote,
}: ThermalReceiptProps) {
  const paid = order.payments?.reduce((sum, payment) => sum + payment.amount, 0) ?? order.paid_total
  const change = order.payments?.reduce((sum, payment) => sum + payment.change_amount, 0) ?? 0
  const discount = (order.voucher_discount ?? 0) + (order.manual_discount ?? 0)
  const rounding = order.grand_total - (order.subtotal + order.service_total + order.tax_total - discount)
  const when = new Date()
  const date = when.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: '2-digit' })
  const time = when.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="thermal-receipt" id="thermal-receipt">
      <div className="tr-center tr-brand">SAJI</div>
      <div className="tr-center tr-sub">POS &amp; MANAJEMEN RESTO</div>
      {branchName && <div className="tr-center">{branchName}</div>}
      {cashier && <div className="tr-center">Kasir: {cashier}</div>}

      <div className="tr-divider" />

      <div className="tr-row">
        <span>{order.code}</span>
        <span>
          {date} {time}
        </span>
      </div>
      <div className="tr-row">
        <span>
          {TYPE_LABEL[orderType] ?? orderType}
          {tableCode ? ` · MEJA ${tableCode}` : ''}
        </span>
        <span>{guestCount ? `${guestCount} TAMU` : ''}</span>
      </div>

      <div className="tr-divider" />

      {(order.items ?? []).map((item) => (
        <div className="tr-item" key={item.id}>
          <div className="tr-row">
            <span>
              {item.qty} × {item.name}
            </span>
            <span>{money(item.unit_price * item.qty)}</span>
          </div>
          {item.variant_summary && <div className="tr-small"> {item.variant_summary}</div>}
        </div>
      ))}

      <div className="tr-divider" />

      <div className="tr-row">
        <span>Subtotal</span>
        <span>{money(order.subtotal)}</span>
      </div>
      {order.service_total > 0 && (
        <div className="tr-row">
          <span>Service</span>
          <span>{money(order.service_total)}</span>
        </div>
      )}
      {order.tax_total > 0 && (
        <div className="tr-row">
          <span>Pajak</span>
          <span>{money(order.tax_total)}</span>
        </div>
      )}
      {discount > 0 && (
        <div className="tr-row">
          <span>Diskon{order.voucher_code ? ` (${order.voucher_code})` : ''}</span>
          <span>-{money(discount)}</span>
        </div>
      )}
      {rounding !== 0 && (
        <div className="tr-row">
          <span>Pembulatan</span>
          <span>{money(rounding)}</span>
        </div>
      )}

      <div className="tr-divider tr-strong" />

      <div className="tr-row tr-total">
        <span>TOTAL</span>
        <span>{money(order.grand_total)}</span>
      </div>

      <div className="tr-row">
        <span>{METHOD_LABEL[method ?? ''] ?? (method ? method.toUpperCase() : 'BAYAR')}</span>
        <span>{money(paid)}</span>
      </div>
      {cashReceived !== undefined && cashReceived > 0 && (
        <div className="tr-row">
          <span>Tunai diterima</span>
          <span>{money(cashReceived)}</span>
        </div>
      )}
      {change > 0 && (
        <div className="tr-row">
          <span>Kembalian</span>
          <span>{money(change)}</span>
        </div>
      )}

      <div className="tr-divider" />

      <div className="tr-qr">
        <QrCode value={`${order.code}|${order.grand_total}`} size={86} alt="QR struk" />
        <div className="tr-small tr-center">{order.code}</div>
      </div>

      <div className="tr-divider" />

      <div className="tr-center tr-small">
        {footerNote ?? 'Terima kasih atas kunjungan Anda'}
      </div>
      <div className="tr-center tr-small">Struk ini dicetak otomatis oleh sistem SAJI</div>
    </div>
  )
}
