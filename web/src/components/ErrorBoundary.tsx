import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { reportClientError } from '../lib/errorTracking'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Menangkap error render supaya layar tidak blank, sekaligus lapor ke monitoring. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    void reportClientError({
      message: error.message,
      stack: `${error.stack ?? ''}\n${info.componentStack ?? ''}`,
    })
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 520, padding: 24, display: 'grid', gap: 10 }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>Terjadi kesalahan</h1>
          <p style={{ color: 'var(--muted)', fontSize: 13 }}>
            Halaman gagal dimuat. Laporan error otomatis dikirim ke monitoring.
          </p>
          <code style={{ fontSize: 12, color: '#8c2f29' }}>{this.state.error.message}</code>
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.location.reload()}
            >
              Muat ulang
            </button>
            <a className="btn-ghost" href="/">
              Ke beranda
            </a>
          </div>
        </div>
      </div>
    )
  }
}
