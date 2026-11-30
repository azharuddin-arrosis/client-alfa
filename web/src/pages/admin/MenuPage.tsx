import { useMemo, useState } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { ConfirmModal } from '../../components/ConfirmModal'
import { DataTable } from '../../components/DataTable'
import { LoadingOverlay } from '../../components/LoadingOverlay'
import { Icon } from '../../components/Icon'
import { Toast } from '../../components/Toast'
import { useDebounced } from '../../components/filters'
import { useCan } from '../../lib/useCan'
import type { FilterField, FilterValues } from '../../components/filters'
import { api } from '../../lib/api'
import { rupiah } from '../../lib/format'
import { qk } from '../../lib/queryClient'
import type { ApiBranch, ApiCategory, ApiMenuItem, PageMeta } from '../../lib/menu'
import { MenuCategoriesPanel } from './menu/MenuCategoriesPanel'

const PER_PAGE = 10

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

function MenuItemsPanel() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PER_PAGE)
  const [sorting, setSorting] = useState<SortingState>([{ id: 'created_at', desc: true }])
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const queryClient = useQueryClient()
  const [actionError, setActionError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [pending, setPending] = useState<{ kind: 'delete' | 'publish' | 'unpublish'; item: ApiMenuItem } | null>(null)

  const debouncedQuery = useDebounced(query, 350)
  const sortParam = sorting[0] ?? { id: 'created_at', desc: true }

  const itemsQuery = useQuery({
    queryKey: [
      ...qk.menu,
      'list',
      page,
      pageSize,
      debouncedQuery,
      filters.category ?? '',
      filters.branch ?? '',
      filters.promo ?? '',
      filters.status ?? '',
      filters.bestseller ?? '',
      sortParam.id,
      sortParam.desc ? 'desc' : 'asc',
    ],
    queryFn: () =>
      api.menuItems.list({
        q: debouncedQuery.trim() || undefined,
        page,
        perPage: pageSize,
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
      }),
    placeholderData: keepPreviousData,
  })

  const categoriesQuery = useQuery({
    queryKey: [...qk.menu, 'categories'],
    queryFn: () => api.categories.list(),
    staleTime: 5 * 60_000,
  })

  const branchesQuery = useQuery({
    queryKey: [...qk.branches],
    queryFn: () => api.branches.list(),
    staleTime: 5 * 60_000,
  })

  const items = (itemsQuery.data?.data ?? []) as ApiMenuItem[]
  const meta = (itemsQuery.data?.meta ?? null) as PageMeta | null
  const categories = (categoriesQuery.data?.data ?? []) as ApiCategory[]
  const branches = (branchesQuery.data?.data ?? []) as ApiBranch[]
  const loading = itemsQuery.isPending || itemsQuery.isFetching
  const error =
    actionError ?? (itemsQuery.error instanceof Error ? itemsQuery.error.message : null)

  const actionMutation = useMutation({
    mutationFn: async (target: { kind: 'delete' | 'publish' | 'unpublish'; item: ApiMenuItem }) => {
      if (target.kind === 'delete') {
        await api.menuItems.remove(target.item.id)
        return
      }
      await api.menuItems.setAvailability(target.item.id, target.kind === 'publish')
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.menu })
      void queryClient.invalidateQueries({ queryKey: qk.dashboard })
    },
  })

  const busy = actionMutation.isPending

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

  const runPending = async () => {
    if (!pending) return
    setActionError(null)

    try {
      await actionMutation.mutateAsync(pending)
      setToast(
        pending.kind === 'delete'
          ? `"${pending.item.name}" dihapus (bisa dipulihkan dari recycle bin)`
          : pending.kind === 'publish'
            ? `"${pending.item.name}" diterbitkan ke POS`
            : `"${pending.item.name}" ditarik dari POS (86)`,
      )
      setPending(null)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Aksi gagal diproses.')
    }
  }

  const toggleAvailability = (item: ApiMenuItem) => {
    setPending({ kind: item.is_available ? 'unpublish' : 'publish', item })
  }

  const remove = (item: ApiMenuItem) => {
    setPending({ kind: 'delete', item })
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
    [],
  )

  return (
    <>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable        query={query}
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
          rowNumber
          columns={columns}
          data={items}
          loading={loading}
          sorting={sorting}
          onSortingChange={(next) => {
            setSorting(next)
            setPage(1)
          }}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size)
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

      {pending && (
        <ConfirmModal
          title={
            pending.kind === 'delete'
              ? 'Hapus menu?'
              : pending.kind === 'publish'
                ? 'Terbitkan menu ke POS?'
                : 'Tarik menu dari POS?'
          }
          description={
            pending.kind === 'delete'
              ? `"${pending.item.name}" akan dihapus dari daftar. Data tidak hilang permanen — masuk recycle bin dan bisa dipulihkan.`
              : pending.kind === 'publish'
                ? `"${pending.item.name}" akan bisa dijual di semua cabang yang terhubung.`
                : `"${pending.item.name}" akan ditandai habis (86) dan tidak bisa dijual sampai diterbitkan lagi.`
          }
          confirmLabel={
            pending.kind === 'delete' ? 'Ya, hapus' : pending.kind === 'publish' ? 'Ya, terbitkan' : 'Ya, tarik'
          }
          tone={pending.kind === 'delete' ? 'danger' : pending.kind === 'publish' ? 'primary' : 'warn'}
          loading={busy}
          onConfirm={runPending}
          onClose={() => setPending(null)}
        />
      )}

      <LoadingOverlay
        show={busy}
        label={
          pending?.kind === 'delete'
            ? 'Menghapus menu…'
            : pending?.kind === 'publish'
              ? 'Menerbitkan menu…'
              : 'Menarik menu dari POS…'
        }
      />

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}


