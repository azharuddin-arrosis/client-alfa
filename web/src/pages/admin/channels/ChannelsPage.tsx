import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../../../lib/api'
import { QrCode } from '../../../components/QrCode'
import type { ApiBranch } from '../../../lib/menu'
import { Select } from '../../../components/Select'

interface DiningTable {
  id: number
  branch_id: number
  code: string
  capacity: number | null
  area: string | null
  is_active: boolean
}

const origin = () => (typeof window === 'undefined' ? '' : window.location.origin)

const qrLink = (branchId: number, code: string) =>
  `${origin()}/order?branch=${branchId}&table=${encodeURIComponent(code)}&mode=qr`

const onlineLink = (branchId: number) => `${origin()}/order?branch=${branchId}&mode=online`

/**
 * Kanal pemesanan pelanggan: link QR per meja + link online order.
 * Belum dirutekan di App.tsx — tempel rute `/admin/channels` untuk membuka.
 */
export function ChannelsPage() {
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [branchId, setBranchId] = useState<number | null>(null)
  const [tables, setTables] = useState<DiningTable[]>([])
  const [loading, setLoading] = useState(true)
  const [tablesLoading, setTablesLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [tab, setTab] = useState<'qr' | 'online'>('qr')

  const loadBranches = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await api.branches.list()
      const list = response.data as ApiBranch[]
      setBranches(list)
      const preferred = [...list].sort((a, b) => a.id - b.id)[0]
      setBranchId((current) => current ?? preferred?.id ?? null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat cabang.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBranches()
  }, [loadBranches])

  useEffect(() => {
    if (!branchId) {
      setTables([])
      return
    }

    let cancelled = false
    setTablesLoading(true)
    setError(null)

    api.branches
      .tables(branchId)
      .then((response) => {
        if (!cancelled) setTables(response.data as DiningTable[])
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setTables([])
          setError(cause instanceof Error ? cause.message : 'Gagal memuat meja.')
        }
      })
      .finally(() => {
        if (!cancelled) setTablesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [branchId])

  const groups = useMemo(() => {
    const map = new Map<string, DiningTable[]>()
    for (const table of tables) {
      const key = table.area?.trim() || 'Tanpa area'
      const bucket = map.get(key) ?? []
      bucket.push(table)
      map.set(key, bucket)
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, 'id'))
  }, [tables])

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 1800)
    } catch {
      setError('Browser menolak akses clipboard. Salin manual dari tautan di bawah.')
    }
  }

  const activeBranch = branches.find((branch) => branch.id === branchId) ?? null

  return (
    <div>
      <div className="page-head">
        <div>
          <p className="eyebrow">Kanal pemesanan</p>
          <h1>QR meja &amp; pesanan online</h1>
          <p>
            Bagikan tautan ini ke pelanggan. Pesanan masuk langsung ke antrean kasir tanpa perlu
            login.
          </p>
        </div>
        <label style={{ display: 'grid', gap: 6, fontSize: 12, fontWeight: 600 }}>
          <span className="eyebrow">Cabang</span>
          <Select
            value={branchId ?? ''}
            onChange={(event) => setBranchId(Number(event.target.value) || null)}
            disabled={loading || branches.length === 0}
            style={{
              minHeight: 40,
              minWidth: 220,
              padding: '0 12px',
              border: '1px solid var(--line)',
              borderRadius: 10,
              background: 'var(--surface)',
              color: 'var(--ink)',
              font: 'inherit',
            }}
          >
            {branches.length === 0 && <option value="">Belum ada cabang</option>}
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
                {branch.code ? ` · ${branch.code}` : ''}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <div className="dt-tabs" role="tablist" aria-label="Kanal pesanan">
        {(
          [
            ['qr', 'QR per meja'],
            ['online', 'Pesanan online'],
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

      {error && (
        <p
          style={{
            marginBottom: 16,
            padding: '10px 14px',
            border: '1px solid #e6bdae',
            borderRadius: 10,
            background: '#fdf1ec',
            color: '#a8442f',
            fontSize: 12.5,
          }}
        >
          {error}
        </p>
      )}

      <section className="card" style={{ marginBottom: 18, display: tab === 'online' ? undefined : 'none' }}>
        <div className="card-head">
          <h2>Pesanan online</h2>
          <span className="hint">Takeaway, diantar, atau makan di tempat</span>
        </div>
        <div className="card-body" style={{ padding: '6px 18px 16px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              padding: '12px 14px',
              border: '1px solid var(--line)',
              borderRadius: 12,
              background: 'var(--bg)',
            }}
          >
            <code
              style={{
                flex: 1,
                minWidth: 220,
                fontFamily: 'var(--font-display)',
                fontSize: 12.5,
                color: 'var(--ink)',
                wordBreak: 'break-all',
              }}
            >
              {branchId ? onlineLink(branchId) : '—'}
            </code>
            {branchId && <QrCode value={onlineLink(branchId)} size={96} />}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-primary"
                style={{ minHeight: 40, padding: '0 16px' }}
                onClick={() => branchId && void copy('online', onlineLink(branchId))}
                disabled={!branchId}
              >
                {copied === 'online' ? 'Tersalin' : 'Salin tautan'}
              </button>
              {branchId && (
                <a
                  className="btn-ghost"
                  href={onlineLink(branchId)}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: 40,
                    padding: '0 14px',
                    border: '1px solid var(--line)',
                    borderRadius: 10,
                    fontSize: 12.5,
                  }}
                >
                  Buka
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="card qr-sheet" style={{ display: tab === 'qr' ? undefined : 'none' }}>
        <div className="card-head">
          <h2>QR per meja</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="hint">
              {activeBranch ? activeBranch.name : '—'} · {tables.length} meja
            </span>
            <button type="button" className="btn-ghost btn-sm" onClick={() => window.print()}>
              Cetak QR
            </button>
          </div>
        </div>
        <div className="card-body" style={{ padding: '6px 18px 16px' }}>
          {tablesLoading && <p style={{ color: 'var(--muted)', fontSize: 13 }}>Memuat meja…</p>}

          {!tablesLoading && tables.length === 0 && (
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              Belum ada meja terdaftar di cabang ini. Tambahkan meja lewat menu Denah Meja.
            </p>
          )}

          {groups.map(([area, list]) => (
            <div key={area} style={{ marginTop: 14 }}>
              <p className="eyebrow" style={{ marginBottom: 8 }}>
                {area}
              </p>
              <ul style={{ listStyle: 'none', display: 'grid', gap: 8, margin: 0, padding: 0 }}>
                {list.map((table) => {
                  const key = `table-${table.id}`
                  const link = branchId ? qrLink(branchId, table.code) : ''
                  return (
                    <li
                      key={table.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                        padding: '10px 12px',
                        border: '1px solid var(--line)',
                        borderRadius: 12,
                        background: table.is_active ? 'var(--surface)' : 'var(--bg)',
                        opacity: table.is_active ? 1 : 0.66,
                      }}
                    >
                      <span
                        style={{
                          display: 'grid',
                          placeItems: 'center',
                          minWidth: 52,
                          height: 34,
                          padding: '0 10px',
                          borderRadius: 9,
                          background: 'var(--gold-soft)',
                          color: 'var(--gold-ink)',
                          fontFamily: 'var(--font-display)',
                          fontSize: 12.5,
                          fontWeight: 700,
                        }}
                      >
                        {table.code}
                      </span>
                      <QrCode value={link} size={64} />
                      <span style={{ fontSize: 12, color: 'var(--muted)', minWidth: 96 }}>
                        {table.capacity ? `${table.capacity} kursi` : 'Kapasitas —'}
                        {!table.is_active && ' · nonaktif'}
                      </span>
                      <code
                        style={{
                          flex: 1,
                          minWidth: 220,
                          fontSize: 11.5,
                          color: 'var(--muted)',
                          wordBreak: 'break-all',
                        }}
                      >
                        {link}
                      </code>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{
                            minHeight: 34,
                            padding: '0 12px',
                            border: '1px solid var(--line)',
                            borderRadius: 9,
                            fontSize: 12,
                          }}
                          onClick={() => void copy(key, link)}
                        >
                          {copied === key ? 'Tersalin' : 'Salin'}
                        </button>
                        <a
                          className="btn-ghost"
                          href={link}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            minHeight: 34,
                            padding: '0 12px',
                            border: '1px solid var(--line)',
                            borderRadius: 9,
                            fontSize: 12,
                          }}
                        >
                          Buka
                        </a>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <p style={{ marginTop: 14, fontSize: 12, color: 'var(--muted)' }}>
        QR dibuat otomatis dari tautan di atas — tinggal cetak dan tempel di meja.
        Pastikan cabang pada tautan sesuai dengan lokasi meja.
      </p>
    </div>
  )
}
