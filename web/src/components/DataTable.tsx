import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { cloneElement, isValidElement, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { FilterModal } from './FilterModal'
import { FilterBuilderModal } from './FilterBuilderModal'
import { applyConditions } from './filterBuilder'
import type { FilterColumn, FilterCondition } from './filterBuilder'
import { Icon } from './Icon'
import { countActiveFilters } from './filters'
import type { FilterField, FilterValues } from './filters'
import { csvFilename, downloadCsv, downloadExcel } from '../lib/csv'
import type { CsvColumn } from '../lib/csv'

interface PageInfo {
  current: number
  last: number
  total: number
  perPage: number
}

interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[]
  data: T[]
  /** ID unik untuk menyimpan preferensi kolom. Default: path halaman. */
  tableId?: string
  title?: string
  subtitle?: string
  /** Tombol aksi halaman (mis. "Tambah") — tampil di toolbar. */
  actions?: ReactNode

  loading?: boolean
  /** Jumlah baris skeleton saat loading pertama. */
  loadingRows?: number
  error?: string | null
  onRetry?: () => void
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

  /** Pagination. Tanpa `page`, semua baris ditampilkan. */
  page?: PageInfo
  onPageChange?: (page: number) => void

  pageSize?: number
  pageSizeOptions?: number[]
  onPageSizeChange?: (size: number) => void

  sorting?: SortingState
  onSortingChange?: (sorting: SortingState) => void

  /** Kontrol tambahan di toolbar (mis. select kategori). */
  toolbarExtra?: ReactNode

  /** Aktifkan tombol export CSV (default true). */
  exportable?: boolean
  /** Aktifkan panel pilih kolom (default true). */
  hideableColumns?: boolean
}

const formatNumber = (value: number) => new Intl.NumberFormat('id-ID').format(value)

const storageKey = (tableId?: string) =>
  `dt-cols:${tableId ?? (typeof window !== 'undefined' ? window.location.pathname : 'default')}`

function SortIcon({ state }: { state: false | 'asc' | 'desc' }) {
  return (
    <span className={`dt-sort-icon ${state ? 'is-active' : ''} ${state === 'desc' ? 'is-desc' : ''}`}>
      <svg width="11" height="14" viewBox="0 0 11 14" fill="none" aria-hidden="true">
        <path d="M5.5 1.5 9 5.5H2z" fill="currentColor" opacity={state === 'asc' ? 1 : 0.45} />
        <path d="M5.5 12.5 2 8.5h7z" fill="currentColor" opacity={state === 'desc' ? 1 : 0.45} />
      </svg>
    </span>
  )
}

/**
 * Tabel data lengkap: kartu + toolbar (filter, search, kolom, export, aksi),
 * skeleton loading, sorting asc/desc, dan pager.
 */
