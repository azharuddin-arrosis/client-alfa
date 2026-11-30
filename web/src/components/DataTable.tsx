import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { FilterModal } from './FilterModal'
import { Icon } from './Icon'
import { countActiveFilters } from './filters'
import type { FilterField, FilterValues } from './filters'

interface PageInfo {
  current: number
  last: number
  total: number
  perPage: number
}

interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[]
  data: T[]
  /** Judul kartu (opsional). */
  title?: string
  /** Keterangan kecil di samping judul. */
  subtitle?: string
  /** Tombol aksi di kanan header (mis. "Tambah"). */
  actions?: ReactNode

  loading?: boolean
  emptyText?: string
  rowNumber?: boolean

  /** Pencarian — diketik user langsung memanggil onQueryChange (parent debounce). */
  query?: string
  onQueryChange?: (value: string) => void
  placeholder?: string

  /** Filter modal (funnel). */
  fields?: FilterField[]
  filters?: FilterValues
  onApplyFilters?: (values: FilterValues) => void

  /** Pagination. Tanpa `page`, tabel hanya menampilkan semua data. */
  page?: PageInfo
  onPageChange?: (page: number) => void

  /** Jumlah baris per halaman + opsi. */
  pageSize?: number
  pageSizeOptions?: number[]
  onPageSizeChange?: (size: number) => void

  sorting?: SortingState
  onSortingChange?: (sorting: SortingState) => void

  /** Kontrol tambahan di baris search (mis. select kategori). */
  toolbarExtra?: ReactNode
}

const formatNumber = (value: number) => new Intl.NumberFormat('id-ID').format(value)

/**
 * Tabel data lengkap: kartu + search + filter (modal) + page size + pager.
 * Gaya DataTables.net, mengikuti design token aplikasi.
 */
