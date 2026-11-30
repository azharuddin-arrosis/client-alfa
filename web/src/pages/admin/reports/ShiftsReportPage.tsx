import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { rupiah } from '../../../lib/format'
import { rangeFromPreset, reportsApi } from '../../../lib/reports'
import type { ReportQuery, ShiftRow } from '../../../lib/reports'
import { ReportFilters, ReportTabs, useReportData } from './shared'
import './reports.css'
import { ExportButton } from '../../../components/ExportButton'

const STATUS_LABEL: Record<string, string> = {
  open: 'Buka',
  closed: 'Tutup',
  reconciled: 'Rekonsiliasi',
  pending: 'Menunggu',
}

const statusTone = (status: string): string => {
  if (status === 'open' || status === 'pending') return 'warn'
  if (status === 'reconciled') return 'ok'
  return 'neutral'
}

export function ShiftsReportPage() {
  const [query, setQuery] = useState<ReportQuery>(() => ({
    preset: '30d',
    ...rangeFromPreset('30d'),
  }))

  const { data, loading, error } = useReportData<ShiftRow[]>(
    () =>
      reportsApi.shifts({
        branch_id: query.branch_id,
        date_from: query.date_from,
        date_to: query.date_to,
      }),
    [query],
  )

  const rows = data ?? []
  const totalDifference = rows.reduce((sum, row) => sum + row.difference, 0)

  const columns = useMemo<ColumnDef<ShiftRow, unknown>[]>(
    () => [
      {
        accessorKey: 'date',
        header: 'Tanggal',
        cell: ({ row }) => <span className="rp-num">{row.original.date}</span>,
      },
      {
        accessorKey: 'cashier',
        header: 'Kasir',
        cell: ({ row }) => (
          <div className="rp-cell">
            <span className="strong">{row.original.cashier}</span>
            <small>{row.original.branch}</small>
          </div>
        ),
      },
      {
        accessorKey: 'opening_float',
        header: 'Modal awal',
        cell: ({ row }) => <span className="rp-num">{rupiah(row.original.opening_float)}</span>,
      },
      {
        accessorKey: 'expected_cash',
        header: 'Kas seharusnya',
        cell: ({ row }) => <span className="rp-num">{rupiah(row.original.expected_cash)}</span>,
      },
      {
        accessorKey: 'counted_cash',
        header: 'Kas dihitung',
        cell: ({ row }) => <span className="rp-num">{rupiah(row.original.counted_cash)}</span>,
      },
      {
        accessorKey: 'difference',
        header: 'Selisih',
        cell: ({ row }) => {
          const difference = row.original.difference
          return (
            <span
              className={`rp-num rp-diff ${difference > 0 ? 'is-pos' : difference < 0 ? 'is-neg' : ''}`}
            >
              {difference > 0 ? '+' : ''}
              {rupiah(difference)}
            </span>
          )
        },
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <span className={`pill ${statusTone(row.original.status)}`}>
            {STATUS_LABEL[row.original.status] ?? row.original.status}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Shift &amp; kas</h1>
          <p>Rekap buka/tutup kasir dan selisih kas fisik terhadap kas seharusnya.</p>
        </div>
        <span className={`pill ${totalDifference === 0 ? 'ok' : 'warn'}`}>
          Total selisih {totalDifference > 0 ? '+' : ''}
          {rupiah(totalDifference)}
        </span>
        <ExportButton
          filename="rekap-shift"
          rows={rows}
          columns={[
            { header: 'Tanggal', value: (row) => row.date },
            { header: 'Kasir', value: (row) => row.cashier },
            { header: 'Cabang', value: (row) => row.branch },
            { header: 'Kas awal', value: (row) => row.opening_float },
            { header: 'Kas seharusnya', value: (row) => row.expected_cash },
            { header: 'Kas dihitung', value: (row) => row.counted_cash },
            { header: 'Selisih', value: (row) => row.difference },
            { header: 'Status', value: (row) => row.status },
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
          emptyText="Belum ada shift pada periode ini."
        />
    </>
  )
}
