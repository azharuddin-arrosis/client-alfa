import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { useQueryClient } from '@tanstack/react-query'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { Drawer } from '../../../components/Drawer'
import { Icon } from '../../../components/Icon'
import { Toast } from '../../../components/Toast'
import { api } from '../../../lib/api'
import { qk } from '../../../lib/queryClient'
import type { ApiCategory } from '../../../lib/menu'

interface Draft {
  id?: number
  name: string
  sort_order: string
  is_active: boolean
}

const empty: Draft = { name: '', sort_order: '0', is_active: true }

export function MenuCategoriesPanel() {
  const queryClient = useQueryClient()
  const [rows, setRows] = useState<ApiCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<ApiCategory | null>(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await api.categories.list()
      setRows(response.data as ApiCategory[])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat kategori.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) => row.name.toLowerCase().includes(term))
  }, [rows, query])

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft) return
    setSaving(true)
    setError(null)

    try {
      const payload = {
        name: draft.name.trim(),
        sort_order: Number(draft.sort_order || 0),
        is_active: draft.is_active,
      }

      if (draft.id) {
        await api.categories.update(draft.id, payload)
        setToast('Kategori diperbarui')
      } else {
        await api.categories.create(payload)
        setToast('Kategori ditambahkan')
      }
      setDraft(null)
      await queryClient.invalidateQueries({ queryKey: qk.menu })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan kategori.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.categories.remove(deleting.id)
      setToast(`Kategori ${deleting.name} dihapus`)
      setDeleting(null)
      await queryClient.invalidateQueries({ queryKey: qk.menu })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus kategori.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<ApiCategory, unknown>[]>(
    () => [
      { accessorKey: 'name', header: 'Kategori' },
      {
        id: 'count',
        header: 'Jumlah menu',
        enableSorting: false,
        cell: ({ row }) => <span className="numeric">{row.original.items_count ?? 0}</span>,
      },
      {
        id: 'sort',
        header: 'Urutan',
        enableSorting: false,
        cell: ({ row }) => <span className="numeric">{row.original.sort_order}</span>,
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
              title="Ubah kategori"
              onClick={() =>
                setDraft({
                  id: row.original.id,
                  name: row.original.name,
                  sort_order: String(row.original.sort_order),
                  is_active: row.original.is_active,
                })
              }
            >
              <Icon name="settings" size={16} />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-light is-danger"
              title="Hapus kategori"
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
      <DataTable
        title="Kategori menu"
        subtitle="Urutan kategori menentukan susunan tab di POS."
        rowNumber
        columns={columns}
        data={filtered}
        loading={loading}
        query={query}
        onQueryChange={setQuery}
        placeholder="Cari kategori…"
        actions={
          <button type="button" className="btn-primary" onClick={() => setDraft({ ...empty })}>
            Tambah kategori
          </button>
        }
        emptyText="Belum ada kategori."
      />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {draft && (
        <Drawer
          title={draft.id ? 'Ubah kategori' : 'Tambah kategori'}
          subtitle="Kategori dipakai untuk mengelompokkan menu di POS."
          size="md"
          onClose={() => setDraft(null)}
        >
          <form onSubmit={save}>
            <div className="field">
              <label htmlFor="cat-name">Nama kategori</label>
              <input
                id="cat-name"
                required
                maxLength={80}
                data-label="Nama kategori"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                placeholder="Contoh: Nasi"
              />
            </div>

            <div className="field">
              <label htmlFor="cat-sort">Urutan tampil</label>
              <input
                id="cat-sort"
                type="number"
                min={0}
                max={999}
                value={draft.sort_order}
                onChange={(event) => setDraft({ ...draft, sort_order: event.target.value })}
              />
            </div>

            <label className="check">
              <input
                type="checkbox"
                checked={draft.is_active}
                onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })}
              />
              Kategori aktif
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan kategori'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {deleting && (
        <ConfirmModal
          title={`Hapus kategori ${deleting.name}?`}
          description="Kategori yang masih punya menu tidak bisa dihapus. Pindahkan menunya dulu."
          confirmLabel="Ya, hapus"
          tone="danger"
          loading={busy}
          onConfirm={() => void remove()}
          onClose={() => setDeleting(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
