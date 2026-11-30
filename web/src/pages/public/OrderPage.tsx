import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckoutSheet } from './CheckoutSheet'
import { VariantSheet } from './VariantSheet'
import {
  cartCount,
  cartSubtotal,
  fetchPublicMenu,
  formatRupiah,
  orderTypeLabel,
} from '../../lib/publicOrder'
import type {
  CartLine,
  PublicMenuCategory,
  PublicMenuItem,
  PublicOrderChannel,
  PublicOrderType,
} from '../../lib/publicOrder'
import './public.css'

export function OrderPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()

  const branchId = Number(params.get('branch') ?? '1') || 1
  const tableCode = (params.get('table') ?? '').trim().toUpperCase()
  const channel: PublicOrderChannel = params.get('mode') === 'qr' ? 'qr' : 'online'

  const [categories, setCategories] = useState<PublicMenuCategory[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeCategory, setActiveCategory] = useState<number | null>(null)
  const [selectedItem, setSelectedItem] = useState<PublicMenuItem | null>(null)
  const [cart, setCart] = useState<CartLine[]>([])
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [orderType, setOrderType] = useState<PublicOrderType>('dine_in')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPublicMenu(branchId, tableCode || undefined)
      setCategories(data)
      setActiveCategory((current) => current ?? data[0]?.id ?? null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Menu gagal dimuat.')
    } finally {
      setLoading(false)
    }
  }, [branchId, tableCode])

  useEffect(() => {
    void load()
  }, [load])

  const activeItems = useMemo(() => {
    if (!categories || categories.length === 0) return []
    const found = categories.find((category) => category.id === activeCategory)
    return (found ?? categories[0]).items
  }, [categories, activeCategory])

  const subtotal = useMemo(() => cartSubtotal(cart), [cart])
  const count = useMemo(() => cartCount(cart), [cart])

  const addLine = (line: CartLine) => {
    setCart((current) => [...current, line])
  }

  const changeQty = (key: string, delta: number) => {
    setCart((current) =>
      current.flatMap((line) => {
        if (line.key !== key) return [line]
        const nextQty = line.qty + delta
        return nextQty < 1 ? [] : [{ ...line, qty: Math.min(99, nextQty) }]
      }),
    )
  }

  const removeLine = (key: string) => {
    setCart((current) => current.filter((line) => line.key !== key))
  }

  return (
    <div className="po-shell">
      <header className="po-header">
        <div className="po-brand">
          <span className="po-brand-mark" aria-hidden="true">
            ◈
          </span>
          <div>
            <p className="po-eyebrow">SAJI · Cabang {branchId}</p>
            <h1>Pesan langsung dari meja</h1>
          </div>
        </div>

        <div className="po-context">
          {channel === 'qr' ? (
            <span className="po-badge po-badge-gold">
              {tableCode ? `Meja ${tableCode}` : 'QR Meja'}
            </span>
          ) : (
            <div className="po-segmented po-segmented-wide" role="group" aria-label="Jenis pesanan">
              {(['dine_in', 'takeaway', 'delivery'] as PublicOrderType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  className={orderType === type ? 'is-active' : ''}
                  aria-pressed={orderType === type}
                  onClick={() => setOrderType(type)}
                >
                  {orderTypeLabel[type]}
                </button>
              ))}
            </div>
          )}
          <span className="po-badge po-badge-muted">{orderTypeLabel[orderType]}</span>
        </div>
      </header>

      {categories && categories.length > 0 && (
        <nav className="po-tabs" aria-label="Kategori menu">
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className={category.id === activeCategory ? 'is-active' : ''}
              aria-pressed={category.id === activeCategory}
              onClick={() => setActiveCategory(category.id)}
            >
              {category.name}
            </button>
          ))}
        </nav>
      )}

      <main className="po-main">
        {loading && (
          <div className="po-skeleton-grid" aria-busy="true" aria-label="Memuat menu">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="po-skeleton" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="po-empty">
            <p className="po-empty-title">Menu belum bisa dimuat</p>
            <p className="po-muted">{error}</p>
            <button type="button" className="po-btn po-btn-outline" onClick={() => void load()}>
              Coba lagi
            </button>
          </div>
        )}

        {!loading && !error && activeItems.length === 0 && (
          <div className="po-empty">
            <p className="po-empty-title">Belum ada menu tersedia</p>
            <p className="po-muted">Silakan hubungi staf kami untuk bantuan.</p>
          </div>
        )}

        {!loading && !error && activeItems.length > 0 && (
          <ul className="po-grid">
            {activeItems.map((item) => {
              const discounted = item.price_final < item.price
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="po-card"
                    onClick={() => setSelectedItem(item)}
                    aria-label={`Pilih ${item.name}`}
                  >
                    <span className="po-thumb">
                      {item.image ? (
                        <img src={item.image} alt="" loading="lazy" />
                      ) : (
                        <span className="po-thumb-fallback" aria-hidden="true">
                          {item.name.slice(0, 1)}
                        </span>
                      )}
                      {item.promo_label && (
                        <span className="po-ribbon">{item.promo_label}</span>
                      )}
                    </span>
                    <span className="po-card-body">
                      <span className="po-card-name">{item.name}</span>
                      {item.description && (
                        <span className="po-card-desc">{item.description}</span>
                      )}
                      <span className="po-card-foot">
                        <span className="po-price">
                          {formatRupiah(item.price_final)}
                          {discounted && <s>{formatRupiah(item.price)}</s>}
                        </span>
                        <span className="po-add" aria-hidden="true">
                          +
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </main>

      {cart.length > 0 && (
        <div className="po-cartbar">
          <div className="po-cartbar-info">
            <span className="po-cartbar-count">{count} item</span>
            <strong className="po-numeric">{formatRupiah(subtotal)}</strong>
          </div>
          <button
            type="button"
            className="po-btn po-btn-primary"
            onClick={() => setCheckoutOpen(true)}
          >
            Lanjut isi data
          </button>
        </div>
      )}

      <VariantSheet item={selectedItem} onClose={() => setSelectedItem(null)} onAdd={addLine} />

      <CheckoutSheet
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        cart={cart}
        onQtyChange={changeQty}
        onRemove={removeLine}
        branchId={branchId}
        tableCode={tableCode}
        channel={channel}
        orderType={orderType}
        onOrderTypeChange={setOrderType}
        onSubmitted={() => {
          setCart([])
          navigate('/order/status')
        }}
      />

      {cart.length === 0 && (
        <p className="po-foot-note">
          Pesanan dikirim ke kasir setelah Anda menekan kirim. Total akhir mencakup pajak & biaya
          layanan.
        </p>
      )}

      <span className="po-visually-hidden" aria-live="polite">
        {cart.length > 0 ? `${count} item di keranjang, subtotal ${formatRupiah(subtotal)}` : ''}
      </span>
    </div>
  )
}
