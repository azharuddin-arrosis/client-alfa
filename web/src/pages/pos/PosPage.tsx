import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { useAuth } from '../../lib/authContext'
import { clock, rupiah } from '../../lib/format'
import { posShift, productCategories, products, tables } from '../../lib/mock'
import type { CartLine, Product } from '../../lib/types'

const ORDER_TYPES = [
  { id: 'dine-in', label: 'Dine-in', hint: 'Makan di tempat' },
  { id: 'takeaway', label: 'Takeaway', hint: 'Ambil sendiri' },
  { id: 'delivery', label: 'Delivery', hint: 'Diantar kurir' },
  { id: 'drive-thru', label: 'Drive-thru', hint: 'Ambil di mobil' },
] as const

type OrderType = (typeof ORDER_TYPES)[number]['id']

const METHODS = [
  { id: 'tunai', label: 'Tunai', hint: 'Uang fisik' },
  { id: 'qris', label: 'QRIS', hint: 'Scan pelanggan' },
  { id: 'edc', label: 'Kartu / EDC', hint: 'Debit & kredit' },
  { id: 'ewallet', label: 'E-wallet', hint: 'GoPay, OVO, Dana' },
] as const

const SERVICE_RATE = 0.05
const TAX_RATE = 0.1

const round100 = (value: number) => Math.round(value / 100) * 100

const today = () => new Date().toISOString().slice(0, 10)

