import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { ListToolbar } from '../../../components/ListToolbar'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import { rbac } from '../../../lib/rbac'
import type { RbacPermissionGroup, RbacRole } from '../../../lib/rbac'
import { roleLabels } from '../../../lib/mock'
import type { Role } from '../../../lib/types'
import { RbacTabs } from './RbacTabs'
import './rbac.css'

interface EditorState {
  mode: 'create' | 'edit'
  roleId?: number
  roleName: string
  isDefault: boolean
  name: string
  permissions: Set<string>
}

type ConfirmState =
  | { kind: 'save' }
  | { kind: 'delete'; role: RbacRole }
  | null

const humanize = (name: string) => name.replace(/_/g, ' ')
const roleLabel = (name: string) => roleLabels[name as Role] ?? humanize(name)

export function RolesPage() {
  const [roles, setRoles] = useState<RbacRole[]>([])
  const [groups, setGroups] = useState<RbacPermissionGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [roleResponse, permissionResponse] = await Promise.all([
        rbac.roles(),
        rbac.permissions(),
      ])
      setRoles(roleResponse.data)
      setGroups(permissionResponse.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat role.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return roles
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(term) ||
        role.permissions.some((permission) => permission.includes(term)),
    )
  }, [roles, query])

  const openEdit = (role: RbacRole) =>
    setEditor({
      mode: 'edit',
      roleId: role.id,
      roleName: role.name,
      isDefault: role.is_default,
      name: role.name,
      permissions: new Set(role.permissions),
    })

  const openCreate = () =>
    setEditor({
      mode: 'create',
      roleName: '',
      isDefault: false,
      name: '',
      permissions: new Set(),
    })

  const togglePermission = (permission: string) => {
    if (!editor) return
    const next = new Set(editor.permissions)
    if (next.has(permission)) next.delete(permission)
    else next.add(permission)
    setEditor({ ...editor, permissions: next })
  }

  const toggleGroup = (group: RbacPermissionGroup) => {
    if (!editor) return
    const next = new Set(editor.permissions)
    const allChecked = group.permissions.every((permission) => next.has(permission))
    for (const permission of group.permissions) {
      if (allChecked) next.delete(permission)
      else next.add(permission)
    }
    setEditor({ ...editor, permissions: next })
  }

  const save = async () => {
    if (!editor) return
    setSaving(true)
    setError(null)
    try {
      const permissions = Array.from(editor.permissions)
      if (editor.mode === 'create') {
        const response = await rbac.createRole({ name: editor.name.trim(), permissions })
        setRoles((current) => [...current, response.data])
        setToast(`Role ${response.data.name} dibuat`)
      } else if (editor.roleId) {
        const response = await rbac.updateRole(editor.roleId, permissions)
        setRoles((current) =>
          current.map((role) =>
            role.id === editor.roleId
              ? { ...role, permissions: response.data.permissions }
              : role,
          ),
        )
        setToast(`Permission role ${editor.roleName} diperbarui`)
      }
      setConfirm(null)
      setEditor(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan role.')
      setConfirm(null)
    } finally {
      setSaving(false)
    }
  }

  const removeRole = async (role: RbacRole) => {
    setSaving(true)
    setError(null)
    try {
      await rbac.deleteRole(role.id)
      setRoles((current) => current.filter((item) => item.id !== role.id))
      setToast(`Role ${role.name} dihapus`)
      setConfirm(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus role.')
      setConfirm(null)
    } finally {
      setSaving(false)
    }
  }

  const columns = useMemo<ColumnDef<RbacRole, unknown>[]>(
    () => [
      {
        id: 'name',
        header: 'Role',
        cell: ({ row }) => (
          <div className="rbac-role-name">
            <span className="strong">{roleLabel(row.original.name)}</span>
            <span className={`rbac-badge ${row.original.is_default ? '' : 'is-custom'}`}>
              {row.original.is_default ? 'Bawaan' : 'Custom'}
            </span>
            <small>{row.original.name}</small>
          </div>
        ),
      },
      {
        id: 'users',
        header: 'Pengguna',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="rbac-count">
            {row.original.users_count}
            <small>akun</small>
          </span>
        ),
      },
      {
        id: 'permissions',
        header: 'Permission',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="rbac-count">
            {row.original.permissions.length}
            <small>izin</small>
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="rbac-row-actions">
            <button type="button" className="btn-ghost btn-sm" onClick={() => openEdit(row.original)}>
              Atur permission
            </button>
            {!row.original.is_default && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setConfirm({ kind: 'delete', role: row.original })}
              >
                Hapus
              </button>
            )}
          </div>
        ),
      },
    ],
    [],
  )

  const editorCount = editor?.permissions.size ?? 0

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Role &amp; permission</h1>
          <p>
            Role menentukan menu dan aksi yang boleh dilakukan. Perubahan langsung berlaku untuk
            semua pengguna dengan role tersebut.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate}>
          Buat role custom
        </button>
      </div>

      <RbacTabs />

      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Cari role atau permission…"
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
          data={filtered}
          loading={loading}
          emptyText="Tidak ada role yang cocok."
        />
      </section>

      {editor && (
        <Drawer
          size="lg"
          title={
            editor.mode === 'create'
              ? 'Buat role custom'
              : `Permission role ${roleLabel(editor.roleName)}`
          }
          subtitle={
            editor.mode === 'create'
              ? 'Beri nama role (huruf kecil, underscore) lalu pilih permission.'
              : editor.isDefault
                ? 'Role bawaan: permission boleh diubah, nama dan penghapusan dikunci.'
                : 'Role custom: permission dan role bisa diubah.'
          }
          onClose={() => setEditor(null)}
        >
          {editor.mode === 'create' && (
            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="rbac-role-name">Nama role</label>
              <input
                id="rbac-role-name"
                value={editor.name}
                onChange={(event) =>
                  setEditor({
                    ...editor,
                    name: event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9_]/g, '_')
                      .slice(0, 50),
                  })
                }
                placeholder="contoh: supervisor_gudang"
              />
              <small style={{ color: 'var(--muted)' }}>
                Huruf kecil, angka, underscore. Tidak boleh sama dengan role bawaan.
              </small>
            </div>
          )}

          <p className="rbac-perm-summary">
            <strong>{editorCount}</strong> permission dipilih
          </p>

          <div>
            {groups.map((group) => {
              const checked = group.permissions.filter((permission) =>
                editor.permissions.has(permission),
              ).length
              const allChecked = checked === group.permissions.length

              return (
                <div className="rbac-group" key={group.key}>
                  <div className="rbac-group-head">
                    <strong>{group.label}</strong>
                    <span>
                      {checked}/{group.permissions.length}
                    </span>
                    <button type="button" onClick={() => toggleGroup(group)}>
                      {allChecked ? 'Kosongkan' : 'Pilih semua'}
                    </button>
                  </div>
                  <div className="rbac-perm-grid">
                    {group.permissions.map((permission) => (
                      <label className="rbac-perm" key={permission}>
                        <input
                          type="checkbox"
                          checked={editor.permissions.has(permission)}
                          onChange={() => togglePermission(permission)}
                        />
                        <code>{permission}</code>
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="rbac-modal-foot">
            <span className={`pill ${editorCount > 0 ? 'ok' : 'neutral'}`}>
              {editorCount > 0 ? 'Role bisa segera dipakai' : 'Belum ada permission'}
            </span>
            <div className="rbac-actions">
              <button type="button" className="btn-ghost" onClick={() => setEditor(null)}>
                Batal
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  saving ||
                  editorCount === 0 ||
                  (editor.mode === 'create' && !/^[a-z][a-z0-9_]*$/.test(editor.name))
                }
                onClick={() => setConfirm({ kind: 'save' })}
              >
                {editor.mode === 'create' ? 'Buat role' : 'Simpan perubahan'}
              </button>
            </div>
          </div>
        </Drawer>
      )}

      {confirm?.kind === 'save' && editor && (
        <ConfirmModal
          title={
            editor.mode === 'create'
              ? `Buat role ${editor.name}?`
              : `Simpan permission ${roleLabel(editor.roleName)}?`
          }
          description={
            editor.mode === 'create'
              ? `${editor.permissions.size} permission akan diberikan ke role baru ini.`
              : `Perubahan berlaku langsung untuk pengguna dengan role ${roleLabel(editor.roleName)}. Pastikan tidak ada izin berlebih.`
          }
          confirmLabel={editor.mode === 'create' ? 'Ya, buat role' : 'Ya, simpan'}
          loading={saving}
          onConfirm={save}
          onClose={() => setConfirm(null)}
        />
      )}

      {confirm?.kind === 'delete' && (
        <ConfirmModal
          tone="danger"
          title={`Hapus role ${roleLabel(confirm.role.name)}?`}
          description="Role custom akan dihapus permanen. Role yang masih dipakai pengguna tidak bisa dihapus."
          confirmLabel="Ya, hapus role"
          loading={saving}
          onConfirm={() => removeRole(confirm.role)}
          onClose={() => setConfirm(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
