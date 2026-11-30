import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Toast } from '../../../components/Toast'
import { catalogApi } from '../../../lib/catalog'
import type { ApiMenuItem } from '../../../lib/menu'
import { rupiah } from '../../../lib/format'
import '../admin-extra.css'

const PER_PAGE = 20

export function MenuTrashPage() {
  const [rows, setRows] = useState<ApiMenuItem[]>([])
  const [meta, setMeta] = useState<{ current: number; last: number; total: number } | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [restoring, setRestoring] = useState<ApiMenuItem | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await catalogApi.trash.list({ page, perPage: PER_PAGE })
      setRows(response.data)
      setMeta(
        response.meta
          ? { current: response.meta.current_page, last: response.meta.last_page, total: response.meta.total }
          : null,
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat recycle bin.')
    } finally {
      setLoading(false)
    }
  }, [page])

  useEffect(() => {
    void load()
  }, [load])

  const runRestore = async () => {
    if (!restoring) return
    setBusy(true)
    setError(null)
    try {
      await catalogApi.trash.restore(restoring.id)
      setToast(`"${restoring.name}" dipulihkan ke daftar menu`)
      setRestoring(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memulihkan menu.')
    } finally {
      setBusy(false)
    }
  }

  const columns = useMemo<ColumnDef<ApiMenuItem, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Menu',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.category ?? 'Tanpa kategori'}</small>
          </div>
        ),
      },
      {
        id: 'price',
        header: 'Harga',
        enableSorting: false,
        cell: ({ row }) => <span className="numeric">{rupiah(row.original.price)}</span>,
      },
      {
        id: 'image',
        header: 'Gambar',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.image ? (
            <div className="dt-thumb">
              <img src={row.original.image} alt="" loading="lazy" />
            </div>
          ) : (
            <span style={{ color: 'var(--muted)' }}>—</span>
          ),
      },
      {
        id: 'updated',
        header: 'Terakhir diubah',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.updated_at
            ? new Date(row.original.updated_at).toLocaleString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
            : '—',
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="dt-icon-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setRestoring(row.original)}
              title="Pulihkan menu"
            >
              <Icon name="sync" size={15} /> Pulihkan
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
          <h1>Recycle bin menu</h1>
          <p>Menu yang dihapus disimpan di sini dan bisa dipulihkan tanpa membuat ulang.</p>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card">
        <DataTable
          rowNumber
          columns={columns}
          data={rows}
          loading={loading}
          page={
            meta
              ? { current: meta.current, last: meta.last, total: meta.total, perPage: PER_PAGE }
              : undefined
          }
          onPageChange={setPage}
          emptyText="Recycle bin kosong. Tidak ada menu terhapus."
        />
      </section>

      {restoring && (
        <ConfirmModal
          title="Pulihkan menu?"
          description={`"${restoring.name}" akan kembali muncul di daftar menu dan bisa dijual lagi di POS.`}
          confirmLabel="Ya, pulihkan"
          loading={busy}
          onConfirm={() => void runRestore()}
          onClose={() => setRestoring(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
