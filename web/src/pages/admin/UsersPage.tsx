import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Modal } from '../../components/Modal'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { roleLabels } from '../../lib/mock'
import type { ApiBranch, ApiUser } from '../../lib/menu'
import type { Role } from '../../lib/types'

const roleOptions = Object.keys(roleLabels) as Role[]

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
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all')
  const [branchFilter, setBranchFilter] = useState<'all' | number>('all')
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

  const filtered = useMemo(
    () =>
      users.filter((user) => {
        const matchQuery =
          !query ||
          user.name.toLowerCase().includes(query.toLowerCase()) ||
          user.email.toLowerCase().includes(query.toLowerCase())
        const matchRole = roleFilter === 'all' || user.roles.includes(roleFilter)
        const matchBranch = branchFilter === 'all' || user.branch_id === branchFilter

        return matchQuery && matchRole && matchBranch
      }),
    [users, query, roleFilter, branchFilter],
  )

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

      <div className="toolbar">
        <label className="search-field">
          <Icon name="search" size={17} />
          <span className="sr-only">Cari pengguna</span>
          <input
            placeholder="Cari nama atau email…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <label className="select-control">
          <span className="sr-only">Filter peran</span>
          <select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value as 'all' | Role)}
          >
            <option value="all">Semua peran</option>
            {roleOptions.map((role) => (
              <option key={role} value={role}>
                {roleLabels[role]}
              </option>
            ))}
          </select>
        </label>

        <label className="select-control">
          <span className="sr-only">Filter cabang</span>
          <select
            value={branchFilter}
            onChange={(event) =>
              setBranchFilter(event.target.value === 'all' ? 'all' : Number(event.target.value))
            }
          >
            <option value="all">Semua cabang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>

        <span className="pill neutral">{filtered.length} pengguna</span>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Peran</th>
              <th>Cabang</th>
              <th>Status</th>
              <th>Aktivitas terakhir</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => (
              <tr key={user.id}>
                <td>
                  <div className="branch-cell">
                    <span className="strong">{user.name}</span>
                    <small>{user.email}</small>
                  </div>
                </td>
                <td>
                  {user.roles.map((role) => (
                    <span className="role-chip" key={role}>
                      {roleLabels[role as Role] ?? role}
                    </span>
                  ))}
                </td>
                <td>{typeof user.branch === 'object' && user.branch ? user.branch.name : 'Semua cabang'}</td>
                <td>
                  <span className={`pill ${user.is_active ? 'ok' : 'neutral'}`}>
                    {user.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td style={{ color: 'var(--muted)' }}>
                  {user.last_login_at
                    ? new Date(user.last_login_at).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Belum pernah masuk'}
                </td>
              </tr>
            ))}

            {!loading && filtered.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>
                  Tidak ada pengguna yang cocok. Ubah filter atau tambah pengguna baru.
                </td>
              </tr>
            )}

            {loading && (
              <tr>
                <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>
                  Memuat pengguna…
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
