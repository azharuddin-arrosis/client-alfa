import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Drawer } from '../../../components/Drawer'
import { ListToolbar } from '../../../components/ListToolbar'
import type { FilterField, FilterValues } from '../../../components/filters'
import { Toast } from '../../../components/Toast'
import { CatalogError, catalogApi } from '../../../lib/catalog'
import type { Voucher } from '../../../lib/catalog'
import type { ApiMenuItem } from '../../../lib/menu'
import { number, rupiah } from '../../../lib/format'
import '../admin-extra.css'

type Tab = 'voucher' | 'promo'

interface VoucherForm {
  code: string
  label: string
  type: 'percent' | 'nominal'
  value: string
  min_purchase: string
  max_discount: string
  valid_from: string
  valid_to: string
  usage_limit: string
  is_active: boolean
}

const emptyVoucher: VoucherForm = {
  code: '',
  label: '',
  type: 'percent',
  value: '10',
  min_purchase: '',
  max_discount: '',
  valid_from: '',
  valid_to: '',
  usage_limit: '',
  is_active: true,
}

const valueLabel = (voucher: Voucher) =>
  voucher.type === 'percent' ? `${voucher.value}%` : rupiah(voucher.value)

const promoPrice = (item: ApiMenuItem) =>
  item.promo_price !== null && item.promo_price !== undefined ? item.promo_price : item.price

