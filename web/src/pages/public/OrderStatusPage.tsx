import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchPublicOrder,
  formatDateTime,
  formatRupiah,
  orderTypeLabel,
  readOrderToken,
  statusLabel,
  statusTone,
} from '../../lib/publicOrder'
import type { PublicOrder } from '../../lib/publicOrder'
import './public.css'

const POLL_MS = 10_000

const steps = [
  { key: 'open', label: 'Diterima' },
  { key: 'in_progress', label: 'Disiapkan' },
  { key: 'ready', label: 'Siap' },
  { key: 'completed', label: 'Selesai' },
]

function stepIndex(status: string): number {
  if (['paid', 'completed', 'served'].includes(status)) return 3
  if (status === 'ready') return 2
  if (['in_progress', 'preparing', 'processing', 'cooking'].includes(status)) return 1
  return 0
}

export function OrderStatusPage() {
  const [token, setToken] = useState<string | null>(() => readOrderToken())
  const [order, setOrder] = useState<PublicOrder | null>(null)
  const [loading, setLoading] = useState(() => Boolean(readOrderToken()))
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const mounted = useRef(true)

  const load = useCallback(
    async (silent = false) => {
      if (!token) return
      if (!silent) setLoading(true)
      try {
        const data = await fetchPublicOrder(token)
        if (!mounted.current) return
        setOrder(data)
        setError(null)
        setNotFound(false)
        setUpdatedAt(new Date())
      } catch (cause) {
        if (!mounted.current) return
        const status = (cause as { status?: number }).status
        if (status === 404) {
          setNotFound(true)
          setOrder(null)
        } else {
          setError(cause instanceof Error ? cause.message : 'Status gagal dimuat.')
        }
      } finally {
        if (mounted.current) setLoading(false)
      }
    },
    [token],
  )

  useEffect(() => {
    mounted.current = true
    void load()
    return () => {
      mounted.current = false
    }
  }, [load])

  useEffect(() => {
    if (!token) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, POLL_MS)
    return () => window.clearInterval(timer)
  }, [token, load])

  const reset = () => {
    try {
      localStorage.removeItem('public-order-token')
    } catch {
      // abaikan
    }
    setToken(null)
    setOrder(null)
    setNotFound(false)
    setError(null)
  }

  return (
    <div className="po-shell">
      <header className="po-header po-header-compact">
        <div className="po-brand">
          <span className="po-brand-mark" aria-hidden="true">
            ◈
          </span>
          <div>
            <p className="po-eyebrow">SAJI</p>
            <h1>Status pesanan</h1>
          </div>
        </div>
        {order && (
          <button
            type="button"
            className="po-btn po-btn-outline po-btn-sm"
            onClick={() => void load()}
            disabled={loading}
          >
            {loading ? 'Memuat…' : 'Muat ulang'}
          </button>
        )}
      </header>

      <main className="po-main">
        {!token && (
          <div className="po-empty">
            <p className="po-empty-title">Belum ada pesanan</p>
            <p className="po-muted">
              Pesanan yang Anda buat akan muncul di sini. Mulai dengan memindai QR di meja atau
              membuka halaman pemesanan.
            </p>
            <Link className="po-btn po-btn-primary" to="/order">
              Pesan sekarang
            </Link>
          </div>
        )}

        {token && notFound && (
          <div className="po-empty">
            <p className="po-empty-title">Pesanan tidak ditemukan</p>
            <p className="po-muted">
              Token pesanan tidak dikenali atau sudah kedaluwarsa. Silakan buat pesanan baru.
            </p>
            <div className="po-empty-actions">
              <button type="button" className="po-btn po-btn-outline" onClick={() => void load()}>
                Coba lagi
              </button>
              <Link className="po-btn po-btn-primary" to="/order">
                Pesan lagi
              </Link>
            </div>
          </div>
        )}

        {token && !notFound && loading && !order && (
          <div className="po-skeleton-stack" aria-busy="true">
            <div className="po-skeleton po-skeleton-lg" />
            <div className="po-skeleton po-skeleton-lg" />
          </div>
        )}

        {token && !notFound && error && !order && (
          <div className="po-empty">
            <p className="po-empty-title">Gagal memuat status</p>
            <p className="po-muted">{error}</p>
            <button type="button" className="po-btn po-btn-outline" onClick={() => void load()}>
              Coba lagi
            </button>
          </div>
        )}

        {order && (
          <>
            <section className="po-status-hero" aria-labelledby="po-status-title">
              <div className="po-status-top">
                <div>
                  <p className="po-eyebrow">Kode pesanan</p>
                  <p className="po-order-code">{order.code}</p>
                </div>
                <span className={`po-status-pill is-${statusTone(order.status)}`}>
                  {statusLabel(order.status)}
                </span>
              </div>

              {!['cancelled', 'void'].includes(order.status) && (
                <ol className="po-steps" aria-label="Tahapan pesanan">
                  {steps.map((step, index) => {
                    const active = stepIndex(order.status)
                    return (
                      <li
                        key={step.key}
                        className={
                          index < active ? 'is-done' : index === active ? 'is-active' : ''
                        }
                      >
                        <span className="po-step-dot" aria-hidden="true" />
                        <span>{step.label}</span>
                      </li>
                    )
                  })}
                </ol>
              )}

              <dl className="po-meta">
                <div>
                  <dt>Jenis</dt>
                  <dd>{orderTypeLabel[order.type] ?? order.type}</dd>
                </div>
                <div>
                  <dt>Waktu</dt>
                  <dd>{formatDateTime(order.created_at)}</dd>
                </div>
                <div>
                  <dt>Atas nama</dt>
                  <dd>{order.customer_name}</dd>
                </div>
              </dl>

              {updatedAt && (
                <p className="po-hint">
                  Diperbarui {updatedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                  {' · '}menyegarkan otomatis tiap 10 detik
                </p>
              )}
            </section>

            {error && <p className="po-error po-error-box">{error} Menampilkan data terakhir.</p>}

            <section className="po-panel" aria-labelledby="po-items-title">
              <h2 id="po-items-title">Rincian pesanan</h2>
              <ul className="po-lines">
                {order.items.map((item) => {
                  const variants = Array.isArray(item.variant_summary)
                    ? item.variant_summary.map((entry) => entry.option).join(' · ')
                    : typeof item.variant_summary === 'string'
                      ? item.variant_summary
                      : ''
                  return (
                    <li key={item.id}>
                      <div className="po-line-main">
                        <span className="po-line-qty">{item.qty}×</span>
                        <div>
                          <strong>{item.name}</strong>
                          {variants && <span className="po-muted">{variants}</span>}
                          {item.note && <span className="po-muted">“{item.note}”</span>}
                        </div>
                      </div>
                      <span className="po-numeric">{formatRupiah(item.line_total)}</span>
                    </li>
                  )
                })}
              </ul>

              <dl className="po-totals">
                <div>
                  <dt>Subtotal</dt>
                  <dd>{formatRupiah(order.subtotal)}</dd>
                </div>
                {order.discount_total > 0 && (
                  <div className="is-discount">
                    <dt>Diskon</dt>
                    <dd>−{formatRupiah(order.discount_total)}</dd>
                  </div>
                )}
                {order.service_total > 0 && (
                  <div>
                    <dt>Biaya layanan</dt>
                    <dd>{formatRupiah(order.service_total)}</dd>
                  </div>
                )}
                {order.tax_total > 0 && (
                  <div>
                    <dt>Pajak</dt>
                    <dd>{formatRupiah(order.tax_total)}</dd>
                  </div>
                )}
                {order.rounding_total !== 0 && (
                  <div>
                    <dt>Pembulatan</dt>
                    <dd>{formatRupiah(order.rounding_total)}</dd>
                  </div>
                )}
                <div className="po-totals-grand">
                  <dt>Total</dt>
                  <dd>{formatRupiah(order.grand_total)}</dd>
                </div>
              </dl>

              <p className="po-hint">
                Pembayaran dilakukan di kasir. Tunjukkan kode pesanan di atas kepada staf.
              </p>
            </section>

            <div className="po-status-actions">
              <Link className="po-btn po-btn-outline" to="/order">
                Pesan tambahan
              </Link>
              <button type="button" className="po-link" onClick={reset}>
                Lupakan pesanan ini
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
