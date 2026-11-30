import { Icon } from '../../components/Icon'
import { useAuth } from '../../lib/authContext'
import { alerts, branches, groupSummary } from '../../lib/mock'
import { growth, longDate, number, rupiah } from '../../lib/format'

export function DashboardPage() {
  const { user } = useAuth()
  const firstName = user?.name.split(' ')[0] ?? ''

  const targetPct = Math.round((groupSummary.revenueMTD / groupSummary.targetMTD) * 100)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Selamat pagi, {firstName}</h1>
          <p>
            {longDate()} · ringkasan {branches.length} cabang aktif dari jaringan Saji Nusantara.
          </p>
        </div>
        <button type="button" className="btn-ghost">
          Ekspor ringkasan
        </button>
      </div>

      <section className="kpi-grid" aria-label="Indikator utama">
        <article className="kpi-card">
          <p className="kpi-label">Penjualan hari ini</p>
          <p className="kpi-value">{rupiah(groupSummary.revenueToday)}</p>
          <p className="kpi-foot">
            <span className="delta up">{growth(groupSummary.revenueGrowth)}</span>
            vs hari yang sama
          </p>
        </article>

        <article className="kpi-card is-accent">
          <p className="kpi-label">Penjualan bulan berjalan</p>
          <p className="kpi-value">{rupiah(groupSummary.revenueMTD)}</p>
          <p className="kpi-foot">
            {targetPct}% dari target {rupiah(groupSummary.targetMTD)}
          </p>
        </article>

        <article className="kpi-card">
          <p className="kpi-label">Transaksi</p>
          <p className="kpi-value">{number(groupSummary.transactions)}</p>
          <p className="kpi-foot">
            <span className="delta up">{growth(groupSummary.transactionGrowth)}</span>
            rata-rata {rupiah(Math.round(groupSummary.revenueToday / Math.max(1, groupSummary.transactions / 30)))}
          </p>
        </article>

        <article className="kpi-card">
          <p className="kpi-label">Margin kotor (MTD)</p>
          <p className="kpi-value">{groupSummary.grossMargin.toFixed(1).replace('.', ',')}%</p>
          <p className="kpi-foot">Laba kotor {rupiah(groupSummary.grossProfitMTD)}</p>
        </article>
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>Penjualan per cabang</h2>
            <span className="hint">Hari ini · diperbarui 2 menit lalu</span>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Cabang</th>
                <th className="num">Transaksi</th>
                <th className="num">Penjualan</th>
                <th>Target MTD</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {branches.map((branch) => {
                const pct = Math.min(100, Math.round((branch.salesMTD / branch.targetMTD) * 100))

                return (
                  <tr key={branch.id}>
                    <td>
                      <div className="branch-cell">
                        <span className="strong">{branch.name}</span>
                        <small>
                          {branch.city} · {branch.manager}
                        </small>
                      </div>
                    </td>
                    <td className="num">{number(branch.transactions)}</td>
                    <td className="num">{rupiah(branch.salesToday)}</td>
                    <td>
                      <div className="progress" title={`${pct}% dari target`}>
                        <span style={{ width: `${pct}%` }} />
                      </div>
                      <small style={{ color: 'var(--muted)', fontSize: 11 }}>
                        {pct}% · {rupiah(branch.targetMTD)}
                      </small>
                    </td>
                    <td>
                      <span className={`pill ${branch.status === 'buka' ? 'ok' : 'neutral'}`}>
                        {branch.status === 'buka' ? 'Buka' : 'Tutup'}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Perlu perhatian</h2>
            <span className="pill warn">{alerts.length} item</span>
          </div>
          <div className="alert-list">
            {alerts.map((alert) => (
              <div key={alert.id} className={`alert-item ${alert.tone}`}>
                <span className="alert-icon">
                  <Icon name="alert" size={17} />
                </span>
                <div>
                  <strong>{alert.title}</strong>
                  <small>{alert.detail}</small>
                </div>
                <span className="alert-amount">
                  {alert.amount > 0 ? rupiah(alert.amount) : '—'}
                </span>
              </div>
            ))}

            <div className="alert-item">
              <span className="alert-icon">
                <Icon name="receipt" size={17} />
              </span>
              <div>
                <strong>Shift ditutup</strong>
                <small>12 shift selesai hari ini, 1 selisih kas kecil</small>
              </div>
              <span className="alert-amount">12</span>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