export function PromosPage() {
  const [tab, setTab] = useState<Tab>('voucher')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [page, setPage] = useState(1)

  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [voucherLoading, setVoucherLoading] = useState(true)
  const [voucherUnavailable, setVoucherUnavailable] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [promos, setPromos] = useState<ApiMenuItem[]>([])
  const [promoLoading, setPromoLoading] = useState(false)
  const [promoEmpty, setPromoEmpty] = useState(true)

  const [form, setForm] = useState<VoucherForm | null>(null)
  const [editing, setEditing] = useState<Voucher | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<Voucher | null>(null)
  const [busy, setBusy] = useState(false)

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        kind: 'select',
        key: 'status',
        label: 'Status voucher',
        placeholder: 'Semua status',
        options: [
          { value: 'active', label: 'Aktif' },
          { value: 'inactive', label: 'Nonaktif' },
        ],
      },
      {
        kind: 'select',
        key: 'type',
        label: 'Tipe potongan',
        placeholder: 'Semua tipe',
        options: [
          { value: 'percent', label: 'Persen (%)' },
          { value: 'nominal', label: 'Nominal (Rp)' },
        ],
      },
    ],
    [],
  )

  const visibleVouchers = useMemo(() => {
    const term = query.trim().toLowerCase()

    return vouchers.filter((voucher) => {
      const matchQuery =
        !term ||
        voucher.code.toLowerCase().includes(term) ||
        String(voucher.label ?? '').toLowerCase().includes(term)
      const matchStatus =
        !filters.status ||
        (filters.status === 'active' ? voucher.is_active : !voucher.is_active)
      const matchType = !filters.type || voucher.type === filters.type

      return matchQuery && matchStatus && matchType
    })
  }, [vouchers, query, filters])

  const visiblePromos = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return promos
    return promos.filter((item) => item.name.toLowerCase().includes(term))
  }, [promos, query])

  const loadVouchers = useCallback(async () => {
    setVoucherLoading(true)
    setError(null)
    try {
      const response = await catalogApi.vouchers.list()
      setVouchers(response.data)
      setVoucherUnavailable(false)
    } catch (cause) {
      if (cause instanceof CatalogError && cause.status === 404) {
        setVouchers([])
        setVoucherUnavailable(true)
      } else {
        setError(cause instanceof Error ? cause.message : 'Gagal memuat voucher.')
      }
    } finally {
      setVoucherLoading(false)
    }
  }, [])

  const loadPromos = useCallback(async () => {
    setPromoLoading(true)
    setError(null)
    try {
      const response = await catalogApi.promos()
      setPromos(response.data)
      setPromoEmpty(response.data.length === 0)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat promo menu.')
    } finally {
      setPromoLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadVouchers()
  }, [loadVouchers])

  useEffect(() => {
    if (tab === 'promo') void loadPromos()
  }, [tab, loadPromos])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyVoucher)
  }

  const openEdit = (voucher: Voucher) => {
    setEditing(voucher)
    setForm({
      code: voucher.code,
      label: voucher.label ?? '',
      type: voucher.type,
      value: String(voucher.value),
      min_purchase: voucher.min_purchase ? String(voucher.min_purchase) : '',
      max_discount: voucher.max_discount ? String(voucher.max_discount) : '',
      valid_from: voucher.valid_from ?? '',
      valid_to: voucher.valid_to ?? '',
      usage_limit: voucher.usage_limit ? String(voucher.usage_limit) : '',
      is_active: voucher.is_active,
    })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form) return
    setSaving(true)
    setError(null)
    try {
      const body = {
        code: form.code.trim().toUpperCase(),
        label: form.label.trim(),
        type: form.type,
        value: Number(form.value) || 0,
        min_purchase: form.min_purchase ? Number(form.min_purchase) : null,
        max_discount: form.max_discount ? Number(form.max_discount) : null,
        valid_from: form.valid_from || null,
        valid_to: form.valid_to || null,
        usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
        is_active: form.is_active,
      }

      if (editing) {
        await catalogApi.vouchers.update(editing.id, body)
        setToast(`Voucher ${body.code} diperbarui`)
      } else {
        await catalogApi.vouchers.create(body)
        setToast(`Voucher ${body.code} dibuat`)
      }

      setForm(null)
      setEditing(null)
      await loadVouchers()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan voucher.')
    } finally {
      setSaving(false)
    }
  }

  const runDelete = async () => {
    if (!deleting) return
    setBusy(true)
    setError(null)
    try {
      await catalogApi.vouchers.remove(deleting.id)
      setToast(`Voucher ${deleting.code} dihapus`)
      setDeleting(null)
      await loadVouchers()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus voucher.')
    } finally {
      setBusy(false)
    }
  }

  const voucherColumns = useMemo<ColumnDef<Voucher, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => <span className="strong numeric">{row.original.code}</span>,
      },
      {
        id: 'label',
        header: 'Label',
        enableSorting: false,
        cell: ({ row }) => row.original.label ?? <span style={{ color: 'var(--muted)' }}>—</span>,
      },
      {
        id: 'value',
        header: 'Nilai',
        enableSorting: false,
        cell: ({ row }) => <span className="numeric strong">{valueLabel(row.original)}</span>,
      },
      {
        id: 'min',
        header: 'Min. belanja',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.min_purchase ? rupiah(row.original.min_purchase) : <span style={{ color: 'var(--muted)' }}>—</span>,
      },
      {
        id: 'quota',
        header: 'Pemakaian',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="numeric">
            {number(row.original.used_count)}
            {row.original.usage_limit ? ` / ${number(row.original.usage_limit)}` : ''}
          </span>
        ),
      },
      {
        id: 'valid',
        header: 'Masa berlaku',
        enableSorting: false,
        cell: ({ row }) => {
          if (!row.original.valid_from && !row.original.valid_to) return 'Selalu'
          return `${row.original.valid_from ?? '…'} – ${row.original.valid_to ?? '…'}`
        },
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
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-icon-actions">
            <button
              type="button"
              className="icon-btn icon-btn-light"
              title="Ubah voucher"
              onClick={() => openEdit(row.original)}
            >
              <Icon name="settings" size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light is-danger"
              title="Hapus voucher"
              onClick={() => setDeleting(row.original)}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ),
      },
    ],
    [],
  )

  const promoColumns = useMemo<ColumnDef<ApiMenuItem, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Menu',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.category ?? 'Tanpa kategori'}</small>
          </div>
        ),
      },
      {
        id: 'label',
        header: 'Label promo',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.promo_label ? (
            <span className="pill warn">{row.original.promo_label}</span>
          ) : (
            <span style={{ color: 'var(--muted)' }}>—</span>
          ),
      },
      {
        id: 'price',
        header: 'Harga normal',
        enableSorting: false,
        cell: ({ row }) => <span className="numeric">{rupiah(row.original.price)}</span>,
      },
      {
        id: 'promo_price',
        header: 'Harga promo',
        enableSorting: false,
        cell: ({ row }) => <span className="numeric strong">{rupiah(promoPrice(row.original))}</span>,
      },
      {
        id: 'period',
        header: 'Periode',
        enableSorting: false,
        cell: ({ row }) => {
          if (!row.original.promo_start && !row.original.promo_end) return 'Tanpa batas'
          return `${row.original.promo_start ?? '…'} – ${row.original.promo_end ?? '…'}`
        },
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Promo &amp; voucher</h1>
          <p>Voucher dipakai saat pembayaran. Promo menu memotong harga jual di POS.</p>
        </div>
        {tab === 'voucher' && (
          <button type="button" className="btn-primary" onClick={openCreate}>
            Tambah voucher
          </button>
        )}
      </div>

      <div className="ax-tabs" role="tablist" aria-label="Jenis promo">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'voucher'}
          className={tab === 'voucher' ? 'is-active' : ''}
          onClick={() => {
            setTab('voucher')
            setPage(1)
            setQuery('')
          }}
        >
          Voucher
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'promo'}
          className={tab === 'promo' ? 'is-active' : ''}
          onClick={() => {
            setTab('promo')
            setPage(1)
            setQuery('')
          }}
        >
          Promo menu
        </button>
      </div>

      <ListToolbar
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder={tab === 'voucher' ? 'Cari kode atau label voucher…' : 'Cari nama menu…'}
        fields={tab === 'voucher' ? filterFields : []}
        filters={filters}
        onApplyFilters={(values) => {
          setFilters(values)
          setPage(1)
        }}
      />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {tab === 'voucher' ? (
        <section className="card">
          {voucherUnavailable ? (
            <div className="ax-empty">
              Endpoint voucher belum tersedia di server. Voucher yang sudah ada tetap bisa dipakai
              kasir lewat kode voucher.
            </div>
          ) : (
            <DataTable
              rowNumber
              columns={voucherColumns}
              data={visibleVouchers.slice((page - 1) * 10, page * 10)}
              loading={voucherLoading}
              page={{
                current: Math.min(page, Math.max(1, Math.ceil(visibleVouchers.length / 10))),
                last: Math.max(1, Math.ceil(visibleVouchers.length / 10)),
                total: visibleVouchers.length,
                perPage: 10,
              }}
              onPageChange={setPage}
              emptyText="Belum ada voucher. Tambah voucher pertama untuk mulai."
            />
          )}
        </section>
      ) : (
        <section className="card">
          {promoLoading ? (
            <p className="ax-empty">Memuat promo menu…</p>
          ) : promoEmpty ? (
            <div className="ax-empty">
              Belum ada promo menu aktif. Promo bisa diatur dari form menu (diskon persen atau nominal).
            </div>
          ) : (
            <DataTable
              rowNumber
              columns={promoColumns}
              data={visiblePromos.slice((page - 1) * 10, page * 10)}
              page={{
                current: Math.min(page, Math.max(1, Math.ceil(visiblePromos.length / 10))),
                last: Math.max(1, Math.ceil(visiblePromos.length / 10)),
                total: visiblePromos.length,
                perPage: 10,
              }}
              onPageChange={setPage}
              emptyText="Belum ada promo menu."
            />
          )}
        </section>
      )}

      {form && (
        <Drawer
          size="lg"
          title={editing ? `Ubah voucher ${editing.code}` : 'Tambah voucher'}
          subtitle="Kode voucher dipakai kasir saat checkout."
          onClose={() => setForm(null)}
        >
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="vc-code">Kode</label>
                <input
                  id="vc-code"
                  required
                  maxLength={30}
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
                />
              </div>
              <div className="field">
                <label htmlFor="vc-label">Label</label>
                <input
                  id="vc-label"
                  required
                  maxLength={80}
                  value={form.label}
                  onChange={(event) => setForm({ ...form, label: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="vc-type">Tipe potongan</label>
                <select
                  id="vc-type"
                  value={form.type}
                  onChange={(event) =>
                    setForm({ ...form, type: event.target.value as VoucherForm['type'] })
                  }
                >
                  <option value="percent">Persen (%)</option>
                  <option value="nominal">Nominal (Rp)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="vc-value">{form.type === 'percent' ? 'Nilai (%)' : 'Nilai (Rp)'}</label>
                <input
                  id="vc-value"
                  type="number"
                  min={0}
                  required
                  value={form.value}
                  onChange={(event) => setForm({ ...form, value: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="vc-min">Min. belanja (Rp)</label>
                <input
                  id="vc-min"
                  type="number"
                  min={0}
                  placeholder="Opsional"
                  value={form.min_purchase}
                  onChange={(event) => setForm({ ...form, min_purchase: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="vc-max">Maks. potongan (Rp)</label>
                <input
                  id="vc-max"
                  type="number"
                  min={0}
                  placeholder="Opsional"
                  value={form.max_discount}
                  onChange={(event) => setForm({ ...form, max_discount: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="vc-from">Berlaku dari</label>
                <input
                  id="vc-from"
                  type="date"
                  value={form.valid_from}
                  onChange={(event) => setForm({ ...form, valid_from: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="vc-to">Berlaku sampai</label>
                <input
                  id="vc-to"
                  type="date"
                  value={form.valid_to}
                  onChange={(event) => setForm({ ...form, valid_to: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="vc-limit">Kuota pemakaian</label>
                <input
                  id="vc-limit"
                  type="number"
                  min={0}
                  placeholder="Tanpa batas"
                  value={form.usage_limit}
                  onChange={(event) => setForm({ ...form, usage_limit: event.target.value })}
                />
              </div>
            </div>
            <label className="ax-check">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
              />
              Voucher aktif
            </label>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Buat voucher'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {deleting && (
        <ConfirmModal
          title="Hapus voucher?"
          description={`Voucher ${deleting.code} akan dihapus dan tidak bisa dipakai lagi.`}
          confirmLabel="Ya, hapus voucher"
          tone="danger"
          loading={busy}
          onConfirm={() => void runDelete()}
          onClose={() => setDeleting(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
