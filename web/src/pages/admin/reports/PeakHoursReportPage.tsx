import { useState } from 'react'
import { number, rupiah } from '../../../lib/format'
import { rangeFromPreset, reportsApi } from '../../../lib/reports'
import type { PeakHour, ReportQuery } from '../../../lib/reports'
import { ColumnChart, ReportFilters, ReportTabs, useReportData } from './shared'
import './reports.css'
import { ExportButton } from '../../../components/ExportButton'

const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

export function PeakHoursReportPage() {
  const [query, setQuery] = useState<ReportQuery>(() => ({
    preset: '30d',
    ...rangeFromPreset('30d'),
  }))

  const { data, loading, error } = useReportData<PeakHour[]>(
    () =>
      reportsApi.peakHours({
        branch_id: query.branch_id,
        date_from: query.date_from,
        date_to: query.date_to,
      }),
    [query],
  )

  const byHour = new Map((data ?? []).map((row) => [row.hour, row]))
  const series = HOURS.map((hour) => byHour.get(hour) ?? { hour, orders: 0, gross: 0 })
  const peak = series.reduce((best, row) => (row.orders > best.orders ? row : best), series[0])
  const peakIndex = series.findIndex((row) => row.hour === peak.hour)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Jam sibuk</h1>
          <p>Distribusi order per jam untuk perencanaan staf dan stok.</p>
        </div>
        <ExportButton
          filename="jam-sibuk"
          rows={series}
          columns={[
            { header: 'Jam', value: (row) => `${String(row.hour).padStart(2, '0')}:00` },
            { header: 'Order', value: (row) => row.orders },
            { header: 'Penjualan', value: (row) => row.gross },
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

      <section className="kpi-grid" aria-label="Ringkasan jam sibuk">
        <article className="kpi-card is-accent">
          <p className="kpi-label">Jam tersibuk</p>
          <p className="kpi-value">
            {peak.orders > 0 ? `${String(peak.hour).padStart(2, '0')}:00` : '—'}
          </p>
          <p className="kpi-foot">{peak.orders > 0 ? `${number(peak.orders)} order` : 'Belum ada order'}</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Omzet jam sibuk</p>
          <p className="kpi-value">{rupiah(peak.gross)}</p>
          <p className="kpi-foot">Periode terpilih</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Total order</p>
          <p className="kpi-value">{number(series.reduce((sum, row) => sum + row.orders, 0))}</p>
          <p className="kpi-foot">Semua jam</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Total omzet</p>
          <p className="kpi-value">{rupiah(series.reduce((sum, row) => sum + row.gross, 0))}</p>
          <p className="kpi-foot">Semua jam</p>
        </article>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Order per jam</h2>
          <span className="hint">{loading ? 'Memuat…' : '0–23'}</span>
        </div>
        <div className="card-body rp-chart-body">
          {data ? (
            <ColumnChart
              data={series.map((row) => ({
                label: String(row.hour).padStart(2, '0'),
                value: row.orders,
                title: `${String(row.hour).padStart(2, '0')}:00 · ${number(row.orders)} order · ${rupiah(row.gross)}`,
              }))}
              format={number}
              highlight={peakIndex}
              height={190}
            />
          ) : (
            <p className="rp-empty">{loading ? 'Memuat data…' : 'Belum ada data jam sibuk.'}</p>
          )}
        </div>
      </section>
    </>
  )
}
