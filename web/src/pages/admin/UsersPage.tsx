import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Modal } from '../../components/Modal'
import { Toast } from '../../components/Toast'
import { branches, roleLabels, users as seedUsers } from '../../lib/mock'
import type { Role, UserRow } from '../../lib/types'

const roleOptions = Object.keys(roleLabels) as Role[]

const emptyDraft = {
  name: '',
  email: '',
  role: 'kasir' as Role,
  branch: branches[0]?.name ?? '',
  pin: '',
}

export function UsersPage() {
  const [rows, setRows] = useState<UserRow[]>(seedUsers)
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all')
  const [branchFilter, setBranchFilter] = useState('all')
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(emptyDraft)
  const [toast, setToast] = useState<string | null>(null)

  const branchNames = useMemo(
    () => Array.from(new Set(rows.map((row) => row.branch))),
    [rows],
  )

  const filtered = rows.filter((row) => {
    const matchQuery =
      !query ||
      row.name.toLowerCase().includes(query.toLowerCase()) ||
      row.email.toLowerCase().includes(query.toLowerCase())
    const matchRole = roleFilter === 'all' || row.role === roleFilter
    const matchBranch = branchFilter === 'all' || row.branch === branchFilter

    return matchQuery && matchRole && matchBranch
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.name.trim() || !draft.email.trim()) return

    setRows((current) => [
      {
        id: Math.max(0, ...current.map((row) => row.id)) + 1,
        name: draft.name.trim(),
        email: draft.email.trim(),
        role: draft.role,
        branch: draft.branch,
        status: 'aktif',
        lastActive: 'Baru ditambahkan',
      },
      ...current,
    ])
    setDraft(emptyDraft)
    setOpen(false)
    setToast('Pengguna ditambahkan')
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
          <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}>
            <option value="all">Semua cabang</option>
            {branchNames.map((branch) => (
              <option key={branch} value={branch}>
                {branch}
              </option>
            ))}
          </select>
        </label>

        <span className="pill neutral">{filtered.length} pengguna</span>
      </div>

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
            {filtered.map((row) => (
              <tr key={row.id}>
                <td>
                  <div className="branch-cell">
                    <span className="strong">{row.name}</span>
                    <small>{row.email}</small>
                  </div>
                </td>
                <td>
                  <span className="role-chip">{roleLabels[row.role]}</span>
                </td>
                <td>{row.branch}</td>
                <td>
                  <span className={`pill ${row.status === 'aktif' ? 'ok' : 'neutral'}`}>
                    {row.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td style={{ color: 'var(--muted)' }}>{row.lastActive}</td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} style={{ padding: 28, textAlign: 'center', color: 'var(--muted)' }}>
                  Tidak ada pengguna yang cocok. Ubah filter atau tambah pengguna baru.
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
                  placeholder="nama@resto.id"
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
                  value={draft.branch}
                  onChange={(event) => setDraft({ ...draft, branch: event.target.value })}
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.name}>
                      {branch.name}
                    </option>
                  ))}
                  <option value="Kantor Pusat">Kantor Pusat</option>
                </select>
              </div>

              <div className="field span-2">
                <label htmlFor="new-pin">PIN aksi sensitif (4–6 angka)</label>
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
              <button type="submit" className="btn-primary">
                Simpan pengguna
              </button>
            </div>
          </form>
        </Modal>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