type MenuTab = 'menu' | 'kategori' | 'varian'

function MenuVariantsPanel() {
  const [query, setQuery] = useState('')

  const variantsQuery = useQuery({
    queryKey: [...qk.menu, 'variants', 100],
    queryFn: () => api.menuItems.list({ perPage: 100 }),
    staleTime: 60_000,
  })

  const rows = (variantsQuery.data?.data ?? []) as ApiMenuItem[]
  const loading = variantsQuery.isPending
  const filtered = rows.filter((row) => row.name.toLowerCase().includes(query.toLowerCase()))

  const columns = useMemo<ColumnDef<ApiMenuItem, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Menu',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.category}</small>
          </div>
        ),
      },
      {
        id: 'variants',
        header: 'Varian',
        enableSorting: false,
        cell: ({ row }) => {
          const groups = row.original.variant_groups ?? []
          if (groups.length === 0) {
            return <span style={{ color: 'var(--muted)' }}>Belum ada varian</span>
          }
          return (
            <div className="dt-branches">
              {groups.map((group) => (
                <span key={group.id} className="chip chip-muted">
                  {group.name} · {group.options.length}
                </span>
              ))}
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
            <Link to={`/admin/menu/${row.original.id}/variants`} className="btn-ghost btn-sm">
              Atur varian
            </Link>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <DataTable
      title="Varian & add-on"
      subtitle="Varian punya harga sendiri; add-on dikelola di dalam form menu."
      rowNumber
      columns={columns}
      data={filtered}
      loading={loading}
      query={query}
      onQueryChange={setQuery}
      placeholder="Cari menu…"
      emptyText="Belum ada menu."
    />
  )
}

export function MenuPage() {
  const [tab, setTab] = useState<MenuTab>('menu')
  const can = useCan()
  const tabs: { key: MenuTab; label: string; permission?: string }[] = [
    { key: 'menu', label: 'Menu & foto', permission: 'menu.read' },
    { key: 'kategori', label: 'Kategori menu', permission: 'menu.manage' },
    { key: 'varian', label: 'Varian & add-on', permission: 'menu.manage' },
  ]
  const visibleTabs = tabs.filter((item) => can(item.permission))

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Menu &amp; harga</h1>
          <p>Menu, kategori, dan varian dalam satu tempat. Data ini yang dipakai kasir di POS.</p>
        </div>
        {tab === 'menu' && (
          <Link to="/admin/menu/new" className="btn-primary">
            Tambah menu
          </Link>
        )}
        {tab === 'kategori' && <span />}
      </div>

      <div className="dt-tabs" role="tablist" aria-label="Bagian menu">
        {visibleTabs.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`dt-tab ${tab === key ? 'is-active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'menu' && <MenuItemsPanel />}
      {tab === 'kategori' && <MenuCategoriesPanel />}
      {tab === 'varian' && <MenuVariantsPanel />}
    </>
  )
}
