import { useCallback, useEffect, useState } from 'react'
import { ExportButton } from '../../components/ExportButton'
import { Icon } from '../../components/Icon'
import { useAuth } from '../../lib/authContext'
import { longDate, number, rupiah } from '../../lib/format'
import { reportsApi } from '../../lib/reports'
import type { DashboardData } from '../../lib/reports'

/** Dashboard ringkasan grup: seluruh angka diambil dari API, bukan mock. */
export function DashboardPage() {
  const { user } = useAuth()
  const firstName = user?.name.split(' ')[0] ?? ''

  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await reportsApi.dashboard({}))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat ringkasan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const kpis = data?.kpis
  const growth = kpis?.growth_pct

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Selamat pagi, {firstName}</h1>
          <p>
            {longDate()} · ringkasan {kpis?.active_branches ?? 0} cabang aktif
            {data ? ` · diperbarui ${new Date(data.updated_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : ''}
          </p>
        </div>
        <div className="dt-head-actions">
          <button type="button" className="btn-ghost btn-sm" onClick={() => void load()} disabled={loading}>
            <Icon name="sync" size={14} /> Muat ulang
          </button>
          <ExportButton
            filename="ringkasan-cabang"
            rows={data?.branches ?? []}
            columns={[
              { header: 'Cabang', value: (row) => row.name },
              { header: 'Area', value: (row) => row.area },
              { header: 'Manager', value: (row) => row.manager },
              { header: 'Transaksi hari ini', value: (row) => row.orders_today },
              { header: 'Penjualan hari ini', value: (row) => row.revenue_today },
              { header: 'Penjualan MTD', value: (row) => row.revenue_mtd },
            ]}
            label="Ekspor ringkasan"
          />
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="kpi-grid" aria-label="Indikator utama">
        <article className="kpi-card">
          <p className="kpi-label">Penjualan hari ini</p>
          <p className="kpi-value">{loading && !kpis ? '…' : rupiah(kpis?.revenue_today ?? 0)}</p>
          <p className="kpi-foot">
            {growth === null || growth === undefined ? (
              <span style={{ color: 'var(--muted)' }}>belum ada pembanding kemarin</span>
            ) : (
              <>
                <span className={`delta ${growth >= 0 ? 'up' : 'down'}`}>
                  {growth >= 0 ? '+' : ''}
                  {growth.toFixed(1).replace('.', ',')}%
                </span>{' '}
                vs kemarin
              </>
            )}
          </p>
        </article>

        <article className="kpi-card is-accent">
          <p className="kpi-label">Penjualan bulan berjalan</p>
          <p className="kpi-value">{rupiah(kpis?.revenue_mtd ?? 0)}</p>
          <p className="kpi-foot">
            {number(kpis?.orders_mtd ?? 0)} transaksi · diskon {rupiah(kpis?.discount_mtd ?? 0)}
          </p>
        </article>

        <article className="kpi-card">
          <p className="kpi-label">Transaksi hari ini</p>
          <p className="kpi-value">{number(kpis?.orders_today ?? 0)}</p>
          <p className="kpi-foot">
            rata-rata {rupiah(kpis?.aov_today ?? 0)} · void {number(kpis?.void_today ?? 0)}
          </p>
        </article>

        <article className="kpi-card">
          <p className="kpi-label">Meja terisi</p>
          <p className="kpi-value">{number(kpis?.open_tables ?? 0)}</p>
          <p className="kpi-foot">dari {number(kpis?.active_branches ?? 0)} cabang aktif</p>
        </article>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>Penjualan per cabang</h2>
            <span className="hint">Hari ini</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Cabang</th>
                <th className="num">Transaksi</th>
                <th className="num">Penjualan</th>
                <th className="num">MTD</th>
              </tr>
            </thead>
            <tbody>
              {loading && !data && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                    Memuat…
                  </td>
                </tr>
              )}
              {!loading && (data?.branches.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                    Belum ada cabang aktif.
                  </td>
                </tr>
              )}
              {(data?.branches ?? []).map((branch) => (
                <tr key={branch.id}>
                  <td>
                    <div className="branch-cell">
                      <span className="strong">{branch.name}</span>
                      <small>
                        {branch.code}
                        {branch.area ? ` · ${branch.area}` : ''}
                        {branch.manager ? ` · ${branch.manager}` : ''}
                      </small>
                    </div>
                  </td>
                  <td className="num">{number(branch.orders_today)}</td>
                  <td className="num">{rupiah(branch.revenue_today)}</td>
                  <td className="num">{rupiah(branch.revenue_mtd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Perlu perhatian</h2>
            <span className="pill warn">{data?.alerts.length ?? 0} item</span>
          </div>
          <div className="alert-list">
            {(data?.alerts ?? []).map((alert) => (
              <div key={alert.key} className={`alert-item ${alert.tone}`}>
                <span className="alert-icon">
                  <Icon name="alert" size={17} />
                </span>
                <div>
                  <strong>{alert.label}</strong>
                  <small>{alert.detail}</small>
                </div>
                <span className="alert-amount">
                  {alert.amount > 0 ? rupiah(alert.amount) : number(alert.count)}
                </span>
              </div>
            ))}

            {!loading && (data?.alerts.length ?? 0) === 0 && (
              <p style={{ color: 'var(--muted)', fontSize: 13 }}>Tidak ada yang perlu perhatian.</p>
            )}
          </div>
        </section>
      </div>
    </>
  )
}
