import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { ListToolbar } from '../../components/ListToolbar'
import { Modal } from '../../components/Modal'
import { Toast } from '../../components/Toast'
import type { FilterField, FilterValues } from '../../components/filters'
import { api } from '../../lib/api'
import { roleLabels } from '../../lib/mock'
import type { ApiBranch, ApiUser } from '../../lib/menu'
import type { Role } from '../../lib/types'

const roleOptions = Object.keys(roleLabels) as Role[]
const PER_PAGE = 10

interface Draft {
  name: string
  email: string
  password: string
  role: Role
  branch_id: number | ''
  pin: string
}

const emptyDraft: Draft = {
  name: '',
  email: '',
  password: '',
  role: 'kasir',
  branch_id: '',
  pin: '',
}

export function UsersPage() {
  const [users, setUsers] = useState<ApiUser[]>([])
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const userResponse = await api.users.list()
      setUsers(userResponse.data as ApiUser[])
      try {
        const branchResponse = await api.branches.list()
        setBranches(branchResponse.data as ApiBranch[])
      } catch {
        setBranches([])
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat pengguna.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filterFields = useMemo<FilterField[]>(
    () => [
      {
        kind: 'select',
        key: 'role',
        label: 'Peran',
        placeholder: 'Semua peran',
        options: roleOptions.map((role) => ({ value: role, label: roleLabels[role] })),
      },
      {
        kind: 'select',
        key: 'branch',
        label: 'Cabang',
        placeholder: 'Semua cabang',
        options: branches.map((branch) => ({
          value: String(branch.id),
          label: branch.name,
        })),
      },
      {
        kind: 'select',
        key: 'status',
        label: 'Status akun',
        placeholder: 'Semua status',
        options: [
          { value: 'active', label: 'Aktif' },
          { value: 'inactive', label: 'Nonaktif' },
        ],
      },
    ],
    [branches],
  )

  const filtered = useMemo(
    () =>
      users.filter((user) => {
        const term = query.trim().toLowerCase()
        const matchQuery =
          !term ||
          user.name.toLowerCase().includes(term) ||
          user.email.toLowerCase().includes(term)
        const matchRole = !filters.role || user.roles.includes(filters.role as Role)
        const matchBranch =
          !filters.branch || user.branch_id === Number(filters.branch)
        const matchStatus =
          !filters.status ||
          (filters.status === 'active' ? user.is_active : !user.is_active)

        return matchQuery && matchRole && matchBranch && matchStatus
      }),
    [users, query, filters],
  )

  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const currentPage = Math.min(page, lastPage)
  const newestFirst = [...filtered].sort((a, b) => b.id - a.id)
  const paged = newestFirst.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)

    try {
      const created = (await api.users.create({
        name: draft.name.trim(),
        email: draft.email.trim(),
        password: draft.password,
        role: draft.role,
        branch_id: draft.branch_id === '' ? null : Number(draft.branch_id),
        pin: draft.pin || null,
        is_active: true,
      })) as { data: ApiUser }

      setUsers((current) => [...current, created.data])
      setDraft(emptyDraft)
      setOpen(false)
      setToast('Pengguna ditambahkan')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menambah pengguna.')
    } finally {
      setSaving(false)
    }
  }

  const columns = useMemo<ColumnDef<ApiUser, unknown>[]>(
    () => [
      {
        id: 'name',
        header: 'Nama',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.email}</small>
          </div>
        ),
      },
      {
        id: 'role',
        header: 'Peran',
        enableSorting: false,
        cell: ({ row }) => (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {row.original.roles.map((role) => (
              <span className="role-chip" key={role}>
                {roleLabels[role as Role] ?? role}
              </span>
            ))}
          </div>
        ),
      },
      {
        id: 'branch',
        header: 'Cabang',
        enableSorting: false,
        cell: ({ row }) =>
          typeof row.original.branch === 'object' && row.original.branch
            ? row.original.branch.name
            : 'Semua cabang',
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
        id: 'last_login',
        header: 'Aktivitas terakhir',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.last_login_at ? (
            new Date(row.original.last_login_at).toLocaleString('id-ID', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })
          ) : (
            <span style={{ color: 'var(--muted)' }}>Belum pernah masuk</span>
          ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pengguna</h1>
          <p>Kelola akses staf: peran menentukan menu dan cakupan cabang.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
          Tambah pengguna
        </button>
      </div>

      <ListToolbar
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari nama atau email…"
        fields={filterFields}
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

      <section className="card">
        <DataTable
          rowNumber
          columns={columns}
          data={paged}
          loading={loading}
          page={{ current: currentPage, last: lastPage, total: filtered.length, perPage: PER_PAGE }}
          onPageChange={setPage}
          emptyText="Tidak ada pengguna yang cocok. Ubah filter atau tambah pengguna baru."
        />
      </section>

      {open && (
        <Modal
          title="Tambah pengguna"
          subtitle="Peran menentukan menu yang tampil dan data cabang yang bisa diakses."
          onClose={() => setOpen(false)}
        >
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="new-name">Nama lengkap</label>
                <input
                  id="new-name"
                  required
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  placeholder="Contoh: Rani Kusuma"
                />
              </div>

              <div className="field span-2">
                <label htmlFor="new-email">Email</label>
                <input
                  id="new-email"
                  type="email"
                  required
                  value={draft.email}
                  onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                  placeholder="nama@resto.test"
                />
              </div>

              <div className="field span-2">
                <label htmlFor="new-password">Kata sandi awal</label>
                <input
                  id="new-password"
                  type="password"
                  required
                  minLength={8}
                  value={draft.password}
                  onChange={(event) => setDraft({ ...draft, password: event.target.value })}
                  placeholder="Minimal 8 karakter"
                />
              </div>

              <div className="field">
                <label htmlFor="new-role">Peran</label>
                <select
                  id="new-role"
                  value={draft.role}
                  onChange={(event) => setDraft({ ...draft, role: event.target.value as Role })}
                >
                  {roleOptions.map((role) => (
                    <option key={role} value={role}>
                      {roleLabels[role]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="new-branch">Cabang</label>
                <select
                  id="new-branch"
                  value={draft.branch_id}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      branch_id: event.target.value === '' ? '' : Number(event.target.value),
                    })
                  }
                >
                  <option value="">Semua cabang / pusat</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field span-2">
                <label htmlFor="new-pin">PIN aksi sensitif (4–6 angka, opsional)</label>
                <input
                  id="new-pin"
                  inputMode="numeric"
                  pattern="[0-9]{4,6}"
                  value={draft.pin}
                  onChange={(event) =>
                    setDraft({ ...draft, pin: event.target.value.replace(/\D/g, '').slice(0, 6) })
                  }
                  placeholder="Dipakai untuk void, diskon, buka laci"
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan pengguna'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
