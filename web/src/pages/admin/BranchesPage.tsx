import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../components/DataTable'
import { Icon } from '../../components/Icon'
import { ListToolbar } from '../../components/ListToolbar'
import { Drawer } from '../../components/Drawer'
import { Toast } from '../../components/Toast'
import type { FilterField, FilterValues } from '../../components/filters'
import { api } from '../../lib/api'
import type { ApiBranch } from '../../lib/menu'

interface Draft {
  id?: number
  code: string
  name: string
  area: string
  timezone: string
  is_active: boolean
}

const emptyDraft: Draft = {
  code: '',
  name: '',
  area: '',
  timezone: 'Asia/Jakarta',
  is_active: true,
}

const PER_PAGE = 10

export function BranchesPage() {
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterValues>({})
  const [page, setPage] = useState(1)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await api.branches.list()
      setBranches(response.data as ApiBranch[])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat cabang.')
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
        key: 'status',
        label: 'Status cabang',
        placeholder: 'Semua status',
        options: [
          { value: 'active', label: 'Aktif' },
          { value: 'inactive', label: 'Nonaktif' },
        ],
      },
      {
        kind: 'select',
        key: 'timezone',
        label: 'Zona waktu',
        placeholder: 'Semua zona',
        options: [
          { value: 'Asia/Jakarta', label: 'WIB (Asia/Jakarta)' },
          { value: 'Asia/Makassar', label: 'WITA (Asia/Makassar)' },
          { value: 'Asia/Jayapura', label: 'WIT (Asia/Jayapura)' },
        ],
      },
      {
        kind: 'select',
        key: 'area',
        label: 'Area',
        placeholder: 'Semua area',
        options: Array.from(new Set(branches.map((branch) => branch.area).filter(Boolean))).map(
          (area) => ({ value: String(area), label: String(area) }),
        ),
      },
    ],
    [branches],
  )

  const filtered = useMemo(
    () =>
      branches.filter((branch) => {
        const term = query.trim().toLowerCase()
        const matchQuery =
          !term ||
          branch.name.toLowerCase().includes(term) ||
          branch.code.toLowerCase().includes(term) ||
          (branch.area ?? '').toLowerCase().includes(term)
        const matchStatus =
          !filters.status ||
          (filters.status === 'active' ? branch.is_active : !branch.is_active)
        const matchTimezone = !filters.timezone || branch.timezone === filters.timezone
        const matchArea = !filters.area || branch.area === filters.area

        return matchQuery && matchStatus && matchTimezone && matchArea
      }),
    [branches, query, filters],
  )

  const lastPage = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const currentPage = Math.min(page, lastPage)
  const newestFirst = [...filtered].sort((a, b) => b.id - a.id)
  const paged = newestFirst.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE)

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft) return

    setSaving(true)
    setError(null)
    const payload = {
      code: draft.code.trim().toUpperCase(),
      name: draft.name.trim(),
      area: draft.area.trim() || null,
      timezone: draft.timezone,
      is_active: draft.is_active,
    }

    try {
      if (draft.id) {
        const updated = (await api.branches.update(draft.id, payload)) as unknown as
          | ApiBranch
          | { data: ApiBranch }
        const record = 'data' in updated ? (updated as { data: ApiBranch }).data : updated
        setBranches((current) =>
          current.map((branch) => (branch.id === draft.id ? record : branch)),
        )
        setToast('Cabang diperbarui')
      } else {
        const created = (await api.branches.create(payload)) as { data: ApiBranch }
        setBranches((current) => [...current, created.data])
        setToast('Cabang ditambahkan')
      }
      setDraft(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan cabang.')
    } finally {
      setSaving(false)
    }
  }

  const columns = useMemo<ColumnDef<ApiBranch, unknown>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Kode',
        cell: ({ row }) => <span className="strong">{row.original.code}</span>,
      },
      {
        accessorKey: 'name',
        header: 'Nama cabang',
        cell: ({ row }) => <span className="strong">{row.original.name}</span>,
      },
      {
        id: 'area',
        header: 'Area',
        enableSorting: false,
        cell: ({ row }) => row.original.area ?? <span style={{ color: 'var(--muted)' }}>—</span>,
      },
      {
        id: 'timezone',
        header: 'Zona waktu',
        enableSorting: false,
        cell: ({ row }) => (
          <span style={{ color: 'var(--muted)' }}>{row.original.timezone}</span>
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
          <div className="dt-icon-actions">
            <button
              type="button"
              className="icon-btn icon-btn-light"
              title="Ubah cabang"
              aria-label={`Ubah ${row.original.name}`}
              onClick={() =>
                setDraft({
                  id: row.original.id,
                  code: row.original.code,
                  name: row.original.name,
                  area: row.original.area ?? '',
                  timezone: row.original.timezone,
                  is_active: row.original.is_active,
                })
              }
            >
              <Icon name="settings" size={16} />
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
          <h1>Cabang</h1>
          <p>Setiap cabang punya data terpisah: stok, kas, meja, dan laporan.</p>
        </div>
        <button type="button" className="btn-primary" onClick={() => setDraft({ ...emptyDraft })}>
          Tambah cabang
        </button>
      </div>

      <ListToolbar
        query={query}
        onQueryChange={(value) => {
          setQuery(value)
          setPage(1)
        }}
        placeholder="Cari kode, nama, atau area…"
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
          emptyText="Belum ada cabang yang cocok. Ubah filter atau tambah cabang baru."
        />
      </section>

      {draft && (
        <Drawer
          title={draft.id ? 'Ubah cabang' : 'Tambah cabang'}
          subtitle="Kode cabang dipakai di nomor transaksi dan laporan."
          onClose={() => setDraft(null)}
        >
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="branch-code">Kode</label>
                <input
                  id="branch-code"
                  required
                  value={draft.code}
                  onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                  placeholder="CBG-03"
                />
              </div>

              <div className="field">
                <label htmlFor="branch-timezone">Zona waktu</label>
                <select
                  id="branch-timezone"
                  value={draft.timezone}
                  onChange={(event) => setDraft({ ...draft, timezone: event.target.value })}
                >
                  <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
                  <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
                  <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
                </select>
              </div>

              <div className="field span-2">
                <label htmlFor="branch-name">Nama cabang</label>
                <input
                  id="branch-name"
                  required
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  placeholder="Resto Kemang"
                />
              </div>

              <div className="field span-2">
                <label htmlFor="branch-area">Area / regional</label>
                <input
                  id="branch-area"
                  value={draft.area}
                  onChange={(event) => setDraft({ ...draft, area: event.target.value })}
                  placeholder="Jabodetabek"
                />
              </div>

              <label className="check span-2">
                <input
                  type="checkbox"
                  checked={draft.is_active}
                  onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })}
                />
                Cabang aktif beroperasi
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan cabang'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
