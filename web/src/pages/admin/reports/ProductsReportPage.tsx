import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { number, rupiah } from '../../../lib/format'
import { rangeFromPreset, reportsApi } from '../../../lib/reports'
import type { ReportQuery, TopProduct } from '../../../lib/reports'
import { ReportFilters, ReportTabs, useReportData } from './shared'
import './reports.css'
import { ExportButton } from '../../../components/ExportButton'

export function ProductsReportPage() {
  const [query, setQuery] = useState<ReportQuery>(() => ({
    preset: '30d',
    ...rangeFromPreset('30d'),
  }))

  const { data, loading, error } = useReportData<TopProduct[]>(
    () =>
      reportsApi.topProducts({
        branch_id: query.branch_id,
        date_from: query.date_from,
        date_to: query.date_to,
        limit: 20,
      }),
    [query],
  )

  const rows = data ?? []
  const maxQty = Math.max(1, ...rows.map((row) => row.qty))

  const columns = useMemo<ColumnDef<TopProduct, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Produk',
        cell: ({ row }) => <span className="strong">{row.original.name}</span>,
      },
      {
        accessorKey: 'qty',
        header: 'Terjual',
        cell: ({ row }) => (
          <div className="rp-qty">
            <div className="rp-hbar" aria-hidden="true">
              <span style={{ width: `${Math.max(2, (row.original.qty / maxQty) * 100)}%` }} />
            </div>
            <span className="rp-num">{number(row.original.qty)}</span>
          </div>
        ),
      },
      {
        accessorKey: 'revenue',
        header: 'Pendapatan',
        cell: ({ row }) => <span className="rp-num">{rupiah(row.original.revenue)}</span>,
      },
    ],
    [maxQty],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Produk terlaris</h1>
          <p>20 produk dengan kuantitas terjual tertinggi pada periode terpilih.</p>
        </div>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => setQuery({ ...query })}
          disabled={loading}
        >
          Muat ulang
        </button>
        <ExportButton
          filename="produk-terlaris"
          rows={rows}
          columns={[
            { header: 'Produk', value: (row) => row.name },
            { header: 'Qty terjual', value: (row) => row.qty },
            { header: 'Pendapatan', value: (row) => row.revenue },
          ]}
        />
      </div>

      <ReportTabs />
      <ReportFilters value={query} onChange={setQuery} />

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
          emptyText="Belum ada penjualan produk pada periode ini."
        />
    </>
  )
}
