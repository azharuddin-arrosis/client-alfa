import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Toast } from '../../../components/Toast'
import { useDebounced } from '../../../components/filters'
import { number } from '../../../lib/format'
import { monitoringApi, rangeFromPreset } from '../../../lib/reports'
import type { MonitorEvent, MonitorStats, PageMeta } from '../../../lib/reports'
import { Select } from '../../../components/Select'
import '../reports/reports.css'
import './monitoring.css'

const LEVELS = ['debug', 'info', 'warning', 'error', 'critical']

const levelTone = (level: string): string => {
  if (level === 'error' || level === 'critical') return 'danger'
  if (level === 'warning') return 'warn'
  return 'neutral'
}

const when = (iso: string): string => {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const userName = (user: MonitorEvent['user']): string => {
  if (!user) return '—'
  if (typeof user === 'string') return user
  return user.name ?? '—'
}

const PER_PAGE = 25

export function MonitoringPage() {
  const [stats, setStats] = useState<MonitorStats | null>(null)
  const [events, setEvents] = useState<MonitorEvent[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [page, setPage] = useState(1)
  const [level, setLevel] = useState('')
  const [source, setSource] = useState('')
  const [query, setQuery] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmPurge, setConfirmPurge] = useState(false)
  const [purging, setPurging] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const debouncedQuery = useDebounced(query, 350)

  const loadEvents = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const response = await monitoringApi.events({
        level: level || undefined,
        source: source.trim() || undefined,
        q: debouncedQuery.trim() || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
      })
      setEvents(response.data)
      setMeta(response.meta)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat event.')
    } finally {
      setLoading(false)
    }
  }, [level, source, debouncedQuery, dateFrom, dateTo, page])

  const loadStats = useCallback(async () => {
    try {
      setStats(await monitoringApi.stats())
    } catch {
      setStats(null)
    }
  }, [])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const columns = useMemo<ColumnDef<MonitorEvent, unknown>[]>(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Waktu',
        cell: ({ row }) => <span className="rp-num mon-when">{when(row.original.created_at)}</span>,
      },
      {
        accessorKey: 'level',
        header: 'Level',
        cell: ({ row }) => (
          <span className={`pill ${levelTone(String(row.original.level))}`}>{row.original.level}</span>
        ),
      },
      {
        accessorKey: 'source',
        header: 'Source',
        cell: ({ row }) => <span className="mon-source">{row.original.source}</span>,
      },
      {
        accessorKey: 'message',
        header: 'Pesan',
        cell: ({ row }) => (
          <span className="mon-message" title={row.original.message}>
            {row.original.message}
          </span>
        ),
      },
      {
        id: 'user',
        header: 'User',
        enableSorting: false,
        cell: ({ row }) => <span className="mon-muted">{userName(row.original.user)}</span>,
      },
      {
        accessorKey: 'url',
        header: 'URL',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.url ? (
            <a
              className="mon-link"
              href={row.original.url}
              target="_blank"
              rel="noreferrer"
              title={row.original.url}
            >
              {row.original.url}
            </a>
          ) : (
            <span className="mon-muted">—</span>
          ),
      },
    ],
    [],
  )

  const refresh = () => {
    void loadEvents()
    void loadStats()
  }

  const purgeOld = async () => {
    setPurging(true)
    try {
      const result = await monitoringApi.purge()
      setToast(
        result?.deleted ? `${number(result.deleted)} event lama dihapus.` : 'Event lebih dari 30 hari dihapus.',
      )
      setConfirmPurge(false)
      setPage(1)
      await loadEvents()
      await loadStats()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus event lama.')
    } finally {
      setPurging(false)
    }
  }

  const today = rangeFromPreset('today')
  const todayInRange =
    (!dateFrom || dateFrom <= today.date_to) && (!dateTo || dateTo >= today.date_from)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Monitoring</h1>
          <p>Log event sistem: error, peringatan, dan aktivitas backend per level &amp; sumber.</p>
        </div>
        <div className="mon-actions">
          <button type="button" className="btn-ghost" onClick={refresh} disabled={loading}>
            <Icon name="sync" size={16} /> Muat ulang
          </button>
          <button
            type="button"
            className="btn-ghost mon-danger"
            onClick={() => setConfirmPurge(true)}
          >
            Hapus event lama
          </button>
        </div>
      </div>

      <section className="kpi-grid rp-kpi-5" aria-label="Statistik event per level">
        {LEVELS.map((item) => (
          <article key={item} className={`kpi-card mon-stat ${level === item ? 'is-accent' : ''}`}>
            <p className="kpi-label">{item}</p>
            <p className="kpi-value">{stats ? number(stats.by_level[item] ?? 0) : '—'}</p>
            <p className="kpi-foot">Event tercatat</p>
          </article>
        ))}
        <article className="kpi-card mon-stat-today">
          <p className="kpi-label">Hari ini</p>
          <p className="kpi-value">{stats ? number(stats.today) : '—'}</p>
          <p className="kpi-foot">{todayInRange ? 'Dalam rentang filter' : 'Di luar rentang filter'}</p>
        </article>
      </section>

      <div className="mon-filters">
        <div className="mon-search">
          <Icon name="search" size={16} />
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
            placeholder="Cari pesan, source, atau user…"
            aria-label="Cari event"
          />
        </div>

        <label className="rp-select">
          <span className="sr-only">Level</span>
          <Select
            value={level}
            onChange={(event) => {
              setLevel(event.target.value)
              setPage(1)
            }}
          >
            <option value="">Semua level</option>
            {LEVELS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </label>

        <input
          className="mon-input"
          value={source}
          onChange={(event) => {
            setSource(event.target.value)
            setPage(1)
          }}
          placeholder="Source"
          aria-label="Filter source"
        />

        <label className="rp-date">
          <span className="sr-only">Dari tanggal</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => {
              setDateFrom(event.target.value)
              setPage(1)
            }}
          />
        </label>
        <span className="rp-date-sep">s/d</span>
        <label className="rp-date">
          <span className="sr-only">Sampai tanggal</span>
          <input
            type="date"
            value={dateTo}
            onChange={(event) => {
              setDateTo(event.target.value)
              setPage(1)
            }}
          />
        </label>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
          rowNumber
          columns={columns}
          data={events}
          loading={loading}
          page={
            meta
              ? {
                  current: meta.current_page,
                  last: meta.last_page,
                  total: meta.total,
                  perPage: meta.per_page ?? PER_PAGE,
                }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Tidak ada event pada filter ini."
        />

      {confirmPurge && (
        <ConfirmModal
          title="Hapus event lama?"
          description="Semua event berumur lebih dari 30 hari akan dihapus permanen. Tindakan ini tidak bisa dibatalkan."
          confirmLabel="Ya, hapus"
          tone="danger"
          loading={purging}
          onConfirm={() => void purgeOld()}
          onClose={() => setConfirmPurge(false)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
