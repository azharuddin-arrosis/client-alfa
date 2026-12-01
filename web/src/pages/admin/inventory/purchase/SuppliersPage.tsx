import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import type { FormEvent } from 'react'
import { DataTable } from '../../../../components/DataTable'
import { useDebounced } from '../../../../components/filters'
import { Icon } from '../../../../components/Icon'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { Drawer } from '../../../../components/Drawer'
import { Toast } from '../../../../components/Toast'
import { purchaseApi } from '../../../../lib/purchase'
import type { BranchOption, PageMeta, Supplier, SupplierPayload } from '../../../../lib/purchase'
import '../purchase.css'
import { Select } from '../../../../components/Select'

const emptyForm = (): SupplierPayload => ({
  code: '',
  name: '',
  phone: '',
  email: null,
  address: null,
  payment_term_days: 0,
  is_active: true,
  branch_id: null,
})

export function SuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [meta, setMeta] = useState<PageMeta | null>(null)
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const debouncedQuery = useDebounced(query, 350)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [editing, setEditing] = useState<Supplier | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<SupplierPayload>(emptyForm())

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await purchaseApi.suppliers.list({
        q: debouncedQuery.trim() || undefined,
        activeOnly: false,
        page,
        perPage: pageSize,
      })
      setSuppliers(response.data)
      setMeta(response.meta ?? null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat supplier.')
    } finally {
      setLoading(false)
    }
  }, [debouncedQuery, page, pageSize])

  useEffect(() => {
    void load()
    purchaseApi.branches
      .list()
      .then((response) => setBranches(response.data))
      .catch(() => setBranches([]))
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setCreating(true)
  }

  const openEdit = (supplier: Supplier) => {
    setEditing(supplier)
    setForm({
      code: supplier.code,
      name: supplier.name,
      phone: supplier.phone,
      email: supplier.email,
      address: supplier.address,
      payment_term_days: supplier.payment_term_days,
      is_active: supplier.is_active,
      branch_id: supplier.branch_id,
    })
    setCreating(true)
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (editing) {
        await purchaseApi.suppliers.update(editing.id, form)
        setToast('Supplier diperbarui')
      } else {
        await purchaseApi.suppliers.create(form)
        setToast('Supplier ditambahkan')
      }
      setCreating(false)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan supplier.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (supplier: Supplier) => {
    if (!window.confirm(`Hapus supplier ${supplier.name}?`)) return
    setBusy(true)
    try {
      await purchaseApi.suppliers.remove(supplier.id)
      setToast('Supplier dihapus')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus supplier.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<Supplier, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => <span className="inv-mono strong">{row.original.code}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Supplier',
        cell: ({ row }) => (
          <div className="inv-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.phone}</small>
          </div>
        ),
      },
      {
        accessorKey: 'email',
        header: 'Email',
        enableSorting: false,
        cell: ({ row }) => row.original.email || <span className="inv-muted">—</span>,
      },
      {
        accessorKey: 'payment_term_days',
        header: 'Tempo',
        enableSorting: false,
        cell: ({ row }) => `${row.original.payment_term_days} hari`,
      },
      {
        id: 'scope',
        header: 'Cakupan',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.branch_id ? (
            <span className="chip chip-muted">
              {branches.find((branch) => branch.id === row.original.branch_id)?.name ?? 'Cabang'}
            </span>
          ) : (
            <span className="chip chip-muted">Global</span>
          ),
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
          <div className="inv-actions">
            <button
              type="button"
              className="icon-btn icon-btn-light"
              onClick={() => openEdit(row.original)}
              title="Ubah supplier"
              aria-label={`Ubah ${row.original.name}`}
            >
              <Icon name="edit" size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light is-danger"
              onClick={() => void remove(row.original)}
              title="Hapus supplier"
              aria-label={`Hapus ${row.original.name}`}
            >
              <Icon name="trash" size={16} />
            </button>
          </div>
        ),
      },
    ],
    [branches],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Purchasing &amp; transfer</h1>
          <p>Master pemasok bahan: kontak, tempo pembayaran, dan cabang pemakai.</p>
        </div>
      </div>

      {error && !creating && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
          title="Daftar supplier"
          subtitle="Master pemasok bahan: kontak, tempo pembayaran, dan cakupan cabang."
          tableId="suppliers"
          rowNumber
          columns={columns}
          data={suppliers}
          loading={loading}
          query={query}
          onQueryChange={(value) => {
            setQuery(value)
            setPage(1)
          }}
          placeholder="Cari kode, nama, telepon, atau email…"
          page={
            meta
              ? {
                  current: meta.current_page,
                  last: meta.last_page,
                  total: meta.total,
                  perPage: meta.per_page ?? pageSize,
                }
              : undefined
          }
          onPageChange={setPage}
          pageSize={pageSize}
          onPageSizeChange={(value) => {
            setPageSize(value)
            setPage(1)
          }}
          actions={
            <button type="button" className="btn-primary" onClick={openCreate}>
              Tambah supplier
            </button>
          }
          emptyText="Belum ada supplier."
        />

      {creating && (
        <Drawer
          title={editing ? 'Ubah supplier' : 'Tambah supplier'}
          subtitle="Supplier global (tanpa cabang) dipakai semua cabang."
          onClose={() => setCreating(false)}
          size="lg"
        >
          <form onSubmit={save}>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="pur-grid-2">
              <div className="inv-field">
                <label htmlFor="sup-code">Kode supplier</label>
                <input
                  id="sup-code"
                  required
                  autoFocus
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="SUP-001"
                />
              </div>
              <div className="inv-field">
                <label htmlFor="sup-name">Nama</label>
                <input
                  id="sup-name"
                  required
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="CV Sumber Pangan"
                />
              </div>
            </div>

            <div className="pur-grid-2">
              <div className="inv-field">
                <label htmlFor="sup-phone">Telepon</label>
                <input
                  id="sup-phone"
                  required
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </div>
              <div className="inv-field">
                <label htmlFor="sup-email">Email (opsional)</label>
                <input
                  id="sup-email"
                  type="email"
                  value={form.email ?? ''}
                  onChange={(event) => setForm({ ...form, email: event.target.value || null })}
                />
              </div>
            </div>

            <div className="inv-field">
              <label htmlFor="sup-address">Alamat (opsional)</label>
              <input
                id="sup-address"
                value={form.address ?? ''}
                onChange={(event) => setForm({ ...form, address: event.target.value || null })}
              />
            </div>

            <div className="pur-grid-3">
              <div className="inv-field">
                <label htmlFor="sup-term">Tempo (hari)</label>
                <input
                  id="sup-term"
                  inputMode="numeric"
                  value={form.payment_term_days}
                  onChange={(event) =>
                    setForm({ ...form, payment_term_days: Number(event.target.value) || 0 })
                  }
                />
              </div>
              <div className="inv-field">
                <label htmlFor="sup-branch">Cabang</label>
                <Select
                  id="sup-branch"
                  value={form.branch_id ?? ''}
                  onChange={(event) =>
                    setForm({ ...form, branch_id: event.target.value ? Number(event.target.value) : null })
                  }
                >
                  <option value="">Global (semua cabang)</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="inv-field">
                <label htmlFor="sup-active">Status</label>
                <Select
                  id="sup-active"
                  value={form.is_active ? '1' : '0'}
                  onChange={(event) => setForm({ ...form, is_active: event.target.value === '1' })}
                >
                  <option value="1">Aktif</option>
                  <option value="0">Nonaktif</option>
                </Select>
              </div>
            </div>

            <div className="modal-foot" style={{ margin: '4px -20px -18px', borderRadius: 0 }}>
              <button type="button" className="btn-ghost" onClick={() => setCreating(false)}>
                Batal
              </button>
              <button type="submit" className="btn-primary">
                Simpan supplier
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <LoadingOverlay show={busy} label="Menyimpan supplier…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
