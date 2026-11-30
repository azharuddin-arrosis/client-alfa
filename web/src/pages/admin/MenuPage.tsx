import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { ListToolbar } from '../../components/ListToolbar'
import { Toast } from '../../components/Toast'
import { useDebounced } from '../../components/filters'
import type { FilterField, FilterValues } from '../../components/filters'
import { api } from '../../lib/api'
import { rupiah } from '../../lib/format'
import type { ApiBranch, ApiCategory, ApiMenuItem, PageMeta } from '../../lib/menu'

const PER_PAGE = 15

const FILTER_FIELDS: FilterField[] = [
  { kind: 'select', key: 'category', label: 'Kategori', options: [], placeholder: 'Semua kategori' },
  { kind: 'select', key: 'branch', label: 'Siap di cabang', options: [], placeholder: 'Semua cabang' },
  {
    kind: 'select',
    key: 'promo',
    label: 'Promo',
    options: [
      { value: 'yes', label: 'Ada promo' },
      { value: 'no', label: 'Tanpa promo' },
    ],
    placeholder: 'Semua',
  },
  {
    kind: 'select',
    key: 'status',
    label: 'Status menu',
    options: [
      { value: 'available', label: 'Tersedia' },
      { value: 'unavailable', label: 'Habis (86)' },
    ],
    placeholder: 'Semua status',
  },
  { kind: 'toggle', key: 'bestseller', label: 'Hanya menu terlaris' },
]

const discountLabel = (item: ApiMenuItem) => {
  if (!item.promo_type || !item.promo_value || item.promo_price === null) return null

  return item.promo_type === 'percent'
    ? `Diskon ${item.promo_value}%`
    : `Potongan ${rupiah(item.promo_value)}`
}

export function MenuPage() {
  const [categories, setCategories] = useState<ApiCategory[]>([])
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [items, setItems] = useState<ApiMenuItem[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [page, setPage] = useState(1)
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }])
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const debouncedQuery = useDebounced(query, 350)
  const sortParam = sorting[0] ?? { id: 'name', desc: false }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const response = await api.menuItems.list({
        q: debouncedQuery.trim() || undefined,
        page,
        perPage: PER_PAGE,
        sort: sortParam.id,
        direction: sortParam.desc ? 'desc' : 'asc',
        categoryId: filters.category ? Number(filters.category) : undefined,
        branchId: filters.branch ? Number(filters.branch) : undefined,
        promo: filters.promo === 'yes' ? 'yes' : filters.promo === 'no' ? 'no' : undefined,
        available:
          filters.status === 'available'
            ? true
            : filters.status === 'unavailable'
              ? false
              : undefined,
        bestseller: filters.bestseller === '1' ? true : undefined,
      })
      setItems(response.data as ApiMenuItem[])
      setMeta(response.meta as PageMeta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat menu.')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, page, sortParam.id, sortParam.desc, filters])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    api.categories
      .list()
      .then((response) => setCategories(response.data as ApiCategory[]))
      .catch(() => setCategories([]))

    api.branches
      .list()
      .then((response) => setBranches(response.data as ApiBranch[]))
      .catch(() => setBranches([]))
  }, [])

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        ...(FILTER_FIELDS[0] as Extract<FilterField, { kind: 'select' }>),
        options: categories.map((category) => ({
          value: String(category.id),
          label: category.name,
        })),
      },
      {
        ...(FILTER_FIELDS[1] as Extract<FilterField, { kind: 'select' }>),
        options: branches.map((branch) => ({
          value: String(branch.id),
          label: `${branch.code} · ${branch.name}`,
        })),
      },
      FILTER_FIELDS[2],
      FILTER_FIELDS[3],
      FILTER_FIELDS[4],
    ],
    [categories, branches],
  )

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
        id: 'image',
        header: 'Gambar',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-thumb">
            {row.original.image ? <img src={row.original.image} alt="" loading="lazy" /> : null}
            {(row.original.images?.length ?? 0) > 1 && (
              <span className="dt-thumb-count">{row.original.images?.length}</span>
            )}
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
        id: 'discount',
        header: 'Label diskon',
        enableSorting: false,
        cell: ({ row }) => {
          const label = discountLabel(row.original)
          if (!label) return <span style={{ color: 'var(--muted)' }}>—</span>

          return (
            <div className="dt-discount">
              <span className="pill warn">{label}</span>
              {row.original.promo_label && <small>{row.original.promo_label}</small>}
            </div>
          )
        },
      },
      {
        id: 'branches',
        header: 'Siap di cabang',
        enableSorting: false,
        cell: ({ row }) => {
          const ready = (row.original.branches ?? []).filter((branch) => branch.is_available)
          if (ready.length === 0) {
            return <span style={{ color: 'var(--muted)' }}>Belum ada cabang</span>
          }

          return (
            <div className="dt-branches">
              {ready.slice(0, 3).map((branch) => (
                <span key={branch.id} className="chip chip-muted" title={branch.name}>
                  {branch.code}
                </span>
              ))}
              {ready.length > 3 && <span className="chip chip-muted">+{ready.length - 3}</span>}
            </div>
          )
        },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-icon-actions">
            <Link
              to={`/admin/menu/${row.original.id}`}
              className="icon-btn icon-btn-light"
              title="Ubah menu"
              aria-label={`Ubah ${row.original.name}`}
            >
              <Icon name="settings" size={16} />
            </Link>
            <button
              type="button"
              className={`icon-btn icon-btn-light ${row.original.is_available ? 'is-warn' : ''}`}
              onClick={() => toggleAvailability(row.original)}
              title={row.original.is_available ? 'Tandai habis (86)' : 'Tandai tersedia'}
              aria-label={`Ubah ketersediaan ${row.original.name}`}
            >
              <Icon name={row.original.is_available ? 'alert' : 'check'} size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light is-danger"
              onClick={() => remove(row.original)}
              title="Hapus menu"
              aria-label={`Hapus ${row.original.name}`}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [load],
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

      <ListToolbar
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari nama menu…"
        fields={filterFields}
        filters={filters}
        onApplyFilters={(values) => {
          setFilters(values)
          setPage(1)
        }}
      />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card">
        <DataTable
          rowNumber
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

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
