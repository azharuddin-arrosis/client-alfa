import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import { Icon } from './Icon'

interface DataTableProps<T> {
  columns: ColumnDef<T, unknown>[]
  data: T[]
  /** Pagination server-side: kirim meta dari API. */
  page?: { current: number; last: number; total: number; perPage: number }
  onPageChange?: (page: number) => void
  sorting?: SortingState
  onSortingChange?: (sorting: SortingState) => void
  emptyText?: string
  loading?: boolean
  /** Tampilkan kolom nomor urut. */
  rowNumber?: boolean
}

const formatNumber = (value: number) => new Intl.NumberFormat('id-ID').format(value)

export function DataTable<T>({
  columns,
  data,
  page,
  onPageChange,
  sorting,
  onSortingChange,
  emptyText = 'Belum ada data.',
  loading = false,
  rowNumber = false,
}: DataTableProps<T>) {
  const table = useReactTable({
    data,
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

  return (
    <div className="dt">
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
                    <th key={header.id} style={{ width: header.getSize() === 150 ? undefined : header.getSize() }}>
                      {header.isPlaceholder ? null : (
                        <button
                          type="button"
                          className={`dt-sort ${sortable ? 'is-sortable' : ''}`}
                          onClick={sortable ? header.column.getToggleSortingHandler() : undefined}
                          disabled={!sortable}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sortable && (
                            <span className={`dt-sort-icon ${sorted ? 'is-active' : ''}`}>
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
                      {(page ? (page.current - 1) * page.perPage : 0) + index + 1}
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

      {page && (
        <div className="dt-foot">
          <span className="dt-info">
            Halaman {page.current} dari {page.last} · {formatNumber(page.total)} data
          </span>
          <div className="dt-pager">
            <button
              type="button"
              className="btn-ghost"
              disabled={page.current <= 1}
              onClick={() => onPageChange?.(page.current - 1)}
            >
              Sebelumnya
            </button>
            {Array.from({ length: Math.min(5, page.last) }, (_, index) => {
              const start = Math.max(1, Math.min(page.current - 2, page.last - 4))
              const number = start + index
              if (number > page.last) return null

              return (
                <button
                  key={number}
                  type="button"
                  className={`dt-page ${number === page.current ? 'is-active' : ''}`}
                  onClick={() => onPageChange?.(number)}
                >
                  {number}
                </button>
              )
            })}
            <button
              type="button"
              className="btn-ghost"
              disabled={page.current >= page.last}
              onClick={() => onPageChange?.(page.current + 1)}
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
