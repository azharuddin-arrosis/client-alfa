import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../components/ConfirmModal'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { ListToolbar } from '../../components/ListToolbar'
import { Drawer } from '../../components/Drawer'
import { Toast } from '../../components/Toast'
import type { FilterField, FilterValues } from '../../components/filters'
import { api } from '../../lib/api'
import type { ApiBranch } from '../../lib/menu'

const PER_PAGE = 10

interface PosDeviceRow {
  id: number
  name: string
  mode: 'pos' | 'waiter' | 'kds'
  code: string
  branch_id: number
  branch: string | null
  branch_code: string | null
  is_active: boolean
  activated_at: string | null
  last_seen_at: string | null
  has_token: boolean
}

const MODE_LABEL: Record<PosDeviceRow['mode'], string> = {
  pos: 'Kasir (POS)',
  waiter: 'Waiter',
  kds: 'KDS Dapur',
}

const MODE_TONE: Record<PosDeviceRow['mode'], string> = {
  pos: 'ok',
  waiter: 'warn',
  kds: 'neutral',
}

const emptyForm = { name: '', mode: 'pos' as PosDeviceRow['mode'], branch_id: '' }

export function PosDevicesPage() {
  const [devices, setDevices] = useState<PosDeviceRow[]>([])
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [page, setPage] = useState(1)
  const [toast, setToast] = useState<string | null>(null)

  const [form, setForm] = useState<typeof emptyForm | null>(null)
  const [editing, setEditing] = useState<PosDeviceRow | null>(null)
  const [saving, setSaving] = useState(false)

  const [revokeTarget, setRevokeTarget] = useState<PosDeviceRow | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PosDeviceRow | null>(null)
  const [busyAction, setBusyAction] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [deviceResponse, branchResponse] = await Promise.all([
        api.devices.list(),
        api.branches.list(),
      ])
      setDevices(deviceResponse.data as PosDeviceRow[])
      setBranches(branchResponse.data as ApiBranch[])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat perangkat.')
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
        key: 'mode',
        label: 'Mode perangkat',
        placeholder: 'Semua mode',
        options: Object.entries(MODE_LABEL).map(([value, label]) => ({ value, label })),
      },
      {
        kind: 'select',
        key: 'status',
        label: 'Status',
        placeholder: 'Semua status',
        options: [
          { value: 'active', label: 'Aktif' },
          { value: 'inactive', label: 'Nonaktif' },
          { value: 'pending', label: 'Belum aktivasi' },
        ],
      },
    ],
    [],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()

    return devices.filter((device) => {
      const matchQuery =
        !term ||
        device.name.toLowerCase().includes(term) ||
        device.code.toLowerCase().includes(term) ||
        (device.branch ?? '').toLowerCase().includes(term)
      const matchMode = !filters.mode || device.mode === filters.mode
      const matchStatus =
        !filters.status ||
        (filters.status === 'active'
          ? device.is_active
          : filters.status === 'inactive'
            ? !device.is_active
            : device.is_active && !device.has_token)

      return matchQuery && matchMode && matchStatus
    })
  }, [devices, query, filters])

  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const currentPage = Math.min(page, lastPage)
  const paged = [...filtered]
    .sort((a, b) => b.id - a.id)
    .slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form) return

    setSaving(true)
    setError(null)

    try {
      if (editing) {
        await api.devices.update(editing.id, {
          name: form.name.trim(),
          mode: form.mode,
          branch_id: Number(form.branch_id),
        })
        setToast('Perangkat diperbarui')
      } else {
        const created = (await api.devices.create({
          name: form.name.trim(),
          mode: form.mode,
          branch_id: Number(form.branch_id),
        })) as { data: PosDeviceRow }

        setToast(`Perangkat dibuat — kode aktivasi: ${created.data.code}`)
      }

      setForm(null)
      setEditing(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan perangkat.')
    } finally {
      setSaving(false)
    }
  }

  const regenerate = async (device: PosDeviceRow) => {
    setBusyAction(true)
    try {
      const response = (await api.devices.regenerate(device.id)) as { data: PosDeviceRow }
      setToast(`Kode baru: ${response.data.code}`)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat kode baru.')
    } finally {
      setBusyAction(false)
    }
  }

  const runRevoke = async () => {
    if (!revokeTarget) return
    setBusyAction(true)
    try {
      await api.devices.revoke(revokeTarget.id)
      setToast('Token perangkat dicabut')
      setRevokeTarget(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mencabut token.')
    } finally {
      setBusyAction(false)
    }
  }

  const runDelete = async () => {
    if (!deleteTarget) return
    setBusyAction(true)
    try {
      await api.devices.remove(deleteTarget.id)
      setToast('Perangkat dihapus')
      setDeleteTarget(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus perangkat.')
    } finally {
      setBusyAction(false)
    }
  }

  const toggleActive = async (device: PosDeviceRow) => {
    try {
      await api.devices.update(device.id, { is_active: !device.is_active })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengubah status.')
    }
  }

  const columns = useMemo<ColumnDef<PosDeviceRow, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Perangkat',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.code}</small>
          </div>
        ),
      },
      {
        id: 'mode',
        header: 'Mode',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${MODE_TONE[row.original.mode]}`}>
            {MODE_LABEL[row.original.mode]}
          </span>
        ),
      },
      {
        id: 'branch',
        header: 'Cabang',
        enableSorting: false,
        cell: ({ row }) => `${row.original.branch_code ?? ''} · ${row.original.branch ?? '—'}`,
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className={`pill ${row.original.is_active ? 'ok' : 'neutral'}`}>
              {row.original.is_active ? 'Aktif' : 'Nonaktif'}
            </span>
            <small>{row.original.has_token ? 'sudah aktivasi' : 'belum aktivasi'}</small>
          </div>
        ),
      },
      {
        id: 'last_seen',
        header: 'Terakhir aktif',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.last_seen_at ? (
            new Date(row.original.last_seen_at).toLocaleString('id-ID', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })
          ) : (
            <span style={{ color: 'var(--muted)' }}>—</span>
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
              title="Ubah perangkat"
              onClick={() => {
                setEditing(row.original)
                setForm({
                  name: row.original.name,
                  mode: row.original.mode,
                  branch_id: String(row.original.branch_id),
                })
              }}
            >
              <Icon name="settings" size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light"
              title="Buat kode aktivasi baru"
              disabled={busyAction}
              onClick={() => void regenerate(row.original)}
            >
              <Icon name="check" size={16} />
            </button>
            {row.original.has_token && (
              <button
                type="button"
                className="icon-btn icon-btn-light is-warn"
                title="Cabut token perangkat"
                onClick={() => setRevokeTarget(row.original)}
              >
                <Icon name="alert" size={16} />
              </button>
            )}
            <button
              type="button"
              className="icon-btn icon-btn-light"
              title={row.original.is_active ? 'Nonaktifkan' : 'Aktifkan'}
              onClick={() => void toggleActive(row.original)}
            >
              <Icon name="close" size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light is-danger"
              title="Hapus perangkat"
              onClick={() => setDeleteTarget(row.original)}
            >
              <Icon name="inventory" size={16} />
            </button>
          </div>
        ),
      },
    ],
    [busyAction],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Perangkat POS</h1>
          <p>
            Kelola tablet kasir, handheld waiter, dan layar dapur. Kode aktivasi dipakai sekali
            di perangkat.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            setEditing(null)
            setForm({ ...emptyForm, branch_id: String(branches[0]?.id ?? '') })
          }}
        >
          Tambah perangkat
        </button>
      </div>

      <ListToolbar
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari nama, kode, atau cabang…"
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
          emptyText="Belum ada perangkat. Tambahkan satu untuk memulai."
        />
      </section>

      {form && (
        <Drawer
          title={editing ? 'Ubah perangkat' : 'Tambah perangkat'}
          subtitle="Mode menentukan siapa yang boleh memakai perangkat ini."
          onClose={() => {
            setForm(null)
            setEditing(null)
          }}
        >
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="device-name">Nama perangkat</label>
              <input
                id="device-name"
                required
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="Tablet Kasir 2"
              />
            </div>

            <div className="field">
              <label htmlFor="device-mode">Mode</label>
              <select
                id="device-mode"
                value={form.mode}
                onChange={(event) =>
                  setForm({ ...form, mode: event.target.value as PosDeviceRow['mode'] })
                }
              >
                <option value="pos">Kasir (POS)</option>
                <option value="waiter">Waiter (handheld)</option>
                <option value="kds">KDS (layar dapur)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="device-branch">Cabang</label>
              <select
                id="device-branch"
                required
                value={form.branch_id}
                onChange={(event) => setForm({ ...form, branch_id: event.target.value })}
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.code} · {branch.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setForm(null)
                  setEditing(null)
                }}
              >
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan perangkat'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {revokeTarget && (
        <ConfirmModal
          title="Cabut token perangkat?"
          description={`${revokeTarget.name} harus aktivasi ulang dengan kode yang sama. Sesi kasir di perangkat itu akan terputus.`}
          confirmLabel="Ya, cabut token"
          tone="warn"
          loading={busyAction}
          onConfirm={runRevoke}
          onClose={() => setRevokeTarget(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          title="Hapus perangkat?"
          description={`${deleteTarget.name} akan dihapus permanen. Kode aktivasi tidak bisa dipakai lagi.`}
          confirmLabel="Ya, hapus"
          tone="danger"
          loading={busyAction}
          onConfirm={runDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
