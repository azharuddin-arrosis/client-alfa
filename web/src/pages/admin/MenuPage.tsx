import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { SearchSelect } from '../../components/SearchSelect'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { rupiah } from '../../lib/format'
import type { ApiCategory, ApiMenuItem, PageMeta } from '../../lib/menu'

const PER_PAGE = 18

const discountLabel = (item: ApiMenuItem) => {
  if (!item.promo_type || !item.promo_value) return null
  if (item.promo_price === null) return null

  return item.promo_type === 'percent'
    ? `-${item.promo_value}%`
    : `-${new Intl.NumberFormat('id-ID').format(item.promo_value)}`
}

export function MenuPage() {
  const [categories, setCategories] = useState<ApiCategory[]>([])
  const [items, setItems] = useState<ApiMenuItem[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [page, setPage] = useState(1)
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<'all' | number>('all')
  const [view, setView] = useState<'cards' | 'table'>('cards')
  const [toast, setToast] = useState<string | null>(null)

  const sortParam = sorting[0] ?? { id: 'name', desc: false }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await api.menuItems.list({
        categoryId: activeCategory === 'all' ? undefined : activeCategory,
        q: query.trim() || undefined,
        page,
        perPage: PER_PAGE,
        sort: sortParam.id,
        direction: sortParam.desc ? 'desc' : 'asc',
      })
      setItems(response.data as ApiMenuItem[])
      setMeta(response.meta as PageMeta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat menu.')
    } finally {
      setLoading(false)
    }
  }, [activeCategory, page, query, sortParam.id, sortParam.desc])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    api.categories
      .list()
      .then((response) => setCategories(response.data as ApiCategory[]))
      .catch(() => setCategories([]))
  }, [])

  const toggleAvailability = async (item: ApiMenuItem) => {
    const next = !item.is_available
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, is_available: next } : row)),
    )
    try {
      await api.menuItems.setAvailability(item.id, next)
      setToast(next ? `${item.name} tersedia kembali` : `${item.name} ditandai habis (86)`)
    } catch (cause) {
      setItems((current) =>
        current.map((row) => (row.id === item.id ? { ...row, is_available: !next } : row)),
      )
      setError(cause instanceof Error ? cause.message : 'Gagal mengubah status menu.')
    }
  }

  const remove = async (item: ApiMenuItem) => {
    if (!window.confirm(`Hapus "${item.name}" dari menu?`)) return
    try {
      await api.menuItems.remove(item.id)
      setToast('Menu dihapus')
      void load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus menu.')
    }
  }

  const columns = useMemo<ColumnDef<ApiMenuItem, unknown>[]>(
    () => [
      {
        id: 'image',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-thumb">
            {row.original.image ? <img src={row.original.image} alt="" loading="lazy" /> : null}
          </div>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Menu',
        cell: ({ row }) => (
          <div className="branch-cell">
            <Link to={`/admin/menu/${row.original.id}`} className="strong dt-link">
              {row.original.name}
            </Link>
            <small>{row.original.category}</small>
          </div>
        ),
      },
      {
        accessorKey: 'price',
        header: 'Harga',
        cell: ({ row }) => (
          <div className="dt-price">
            {row.original.promo_price !== null ? (
              <>
                <s>{rupiah(row.original.price)}</s>
                <strong>{rupiah(row.original.promo_price)}</strong>
              </>
            ) : (
              <strong>{rupiah(row.original.price)}</strong>
            )}
          </div>
        ),
      },
      {
        id: 'promo',
        header: 'Promo',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.promo_price !== null ? (
            <span className="pill warn">{row.original.promo_label ?? 'Promo'}</span>
          ) : (
            <span style={{ color: 'var(--muted)' }}>—</span>
          ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${row.original.is_available ? 'ok' : 'danger'}`}>
            {row.original.is_available ? 'Tersedia' : 'Habis'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-actions">
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => toggleAvailability(row.original)}
            >
              {row.original.is_available ? 'Set habis' : 'Set tersedia'}
            </button>
            <Link to={`/admin/menu/${row.original.id}`} className="btn-ghost btn-sm">
              Ubah
            </Link>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Menu &amp; harga</h1>
          <p>Data ini yang dipakai kasir di POS. Promo aktif otomatis memotong harga jual.</p>
        </div>
        <Link to="/admin/menu/new" className="btn-primary">
          Tambah menu
        </Link>
      </div>

      <div className="toolbar">
        <label className="search-field">
          <Icon name="search" size={17} />
          <span className="sr-only">Cari menu</span>
          <input
            placeholder="Cari nama menu…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
          />
        </label>

        <div className="toolbar-select">
          <SearchSelect
            label=""
            value={activeCategory === 'all' ? 'all' : String(activeCategory)}
            onChange={(value) => {
              setActiveCategory(value === 'all' ? 'all' : Number(value))
              setPage(1)
            }}
            options={[
              { value: 'all', label: 'Semua kategori', hint: `${meta?.total ?? 0} menu` },
              ...categories.map((category) => ({
                value: String(category.id),
                label: category.name,
                hint: `${category.items_count ?? 0} menu`,
              })),
            ]}
            placeholder="Pilih kategori…"
          />
        </div>

        <div className="seg seg-light" role="group" aria-label="Tampilan">
          <button
            type="button"
            className={view === 'cards' ? 'is-active' : ''}
            onClick={() => setView('cards')}
          >
            Kartu
          </button>
          <button
            type="button"
            className={view === 'table' ? 'is-active' : ''}
            onClick={() => setView('table')}
          >
            Tabel
          </button>
        </div>

        <span className="pill neutral">{meta?.total ?? 0} menu</span>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {view === 'table' ? (
        <section className="card">
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            sorting={sorting}
            onSortingChange={(next) => {
              setSorting(next)
              setPage(1)
            }}
            page={
              meta
                ? {
                    current: meta.current_page,
                    last: meta.last_page,
                    total: meta.total,
                    perPage: meta.per_page,
                  }
                : undefined
            }
            onPageChange={setPage}
            emptyText="Belum ada menu pada filter ini."
          />
        </section>
      ) : (
        <>
          <div className="menu-grid">
            {items.map((item) => {
              const discount = discountLabel(item)

              return (
                <article key={item.id} className={`menu-card ${item.is_available ? '' : 'is-out'}`}>
                  <Link to={`/admin/menu/${item.id}`} className="menu-thumb">
                    {item.image ? <img src={item.image} alt={item.name} loading="lazy" /> : null}

                    {(item.promo_price !== null || item.is_bestseller) && (
                      <span className={`ribbon ${item.promo_price !== null ? 'ribbon-promo' : ''}`}>
                        {item.promo_price !== null ? 'Promo' : 'Terlaris'}
                      </span>
                    )}

                    {discount && <span className="discount-badge">{discount}</span>}

                    <span className={`status-badge ${item.is_available ? 'is-ok' : 'is-off'}`}>
                      {item.is_available ? 'Tersedia' : 'Habis · 86'}
                    </span>
                  </Link>

                  <div className="menu-body">
                    <span className="chip chip-muted">{item.category}</span>
                    <strong className="menu-name" title={item.name}>
                      {item.name}
                    </strong>

                    <div className="menu-price-row">
                      {item.promo_price !== null ? (
                        <>
                          <s className="price-strike">{rupiah(item.price)}</s>
                          <span className="menu-price">{rupiah(item.promo_price)}</span>
                        </>
                      ) : (
                        <span className="menu-price">{rupiah(item.price)}</span>
                      )}
                    </div>

                    <div className="menu-foot">
                      <button
                        type="button"
                        className={`switch ${item.is_available ? 'is-on' : ''}`}
                        onClick={() => toggleAvailability(item)}
                        aria-pressed={item.is_available}
                        aria-label={`Ubah ketersediaan ${item.name}`}
                      >
                        <span />
                        {item.is_available ? 'Tersedia' : 'Habis'}
                      </button>
                      <Link
                        to={`/admin/menu/${item.id}`}
                        className="icon-btn icon-btn-light"
                        aria-label={`Ubah ${item.name}`}
                      >
                        <Icon name="settings" size={16} />
                      </Link>
                      <button
                        type="button"
                        className="icon-btn icon-btn-light"
                        onClick={() => remove(item)}
                        aria-label={`Hapus ${item.name}`}
                      >
                        <Icon name="close" size={16} />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}

            {!loading && items.length === 0 && (
              <p style={{ color: 'var(--muted)' }}>Belum ada menu pada filter ini.</p>
            )}
            {loading && <p style={{ color: 'var(--muted)' }}>Memuat menu…</p>}
          </div>

          {meta && meta.last_page > 1 && (
            <div className="pager">
              <span className="dt-info">
                Halaman {meta.current_page} dari {meta.last_page} · {meta.total} menu
              </span>
              <div className="dt-pager">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={meta.current_page <= 1}
                  onClick={() => setPage(meta.current_page - 1)}
                >
                  Sebelumnya
                </button>
                {Array.from({ length: Math.min(5, meta.last_page) }, (_, index) => {
                  const start = Math.max(1, Math.min(meta.current_page - 2, meta.last_page - 4))
                  const number = start + index
                  if (number > meta.last_page) return null

                  return (
                    <button
                      key={number}
                      type="button"
                      className={`dt-page ${number === meta.current_page ? 'is-active' : ''}`}
                      onClick={() => setPage(number)}
                    >
                      {number}
                    </button>
                  )
                })}
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={meta.current_page >= meta.last_page}
                  onClick={() => setPage(meta.current_page + 1)}
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
