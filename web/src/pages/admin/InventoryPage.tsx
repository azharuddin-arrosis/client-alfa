import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { useDebounced } from '../../components/filters'
import type { FilterField, FilterValues } from '../../components/filters'
import { number, rupiah } from '../../lib/format'
import { qk } from '../../lib/queryClient'
import { inventoryApi } from '../../lib/inventory'
import type { InventoryCategory, InventoryItem, PageMeta } from '../../lib/inventory'
import './inventory.css'
import { InventoryTabs } from '../../components/InventoryTabs'

const PER_PAGE = 10

export function InventoryPage() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PER_PAGE)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})

  const debouncedQuery = useDebounced(query, 350)

  const itemsQuery = useQuery({
    queryKey: [...qk.menu, 'inventory-items', debouncedQuery, page, pageSize, filters.category ?? ''],
    queryFn: () =>
      inventoryApi.items.list({
        q: debouncedQuery.trim() || undefined,
        categoryId: filters.category ? Number(filters.category) : undefined,
        page,
        perPage: pageSize,
      }),
    placeholderData: keepPreviousData,
  })

  const categoriesQuery = useQuery({
    queryKey: [...qk.menu, 'inventory-categories'],
    queryFn: () => inventoryApi.categories.list(),
    staleTime: 5 * 60_000,
  })

  const items = (itemsQuery.data?.data ?? []) as InventoryItem[]
  const meta = (itemsQuery.data?.meta ?? null) as PageMeta | null
  const categories = (categoriesQuery.data?.data ?? []) as InventoryCategory[]
  const loading = itemsQuery.isPending || itemsQuery.isFetching
  const error = itemsQuery.error instanceof Error ? itemsQuery.error.message : null

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        kind: 'select',
        key: 'category',
        label: 'Kategori',
        options: categories.map((category) => ({
          value: String(category.id),
          label: category.name,
        })),
        placeholder: 'Semua kategori',
      },
    ],
    [categories],
  )

  const columns = useMemo<ColumnDef<InventoryItem, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => <span className="inv-mono strong">{row.original.code}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama bahan',
        cell: ({ row }) => (
          <div className="inv-cell">
            <Link to={`/admin/inventory/${row.original.id}`} className="strong dt-link">
              {row.original.name}
            </Link>
            {row.original.uoms.length > 1 && (
              <small>{row.original.uoms.length} satuan</small>
            )}
          </div>
        ),
      },
      {
        id: 'category',
        header: 'Kategori',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.category ? (
            <span className="chip chip-muted">{row.original.category}</span>
          ) : (
            <span className="inv-muted">—</span>
          ),
      },
      {
        accessorKey: 'base_uom',
        header: 'UoM dasar',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-mono">{row.original.base_uom}</span>,
      },
      {
        accessorKey: 'min_stock',
        header: 'Stok min',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-num">
            {number(row.original.min_stock)} {row.original.base_uom}
          </span>
        ),
      },
      {
        accessorKey: 'yield_pct',
        header: 'Yield',
        enableSorting: false,
        cell: ({ row }) => <span className="inv-num">{number(row.original.yield_pct)}%</span>,
      },
      {
        accessorKey: 'average_cost',
        header: 'HPP rata-rata',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-num">{rupiah(row.original.average_cost)}</span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${row.original.is_active ? 'ok' : 'neutral'}`}>
            {row.original.is_active ? 'Aktif' : 'Nonaktif'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-actions">
            <Link
              to={`/admin/inventory/${row.original.id}`}
              className="icon-btn icon-btn-light"
              title="Ubah bahan"
              aria-label={`Ubah ${row.original.name}`}
            >
              <Icon name="settings" size={16} />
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
          <h1>Inventory</h1>
          <p>Master item inventory: kode, satuan, yield, dan HPP rata-rata per bahan.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to="/admin/inventory/mutations" className="btn-ghost">
            Riwayat mutasi
          </Link>
          <Link to="/admin/inventory/stock" className="btn-ghost">
            Stok gudang
          </Link>
        </div>
      </div>

      <InventoryTabs />


      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
        pageSize={pageSize}
        onPageSizeChange={(value) => {
          setPageSize(value)
          setPage(1)
        }}
        actions={
          <Link to="/admin/inventory/new" className="btn-primary">
            Tambah bahan
          </Link>
        }
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari kode atau nama bahan…"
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
          page={
            meta
              ? {
                  current: meta.current_page,
                  last: meta.last_page,
                  total: meta.total,
                  perPage: meta.per_page ?? pageSize,
                }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Belum ada bahan pada filter ini."
        />
    </>
  )
}
