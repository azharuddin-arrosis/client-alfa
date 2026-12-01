import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import { catalogApi } from '../../../lib/catalog'
import type { DiningTable } from '../../../lib/catalog'
import type { ApiBranch } from '../../../lib/menu'
import { opsApi } from '../../../lib/ops'
import { number } from '../../../lib/format'
import { Select } from '../../../components/Select'
import '../admin-extra.css'

const emptyForm = { code: '', capacity: '4', area: '', is_active: true }

export function TablesPage() {
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [branchId, setBranchId] = useState('')
  const [rows, setRows] = useState<DiningTable[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [form, setForm] = useState<typeof emptyForm | null>(null)
  const [editing, setEditing] = useState<DiningTable | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<DiningTable | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    opsApi
      .branches()
      .then((response) => {
        setBranches(response.data)
        setBranchId((current) => current || String(response.data[0]?.id ?? ''))
      })
      .catch(() => setBranches([]))
  }, [])

  const load = useCallback(async () => {
    if (!branchId) return
    setLoading(true)
    setError(null)
    try {
      const response = await catalogApi.tables.list(Number(branchId))
      setRows(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat daftar meja.')
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
  }

  const openEdit = (row: DiningTable) => {
    setEditing(row)
    setForm({
      code: row.code,
      capacity: String(row.capacity),
      area: row.area ?? '',
      is_active: row.is_active,
    })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form) return
    setSaving(true)
    setError(null)
    try {
      const body = {
        code: form.code.trim(),
        capacity: Number(form.capacity) || 1,
        area: form.area.trim() || null,
        is_active: form.is_active,
      }

      if (editing) {
        await catalogApi.tables.update(editing.id, body)
        setToast('Meja diperbarui')
      } else {
        await catalogApi.tables.create(Number(branchId), body)
        setToast('Meja ditambahkan')
      }

      setForm(null)
      setEditing(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan meja.')
    } finally {
      setSaving(false)
    }
  }

  const runDelete = async () => {
    if (!deleting) return
    setBusy(true)
    setError(null)
    try {
      await catalogApi.tables.remove(deleting.id)
      setToast(`Meja ${deleting.code} dihapus`)
      setDeleting(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus meja.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<DiningTable, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode meja',
        meta: { filter: { type: 'text', label: 'Kode meja' } },
        cell: ({ row }) => <span className="strong">{row.original.code}</span>,
      },
      {
        accessorKey: 'capacity',
        header: 'Kapasitas',
        meta: { filter: { type: 'number', label: 'Kapasitas' } },
        cell: ({ row }) => <span className="numeric">{number(row.original.capacity)} orang</span>,
      },
      {
        id: 'area',
        header: 'Area',
        enableSorting: false,
        meta: { filter: { type: 'text', label: 'Area' } },
        cell: ({ row }) => row.original.area ?? <span style={{ color: 'var(--muted)' }}>—</span>,
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        meta: {
          filter: {
            type: 'boolean',
            label: 'Status aktif',
          },
        },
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
              title="Ubah meja"
              onClick={() => openEdit(row.original)}
            >
              <Icon name="settings" size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light is-danger"
              title="Hapus meja"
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

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Meja &amp; area</h1>
          <p>Daftar meja per cabang yang dipakai denah lantai dan POS dine-in.</p>
        </div>
        <button type="button" className="btn-primary" disabled={!branchId} onClick={openCreate}>
          Tambah meja
        </button>
      </div>

      <div className="ax-filters">
        <div className="field">
          <label htmlFor="tb-branch">Cabang</label>
          <Select id="tb-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            <option value="">Pilih cabang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} · {branch.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
          rowNumber
          columns={columns}
          data={rows}
          loading={loading}
          emptyText={branchId ? 'Belum ada meja di cabang ini.' : 'Pilih cabang dulu.'}
        />

      {form && (
        <Drawer
          title={editing ? `Ubah meja ${editing.code}` : 'Tambah meja'}
          subtitle="Kode meja harus unik dalam satu cabang."
          onClose={() => setForm(null)}
        >
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="tb-code">Kode meja</label>
                <input
                  id="tb-code"
                  required
                  maxLength={20}
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="tb-capacity">Kapasitas</label>
                <input
                  id="tb-capacity"
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={form.capacity}
                  onChange={(event) => setForm({ ...form, capacity: event.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="tb-area">Area (opsional)</label>
              <input
                id="tb-area"
                maxLength={40}
                placeholder="Indoor, Teras, VIP…"
                value={form.area}
                onChange={(event) => setForm({ ...form, area: event.target.value })}
              />
            </div>
            <label className="ax-check">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
              />
              Meja aktif dan bisa dipakai
            </label>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Tambah meja'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {deleting && (
        <ConfirmModal
          title="Hapus meja?"
          description={`Meja ${deleting.code} akan dihapus dari cabang ini. Riwayat transaksi lama tidak terpengaruh.`}
          confirmLabel="Ya, hapus meja"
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
