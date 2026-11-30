import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { ListToolbar } from '../../components/ListToolbar'
import { useDebounced } from '../../components/filters'
import type { FilterField, FilterValues } from '../../components/filters'
import { number } from '../../lib/format'
import { inventoryApi, MUTATION_TYPES } from '../../lib/inventory'
import type { InventoryItem, PageMeta, StockMutation, Warehouse } from '../../lib/inventory'
import './inventory.css'

const PER_PAGE = 20

const POSITIVE_TYPES = new Set(['grn_in', 'transfer_in', 'production_in', 'return'])

const typeLabel = (value: string) =>
  MUTATION_TYPES.find((type) => type.value === value)?.label ?? value

const typeTone = (value: string) => {
  if (value === 'adjust') return 'warn'
  return POSITIVE_TYPES.has(value) ? 'ok' : 'danger'
}

const formatTime = (value: string) =>
  new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

export function StockMutationsPage() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [items, setItems] = useState<InventoryItem[]>([])
  const [mutations, setMutations] = useState<StockMutation[]>([])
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
      const response = await inventoryApi.mutations.list({
        warehouseId: filters.warehouse ? Number(filters.warehouse) : undefined,
        itemId: filters.item ? Number(filters.item) : undefined,
        type: filters.type || undefined,
        page,
      })
      setMutations(response.data)
      setMeta(response.meta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat riwayat mutasi.')
    } finally {
      setLoading(false)
    }
  }, [filters.warehouse, filters.item, filters.type, page])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    inventoryApi.warehouses
      .list()
      .then((response) => setWarehouses(response.data))
      .catch(() => setWarehouses([]))
    inventoryApi.items
      .list({ perPage: 200 })
      .then((response) => setItems(response.data))
      .catch(() => setItems([]))
  }, [])

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        kind: 'select',
        key: 'warehouse',
        label: 'Gudang',
        options: warehouses.map((warehouse) => ({
          value: String(warehouse.id),
          label: `${warehouse.code} · ${warehouse.name}`,
        })),
        placeholder: 'Semua gudang',
      },
      {
        kind: 'select',
        key: 'type',
        label: 'Tipe mutasi',
        options: MUTATION_TYPES.map((type) => ({ value: type.value, label: type.label })),
        placeholder: 'Semua tipe',
      },
      {
        kind: 'select',
        key: 'item',
        label: 'Bahan',
        options: items.map((item) => ({
          value: String(item.id),
          label: `${item.code} · ${item.name}`,
        })),
        placeholder: 'Semua bahan',
      },
    ],
    [warehouses, items],
  )

  // Pencarian teks menyaring hasil di sisi klien (API mutasi belum punya parameter q).
  const visible = useMemo(() => {
    const term = debouncedQuery.trim().toLowerCase()
    if (!term) return mutations
    return mutations.filter(
      (row) =>
        row.item.name.toLowerCase().includes(term) ||
        row.warehouse.name.toLowerCase().includes(term) ||
        (row.note ?? '').toLowerCase().includes(term),
    )
  }, [mutations, debouncedQuery])

  const columns = useMemo<ColumnDef<StockMutation, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Waktu',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-nowrap inv-num">{formatTime(row.original.created_at)}</span>
        ),
      },
      {
        id: 'item',
        header: 'Item',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="inv-cell">
            <span className="strong">{row.original.item.name}</span>
            <small>{row.original.item.base_uom}</small>
          </div>
        ),
      },
      {
        id: 'warehouse',
        header: 'Gudang',
        enableSorting: false,
        cell: ({ row }) => <span>{row.original.warehouse.name}</span>,
      },
      {
        id: 'type',
        header: 'Tipe',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${typeTone(row.original.type)}`}>
            {typeLabel(row.original.type)}
          </span>
        ),
      },
      {
        accessorKey: 'qty',
        header: 'Qty',
        enableSorting: false,
        cell: ({ row }) => {
          const value = Number(row.original.qty)
          const positive = value >= 0
          return (
            <span className={`inv-delta ${positive ? 'is-pos' : 'is-neg'}`}>
              {positive ? '+' : '−'}
              {number(Math.abs(value))}
            </span>
          )
        },
      },
      {
        id: 'balance',
        header: 'Sisa stok',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="inv-num">
            {number(row.original.qty_after)} {row.original.item.base_uom}
          </span>
        ),
      },
      {
        id: 'note',
        header: 'Catatan',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.note ? (
            <span style={{ color: 'var(--muted)' }}>{row.original.note}</span>
          ) : (
            <span className="inv-muted">—</span>
          ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory" className="back-link">
            ← Kembali ke bahan baku
          </Link>
          <h1>Riwayat mutasi stok</h1>
          <p>Jejak masuk, keluar, penyesuaian, dan waste seluruh gudang.</p>
        </div>
        <Link to="/admin/inventory/stock" className="btn-ghost">
          Stok gudang
        </Link>
      </div>

      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Cari item, gudang, atau catatan…"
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
          data={visible}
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
          emptyText="Belum ada mutasi pada filter ini."
        />
      </section>
    </>
  )
}
