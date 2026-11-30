import { useState } from 'react'
import { number, rupiah } from '../../../lib/format'
import { rangeFromPreset, reportsApi } from '../../../lib/reports'
import type { ReportQuery, SalesReport } from '../../../lib/reports'
import { ColumnChart, ReportFilters, ReportTabs, shortDate, useReportData } from './shared'
import './reports.css'
import { ExportButton } from '../../../components/ExportButton'

export function SalesReportPage() {
  const [query, setQuery] = useState<ReportQuery>(() => ({
    preset: '7d',
    ...rangeFromPreset('7d'),
  }))

  const { data, loading, error } = useReportData<SalesReport>(
    () =>
      reportsApi.sales({
        branch_id: query.branch_id,
        date_from: query.date_from,
        date_to: query.date_to,
      }),
    [query],
  )

  const summary = data?.summary

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Laporan penjualan</h1>
          <p>Ringkasan omzet, transaksi, kanal, dan metode pembayaran per periode.</p>
        </div>
        <ExportButton
          filename="laporan-penjualan-harian"
          rows={data?.by_day ?? []}
          columns={[
            { header: 'Tanggal', value: (row) => row.date },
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

      <section className="kpi-grid" aria-label="Indikator penjualan">
        <article className="kpi-card is-accent">
          <p className="kpi-label">Penjualan bruto</p>
          <p className="kpi-value">{summary ? rupiah(summary.gross) : '—'}</p>
          <p className="kpi-foot">Sebelum diskon &amp; void</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Transaksi</p>
          <p className="kpi-value">{summary ? number(summary.orders) : '—'}</p>
          <p className="kpi-foot">Void {summary ? number(summary.void_count) : '—'}</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Rata-rata per transaksi</p>
          <p className="kpi-value">{summary ? rupiah(summary.aov) : '—'}</p>
          <p className="kpi-foot">AOV periode ini</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Diskon</p>
          <p className="kpi-value">{summary ? rupiah(summary.discount) : '—'}</p>
          <p className="kpi-foot">
            Kas {summary ? rupiah(summary.cash_total) : '—'} · Non-tunai{' '}
            {summary ? rupiah(summary.noncash_total) : '—'}
          </p>
        </article>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Penjualan harian</h2>
          <span className="hint">{loading ? 'Memuat…' : `${data?.by_day.length ?? 0} hari`}</span>
        </div>
        <div className="card-body rp-chart-body">
          {data && data.by_day.length > 0 ? (
            <ColumnChart
              data={data.by_day.map((day) => ({
                label: shortDate(day.date),
                value: day.gross,
                title: `${day.date} · ${rupiah(day.gross)} · ${number(day.orders)} order`,
              }))}
              format={rupiah}
              height={168}
            />
          ) : (
            <p className="rp-empty">{loading ? 'Memuat data…' : 'Belum ada penjualan pada periode ini.'}</p>
          )}
        </div>
      </section>

      <div className="grid-2 rp-grid">
        <section className="card">
          <div className="card-head">
            <h2>Per kanal</h2>
            <span className="hint">{loading ? 'Memuat…' : `${data?.by_channel.length ?? 0} kanal`}</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Kanal</th>
                <th className="num">Order</th>
                <th className="num">Penjualan</th>
              </tr>
            </thead>
            <tbody>
              {data?.by_channel.map((channel) => (
                <tr key={channel.channel}>
                  <td className="strong">{channel.channel}</td>
                  <td className="num">{number(channel.orders)}</td>
                  <td className="num">{rupiah(channel.gross)}</td>
                </tr>
              ))}
              {(!data || data.by_channel.length === 0) && (
                <tr>
                  <td colSpan={3} className="rp-empty">
                    {loading ? 'Memuat data…' : 'Tidak ada data kanal.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Metode pembayaran</h2>
            <span className="hint">{loading ? 'Memuat…' : `${data?.by_method.length ?? 0} metode`}</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Metode</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {data?.by_method.map((method) => (
                <tr key={method.method}>
                  <td className="strong">{method.method}</td>
                  <td className="num">{rupiah(method.total)}</td>
                </tr>
              ))}
              {(!data || data.by_method.length === 0) && (
                <tr>
                  <td colSpan={2} className="rp-empty">
                    {loading ? 'Memuat data…' : 'Tidak ada data metode.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </>
  )
}
