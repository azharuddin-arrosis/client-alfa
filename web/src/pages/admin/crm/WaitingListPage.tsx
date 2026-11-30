import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import { crmApi } from '../../../lib/crm'
import type { WaitingEntry } from '../../../lib/crm'
import type { ApiBranch } from '../../../lib/menu'
import { opsApi } from '../../../lib/ops'
import { number } from '../../../lib/format'
import { Select } from '../../../components/Select'
import '../admin-extra.css'

const STATUS_LABEL: Record<WaitingEntry['status'], string> = {
  waiting: 'Menunggu',
  notified: 'Sudah dihubungi',
  seated: 'Sudah duduk',
  cancelled: 'Dibatalkan',
}

const STATUS_TONE: Record<WaitingEntry['status'], string> = {
  waiting: 'warn',
  notified: 'ok',
  seated: 'ok',
  cancelled: 'neutral',
}

const waitedFor = (value: string | null) => {
  if (!value) return '—'
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000))
  if (minutes < 60) return `${minutes} menit`
  const hours = Math.floor(minutes / 60)
  return `${hours} jam ${minutes % 60} menit`
}

const emptyForm = { name: '', phone: '', pax: '2', note: '' }

export function WaitingListPage() {
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [branchId, setBranchId] = useState('')
  const [rows, setRows] = useState<WaitingEntry[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [form, setForm] = useState<typeof emptyForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [notifying, setNotifying] = useState<number | null>(null)
  const [pending, setPending] = useState<{ kind: 'seat' | 'cancel'; row: WaitingEntry } | null>(null)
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
      const response = await crmApi.waitingList.list(Number(branchId))
      setRows(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat waiting list.')
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    void load()
  }, [load])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form) return
    setSaving(true)
    setError(null)
    try {
      await crmApi.waitingList.create({
        branch_id: Number(branchId),
        name: form.name.trim(),
        phone: form.phone.trim(),
        pax: Number(form.pax),
        note: form.note.trim() || undefined,
      })
      setToast(`${form.name} masuk antrean`)
      setForm(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menambah antrean.')
    } finally {
      setSaving(false)
    }
  }

  const notify = async (row: WaitingEntry) => {
    setNotifying(row.id)
    setError(null)
    try {
      await crmApi.waitingList.notify(row.id)
      setToast(`Notifikasi WhatsApp dikirim ke ${row.name}`)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengirim notifikasi.')
    } finally {
      setNotifying(null)
    }
  }

  const runPending = async () => {
    if (!pending) return
    setBusy(true)
    setError(null)
    try {
      if (pending.kind === 'seat') {
        await crmApi.waitingList.seat(pending.row.id)
        setToast(`${pending.row.name} didudukkan`)
      } else {
        await crmApi.waitingList.cancel(pending.row.id)
        setToast(`Antrean ${pending.row.name} dibatalkan`)
      }
      setPending(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aksi gagal diproses.')
    } finally {
      setBusy(false)
    }
  }

  const visibleRows = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter(
      (row) => row.name.toLowerCase().includes(term) || row.phone.toLowerCase().includes(term),
    )
  }, [rows, query])

  const columns = useMemo<ColumnDef<WaitingEntry, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Nama tamu',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.phone}</small>
          </div>
        ),
      },
      {
        accessorKey: 'pax',
        header: 'Pax',
        cell: ({ row }) => <span className="numeric">{number(row.original.pax)}</span>,
      },
      {
        id: 'joined',
        header: 'Menunggu sejak',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="branch-cell">
            <span>{waitedFor(row.original.joined_at)}</span>
            <small>
              {row.original.joined_at
                ? new Date(row.original.joined_at).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '—'}
            </small>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${STATUS_TONE[row.original.status]}`}>
            {STATUS_LABEL[row.original.status] ?? row.original.status}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => {
          const active = row.original.status === 'waiting' || row.original.status === 'notified'
          if (!active) return null

          return (
            <div className="ax-actions">
              <button
                type="button"
                className="btn-ghost"
                disabled={notifying === row.original.id}
                onClick={() => void notify(row.original)}
              >
                {notifying === row.original.id ? 'Mengirim…' : 'Notify WA'}
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setPending({ kind: 'seat', row: row.original })}
              >
                Duduk
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setPending({ kind: 'cancel', row: row.original })}
              >
                Batal
              </button>
            </div>
          )
        },
      },
    ],
    [notifying],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Waiting List</h1>
          <p>Antrean tamu per cabang. Kirim notifikasi WhatsApp saat meja siap.</p>
        </div>
      </div>

      <div className="ax-filters">
        <div className="field">
          <label htmlFor="wl-branch">Cabang</label>
          <Select id="wl-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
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
          title="Daftar antrean"
          subtitle="Tamu menunggu meja. Kirim notifikasi WhatsApp saat meja siap."
          tableId="waiting-list"
          rowNumber
          columns={columns}
          data={visibleRows}
          loading={loading}
          query={query}
          onQueryChange={setQuery}
          placeholder="Cari nama atau nomor HP…"
          actions={
            <button
              type="button"
              className="btn-primary"
              disabled={!branchId}
              onClick={() => setForm(emptyForm)}
            >
              Tambah antrean
            </button>
          }
          emptyText={branchId ? 'Antrean kosong. Taman sedang lengang.' : 'Pilih cabang dulu.'}
        />

      {form && (
        <Drawer title="Tambah antrean" subtitle="Tamu akan masuk daftar tunggu cabang terpilih." onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="wl-name">Nama tamu</label>
              <input
                id="wl-name"
                required
                maxLength={100}
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="wl-phone">Telepon</label>
                <input
                  id="wl-phone"
                  required
                  maxLength={30}
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="wl-pax">Jumlah orang</label>
                <input
                  id="wl-pax"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={form.pax}
                  onChange={(event) => setForm({ ...form, pax: event.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="wl-note">Catatan (opsional)</label>
              <textarea
                id="wl-note"
                maxLength={500}
                value={form.note}
                onChange={(event) => setForm({ ...form, note: event.target.value })}
              />
            </div>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Tambah ke antrean'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {pending && (
        <ConfirmModal
          title={pending.kind === 'seat' ? 'Dudukkan tamu?' : 'Batalkan antrean?'}
          description={
            pending.kind === 'seat'
              ? `${pending.row.name} (${pending.row.pax} orang) akan ditandai sudah duduk.`
              : `Antrean ${pending.row.name} akan dibatalkan.`
          }
          confirmLabel={pending.kind === 'seat' ? 'Ya, dudukkan' : 'Ya, batalkan'}
          tone={pending.kind === 'cancel' ? 'danger' : 'primary'}
          loading={busy}
          onConfirm={() => void runPending()}
          onClose={() => setPending(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