export function DataTable<T>({
  columns,
  data,
  tableId,
  title,
  subtitle,
  actions,
  loading = false,
  loadingRows = 6,
  error = null,
  onRetry,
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
  exportable = true,
  hideableColumns = true,
}: DataTableProps<T>) {
  const [filterOpen, setFilterOpen] = useState(false)
  const [columnsOpen, setColumnsOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [internalQuery, setInternalQuery] = useState('')
  const columnsRef = useRef<HTMLDivElement>(null)
  const exportRef = useRef<HTMLDivElement>(null)

  const activeFilters = countActiveFilters(fields, filters)

  const filterColumns = useMemo<FilterColumn[]>(() => {
    return columns
      .map((column) => {
        const accessor = (column as { accessorKey?: string }).accessorKey
        const key = column.id ?? accessor ?? ''
        if (!key || key === 'actions') return null
        const meta = (column as { meta?: { filter?: Partial<FilterColumn> } }).meta?.filter
        // Tanpa meta pun kolom tetap bisa difilter sebagai teks (default),
        // supaya semua tabel punya filter tanpa harus menambah konfigurasi.
        return {
          key,
          label: meta?.label ?? (typeof column.header === 'string' ? column.header : key),
          type: meta?.type ?? 'text',
          options: meta?.options,
        } as FilterColumn
      })
      .filter((column): column is FilterColumn => column !== null)
  }, [columns])

  const hasLegacyFilter = fields.length > 0 && Boolean(onApplyFilters)
  // Legacy `fields` (filter predefined, biasanya server-side) diutamakan.
  const hasBuilder = !hasLegacyFilter && filterColumns.length > 0
  const hasFilter = hasLegacyFilter || hasBuilder

  const [applyingFilters, setApplyingFilters] = useState(false)
  const [conditions, setConditions] = useState<FilterCondition[]>(() => {
    try {
      const raw = localStorage.getItem(`dt-filters:${tableId ?? (typeof window !== 'undefined' ? window.location.pathname : '')}`)
      return raw ? (JSON.parse(raw) as FilterCondition[]) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(
        `dt-filters:${tableId ?? (typeof window !== 'undefined' ? window.location.pathname : '')}`,
        JSON.stringify(conditions),
      )
    } catch {
      // abaikan
    }
  }, [conditions, tableId])
  const canSearch = Boolean(onQueryChange) || !page
  const hasToolbar = true

  const serverSearch = Boolean(onQueryChange)
  const activeQuery = serverSearch ? (query ?? '') : internalQuery

  const rows = useMemo(() => {
    const base = hasBuilder ? applyConditions(data, conditions, filterColumns) : data
    if (serverSearch) return base
    const term = activeQuery.trim().toLowerCase()
    if (!term) return base

    return base.filter((row) =>
      Object.values(row as Record<string, unknown>).some((value) => {
        if (value === null || value === undefined) return false
        if (typeof value === 'string') return value.toLowerCase().includes(term)
        if (typeof value === 'number') return String(value).includes(term)
        if (typeof value === 'boolean') return String(value).includes(term)
        return false
      }),
    )
  }, [data, activeQuery, serverSearch, conditions, filterColumns, hasBuilder])

  const size = pageSize ?? page?.perPage ?? 10
  const viewPage = page ?? {
    current: 1,
    last: 1,
    total: rows.length,
    perPage: Math.max(1, rows.length),
  }
  const showPager = Boolean(page)

  // ---- pilih kolom (hide columns) ----
  const hideable = useMemo(
    () =>
      columns.filter(
        (column) =>
          column.id !== 'actions' &&
          (column as { enableHiding?: boolean }).enableHiding !== false,
      ),
    [columns],
  )

  const [visibility, setVisibility] = useState<Record<string, boolean>>(() => {
    if (!hideableColumns) return {}
    try {
      const raw = localStorage.getItem(storageKey(tableId))
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {}
    } catch {
      return {}
    }
  })

  useEffect(() => {
    if (!hideableColumns) return
    try {
      localStorage.setItem(storageKey(tableId), JSON.stringify(visibility))
    } catch {
      // localStorage tidak tersedia — abaikan.
    }
  }, [visibility, tableId, hideableColumns])

  useEffect(() => {
    if (!columnsOpen && !exportOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (!columnsRef.current?.contains(event.target as Node)) setColumnsOpen(false)
      if (!exportRef.current?.contains(event.target as Node)) setExportOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [columnsOpen, exportOpen])

  const toggleColumn = (id: string) =>
    setVisibility((current) => {
      const next = { ...current, [id]: current[id] === false }
      // Jangan biarkan semua kolom tersembunyi.
      const remaining = hideable.filter((column) => {
        const key = column.id ?? (column as { accessorKey?: string }).accessorKey ?? ''
        return next[key] !== false
      })
      if (remaining.length === 0) return current
      return next
    })

  const resetColumns = () => setVisibility({})

  const columnLabel = (column: ColumnDef<T, unknown>) =>
    typeof column.header === 'string'
      ? column.header
      : column.id ?? String((column as { accessorKey?: string }).accessorKey ?? '')

  // ---- export CSV (kolom terlihat, data yang sedang tampil) ----
  const exportColumns = useMemo<CsvColumn<T>[]>(() => {
    return columns
      .filter((column) => column.id !== 'actions')
      .filter((column) => visibility[column.id ?? ''] !== false)
      .map((column) => {
        const accessor = (column as { accessorKey?: string }).accessorKey
        const key = column.id ?? accessor ?? ''
        return {
          header: columnLabel(column),
          value: (row: T) => {
            if (accessor) {
              const value = (row as Record<string, unknown>)[accessor]
              return typeof value === 'number' || typeof value === 'string' ? value : ''
            }
            const value = (row as Record<string, unknown>)[key]
            return typeof value === 'number' || typeof value === 'string' ? value : ''
          },
        }
      })
  }, [columns, visibility])

  const exportName =
    tableId ??
    (typeof window !== 'undefined'
      ? window.location.pathname.replace(/^\/+|\/+$/g, '').replace(/\//g, '-')
      : 'data')

  const exportRows = () => downloadCsv(csvFilename(exportName || 'data'), exportColumns, rows)

  const exportExcel = () =>
    downloadExcel(csvFilename(exportName || 'data'), exportColumns, rows)

  // ---- table ----
  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting: sorting ?? [], columnVisibility: visibility },
    onColumnVisibilityChange: setVisibility,
    onSortingChange: (updater) => {
      if (!onSortingChange) return
      const next = typeof updater === 'function' ? updater(sorting ?? []) : updater
      onSortingChange(next)
    },
    manualSorting: Boolean(onSortingChange),
    manualPagination: Boolean(page),
    autoResetPageIndex: false,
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
    onApplyFilters({ ...filters, [key]: '' })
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

  const from = viewPage.total === 0 ? 0 : (viewPage.current - 1) * viewPage.perPage + 1
  const to = Math.min(viewPage.current * viewPage.perPage, viewPage.total)

  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(viewPage.current - 2, viewPage.last - 4))
    return Array.from({ length: Math.min(5, viewPage.last) }, (_, index) => start + index).filter(
      (number) => number <= viewPage.last,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewPage.current, viewPage.last])

  const renderActions = (node: ReactNode): ReactNode => {
    if (!isValidElement(node)) return node
    const element = node as ReactElement<{ children?: ReactNode; title?: string; 'aria-label'?: string; className?: string }>
    const label =
      typeof element.props.children === 'string'
        ? element.props.children
        : Array.isArray(element.props.children)
          ? element.props.children.filter((child) => typeof child === 'string').join(' ')
          : ''

    if (!label) return node

    return cloneElement(element, {
      title: element.props.title ?? label.trim(),
      'aria-label': element.props['aria-label'] ?? label.trim(),
      className: `dt-action-icon ${element.props.className ?? ''}`,
      children: <Icon name="plus" size={16} />,
    })
  }

  const refreshing = loading
  const showSkeleton = (loading || applyingFilters) && !error
  const skeletonRows = Math.min(
    Math.max(loadingRows, 3),
    Math.max(3, Math.min(page?.perPage ?? size ?? 10, 10)),
  )

  return (
    <section className="card dt-card">
      {(title || subtitle) && (
        <div className="dt-head">
          <div>
            {title && <h2 className="dt-title">{title}</h2>}
            {subtitle && <p className="dt-subtitle">{subtitle}</p>}
          </div>
        </div>
      )}

      {hasToolbar && (
        <div className="dt-toolbar">
          {page && onPageSizeChange && (
            <label className="dt-size">
              <select
                value={size}
                onChange={(event) => onPageSizeChange?.(Number(event.target.value))}
                aria-label="Jumlah baris per halaman"
              >
                {pageSizeOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          )}

          {canSearch && (
            <div className="dt-search">
              <Icon name="search" size={16} />
              <input
                value={activeQuery}
                onChange={(event) =>
                  serverSearch
                    ? onQueryChange?.(event.target.value)
                    : setInternalQuery(event.target.value)
                }
                placeholder={placeholder}
                aria-label={placeholder}
              />
              {activeQuery && (
                <button
                  type="button"
                  className="dt-search-clear"
                  onClick={() =>
                    serverSearch ? onQueryChange?.('') : setInternalQuery('')
                  }
                  aria-label="Bersihkan pencarian"
                >
                  ✕
                </button>
              )}
              {hasFilter && (
                <button
                  type="button"
                  className={`dt-search-caret ${(hasBuilder ? conditions.length : activeFilters) > 0 ? 'is-active' : ''}`}
                  onClick={() => setFilterOpen(true)}
                  aria-haspopup="dialog"
                  aria-label="Buka filter"
                  title="Filter"
                >
                  <Icon name="chevron" size={15} />
                  {(hasBuilder ? conditions.length : activeFilters) > 0 && (
                    <span className="filter-count">{hasBuilder ? conditions.length : activeFilters}</span>
                  )}
                </button>
              )}
            </div>
          )}

          {toolbarExtra}

          {refreshing && (
            <span className="dt-refreshing" role="status">
              <span className="dt-pulse" /> Memuat…
            </span>
          )}

          <div className="dt-toolbar-right">
            {hideableColumns && hideable.length > 1 && (
              <div className="dt-cols" ref={columnsRef}>
                <button
                  type="button"
                  className={`dt-tool-btn ${columnsOpen ? 'is-active' : ''}`}
                  onClick={() => setColumnsOpen((value) => !value)}
                  aria-haspopup="true"
                  aria-expanded={columnsOpen}
                  title="Pilih kolom"
                >
                  <Icon name="columns" size={16} />
                </button>

                {columnsOpen && (
                  <div className="dt-cols-pop" role="dialog" aria-label="Pilih kolom">
                    <strong>Tampilkan kolom</strong>
                    <div className="dt-cols-list">
                      {hideable.map((column) => {
                        const id = column.id ?? String((column as { accessorKey?: string }).accessorKey ?? '')
                        const checked = visibility[id] !== false
                        return (
                          <label key={id} className="dt-cols-item">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleColumn(id)}
                            />
                            <span>{columnLabel(column)}</span>
                          </label>
                        )
                      })}
                    </div>
                    <button type="button" className="dt-cols-reset" onClick={resetColumns}>
                      Reset ke default
                    </button>
                  </div>
                )}
              </div>
            )}

            {exportable && (
              <div className="dt-export" ref={exportRef}>
                <button
                  type="button"
                  className={`dt-tool-btn ${exportOpen ? 'is-active' : ''}`}
                  onClick={() => setExportOpen((value) => !value)}
                  disabled={rows.length === 0}
                  title="Export"
                  aria-label="Export"
                  aria-haspopup="true"
                  aria-expanded={exportOpen}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <path d="M12 3v12" />
                    <path d="m7 10 5 5 5-5" />
                    <path d="M4 21h16" />
                  </svg>
                </button>

                {exportOpen && (
                  <div className="dt-export-pop" role="menu" aria-label="Format export">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        exportRows()
                        setExportOpen(false)
                      }}
                    >
                      <span>CSV</span>
                      <small>*.csv — universal</small>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        exportExcel()
                        setExportOpen(false)
                      }}
                    >
                      <span>Excel</span>
                      <small>*.xls — buka di Excel</small>
                    </button>
                  </div>
                )}
              </div>
            )}

            {actions ? <div className="dt-actions">{renderActions(actions)}</div> : null}
          </div>
        </div>
      )}

      {hasBuilder && conditions.length > 0 && (
        <div className="dt-chips">
          <span className="dt-chips-label">Filter aktif</span>
          {conditions.map((condition, index) => {
            const column = filterColumns.find((item) => item.key === condition.key)
            return (
              <span key={condition.id} className="filter-chip">
                <span>
                  {index > 0 && (
                    <em className="chip-connector">
                      {(condition.connector ?? 'and') === 'or' ? 'ATAU' : 'DAN'}{' '}
                    </em>
                  )}
                  {column?.label ?? condition.key}: {condition.value || condition.operator}
                </span>
                <button
                  type="button"
                  onClick={() => setConditions((current) => current.filter((row) => row.id !== condition.id))}
                  aria-label="Hapus filter"
                >
                  ✕
                </button>
              </span>
            )
          })}
          <button type="button" className="reset-filters" onClick={() => setConditions([])}>
            Reset filter
          </button>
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

      {refreshing && <div className="dt-progress" aria-hidden="true"><span /></div>}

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
                          title={sortable ? `Urutkan ${columnLabel(header.column.columnDef as ColumnDef<T, unknown>)}` : undefined}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sortable && <SortIcon state={sorted} />}
                        </button>
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {showSkeleton &&
              Array.from({ length: skeletonRows }).map((_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`} className="dt-skeleton-row">
                  {rowNumber && <td className="dt-row-number"><span className="dt-skeleton" style={{ width: 18 }} /></td>}
                  {columns.map((_column, index) => (
                    <td key={`skeleton-${rowIndex}-${index}`}>
                      <span
                        className="dt-skeleton"
                        style={{ width: `${45 + ((rowIndex * 7 + index * 13) % 45)}%` }}
                      />
                    </td>
                  ))}
                </tr>
              ))}

            {!showSkeleton &&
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

            {!loading && error && (
              <tr>
                <td colSpan={columns.length + (rowNumber ? 1 : 0)} className="dt-empty">
                  <div className="dt-error">
                    <Icon name="alert" size={18} />
                    <span>{error}</span>
                    {onRetry && (
                      <button type="button" className="btn-ghost btn-sm" onClick={onRetry}>
                        Coba lagi
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}

            {!showSkeleton && !error && table.getRowModel().rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + (rowNumber ? 1 : 0)} className="dt-empty">
                  <div className="dt-empty-state">
                    <span className="dt-empty-icon">
                      <Icon name="kitchen" size={22} />
                    </span>
                    <strong>{emptyText}</strong>
                    <p>Data belum bisa disajikan. Coba ubah pencarian/filter atau muat ulang halaman.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="dt-foot">
        <span className="dt-info">
          {viewPage.total === 0
            ? 'Tidak ada data'
            : `Menampilkan ${formatNumber(from)}–${formatNumber(to)} dari ${formatNumber(viewPage.total)}`}
        </span>

        {showPager && (
          <div className="dt-pager">
            <button
              type="button"
              className="btn-ghost btn-sm dt-page-nav"
              disabled={viewPage.current <= 1}
              onClick={() => onPageChange?.(viewPage.current - 1)}
              aria-label="Halaman sebelumnya"
              title="Halaman sebelumnya"
            >
              «
            </button>

            {pageNumbers.map((number) => (
              <button
                key={number}
                type="button"
                className={`dt-page ${number === viewPage.current ? 'is-active' : ''}`}
                onClick={() => onPageChange?.(number)}
              >
                {number}
              </button>
            ))}

            <button
              type="button"
              className="btn-ghost btn-sm dt-page-nav"
              disabled={viewPage.current >= viewPage.last}
              onClick={() => onPageChange?.(viewPage.current + 1)}
              aria-label="Halaman berikutnya"
              title="Halaman berikutnya"
            >
              »
            </button>
          </div>
        )}
      </div>

      {filterOpen && hasBuilder && (
        <FilterBuilderModal
          columns={filterColumns}
          value={conditions}
          note={page ? 'Filter berlaku pada data halaman ini.' : undefined}
          onClose={() => setFilterOpen(false)}
          onApply={(next) => {
            setApplyingFilters(true)
            setConditions(next)
            setFilterOpen(false)
            window.setTimeout(() => setApplyingFilters(false), 350)
          }}
        />
      )}

      {filterOpen && !hasBuilder && onApplyFilters && fields.length > 0 && (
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
