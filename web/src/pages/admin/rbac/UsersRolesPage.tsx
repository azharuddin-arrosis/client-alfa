import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { ListToolbar } from '../../../components/ListToolbar'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import type { FilterField, FilterValues } from '../../../components/filters'
import { roleLabels } from '../../../lib/mock'
import { rbac } from '../../../lib/rbac'
import type { RbacRole, RbacUser, RbacUserDetail } from '../../../lib/rbac'
import type { Role } from '../../../lib/types'
import { RbacTabs } from './RbacTabs'
import './rbac.css'

const roleLabel = (name: string) => roleLabels[name as Role] ?? name.replace(/_/g, ' ')
const PER_PAGE = 10

export function UsersRolesPage() {
  const [users, setUsers] = useState<RbacUser[]>([])
  const [roles, setRoles] = useState<RbacRole[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [page, setPage] = useState(1)

  const [target, setTarget] = useState<RbacUser | null>(null)
  const [detail, setDetail] = useState<RbacUserDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [draftRoles, setDraftRoles] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [userResponse, roleResponse] = await Promise.all([rbac.users(), rbac.roles()])
      setUsers(userResponse.data)
      setRoles(roleResponse.data)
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
        label: 'Role',
        placeholder: 'Semua role',
        options: roles.map((role) => ({ value: role.name, label: roleLabel(role.name) })),
      },
      {
        kind: 'select',
        key: 'branch',
        label: 'Cabang',
        placeholder: 'Semua cabang',
        options: Array.from(
          new Map(
            users
              .filter((user) => user.branch)
              .map((user) => [user.branch!.id, user.branch!] as const),
          ).values(),
        ).map((branch) => ({ value: String(branch.id), label: branch.name })),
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
    [roles, users],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return users.filter((user) => {
      const matchQuery =
        !term || user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term)
      const matchRole = !filters.role || user.roles.includes(filters.role)
      const matchBranch = !filters.branch || user.branch_id === Number(filters.branch)
      const matchStatus =
        !filters.status || (filters.status === 'active' ? user.is_active : !user.is_active)
      return matchQuery && matchRole && matchBranch && matchStatus
    })
  }, [users, query, filters])

  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const currentPage = Math.min(page, lastPage)
  const paged = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE)

  const open = async (user: RbacUser) => {
    setTarget(user)
    setDetail(null)
    setDraftRoles(user.roles)
    setModalError(null)
    setDetailLoading(true)
    try {
      const response = await rbac.user(user.id)
      setDetail(response.data)
      setDraftRoles(response.data.roles)
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : 'Gagal memuat detail pengguna.')
    } finally {
      setDetailLoading(false)
    }
  }

  const toggleRole = (name: string) => {
    setDraftRoles((current) =>
      current.includes(name) ? current.filter((role) => role !== name) : [...current, name],
    )
  }

  const save = async () => {
    if (!target) return
    setSaving(true)
    setModalError(null)
    try {
      const response = await rbac.updateUserRoles(target.id, draftRoles)
      const nextRoles = response.data.roles
      setUsers((current) =>
        current.map((user) => (user.id === target.id ? { ...user, roles: nextRoles } : user)),
      )
      setToast(`Role ${target.name} diperbarui`)
      setTarget(null)
    } catch (cause) {
      setModalError(cause instanceof Error ? cause.message : 'Gagal menyimpan role pengguna.')
    } finally {
      setSaving(false)
    }
  }

  const columns = useMemo<ColumnDef<RbacUser, unknown>[]>(
    () => [
      {
        id: 'name',
        header: 'Pengguna',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.email}</small>
          </div>
        ),
      },
      {
        id: 'branch',
        header: 'Cabang',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.branch ? row.original.branch.name : (
            <span style={{ color: 'var(--muted)' }}>Semua cabang</span>
          ),
      },
      {
        id: 'roles',
        header: 'Role',
        enableSorting: false,
        cell: ({ row }) => (
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {row.original.roles.length === 0 && (
              <span className="pill warn">Belum ada role</span>
            )}
            {row.original.roles.map((role) => (
              <span className="role-chip" key={role}>
                {roleLabel(role)}
              </span>
            ))}
          </div>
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
          <button type="button" className="btn-ghost btn-sm" onClick={() => void open(row.original)}>
            Atur role
          </button>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Role pengguna</h1>
          <p>
            Satu pengguna boleh punya lebih dari satu role. Permission efektif adalah gabungan
            seluruh role tersebut.
          </p>
        </div>
      </div>

      <RbacTabs />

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
          page={{
            current: currentPage,
            last: lastPage,
            total: filtered.length,
            perPage: PER_PAGE,
          }}
          onPageChange={setPage}
          emptyText="Tidak ada pengguna yang cocok. Ubah filter pencarian."
        />
      </section>

      {target && (
        <Drawer
          title={`Atur role — ${target.name}`}
          subtitle="Minimal satu role. Perubahan berlaku saat pengguna berikutnya memuat sesi."
          onClose={() => setTarget(null)}
        >
          {modalError && (
            <p className="form-error" role="alert">
              {modalError}
            </p>
          )}

          {detailLoading ? (
            <p style={{ color: 'var(--muted)' }}>Memuat detail pengguna…</p>
          ) : (
            <>
              {detail && (
                <p className="rbac-perm-summary">
                  Efektif: <strong>{detail.permissions.length}</strong> permission dari{' '}
                  {detail.roles.length} role.
                </p>
              )}

              <div className="rbac-role-picker">
                {roles.map((role) => {
                  const checked = draftRoles.includes(role.name)
                  return (
                    <label
                      key={role.id}
                      className={`rbac-role-option ${checked ? 'is-checked' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRole(role.name)}
                      />
                      <span>
                        <strong>{roleLabel(role.name)}</strong>
                        <small>
                          {role.permissions.length} permission
                          {role.is_default ? '' : ' · custom'}
                        </small>
                      </span>
                    </label>
                  )
                })}
              </div>

              <div className="rbac-modal-foot">
                <span className={`pill ${draftRoles.length > 0 ? 'ok' : 'neutral'}`}>
                  {draftRoles.length} role dipilih
                </span>
                <div className="rbac-actions">
                  <button type="button" className="btn-ghost" onClick={() => setTarget(null)}>
                    Batal
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={saving || draftRoles.length === 0}
                    onClick={save}
                  >
                    {saving ? 'Menyimpan…' : 'Simpan role'}
                  </button>
                </div>
              </div>
            </>
          )}
        </Drawer>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
