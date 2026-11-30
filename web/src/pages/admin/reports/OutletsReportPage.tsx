import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { number, rupiah } from '../../../lib/format'
import { rangeFromPreset, reportsApi } from '../../../lib/reports'
import type { OutletRow, ReportQuery } from '../../../lib/reports'
import { ReportFilters, ReportTabs, useReportData } from './shared'
import './reports.css'
import { ExportButton } from '../../../components/ExportButton'

export function OutletsReportPage() {
  const [query, setQuery] = useState<ReportQuery>(() => ({
    preset: '30d',
    ...rangeFromPreset('30d'),
  }))

  const { data, loading, error } = useReportData<OutletRow[]>(
    () => reportsApi.outlets({ date_from: query.date_from, date_to: query.date_to }),
    [query.date_from, query.date_to],
  )

  const rows = data ?? []
  const totalGross = rows.reduce((sum, row) => sum + row.gross, 0)
  const totalOrders = rows.reduce((sum, row) => sum + row.orders, 0)

  const columns = useMemo<ColumnDef<OutletRow, unknown>[]>(
    () => [
      {
        accessorKey: 'branch_code',
        header: 'Kode',
        cell: ({ row }) => <span className="rp-num strong">{row.original.branch_code}</span>,
      },
      {
        accessorKey: 'branch',
        header: 'Cabang',
        cell: ({ row }) => <span className="strong">{row.original.branch}</span>,
      },
      {
        accessorKey: 'orders',
        header: 'Order',
        cell: ({ row }) => <span className="rp-num">{number(row.original.orders)}</span>,
      },
      {
        accessorKey: 'gross',
        header: 'Penjualan',
        cell: ({ row }) => <span className="rp-num">{rupiah(row.original.gross)}</span>,
      },
      {
        accessorKey: 'aov',
        header: 'AOV',
        cell: ({ row }) => <span className="rp-num">{rupiah(row.original.aov)}</span>,
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Multi-outlet</h1>
          <p>Perbandingan penjualan antar cabang pada periode terpilih.</p>
        </div>
        <span className="pill neutral">
          {rows.length} cabang · {number(totalOrders)} order · {rupiah(totalGross)}
        </span>
        <ExportButton
          filename="multi-outlet"
          rows={rows}
          columns={[
            { header: 'Kode', value: (row) => row.branch_code },
            { header: 'Cabang', value: (row) => row.branch },
            { header: 'Order', value: (row) => row.orders },
            { header: 'Penjualan', value: (row) => row.gross },
            { header: 'AOV', value: (row) => row.aov },
          ]}
        />
      </div>

      <ReportTabs />
      <ReportFilters value={query} onChange={setQuery} showBranch={false} />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
          rowNumber
          columns={columns}
          data={rows}
          loading={loading}
          emptyText="Belum ada data outlet pada periode ini."
        />
    </>
  )
}
