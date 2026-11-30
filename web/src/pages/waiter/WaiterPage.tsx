import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { LoadingOverlay, Spinner } from '../../components/LoadingOverlay'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/authContext'
import { rupiah } from '../../lib/format'
import type {
  AdminOrder,
  ApiTable,
  PosCatalogCategory,
  PosCatalogItem,
  ReadyItem,
} from '../../lib/menu'
import './waiter.css'

type Tab = 'meja' | 'pesanan' | 'antar'

interface CartLine {
  menuId: number
  name: string
  price: number
  qty: number
  note: string
  variantOptionIds: number[]
  variantLabel: string
}

const REFRESH_MS = 10_000

export function WaiterPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const branchId = user?.branch_id ?? 1

  const [tab, setTab] = useState<Tab>('meja')
  const [catalog, setCatalog] = useState<PosCatalogCategory[]>([])
  const [tables, setTables] = useState<ApiTable[]>([])
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [ready, setReady] = useState<ReadyItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [selectedTable, setSelectedTable] = useState<ApiTable | null>(null)
  const [takeaway, setTakeaway] = useState(false)
  const [category, setCategory] = useState('Semua')
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [activeItem, setActiveItem] = useState<PosCatalogItem | null>(null)
  const [itemQty, setItemQty] = useState(1)
  const [itemNote, setItemNote] = useState('')
  const [variantPick, setVariantPick] = useState<Record<number, number[]>>({})

  const load = useCallback(async () => {
    try {
      const [catalogResponse, tableResponse] = await Promise.all([
        api.pos.catalog(branchId),
        api.floorPlan.list(branchId),
      ])
      setCatalog(catalogResponse.data as PosCatalogCategory[])
      setTables(tableResponse.data as ApiTable[])
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat data pramusaji.')
    } finally {
      setLoading(false)
    }
  }, [branchId])

  const loadOrders = useCallback(async () => {
    try {
      const response = await api.pos.orders({
        branchId,
        mine: true,
        channel: 'waiter',
        perPage: 20,
        sort: 'id',
        direction: 'desc',
      })
      setOrders(response.data as AdminOrder[])
    } catch {
      setOrders([])
    }
  }, [branchId])

  const loadReady = useCallback(async () => {
    try {
      const response = await api.service.ready(branchId)
      setReady(response.data as ReadyItem[])
    } catch {
      setReady([])
    }
  }, [branchId])

  useEffect(() => {
    void load()
    void loadOrders()
    void loadReady()
    const timer = setInterval(() => {
      void loadReady()
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [load, loadOrders, loadReady])

  const items = useMemo(() => catalog.flatMap((group) => group.items), [catalog])

  const visibleItems = useMemo(
    () =>
      items.filter((item) => {
        const group = catalog.find((entry) => entry.items.some((row) => row.id === item.id))
        const matchCategory = category === 'Semua' || group?.name === category
        const matchQuery = item.name.toLowerCase().includes(query.trim().toLowerCase())
        return matchCategory && matchQuery
      }),
    [items, catalog, category, query],
  )

  const cartTotal = cart.reduce((sum, line) => sum + line.price * line.qty, 0)
  const cartCount = cart.reduce((sum, line) => sum + line.qty, 0)

  const openItem = (item: PosCatalogItem) => {
    setActiveItem(item)
    setItemQty(1)
    setItemNote('')
    const defaults: Record<number, number[]> = {}
    for (const group of item.variant_groups ?? []) {
      const preset = group.options.filter((option) => option.is_default).map((option) => option.id)
      defaults[group.id] = preset
    }
    setVariantPick(defaults)
  }

  const activeVariantDelta = (item: PosCatalogItem, picks: Record<number, number[]>) =>
    (item.variant_groups ?? []).reduce((sum, group) => {
      const chosen = picks[group.id] ?? []
      return (
        sum +
        group.options
          .filter((option) => chosen.includes(option.id))
          .reduce((subtotal, option) => subtotal + option.price_delta, 0)
      )
    }, 0)

  const variantReady = (item: PosCatalogItem, picks: Record<number, number[]>) =>
    (item.variant_groups ?? [])
      .filter((group) => group.required)
      .every((group) => (picks[group.id] ?? []).length >= Math.max(1, group.min_select))

  const variantLabel = (item: PosCatalogItem, picks: Record<number, number[]>) =>
    (item.variant_groups ?? [])
      .flatMap((group) =>
        group.options
          .filter((option) => (picks[group.id] ?? []).includes(option.id))
          .map((option) => option.name),
      )
      .join(' · ')

  const confirmItem = () => {
    if (!activeItem || !variantReady(activeItem, variantPick)) return
    const delta = activeVariantDelta(activeItem, variantPick)
    const price = activeItem.price_final + delta
    const label = variantLabel(activeItem, variantPick)
    const ids = Object.values(variantPick).flat()

    setCart((current) => [
      ...current,
      {
        menuId: activeItem.id,
        name: activeItem.name,
        price,
        qty: itemQty,
        note: itemNote.trim(),
        variantOptionIds: ids,
        variantLabel: label,
      },
    ])
    setActiveItem(null)
  }

  const submitOrder = async () => {
    if (cart.length === 0) return
    setBusy(true)
    setError(null)

    try {
      await api.pos.createOrder({
        branch_id: branchId,
        type: selectedTable ? 'dine_in' : 'takeaway',
        channel: 'waiter',
        table_id: selectedTable?.id ?? null,
        guest_count: 1,
        items: cart.map((line) => ({
          menu_item_id: line.menuId,
          qty: line.qty,
          note: line.note || null,
          ...(line.variantOptionIds.length > 0
            ? { variant_option_ids: line.variantOptionIds }
            : {}),
        })),
      })

      setCart([])
      setSelectedTable(null)
      setTakeaway(false)
      setToast('Pesanan terkirim ke dapur')
      void loadOrders()
      void load()
      setTab('pesanan')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengirim pesanan.')
    } finally {
      setBusy(false)
    }
  }

  const requestBill = async (order: AdminOrder) => {
    const table = tables.find((row) => row.code === order.table)
    if (!table) {
      setToast('Meja tidak ditemukan — minta kasir cetak bill')
      return
    }
    try {
      await api.floorPlan.update(table.id, { status: 'bill_printed' })
      setToast(`Bill meja ${table.code} diminta ke kasir`)
      void load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal meminta bill.')
    }
  }

  const markServed = async (item: ReadyItem) => {
    try {
      await api.service.served(item.id)
      setReady((current) => current.filter((row) => row.id !== item.id))
      setToast(`${item.name} ditandai sudah diantar`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menandai item.')
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/waiter/open', { replace: true })
  }

  if (!user) return null

  return (
    <div className="waiter">
      <header className="waiter-head">
        <div>
          <p className="eyebrow">Pramusaji</p>
          <strong>{user.name}</strong>
          <small>{user.branch ? String(user.branch) : 'Cabang'}</small>
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={handleLogout}>
          <Icon name="logout" size={14} /> Selesai
        </button>
      </header>

      <nav className="waiter-tabs" aria-label="Menu pramusaji">
        {(
          [
            ['meja', 'Meja'],
            ['pesanan', 'Pesanan saya'],
            ['antar', `Siap antar${ready.length > 0 ? ` (${ready.length})` : ''}`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? 'is-active' : ''}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && <p className="waiter-error">{error}</p>}

      <main className="waiter-body">
        {loading && (
          <p className="waiter-loading">
            <Spinner size={16} /> Memuat…
          </p>
        )}

        {tab === 'meja' && !activeItem && (
          <>
            {!selectedTable && !takeaway && (
              <>
                <p className="waiter-hint">Pilih meja untuk mulai pesanan.</p>
                <div className="waiter-tables">
                  {tables.map((table) => (
                    <button
                      key={table.id}
                      type="button"
                      className={`waiter-table is-${table.status}`}
                      onClick={() => setSelectedTable(table)}
                    >
                      <strong>{table.code}</strong>
                      <small>{table.status === 'available' ? 'Kosong' : table.status}</small>
                    </button>
                  ))}
                </div>
                <button type="button" className="btn-ghost btn-block" onClick={() => setTakeaway(true)}>
                  Pesanan takeaway
                </button>
              </>
            )}

            {(selectedTable || takeaway) && (
              <>
                <div className="waiter-context">
                  <button
                    type="button"
                    className="back-link"
                    onClick={() => {
                      setSelectedTable(null)
                      setTakeaway(false)
                    }}
                  >
                    ← {selectedTable ? `Meja ${selectedTable.code}` : 'Takeaway'}
                  </button>
                  <span>{cartCount} item</span>
                </div>

                <div className="waiter-search">
                  <Icon name="search" size={16} />
                  <input
                    placeholder="Cari menu…"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>

                <div className="waiter-cats">
                  <button
                    type="button"
                    className={category === 'Semua' ? 'is-active' : ''}
                    onClick={() => setCategory('Semua')}
                  >
                    Semua
                  </button>
                  {catalog.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      className={category === group.name ? 'is-active' : ''}
                      onClick={() => setCategory(group.name)}
                    >
                      {group.name}
                    </button>
                  ))}
                </div>

                <div className="waiter-menu">
                  {visibleItems.map((item) => (
                    <button key={item.id} type="button" className="waiter-item" onClick={() => openItem(item)}>
                      {item.image && <img src={item.image} alt="" loading="lazy" />}
                      <span>
                        <strong>{item.name}</strong>
                        <small>{rupiah(item.price_final)}</small>
                      </span>
                      <Icon name="plus" size={16} />
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {tab === 'pesanan' && (
          <div className="waiter-orders">
            {orders.length === 0 && <p className="waiter-hint">Belum ada pesanan atas namamu.</p>}
            {orders.map((order) => (
              <article className="waiter-order" key={order.id}>
                <header>
                  <strong>{order.code}</strong>
                  <span className={`pill ${order.status === 'paid' ? 'ok' : order.status === 'void' ? 'danger' : 'warn'}`}>
                    {order.status === 'paid' ? 'Lunas' : order.status === 'void' ? 'Void' : 'Terbuka'}
                  </span>
                </header>
                <p className="waiter-order-meta">
                  {order.table ? `Meja ${order.table}` : 'Takeaway'} · {order.items.length} item ·{' '}
                  {rupiah(order.grand_total)}
                </p>
                <ul>
                  {order.items.map((item) => (
                    <li key={item.id}>
                      {item.qty}× {item.name}
                    </li>
                  ))}
                </ul>
                {order.status === 'open' && order.table && (
                  <button type="button" className="btn-ghost btn-sm" onClick={() => requestBill(order)}>
                    Minta bill ke kasir
                  </button>
                )}
              </article>
            ))}
          </div>
        )}

        {tab === 'antar' && (
          <div className="waiter-ready">
            {ready.length === 0 && <p className="waiter-hint">Tidak ada item siap diantar.</p>}
            {ready.map((item) => (
              <article className="waiter-ready-item" key={item.id}>
                <div>
                  <strong>
                    {item.qty}× {item.name}
                  </strong>
                  <small>
                    {item.order.table ? `Meja ${item.order.table}` : 'Takeaway'} ·{' '}
                    {item.order.code} · {item.station === 'bar' ? 'Bar' : 'Dapur'}
                  </small>
                </div>
                <button type="button" className="btn-primary btn-sm" onClick={() => markServed(item)}>
                  Sudah diantar
                </button>
              </article>
            ))}
          </div>
        )}
      </main>

      {tab === 'meja' && (selectedTable || takeaway) && cart.length > 0 && (
        <footer className="waiter-cartbar">
          <div>
            <strong>{cartCount} item</strong>
            <small>{rupiah(cartTotal)}</small>
          </div>
          <button type="button" className="btn-primary" disabled={busy} onClick={submitOrder}>
            {busy ? 'Mengirim…' : 'Kirim ke dapur'}
          </button>
        </footer>
      )}

      {activeItem && (
        <div className="waiter-sheet-backdrop" onClick={() => setActiveItem(null)}>
          <div className="waiter-sheet" onClick={(event) => event.stopPropagation()}>
            <header>
              <div>
                <strong>{activeItem.name}</strong>
                <small>{rupiah(activeItem.price_final)}</small>
              </div>
              <button type="button" className="icon-btn" onClick={() => setActiveItem(null)}>
                <Icon name="close" size={16} />
              </button>
            </header>

            {(activeItem.variant_groups ?? []).map((group) => (
              <section className="waiter-variant" key={group.id}>
                <p>
                  {group.name} {group.required && <span className="pill danger">Wajib</span>}
                </p>
                <div className="waiter-variant-options">
                  {group.options.map((option) => {
                    const chosen = (variantPick[group.id] ?? []).includes(option.id)
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`waiter-chip ${chosen ? 'is-active' : ''}`}
                        onClick={() =>
                          setVariantPick((current) => {
                            const picked = current[group.id] ?? []
                            if (group.max_select <= 1) {
                              return { ...current, [group.id]: [option.id] }
                            }
                            return {
                              ...current,
                              [group.id]: chosen
                                ? picked.filter((id) => id !== option.id)
                                : [...picked, option.id],
                            }
                          })
                        }
                      >
                        {option.name}
                        {option.price_delta !== 0 && (
                          <small>
                            {option.price_delta > 0 ? '+' : '−'}
                            {rupiah(Math.abs(option.price_delta))}
                          </small>
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}

            <div className="waiter-qty">
              <button type="button" onClick={() => setItemQty((value) => Math.max(1, value - 1))}>
                −
              </button>
              <span>{itemQty}</span>
              <button type="button" onClick={() => setItemQty((value) => Math.min(20, value + 1))}>
                +
              </button>
            </div>

            <input
              className="waiter-note"
              placeholder="Catatan untuk dapur (opsional)"
              value={itemNote}
              onChange={(event) => setItemNote(event.target.value)}
            />

            <button
              type="button"
              className="btn-primary btn-block"
              disabled={!variantReady(activeItem, variantPick)}
              onClick={confirmItem}
            >
              Tambah ·{' '}
              {rupiah((activeItem.price_final + activeVariantDelta(activeItem, variantPick)) * itemQty)}
            </button>
          </div>
        </div>
      )}

      <LoadingOverlay show={busy && !activeItem} label="Mengirim pesanan…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  )
}
