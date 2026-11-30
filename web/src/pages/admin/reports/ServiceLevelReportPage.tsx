import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { number, rupiah } from '../../../lib/format'
import { rangeFromPreset, reportsApi } from '../../../lib/reports'
import type { ReportQuery, ServiceLevel, WaiterPerformance } from '../../../lib/reports'
import { duration, ReportFilters, ReportTabs, useReportData } from './shared'
import { ExportButton } from '../../../components/ExportButton'
import './reports.css'

export function ServiceLevelReportPage() {
  const [query, setQuery] = useState<ReportQuery>(() => ({
    preset: '30d',
    ...rangeFromPreset('30d'),
  }))

  const params = {
    branch_id: query.branch_id,
    date_from: query.date_from,
    date_to: query.date_to,
  }

  const service = useReportData<ServiceLevel>(() => reportsApi.serviceLevel(params), [query])
  const waiters = useReportData<WaiterPerformance[]>(
    () => reportsApi.waiterPerformance(params),
    [query],
  )

  const columns = useMemo<ColumnDef<WaiterPerformance, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Waiter',
        cell: ({ row }) => <span className="strong">{row.original.name}</span>,
      },
      {
        accessorKey: 'orders',
        header: 'Order',
        cell: ({ row }) => <span className="rp-num">{number(row.original.orders)}</span>,
      },
      {
        accessorKey: 'served_items',
        header: 'Item disajikan',
        cell: ({ row }) => <span className="rp-num">{number(row.original.served_items)}</span>,
      },
      {
        accessorKey: 'avg_serve_seconds',
        header: 'Rata-rata saji',
        cell: ({ row }) => <span className="rp-num">{duration(row.original.avg_serve_seconds)}</span>,
      },
      {
        accessorKey: 'revenue',
        header: 'Pendapatan',
        cell: ({ row }) => <span className="rp-num">{rupiah(row.original.revenue)}</span>,
      },
    ],
    [],
  )

  const level = service.data
  const error = service.error ?? waiters.error

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Service level</h1>
          <p>Waktu penyajian dapur &amp; bar, plus performa waiter pada periode terpilih.</p>
        </div>
        <ExportButton
          filename="performa-waiter"
          rows={waiters.data ?? []}
          columns={[
            { header: 'Waiter', value: (row) => row.name },
            { header: 'Order', value: (row) => row.orders },
            { header: 'Item disajikan', value: (row) => row.served_items },
            { header: 'Rata-rata saji (detik)', value: (row) => row.avg_serve_seconds },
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

      <section className="kpi-grid rp-kpi-5" aria-label="Indikator service level">
        <article className="kpi-card is-accent">
          <p className="kpi-label">Rata-rata saji</p>
          <p className="kpi-value">{level ? duration(level.avg_seconds) : '—'}</p>
          <p className="kpi-foot">Order tuntas</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">P90</p>
          <p className="kpi-value">{level ? duration(level.p90_seconds) : '—'}</p>
          <p className="kpi-foot">90% order lebih cepat</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Dapur</p>
          <p className="kpi-value">{level ? duration(level.by_station.kitchen) : '—'}</p>
          <p className="kpi-foot">Rata-rata station</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Bar</p>
          <p className="kpi-value">{level ? duration(level.by_station.bar) : '—'}</p>
          <p className="kpi-foot">Rata-rata station</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Order terlambat</p>
          <p className="kpi-value">{level ? number(level.late_orders) : '—'}</p>
          <p className="kpi-foot">
            {level && level.late_orders > 0 ? (
              <span className="pill warn">Perlu perhatian</span>
            ) : (
              'Di bawah ambang'
            )}
          </p>
        </article>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Performa waiter</h2>
          <span className="hint">{waiters.loading ? 'Memuat…' : `${waiters.data?.length ?? 0} waiter`}</span>
        </div>
        <DataTable
          rowNumber
          columns={columns}
          data={waiters.data ?? []}
          loading={waiters.loading}
          emptyText="Belum ada data performa waiter pada periode ini."
        />
      </section>
    </>
  )
}
