import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { ListToolbar } from '../../components/ListToolbar'
import { useDebounced } from '../../components/filters'
import type { FilterField, FilterValues } from '../../components/filters'
import { number, rupiah } from '../../lib/format'
import { inventoryApi } from '../../lib/inventory'
import type { InventoryCategory, InventoryItem, PageMeta } from '../../lib/inventory'
import './inventory.css'

const PER_PAGE = 15

export function InventoryPage() {
  const [categories, setCategories] = useState<InventoryCategory[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const debouncedQuery = useDebounced(query, 350)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const response = await inventoryApi.items.list({
        q: debouncedQuery.trim() || undefined,
        categoryId: filters.category ? Number(filters.category) : undefined,
        page,
        perPage: PER_PAGE,
      })
      setItems(response.data)
      setMeta(response.meta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat bahan baku.')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, page, filters.category])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    inventoryApi.categories
      .list()
      .then((response) => setCategories(response.data))
      .catch(() => setCategories([]))
  }, [])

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
          <h1>Bahan baku</h1>
          <p>Master item inventory: kode, satuan, yield, dan HPP rata-rata per bahan.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <Link to="/admin/inventory/mutations" className="btn-ghost">
            Riwayat mutasi
          </Link>
          <Link to="/admin/inventory/stock" className="btn-ghost">
            Stok gudang
          </Link>
          <Link to="/admin/inventory/new" className="btn-primary">
            Tambah bahan
          </Link>
        </div>
      </div>

      <ListToolbar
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
          page={
            meta
              ? {
                  current: meta.current_page,
                  last: meta.last_page,
                  total: meta.total,
                  perPage: meta.per_page ?? PER_PAGE,
                }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Belum ada bahan pada filter ini."
        />
      </section>
    </>
  )
}
