import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icon'
import { useAuth } from '../../lib/authContext'
import { clock, rupiah } from '../../lib/format'
import { posShift, productCategories, products, tables } from '../../lib/mock'
import type { CartLine, Product } from '../../lib/types'

const ORDER_TYPES = ['Dine-in', 'Takeaway', 'Delivery', 'Drive-thru'] as const
type OrderType = (typeof ORDER_TYPES)[number]

const METHODS = [
  { id: 'tunai', label: 'Tunai', hint: 'Uang fisik' },
  { id: 'qris', label: 'QRIS', hint: 'Scan pelanggan' },
  { id: 'edc', label: 'Kartu / EDC', hint: 'Debit & kredit' },
  { id: 'ewallet', label: 'E-wallet', hint: 'GoPay, OVO, Dana' },
] as const

const SERVICE_RATE = 0.05
const TAX_RATE = 0.1

const round100 = (value: number) => Math.round(value / 100) * 100

export function PosPage() {
  const { user, demo } = useAuth()
  const [orderType, setOrderType] = useState<OrderType>('Dine-in')
  const [table, setTable] = useState(tables[0])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Semua')
  const [lines, setLines] = useState<CartLine[]>([])
  const [payOpen, setPayOpen] = useState(false)
  const [method, setMethod] = useState<(typeof METHODS)[number]['id']>('tunai')
  const [cash, setCash] = useState('')
  const [paid, setPaid] = useState<null | { total: number; method: string; change: number }>(null)

  const visible = products.filter((product) => {
    const matchCategory = category === 'Semua' || product.category === category
    const matchQuery = product.name.toLowerCase().includes(query.trim().toLowerCase())

    return matchCategory && matchQuery
  })

  const subtotal = lines.reduce((sum, line) => sum + line.price * line.qty, 0)
  const service = round100(subtotal * SERVICE_RATE)
  const tax = round100((subtotal + service) * TAX_RATE)
  const total = subtotal + service + tax
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0)

  const cashValue = Number(cash.replace(/\D/g, '') || 0)
  const change = Math.max(0, cashValue - total)
  const cashEnough = cashValue >= total

  const add = (product: Product) => {
    setLines((current) => {
      const existing = current.find((line) => line.productId === product.id)
      if (existing) {
        return current.map((line) =>
          line.productId === product.id ? { ...line, qty: line.qty + 1 } : line,
        )
      }
      return [
        ...current,
        { productId: product.id, name: product.name, price: product.price, qty: 1, note: '' },
      ]
    })
  }

  const setQty = (productId: number, delta: number) => {
    setLines((current) =>
      current
        .map((line) =>
          line.productId === productId ? { ...line, qty: line.qty + delta } : line,
        )
        .filter((line) => line.qty > 0),
    )
  }

  const setNote = (productId: number, note: string) => {
    setLines((current) =>
      current.map((line) => (line.productId === productId ? { ...line, note } : line)),
    )
  }

  const remove = (productId: number) => {
    setLines((current) => current.filter((line) => line.productId !== productId))
  }

  const finishPayment = () => {
    setPaid({
      total,
      method: METHODS.find((item) => item.id === method)?.label ?? 'Tunai',
      change: method === 'tunai' ? change : 0,
    })
    setPayOpen(false)
  }

  const resetOrder = () => {
    setLines([])
    setPaid(null)
    setCash('')
    setMethod('tunai')
  }

  const cashSuggestions = useMemo(
    () => [total, round100(total * 1.1), 100_000, 200_000, 500_000].filter((v, i, arr) => arr.indexOf(v) === i),
    [total],
  )

  return (
    <div className="pos">
      <div className="pos-statusbar" role="status" aria-label="Status operasional">
        <span className="status-item">
          <span className="dot" /> Online
        </span>
        <span className="status-sep" />
        <span className="status-item">
          Antrean sync <strong>{posShift.syncQueue}</strong>
        </span>
        <span className="status-sep" />
        <span className="status-item">
          Shift <strong>{posShift.start}–{posShift.end}</strong>
        </span>
        <span className="status-sep" />
        <span className="status-item">
          <strong>{posShift.branch}</strong> · {user?.name ?? posShift.cashier}
        </span>
        {demo && <span className="pill warn">Mode demo</span>}
        <span className="grow" />
        <span className="status-item">{clock()}</span>
      </div>

      <div className="pos-body">
        <section className="pos-main">
          <div className="pos-toolbar">
            <div className="seg" role="tablist" aria-label="Tipe pesanan">
              {ORDER_TYPES.map((type) => (
                <button
                  key={type}
                  role="tab"
                  aria-selected={orderType === type}
                  className={orderType === type ? 'is-active' : ''}
                  onClick={() => setOrderType(type)}
                >
                  {type}
                </button>
              ))}
            </div>

            {orderType === 'Dine-in' && (
              <label className="select-control">
                <span className="sr-only">Meja</span>
                <select value={table} onChange={(event) => setTable(event.target.value)}>
                  {tables.map((item) => (
                    <option key={item} value={item}>
                      Meja {item}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="pos-search">
              <Icon name="search" size={17} />
              <span className="sr-only">Cari menu</span>
              <input
                placeholder="Cari menu…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>

          <div className="cat-tabs" role="tablist" aria-label="Kategori menu">
            {productCategories.map((item) => (
              <button
                key={item}
                role="tab"
                aria-selected={category === item}
                className={category === item ? 'is-active' : ''}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="product-grid">
            {visible.map((product) => (
              <button
                key={product.id}
                type="button"
                className="product-card"
                disabled={!product.available}
                onClick={() => add(product)}
              >
                {product.bestseller ? <span className="badge-best">Terlaris</span> : <span className="p-cat">{product.category}</span>}
                <span className="p-name">{product.name}</span>
                <span className="p-price">
                  {product.available ? rupiah(product.price) : 'Habis (86)'}
                </span>
              </button>
            ))}

            {visible.length === 0 && (
              <p style={{ color: 'var(--pos-muted)', padding: 12 }}>
                Menu tidak ditemukan. Coba kata kunci lain.
              </p>
            )}
          </div>
        </section>

        <aside className="pos-cart" aria-label="Keranjang pesanan">
          <div className="cart-head">
            <div className="cart-head-top">
              <h2>Pesanan</h2>
              <span className="pill neutral" style={{ background: '#252d37', borderColor: '#2c3541', color: '#c8d1db' }}>
                {itemCount} item
              </span>
            </div>
            <p className="cart-meta">
              <span>{orderType}</span>
              {orderType === 'Dine-in' && <span>Meja {table}</span>}
              <span>{user?.name ?? posShift.cashier}</span>
            </p>
          </div>

          <div className="cart-lines">
            {lines.length === 0 && (
              <div className="cart-empty">
                Belum ada pesanan.
                <br />
                Pilih menu di sebelah kiri untuk mulai.
              </div>
            )}

            {lines.map((line) => (
              <div className="cart-line" key={line.productId}>
                <div className="cart-line-top">
                  <strong>{line.name}</strong>
                  <span className="line-price">{rupiah(line.price * line.qty)}</span>
                </div>
                <div className="qty-row">
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQty(line.productId, -1)}
                    aria-label={`Kurangi ${line.name}`}
                  >
                    <Icon name="minus" size={15} />
                  </button>
                  <span className="qty-value">{line.qty}</span>
                  <button
                    type="button"
                    className="qty-btn"
                    onClick={() => setQty(line.productId, 1)}
                    aria-label={`Tambah ${line.name}`}
                  >
                    <Icon name="plus" size={15} />
                  </button>
                  <input
                    className="line-note"
                    placeholder="Catatan dapur"
                    value={line.note}
                    onChange={(event) => setNote(line.productId, event.target.value)}
                  />
                  <button
                    type="button"
                    className="line-remove"
                    onClick={() => remove(line.productId)}
                    aria-label={`Hapus ${line.name}`}
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="cart-summary">
            <div className="sum-row">
              <span>Subtotal</span>
              <span className="numeric">{rupiah(subtotal)}</span>
            </div>
            <div className="sum-row">
              <span>Service 5%</span>
              <span className="numeric">{rupiah(service)}</span>
            </div>
            <div className="sum-row">
              <span>PB1 10%</span>
              <span className="numeric">{rupiah(tax)}</span>
            </div>
            <div className="sum-row total">
              <span>Total</span>
              <span className="numeric">{rupiah(total)}</span>
            </div>
            <button
              type="button"
              className="btn-pay"
              disabled={lines.length === 0}
              onClick={() => setPayOpen(true)}
            >
              <Icon name="receipt" size={18} /> Bayar {rupiah(total)}
            </button>
          </div>
        </aside>
      </div>

      {payOpen && (
        <div
          className="pos-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPayOpen(false)
          }}
        >
          <div className="pay-panel" role="dialog" aria-modal="true" aria-label="Pembayaran">
            <div className="pay-head">
              <div>
                <h2>Pembayaran</h2>
                <p>
                  {orderType}
                  {orderType === 'Dine-in' ? ` · Meja ${table}` : ''} · {itemCount} item
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPayOpen(false)}
                aria-label="Tutup pembayaran"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="pay-body">
              <div className="pay-amount">
                <span>Total tagihan</span>
                <strong>{rupiah(total)}</strong>
              </div>

              <div className="pay-methods">
                {METHODS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`pay-method ${method === item.id ? 'is-active' : ''}`}
                    onClick={() => setMethod(item.id)}
                  >
                    <span>{item.label}</span>
                    <small>{item.hint}</small>
                  </button>
                ))}
              </div>

              {method === 'tunai' && (
                <>
                  <input
                    className="cash-input"
                    inputMode="numeric"
                    placeholder="Uang diterima"
                    value={cash}
                    onChange={(event) => setCash(event.target.value.replace(/[^\d]/g, ''))}
                  />
                  <div className="quick-cash">
                    {cashSuggestions.map((value) => (
                      <button key={value} type="button" onClick={() => setCash(String(value))}>
                        {rupiah(value)}
                      </button>
                    ))}
                  </div>
                  <div className="change-row">
                    <span>Kembalian</span>
                    <strong>{cash ? rupiah(change) : '—'}</strong>
                  </div>
                </>
              )}

              {method !== 'tunai' && (
                <p style={{ fontSize: 12.5, color: 'var(--pos-muted)' }}>
                  Minta pelanggan menyelesaikan pembayaran {method === 'qris' ? 'lewat QRIS' : method === 'edc' ? 'di mesin EDC' : 'di aplikasi e-wallet'}, lalu tekan Terima pembayaran.
                </p>
              )}
            </div>

            <div className="pay-foot">
              <button type="button" className="btn-ghost" onClick={() => setPayOpen(false)}>
                Batal
              </button>
              <button
                type="button"
                className="btn-pay"
                disabled={method === 'tunai' && !cashEnough}
                onClick={finishPayment}
              >
                Terima pembayaran
              </button>
            </div>
          </div>
        </div>
      )}

      {paid && (
        <div className="pos-overlay">
          <div className="pay-panel">
            <div className="receipt">
              <span className="receipt-mark">
                <Icon name="check" size={26} />
              </span>
              <h2>Pembayaran berhasil</h2>
              <p>
                {orderType}
                {orderType === 'Dine-in' ? ` · Meja ${table}` : ''} · {paid.method}
              </p>
              <p className="receipt-total">{rupiah(paid.total)}</p>
              {paid.change > 0 && <p>Kembalian {rupiah(paid.change)}</p>}
              <p style={{ fontSize: 11.5 }}>
                Struk dikirim ke printer dapur &amp; kasir. Transaksi masuk antrean sync.
              </p>
              <div className="receipt-actions">
                <button type="button" className="btn-ghost" onClick={resetOrder}>
                  Pesanan baru
                </button>
                <button type="button" className="btn-pay" style={{ padding: '11px 18px' }} onClick={resetOrder}>
                  Cetak struk
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