export function PosPage() {
  const { user, demo, logout } = useAuth()
  const navigate = useNavigate()

  const [orderType, setOrderType] = useState<OrderType>('dine-in')
  const [table, setTable] = useState(tables[0])
  const [pax, setPax] = useState(2)
  const [deliveryDate, setDeliveryDate] = useState(today())
  const [deliveryTime, setDeliveryTime] = useState('12:00')
  const [address, setAddress] = useState('')
  const [pickupTime, setPickupTime] = useState('12:00')
  const [plate, setPlate] = useState('')

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Semua')
  const [lines, setLines] = useState<CartLine[]>([])

  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [method, setMethod] = useState<(typeof METHODS)[number]['id']>('tunai')
  const [cash, setCash] = useState('')
  const [receipt, setReceipt] = useState<null | {
    total: number
    method: string
    change: number
    type: string
    detail: string
  }>(null)

  const [shiftOpen, setShiftOpen] = useState(false)
  const [floatCash, setFloatCash] = useState(String(posShift.openingFloat))
  const [closingCash, setClosingCash] = useState('')
  const [cashSales, setCashSales] = useState(0)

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

  const orderDetail = useMemo(() => {
    switch (orderType) {
      case 'dine-in':
        return `Meja ${table} · ${pax} tamu`
      case 'takeaway':
        return `Ambil ${pickupTime}`
      case 'delivery':
        return `${deliveryDate} ${deliveryTime}${address ? ' · ' + address : ''}`
      default:
        return plate ? `Kendaraan ${plate}` : 'Drive-thru'
    }
  }, [orderType, table, pax, pickupTime, deliveryDate, deliveryTime, address, plate])

  const orderReady =
    (orderType !== 'delivery' || (address.trim().length > 3 && deliveryDate !== '')) &&
    (orderType !== 'drive-thru' || plate.trim().length >= 3)

  const expectedCash = Number(floatCash.replace(/\D/g, '') || 0) + cashSales
  const closingValue = Number(closingCash.replace(/\D/g, '') || 0)
  const difference = closingValue - expectedCash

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

  const setQty = (productId: number, delta: number) =>
    setLines((current) =>
      current
        .map((line) => (line.productId === productId ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0),
    )

  const setNote = (productId: number, note: string) =>
    setLines((current) =>
      current.map((line) => (line.productId === productId ? { ...line, note } : line)),
    )

  const remove = (productId: number) =>
    setLines((current) => current.filter((line) => line.productId !== productId))

  const pay = () => {
    setReceipt({
      total,
      method: METHODS.find((item) => item.id === method)?.label ?? 'Tunai',
      change: method === 'tunai' ? change : 0,
      type: ORDER_TYPES.find((item) => item.id === orderType)?.label ?? 'Dine-in',
      detail: orderDetail,
    })
    if (method === 'tunai') setCashSales((value) => value + total)
    setCheckoutOpen(false)
    setCash('')
  }

  const resetOrder = () => {
    setLines([])
    setReceipt(null)
    setMethod('tunai')
    setAddress('')
    setPlate('')
  }

  const cashSuggestions = useMemo(
    () =>
      [total, round100(total * 1.1), 100_000, 200_000, 500_000].filter(
        (value, index, arr) => value >= total && arr.indexOf(value) === index,
      ),
    [total],
  )

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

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
        <span className="status-sep" />
        <button type="button" className="btn-ghost" style={{ padding: '6px 12px' }} onClick={() => setShiftOpen(true)}>
          Tutup shift
        </button>
        <button type="button" className="btn-ghost" style={{ padding: '6px 12px' }} onClick={handleLogout}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Icon name="logout" size={15} /> Keluar
          </span>
        </button>
      </div>

      <div className="pos-body">
        <section className="pos-main">
          <div className="pos-toolbar">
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
                <span className="product-thumb">
                  <img src={product.image} alt={product.name} loading="lazy" />
                  {product.bestseller && product.available && <span className="badge-best">Terlaris</span>}
                  {!product.available && <span className="badge-out">Habis · 86</span>}
                </span>
                <span className="product-info">
                  <span className="p-name">{product.name}</span>
                  <span className="p-price">{rupiah(product.price)}</span>
                </span>
              </button>
            ))}

            {visible.length === 0 && (
              <p style={{ color: 'var(--muted)', padding: 12 }}>
                Menu tidak ditemukan. Coba kata kunci lain.
              </p>
            )}
          </div>
        </section>

        <aside className="pos-cart" aria-label="Keranjang pesanan">
          <div className="cart-head">
            <div className="cart-head-top">
              <h2>Pesanan</h2>
              <span className="pill neutral">{itemCount} item</span>
            </div>
            <p className="cart-meta">
              <span>{ORDER_TYPES.find((item) => item.id === orderType)?.label}</span>
              <span>{orderDetail}</span>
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
              onClick={() => setCheckoutOpen(true)}
            >
              <Icon name="receipt" size={18} /> Checkout · {rupiah(total)}
            </button>
          </div>
        </aside>
      </div>

      {checkoutOpen && (
        <div
          className="pos-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCheckoutOpen(false)
          }}
        >
          <div className="pay-panel" role="dialog" aria-modal="true" aria-label="Checkout">
            <div className="pay-head">
              <div>
                <h2>Checkout</h2>
                <p>
                  {itemCount} item · {rupiah(total)}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Tutup checkout"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="pay-body">
              <div className="pay-section">
                <span className="label">Tipe pesanan</span>
                <div className="type-grid">
                  {ORDER_TYPES.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      className={`type-option ${orderType === type.id ? 'is-active' : ''}`}
                      onClick={() => setOrderType(type.id)}
                    >
                      {type.label}
                      <small>{type.hint}</small>
                    </button>
                  ))}
                </div>
              </div>

              {orderType === 'dine-in' && (
                <div className="pay-grid">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-table">Meja</label>
                    <select id="pos-table" value={table} onChange={(event) => setTable(event.target.value)}>
                      {tables.map((item) => (
                        <option key={item} value={item}>
                          Meja {item}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-pax">Jumlah tamu</label>
                    <input
                      id="pos-pax"
                      type="number"
                      min={1}
                      max={30}
                      value={pax}
                      onChange={(event) => setPax(Math.max(1, Number(event.target.value) || 1))}
                    />
                  </div>
                </div>
              )}

              {orderType === 'takeaway' && (
                <div className="pay-grid">
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-pickup">Jam ambil</label>
                    <input
                      id="pos-pickup"
                      type="time"
                      value={pickupTime}
                      onChange={(event) => setPickupTime(event.target.value)}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-pickup-name">Nama pemesan</label>
                    <input id="pos-pickup-name" placeholder="Untuk panggilan" />
                  </div>
                </div>
              )}

              {orderType === 'delivery' && (
                <div className="pay-grid">
                  <div className="field span-2" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-address">Alamat kirim</label>
                    <input
                      id="pos-address"
                      placeholder="Jalan, nomor, patokan"
                      value={address}
                      onChange={(event) => setAddress(event.target.value)}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-date">Tanggal kirim</label>
                    <input
                      id="pos-date"
                      type="date"
                      min={today()}
                      value={deliveryDate}
                      onChange={(event) => setDeliveryDate(event.target.value)}
                    />
                  </div>
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-time">Jam kirim</label>
                    <input
                      id="pos-time"
                      type="time"
                      value={deliveryTime}
                      onChange={(event) => setDeliveryTime(event.target.value)}
                    />
                  </div>
                </div>
              )}

              {orderType === 'drive-thru' && (
                <div className="pay-grid">
                  <div className="field span-2" style={{ marginBottom: 0 }}>
                    <label htmlFor="pos-plate">Nomor kendaraan</label>
                    <input
                      id="pos-plate"
                      placeholder="B 1234 XYZ"
                      value={plate}
                      onChange={(event) => setPlate(event.target.value.toUpperCase())}
                    />
                  </div>
                </div>
              )}

              <div className="pay-section">
                <span className="label">Metode pembayaran</span>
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
              </div>

              <div className="pay-amount">
                <span>Total tagihan</span>
                <strong>{rupiah(total)}</strong>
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
                <p style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Minta pelanggan menyelesaikan pembayaran{' '}
                  {method === 'qris' ? 'lewat QRIS' : method === 'edc' ? 'di mesin EDC' : 'di aplikasi e-wallet'}, lalu tekan Bayar.
                </p>
              )}
            </div>

            <div className="pay-foot">
              <button type="button" className="btn-ghost" onClick={() => setCheckoutOpen(false)}>
                Batal
              </button>
              <button
                type="button"
                className="btn-pay"
                disabled={!orderReady || (method === 'tunai' && !cashEnough)}
                onClick={pay}
              >
                Bayar {rupiah(total)}
              </button>
            </div>
          </div>
        </div>
      )}

      {receipt && (
        <div className="pos-overlay">
          <div className="pay-panel">
            <div className="receipt">
              <span className="receipt-mark">
                <Icon name="check" size={26} />
              </span>
              <h2>Pembayaran berhasil</h2>
              <p>
                {receipt.type} · {receipt.detail}
              </p>
              <p>{receipt.method}</p>
              <p className="receipt-total">{rupiah(receipt.total)}</p>
              {receipt.change > 0 && <p>Kembalian {rupiah(receipt.change)}</p>}
              <p style={{ fontSize: 11.5 }}>
                Struk terkirim ke printer kasir &amp; dapur. Transaksi masuk antrean sync.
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

      {shiftOpen && (
        <div
          className="pos-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShiftOpen(false)
          }}
        >
          <div className="pay-panel" role="dialog" aria-modal="true" aria-label="Tutup shift">
            <div className="pay-head">
              <div>
                <h2>Tutup shift</h2>
                <p>Hitung fisik uang dulu — angka penjualan sistem baru muncul setelahnya (blind close).</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShiftOpen(false)}
                aria-label="Tutup"
              >
                <Icon name="close" />
              </button>
            </div>

            <div className="pay-body">
              <div className="pay-grid">
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="float">Modal awal (float)</label>
                  <input
                    id="float"
                    inputMode="numeric"
                    value={floatCash}
                    onChange={(event) => setFloatCash(event.target.value.replace(/[^\d]/g, ''))}
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="closing">Fisik uang di laci</label>
                  <input
                    id="closing"
                    inputMode="numeric"
                    placeholder="Hitung uang tunai"
                    value={closingCash}
                    onChange={(event) => setClosingCash(event.target.value.replace(/[^\d]/g, ''))}
                  />
                </div>
              </div>

              {closingCash && (
                <div className="shift-grid">
                  <div className="shift-row">
                    <span>Modal awal</span>
                    <strong>{rupiah(Number(floatCash || 0))}</strong>
                  </div>
                  <div className="shift-row">
                    <span>Penjualan tunai shift ini</span>
                    <strong>{rupiah(cashSales)}</strong>
                  </div>
                  <div className="shift-row">
                    <span>Seharusnya (expected)</span>
                    <strong>{rupiah(expectedCash)}</strong>
                  </div>
                  <div className="shift-row highlight">
                    <span>Selisih</span>
                    <strong style={{ color: difference === 0 ? 'var(--ok)' : 'var(--danger)' }}>
                      {difference === 0 ? 'Pas' : (difference > 0 ? '+' : '') + rupiah(difference)}
                    </strong>
                  </div>
                  <div className="shift-row">
                    <span>Setoran ke pusat</span>
                    <strong>{rupiah(closingValue - Number(floatCash || 0))}</strong>
                  </div>
                  <p className="shift-note">
                    Setoran = fisik − modal awal. Selisih di luar batas akan meminta PIN manager saat backend siap.
                  </p>
                </div>
              )}

              {!closingCash && <p className="shift-note">Masukkan hasil hitung fisik untuk melihat selisih dan setoran.</p>}
            </div>

            <div className="pay-foot">
              <button type="button" className="btn-ghost" onClick={() => setShiftOpen(false)}>
                Nanti
              </button>
              <button type="button" className="btn-pay" disabled={!closingCash} onClick={() => setShiftOpen(false)}>
                Tutup shift &amp; cetak Z-report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