export function DataTable<T>({
  columns,
  data,
  title,
  subtitle,
  actions,
  loading = false,
  emptyText = 'Belum ada data.',
  rowNumber = false,
  query,
  onQueryChange,
  placeholder = 'Cari…',
  fields = [],
  filters = {},
  onApplyFilters,
  page,
  onPageChange,
  pageSize,
  pageSizeOptions = [10, 25, 50, 100],
  onPageSizeChange,
  sorting,
  onSortingChange,
  toolbarExtra,
}: DataTableProps<T>) {
  const [filterOpen, setFilterOpen] = useState(false)
  const [clientPage, setClientPage] = useState(1)
  const activeFilters = countActiveFilters(fields, filters)
  const hasToolbar = Boolean(onQueryChange) || fields.length > 0 || Boolean(toolbarExtra)

  const size = pageSize ?? page?.perPage ?? 10
  const clientLast = Math.max(1, Math.ceil(data.length / size))
  const currentPage = Math.min(clientPage, clientLast)

  // Reset halaman internal saat data/filter/ukuran berubah.
  useEffect(() => {
    setClientPage(1)
  }, [data.length, query, size])

  const viewData = page ? data : data.slice((currentPage - 1) * size, currentPage * size)

  const table = useReactTable({
    data: viewData,
    columns,
    state: { sorting: sorting ?? [] },
    onSortingChange: (updater) => {
      if (!onSortingChange) return
      const next = typeof updater === 'function' ? updater(sorting ?? []) : updater
      onSortingChange(next)
    },
    manualSorting: Boolean(onSortingChange),
    manualPagination: Boolean(page),
    getCoreRowModel: getCoreRowModel(),
  })

  const chips = useMemo(() => {
    const list: { key: string; label: string; value: string }[] = []

    for (const field of fields) {
      if (field.kind === 'range') {
        const min = filters[field.keyMin]
        const max = filters[field.keyMax]
        if (min || max) {
          list.push({ key: field.keyMin, label: field.label, value: `${min || '…'} – ${max || '…'}` })
        }
        continue
      }

      const value = filters[field.key]
      if (!value) continue

      if (field.kind === 'toggle') {
        list.push({ key: field.key, label: field.label, value: '' })
      } else {
        const option = field.options.find((item) => item.value === value)
        list.push({ key: field.key, label: field.label, value: option?.label ?? value })
      }
    }

    return list
  }, [fields, filters])

  const clearChip = (key: string) => {
    if (!onApplyFilters) return
    const next = { ...filters, [key]: '' }
    onApplyFilters(next)
  }

  const resetFilters = () => {
    if (!onApplyFilters) return
    const next: FilterValues = {}
    for (const field of fields) {
      if (field.kind === 'range') {
        next[field.keyMin] = ''
        next[field.keyMax] = ''
      } else {
        next[field.key] = ''
      }
    }
    onApplyFilters(next)
  }

  const viewPage = page ?? {
    current: currentPage,
    last: clientLast,
    total: data.length,
    perPage: size,
  }
  const showPager = Boolean(page) || data.length > 0
  const from = viewPage.total === 0 ? 0 : (viewPage.current - 1) * viewPage.perPage + 1
  const to = Math.min(viewPage.current * viewPage.perPage, viewPage.total)

  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(viewPage.current - 2, viewPage.last - 4))
    return Array.from({ length: Math.min(5, viewPage.last) }, (_, index) => start + index).filter(
      (number) => number <= viewPage.last,
    )
  }, [viewPage.current, viewPage.last])

  return (
    <section className="card dt-card">
      {(title || actions) && (
        <div className="dt-head">
          <div>
            {title && <h2 className="dt-title">{title}</h2>}
            {subtitle && <p className="dt-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="dt-head-actions">{actions}</div>}
        </div>
      )}

      {hasToolbar && (
        <div className="dt-toolbar">
          {onQueryChange && (
            <div className="dt-search">
              <Icon name="search" size={16} />
              <input
                value={query ?? ''}
                onChange={(event) => onQueryChange(event.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
              />
              {query && (
                <button
                  type="button"
                  className="dt-search-clear"
                  onClick={() => onQueryChange('')}
                  aria-label="Bersihkan pencarian"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {fields.length > 0 && onApplyFilters && (
            <button
              type="button"
              className={`dt-filter ${activeFilters > 0 ? 'is-active' : ''}`}
              onClick={() => setFilterOpen(true)}
              aria-haspopup="dialog"
            >
              <Icon name="settings" size={15} />
              Filter
              {activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}
            </button>
          )}

          {toolbarExtra}

          <label className="dt-size">
            <span>Tampilkan</span>
            <select
              value={size}
              onChange={(event) => onPageSizeChange?.(Number(event.target.value))}
              disabled={!onPageSizeChange}
              aria-label="Jumlah baris per halaman"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {chips.length > 0 && (
        <div className="dt-chips">
          <span className="dt-chips-label">Filter aktif</span>
          {chips.map((chip) => (
            <span key={chip.key} className="filter-chip">
              <span>
                {chip.label}
                {chip.value ? `: ${chip.value}` : ''}
              </span>
              <button
                type="button"
                onClick={() => clearChip(chip.key)}
                aria-label={`Hapus filter ${chip.label}`}
              >
                ✕
              </button>
            </span>
          ))}
          <button type="button" className="reset-filters" onClick={resetFilters}>
            Reset filter
          </button>
        </div>
      )}

      <div className="dt-scroll">
        <table className="table dt-table">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {rowNumber && <th className="dt-row-number">No</th>}
                {headerGroup.headers.map((header) => {
                  const sortable = header.column.getCanSort() && Boolean(onSortingChange)
                  const sorted = header.column.getIsSorted()

                  return (
                    <th key={header.id}>
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          className={`dt-sort ${sortable ? 'is-sortable' : ''}`}
                          onClick={sortable ? header.column.getToggleSortingHandler() : undefined}
                          disabled={!sortable}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sortable && (
                            <span className={`dt-sort-icon ${sorted ? 'is-active' : ''} ${sorted === 'desc' ? 'is-desc' : ''}`}>
                              <Icon name="chevron" size={13} />
                            </span>
                          )}
                        </button>
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={columns.length + (rowNumber ? 1 : 0)} className="dt-empty">
                  Memuat data…
                </td>
              </tr>
            )}

            {!loading &&
              table.getRowModel().rows.map((row, index) => (
                <tr key={row.id}>
                  {rowNumber && (
                    <td className="dt-row-number">
                      {(viewPage.current - 1) * viewPage.perPage + index + 1}
                    </td>
                  )}
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                  ))}
                </tr>
              ))}

            {!loading && table.getRowModel().rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + (rowNumber ? 1 : 0)} className="dt-empty">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="dt-foot">
        <span className="dt-info">
          {formatNumber(data.length) === '0'
            ? 'Tidak ada data'
            : `Menampilkan ${formatNumber(from)}–${formatNumber(to)} dari ${formatNumber(viewPage.total)}`}
        </span>

        {showPager && (
          <div className="dt-pager">
            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={viewPage.current <= 1}
              onClick={() => {
                if (page) onPageChange?.(viewPage.current - 1)
                else setClientPage(viewPage.current - 1)
              }}
            >
              ‹ Sebelumnya
            </button>

            {pageNumbers.map((number) => (
              <button
                key={number}
                type="button"
                className={`dt-page ${number === viewPage.current ? 'is-active' : ''}`}
                onClick={() => {
                  if (page) onPageChange?.(number)
                  else setClientPage(number)
                }}
              >
                {number}
              </button>
            ))}

            <button
              type="button"
              className="btn-ghost btn-sm"
              disabled={viewPage.current >= viewPage.last}
              onClick={() => {
                if (page) onPageChange?.(viewPage.current + 1)
                else setClientPage(viewPage.current + 1)
              }}
            >
              Berikutnya ›
            </button>
          </div>
        )}
      </div>

      {filterOpen && onApplyFilters && (
        <FilterModal
          title="Filter"
          fields={fields}
          values={filters}
          onClose={() => setFilterOpen(false)}
          onApply={(values) => {
            onApplyFilters(values)
            setFilterOpen(false)
          }}
        />
      )}
    </section>
  )
}
