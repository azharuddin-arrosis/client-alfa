import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/authContext'
import { demoAccounts } from '../lib/mock'
import { homeFor } from '../lib/roles'

export function LoginPage() {
  const { user, ready, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({})
  const [loading, setLoading] = useState(false)

  if (ready && user) return <Navigate to={homeFor(user)} replace />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors: typeof errors = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = 'Masukkan email yang valid, contoh: nama@resto.id.'
    }
    if (password.length < 6) {
      nextErrors.password = 'Kata sandi minimal 6 karakter.'
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setLoading(true)
    try {
      const nextUser = await login(email.trim(), password)
      navigate(homeFor(nextUser), { replace: true })
    } catch (error) {
      setErrors({
        form: error instanceof Error ? error.message : 'Tidak dapat masuk. Coba lagi.',
      })
    } finally {
      setLoading(false)
    }
  }

  const fillDemo = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail)
    setPassword(demoPassword)
    setErrors({})
  }

  return (
    <div className="login">
      <section className="login-brand" aria-label="Tentang aplikasi">
        <div className="login-brand-top">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span className="brand-word">SAJI</span>
          <span className="brand-tag">POS &amp; Manajemen Resto</span>
        </div>

        <div className="login-brand-copy">
          <p className="eyebrow">SATU SISTEM, SELURUH CABANG</p>
          <h1>Operasional tetap jalan, meski internet putus.</h1>
          <p className="login-brand-lead">
            Transaksi tersimpan di perangkat lebih dulu, lalu tersinkron otomatis ke pusat
            saat koneksi kembali. Stok, kas, dan laporan tetap konsisten.
          </p>
        </div>

        <dl className="login-facts">
          <div>
            <dt>20+</dt>
            <dd>cabang terhubung</dd>
          </div>
          <div>
            <dt>4</dt>
            <dd>model layanan</dd>
          </div>
          <div>
            <dt>100%</dt>
            <dd>offline-first</dd>
          </div>
        </dl>

        <p className="login-brand-foot">© 2026 Saji Nusantara · Versi demo</p>
      </section>

      <section className="login-panel" aria-label="Form masuk">
        <div className="login-form-wrap">
          <p className="eyebrow">MASUK KE SISTEM</p>
          <h2>Selamat datang kembali</h2>
          <p className="login-sub">Gunakan akun yang diberikan admin cabang.</p>

          <form onSubmit={submit} noValidate>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="nama@resto.id"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
              />
              {errors.email && (
                <p className="field-error" id="email-error">
                  {errors.email}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="password">Kata sandi</label>
              <div className="password-wrap">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Minimal 6 karakter"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-pressed={showPassword}
                >
                  {showPassword ? 'Sembunyikan' : 'Tampilkan'}
                </button>
              </div>
              {errors.password && (
                <p className="field-error" id="password-error">
                  {errors.password}
                </p>
              )}
            </div>

            {errors.form && (
              <p className="form-error" role="alert">
                {errors.form}
              </p>
            )}

            <button type="submit" className="btn-primary btn-block" disabled={loading}>
              {loading ? 'Memeriksa akun…' : 'Masuk'}
            </button>
          </form>

          <div className="demo-box">
            <div className="demo-box-head">
              <strong>Akun demo</strong>
              <span>Klik untuk mengisi form</span>
            </div>
            <div className="demo-chips">
              {demoAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  className="demo-chip"
                  onClick={() => fillDemo(account.email, account.password)}
                >
                  <span>{account.label}</span>
                  <small>{account.email}</small>
                </button>
              ))}
            </div>
            <p className="demo-hint">Kata sandi demo: {demoAccounts[0].password}</p>
          </div>
        </div>
      </section>
    </div>
  )
}
