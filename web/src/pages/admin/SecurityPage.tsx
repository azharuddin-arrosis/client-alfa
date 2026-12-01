import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../components/ConfirmModal'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { Toast } from '../../components/Toast'
import { number } from '../../lib/format'
import { securityApi } from '../../lib/reports'
import type { SecurityEvent, SecurityOverview, SecuritySession } from '../../lib/reports'

type Tab = 'sesi' | 'audit'

const formatWhen = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'

const LEVEL_TONE: Record<string, string> = {
  error: 'danger',
  warning: 'warn',
  info: 'neutral',
  debug: 'neutral',
}

/** Halaman Keamanan: sesi aktif (token Sanctum) + audit event keamanan. */
export function SecurityPage() {
  const [tab, setTab] = useState<Tab>('sesi')
  const [data, setData] = useState<SecurityOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [confirm, setConfirm] = useState<null | { kind: 'one'; session: SecuritySession } | { kind: 'others' } | { kind: 'all' }>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await securityApi.overview())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat data keamanan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const sessions = useMemo(() => {
    const rows = data?.sessions ?? []
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) =>
      [row.device, row.user.name, row.user.email].some((value) => value?.toLowerCase().includes(term)),
    )
  }, [data, query])

  const events = useMemo(() => {
    const rows = data?.events ?? []
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) =>
      [row.message, row.user, row.ip].some((value) => value?.toLowerCase().includes(term)),
    )
  }, [data, query])

  const revoke = async () => {
    if (!confirm) return
    setBusy(true)
    try {
      if (confirm.kind === 'one') {
        await securityApi.revokeSession(confirm.session.id)
        setToast('Sesi dicabut.')
      } else if (confirm.kind === 'others') {
        const result = await securityApi.revokeOthers()
        setToast(result.message)
      } else {
        const result = await securityApi.revokeAll()
        setToast(result.message)
      }
      setConfirm(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mencabut sesi.')
    } finally {
      setBusy(false)
    }
  }

  const sessionColumns = useMemo<ColumnDef<SecuritySession, unknown>[]>(
    () => [
      {
        id: 'user',
        header: 'Pengguna',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">
              {row.original.user.name ?? 'Tidak dikenal'}
              {row.original.is_current && <span className="chip chip-muted" style={{ marginLeft: 8 }}>Sesi ini</span>}
            </span>
            <small>{row.original.user.email ?? '—'}</small>
          </div>
        ),
      },
      { accessorKey: 'device', header: 'Perangkat' },
      {
        id: 'abilities',
        header: 'Akses',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-branches">
            {(row.original.abilities.length ? row.original.abilities : ['—']).map((ability) => (
              <span key={ability} className="chip chip-muted">
                {ability}
              </span>
            ))}
          </div>
        ),
      },
      {
        id: 'last_used',
        header: 'Terakhir dipakai',
        cell: ({ row }) => formatWhen(row.original.last_used_at),
      },
      {
        id: 'created',
        header: 'Dibuat',
        cell: ({ row }) => formatWhen(row.original.created_at),
      },
      {
        id: 'expires',
        header: 'Kedaluwarsa',
        cell: ({ row }) => {
          if (!row.original.expires_at) return <span style={{ color: 'var(--muted)' }}>Tanpa batas</span>
          const expired = new Date(row.original.expires_at).getTime() < Date.now()
          return (
            <span className={`pill ${expired ? 'danger' : 'neutral'}`}>{formatWhen(row.original.expires_at)}</span>
          )
        },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            className="btn-ghost btn-sm"
            disabled={busy}
            onClick={() => setConfirm({ kind: 'one', session: row.original })}
          >
            Cabut
          </button>
        ),
      },
    ],
    [busy],
  )

  const eventColumns = useMemo<ColumnDef<SecurityEvent, unknown>[]>(
    () => [
      {
        id: 'when',
        header: 'Waktu',
        cell: ({ row }) => formatWhen(row.original.created_at),
      },
      {
        id: 'level',
        header: 'Level',
        cell: ({ row }) => (
          <span className={`pill ${LEVEL_TONE[row.original.level] ?? 'neutral'}`}>{row.original.level}</span>
        ),
      },
      { accessorKey: 'message', header: 'Event' },
      {
        id: 'user',
        header: 'Pengguna',
        cell: ({ row }) => row.original.user ?? '—',
      },
      {
        id: 'ip',
        header: 'IP',
        cell: ({ row }) => row.original.ip ?? '—',
      },
    ],
    [],
  )

  const stats = data?.stats

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Keamanan</h1>
          <p>Sesi aktif, cabut akses perangkat, dan audit event login/keamanan 7 hari terakhir.</p>
        </div>
        <div className="dt-head-actions">
          <button type="button" className="btn-ghost btn-sm" onClick={() => void load()} disabled={loading}>
            <Icon name="sync" size={14} /> Muat ulang
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm({ kind: 'others' })}>
            Cabut sesi lain
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setConfirm({ kind: 'all' })}>
            Logout semua
          </button>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="kpi-grid" aria-label="Ringkasan keamanan">
        <article className="kpi-card">
          <p className="kpi-label">Sesi aktif</p>
          <p className="kpi-value">{number(stats?.active_sessions ?? 0)}</p>
          <p className="kpi-foot">token perangkat yang masih berlaku</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Pengguna login (7 hari)</p>
          <p className="kpi-value">{number(stats?.users_logged_in ?? 0)}</p>
          <p className="kpi-foot">berdasarkan last_login_at</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Login gagal (7 hari)</p>
          <p className="kpi-value">{number(stats?.failed_logins_7d ?? 0)}</p>
          <p className="kpi-foot">percobaan kredensial salah</p>
        </article>
        <article className="kpi-card">
          <p className="kpi-label">Event keamanan</p>
          <p className="kpi-value">{number(stats?.security_events_7d ?? 0)}</p>
          <p className="kpi-foot">login, error, & aktivitas terkait</p>
        </article>
      </section>

      <div className="dt-tabs" role="tablist" aria-label="Bagian keamanan">
        {(
          [
            ['sesi', 'Sesi & perangkat'],
            ['audit', 'Audit log'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`dt-tab ${tab === key ? 'is-active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'sesi' && (
        <DataTable
          title="Sesi aktif"
          subtitle="Satu baris = satu token perangkat. Cabut bila perangkat hilang atau berganti."
          rowNumber
          columns={sessionColumns}
          data={sessions}
          loading={loading}
          query={query}
          onQueryChange={setQuery}
          placeholder="Cari pengguna, email, atau perangkat…"
          emptyText="Tidak ada sesi."
        />
      )}

      {tab === 'audit' && (
        <DataTable
          title="Audit log"
          subtitle="Event login & error 7 hari terakhir (dari system_events)."
          rowNumber
          columns={eventColumns}
          data={events}
          loading={loading}
          query={query}
          onQueryChange={setQuery}
          placeholder="Cari event, pengguna, atau IP…"
          emptyText="Tidak ada event."
        />
      )}

      {confirm && (
        <ConfirmModal
          title={
            confirm.kind === 'one'
              ? `Cabut sesi ${confirm.session.device}?`
              : confirm.kind === 'others'
                ? 'Cabut semua sesi selain sesi ini?'
                : 'Logout dari semua perangkat?'
          }
          description={
            confirm.kind === 'one'
              ? `${confirm.session.user.name ?? 'Pengguna'} harus login ulang di perangkat tersebut.`
              : confirm.kind === 'others'
                ? 'Semua perangkat lain milik akun Anda akan keluar.'
                : 'Semua pengguna di semua perangkat akan keluar, termasuk perangkat POS.'
          }
          confirmLabel="Ya, cabut"
          tone="danger"
          loading={busy}
          onConfirm={() => void revoke()}
          onClose={() => setConfirm(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
