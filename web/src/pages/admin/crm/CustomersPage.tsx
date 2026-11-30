import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { ListToolbar } from '../../../components/ListToolbar'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import { useDebounced } from '../../../components/filters'
import { crmApi } from '../../../lib/crm'
import type { Customer, LoyaltyEntry } from '../../../lib/crm'
import { number } from '../../../lib/format'
import '../admin-extra.css'

const PER_PAGE = 20

const emptyForm = { name: '', phone: '', email: '' }

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—'

export function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [meta, setMeta] = useState<{ current: number; last: number; total: number } | null>(null)
  const [page, setPage] = useState(1)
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
        perPage: PER_PAGE,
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
      <div className="page-head">
        <div>
          <h1>Pelanggan</h1>
          <p>Data pelanggan dan saldo poin loyalty. Poin dipakai saat redeem di kasir.</p>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate}>
          Tambah pelanggan
        </button>
      </div>

      <ListToolbar
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari nama atau nomor telepon…"
      />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card">
        <DataTable
          rowNumber
          columns={columns}
          data={customers}
          loading={loading}
          page={
            meta
              ? { current: meta.current, last: meta.last, total: meta.total, perPage: PER_PAGE }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Belum ada pelanggan pada pencarian ini."
        />
      </section>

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
