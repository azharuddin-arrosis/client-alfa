import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import { useDebounced } from '../../../components/filters'
import { crmApi } from '../../../lib/crm'
import { useCan } from '../../../lib/useCan'
import type { Customer, LoyaltyEntry } from '../../../lib/crm'
import { number } from '../../../lib/format'
import '../admin-extra.css'

const PER_PAGE = 10

const emptyForm = { name: '', phone: '', email: '' }

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'

function CustomersPanel() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [meta, setMeta] = useState<{ current: number; last: number; total: number } | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PER_PAGE)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [form, setForm] = useState<typeof emptyForm | null>(null)
  const [editing, setEditing] = useState<Customer | null>(null)
  const [saving, setSaving] = useState(false)

  const [detail, setDetail] = useState<Customer | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const debouncedQuery = useDebounced(query, 350)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await crmApi.customers.list({
        q: debouncedQuery.trim() || undefined,
        page,
        perPage: pageSize,
      })
      setCustomers(response.data)
      setMeta(
        response.meta
          ? {
              current: response.meta.current_page,
              last: response.meta.last_page,
              total: response.meta.total,
            }
          : null,
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat pelanggan.')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, page])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
  }

  const openEdit = (customer: Customer) => {
    setEditing(customer)
    setForm({ name: customer.name, phone: customer.phone, email: customer.email ?? '' })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form) return

    setSaving(true)
    setError(null)

    try {
      const body = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
      }

      if (editing) {
        await crmApi.customers.update(editing.id, body)
        setToast('Data pelanggan diperbarui')
      } else {
        await crmApi.customers.create(body)
        setToast('Pelanggan baru ditambahkan')
      }

      setForm(null)
      setEditing(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan pelanggan.')
    } finally {
      setSaving(false)
    }
  }

  const openDetail = async (customer: Customer) => {
    setDetail(customer)
    setDetailLoading(true)
    try {
      const response = await crmApi.customers.get(customer.id)
      setDetail(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat detail pelanggan.')
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleActive = async (customer: Customer) => {
    try {
      await crmApi.customers.update(customer.id, { is_active: !customer.is_active })
      setToast(customer.is_active ? 'Pelanggan dinonaktifkan' : 'Pelanggan diaktifkan kembali')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengubah status pelanggan.')
    }
  }

  const columns = useMemo<ColumnDef<Customer, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Pelanggan',
        cell: ({ row }) => (
          <div className="branch-cell">
            <button
              type="button"
              className="strong dt-link"
              style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }}
              onClick={() => void openDetail(row.original)}
            >
              {row.original.name}
            </button>
            <small>{row.original.email ?? 'Tanpa email'}</small>
          </div>
        ),
      },
      { accessorKey: 'phone', header: 'Telepon' },
      {
        accessorKey: 'loyalty_points',
        header: 'Poin',
        cell: ({ row }) => <span className="numeric strong">{number(row.original.loyalty_points)}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${row.original.is_active ? 'ok' : 'neutral'}`}>
            {row.original.is_active ? 'Aktif' : 'Nonaktif'}
          </span>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Terdaftar',
        cell: ({ row }) => formatDate(row.original.created_at),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-icon-actions">
            <button
              type="button"
              className="icon-btn icon-btn-light"
              title="Ubah pelanggan"
              onClick={() => openEdit(row.original)}
            >
              <Icon name="settings" size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light"
              title="Lihat detail & poin"
              onClick={() => void openDetail(row.original)}
            >
              <Icon name="report" size={16} />
            </button>
            <button
              type="button"
              className={`icon-btn icon-btn-light ${row.original.is_active ? 'is-warn' : ''}`}
              title={row.original.is_active ? 'Nonaktifkan' : 'Aktifkan'}
              onClick={() => void toggleActive(row.original)}
            >
              <Icon name={row.original.is_active ? 'close' : 'check'} size={16} />
            </button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  return (
    <>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
        title="Pelanggan"
        pageSize={pageSize}
        onPageSizeChange={(value) => {
          setPageSize(value)
          setPage(1)
        }}
        actions={<button type="button" className="btn-primary" onClick={openCreate}>Tambah pelanggan</button>}
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari nama atau nomor telepon…"
          rowNumber
          columns={columns}
          data={customers}
          loading={loading}
          page={
            meta
              ? { current: meta.current, last: meta.last, total: meta.total, perPage: pageSize }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Belum ada pelanggan pada pencarian ini."
        />

      {form && (
        <Drawer
          title={editing ? 'Ubah pelanggan' : 'Tambah pelanggan'}
          subtitle="Nomor telepon dipakai untuk mengenali pelanggan di kasir."
          onClose={() => setForm(null)}
        >
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="customer-name">Nama</label>
              <input
                id="customer-name"
                required
                maxLength={120}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="customer-phone">Telepon</label>
              <input
                id="customer-phone"
                required
                maxLength={30}
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="customer-email">Email (opsional)</label>
              <input
                id="customer-email"
                type="email"
                maxLength={150}
                value={form.email}
                onChange={(event) => setForm({ ...form, email: event.target.value })}
              />
            </div>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Tambah pelanggan'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {detail && (
        <Drawer
          size="lg"
          title={detail.name}
          subtitle={detail.phone}
          onClose={() => setDetail(null)}
        >
          <dl className="ax-kv">
            <div>
              <dt>Poin loyalty</dt>
              <dd>{number(detail.loyalty_points)}</dd>
            </div>
            <div>
              <dt>Total belanja</dt>
              <dd>{number(detail.total_spend ?? 0)}</dd>
            </div>
            <div>
              <dt>Kunjungan</dt>
              <dd>{number(detail.visits ?? 0)}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{detail.is_active ? 'Aktif' : 'Nonaktif'}</dd>
            </div>
          </dl>

          <p className="eyebrow" style={{ marginBottom: 8 }}>
            Riwayat poin
          </p>

          {detailLoading ? (
            <p className="ax-empty">Memuat riwayat poin…</p>
          ) : (detail.loyalty_ledger ?? []).length === 0 ? (
            <p className="ax-empty">Belum ada mutasi poin untuk pelanggan ini.</p>
          ) : (
            <table className="ax-ledger">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Tipe</th>
                  <th>Catatan</th>
                  <th style={{ textAlign: 'right' }}>Poin</th>
                  <th style={{ textAlign: 'right' }}>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {(detail.loyalty_ledger ?? []).map((entry: LoyaltyEntry) => (
                  <tr key={entry.id}>
                    <td>{formatDate(entry.created_at)}</td>
                    <td>
                      <span className={`pill ${entry.points >= 0 ? 'ok' : 'warn'}`}>{entry.type}</span>
                    </td>
                    <td>{entry.note ?? '—'}</td>
                    <td className="num">{entry.points > 0 ? `+${entry.points}` : entry.points}</td>
                    <td className="num">{number(entry.balance_after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Drawer>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}


function LoyaltyPanel() {
  const [rows, setRows] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState<Customer | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    void (async () => {
      setLoading(true)
      try {
        const response = await crmApi.customers.list({ perPage: 100 })
        setRows(response.data)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const openDetail = async (customer: Customer) => {
    setDetail(customer)
    setDetailLoading(true)
    try {
      const response = await crmApi.customers.get(customer.id)
      setDetail(response.data)
    } finally {
      setDetailLoading(false)
    }
  }

  const filtered = rows.filter((row) => {
    const term = query.toLowerCase()
    return !term || row.name.toLowerCase().includes(term) || row.phone.includes(query)
  })

  const columns = useMemo<ColumnDef<Customer, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Pelanggan',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.phone}</small>
          </div>
        ),
      },
      {
        id: 'points',
        header: 'Saldo poin',
        enableSorting: false,
        cell: ({ row }) => <span className="numeric strong">{number(row.original.loyalty_points ?? 0)}</span>,
      },
      {
        id: 'joined',
        header: 'Terdaftar',
        enableSorting: false,
        cell: ({ row }) => formatDate(row.original.created_at ?? null),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-icon-actions">
            <button type="button" className="btn-ghost btn-sm" onClick={() => void openDetail(row.original)}>
              Riwayat poin
            </button>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <DataTable
        title="Poin & riwayat"
        subtitle="Saldo poin pelanggan (1 poin per Rp 1, dapat diubah di Pengaturan)."
        rowNumber
        columns={columns}
        data={filtered}
        loading={loading}
        query={query}
        onQueryChange={setQuery}
        placeholder="Cari nama atau nomor HP…"
        emptyText="Belum ada pelanggan."
      />

      {detail && (
        <Drawer
          title={`Riwayat poin — ${detail.name}`}
          subtitle={detail.phone}
          size="md"
          onClose={() => setDetail(null)}
        >
          <div className="shift-row highlight" style={{ marginBottom: 10 }}>
            <span>Saldo saat ini</span>
            <strong>{number(detail.loyalty_points ?? 0)} poin</strong>
          </div>

          {detailLoading && <p style={{ color: 'var(--muted)' }}>Memuat riwayat…</p>}

          {!detailLoading && (detail.loyalty_ledger?.length ?? 0) === 0 && (
            <p style={{ color: 'var(--muted)' }}>Belum ada mutasi poin.</p>
          )}

          <div className="shift-grid">
            {(detail.loyalty_ledger ?? []).map((entry) => (
              <div className="shift-row" key={entry.id}>
                <span>
                  {entry.type === 'earn' ? 'Dapat poin' : entry.type === 'redeem' ? 'Tukar poin' : entry.type}
                  {entry.note ? ` · ${entry.note}` : ''}
                </span>
                <strong style={{ color: entry.points >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
                  {entry.points >= 0 ? '+' : ''}
                  {number(entry.points)}
                </strong>
              </div>
            ))}
          </div>
        </Drawer>
      )}
    </>
  )
}

type CustomerTab = 'pelanggan' | 'poin'

export function CustomersPage() {
  const [tab, setTab] = useState<CustomerTab>('pelanggan')
  const can = useCan()
  const tabs: { key: CustomerTab; label: string; permission?: string }[] = [
    { key: 'pelanggan', label: 'Pelanggan', permission: 'customer.manage' },
    { key: 'poin', label: 'Poin & riwayat', permission: 'loyalty.manage' },
  ]
  const visibleTabs = tabs.filter((item) => can(item.permission))

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pelanggan &amp; loyalty</h1>
          <p>Data pelanggan, saldo poin, dan riwayat mutasi poin.</p>
        </div>
      </div>

      <div className="dt-tabs" role="tablist" aria-label="Bagian pelanggan">
        {visibleTabs.map(({ key, label }) => (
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

      {tab === 'pelanggan' && <CustomersPanel />}
      {tab === 'poin' && <LoyaltyPanel />}
    </>
  )
}
