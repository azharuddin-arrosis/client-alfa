import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import { crmApi } from '../../../lib/crm'
import type { Reservation } from '../../../lib/crm'
import type { ApiBranch } from '../../../lib/menu'
import { opsApi } from '../../../lib/ops'
import { number, rupiah } from '../../../lib/format'
import { Select } from '../../../components/Select'
import '../admin-extra.css'

const today = () => new Date().toISOString().slice(0, 10)

const STATUS_LABEL: Record<Reservation['status'], string> = {
  pending: 'Menunggu konfirmasi',
  confirmed: 'Terkonfirmasi',
  seated: 'Sudah duduk',
  no_show: 'Tidak datang',
  cancelled: 'Dibatalkan',
}

const STATUS_TONE: Record<Reservation['status'], string> = {
  pending: 'warn',
  confirmed: 'ok',
  seated: 'ok',
  no_show: 'danger',
  cancelled: 'neutral',
}

const formatSlot = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'

interface FormState {
  branch_id: string
  customer_name: string
  phone: string
  pax: string
  slot_start: string
  notes: string
}

const emptyForm = (branchId?: number): FormState => ({
  branch_id: branchId ? String(branchId) : '',
  customer_name: '',
  phone: '',
  pax: '2',
  slot_start: '',
  notes: '',
})

export function ReservationsPage() {
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [branchId, setBranchId] = useState('')
  const [date, setDate] = useState(today())
  const [rows, setRows] = useState<Reservation[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [form, setForm] = useState<FormState | null>(null)
  const [saving, setSaving] = useState(false)

  const [confirming, setConfirming] = useState<Reservation | null>(null)
  const [deposit, setDeposit] = useState('0')
  const [busy, setBusy] = useState(false)
  const [pendingAction, setPendingAction] = useState<{ kind: 'seat' | 'cancel' | 'refund'; row: Reservation } | null>(null)
  const [paying, setPaying] = useState<Reservation | null>(null)
  const [payAmount, setPayAmount] = useState('0')
  const [payMethod, setPayMethod] = useState<'tunai' | 'qris' | 'card' | 'transfer'>('tunai')
  const [payReference, setPayReference] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await crmApi.reservations.list({
        branchId: branchId ? Number(branchId) : undefined,
        date: date || undefined,
      })
      setRows(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat reservasi.')
    } finally {
      setLoading(false)
    }
  }, [branchId, date])

  useEffect(() => {
    opsApi
      .branches()
      .then((response) => setBranches(response.data))
      .catch(() => setBranches([]))
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openCreate = () => setForm(emptyForm(branchId ? Number(branchId) : branches[0]?.id))

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form) return

    setSaving(true)
    setError(null)
    try {
      await crmApi.reservations.create({
        branch_id: Number(form.branch_id),
        customer_name: form.customer_name.trim(),
        phone: form.phone.trim(),
        pax: Number(form.pax),
        slot_start: form.slot_start,
        notes: form.notes.trim() || null,
      })
      setToast('Reservasi dibuat — menunggu konfirmasi')
      setForm(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat reservasi.')
    } finally {
      setSaving(false)
    }
  }

  const openConfirm = (row: Reservation) => {
    setConfirming(row)
    setDeposit(String(row.deposit_required || 0))
  }

  const submitConfirm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!confirming) return

    setBusy(true)
    setError(null)
    try {
      await crmApi.reservations.confirm(confirming.id, Number(deposit) || 0)
      setToast(`Reservasi ${confirming.customer_name} dikonfirmasi`)
      setConfirming(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengonfirmasi reservasi.')
    } finally {
      setBusy(false)
    }
  }

  const openDeposit = (row: Reservation) => {
    setPaying(row)
    setPayAmount(String(Math.max(0, row.deposit_required - row.deposit_paid)))
    setPayMethod('tunai')
    setPayReference('')
  }

  const submitDeposit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!paying) return

    setBusy(true)
    setError(null)
    try {
      const updated = await crmApi.reservations.deposit(paying.id, {
        amount: Number(payAmount) || 0,
        method: payMethod,
        reference: payReference.trim() || undefined,
      })
      setToast(
        updated.data.status === 'confirmed'
          ? `Deposit ${paying.customer_name} lunas — reservasi terkonfirmasi`
          : `Deposit ${paying.customer_name} dicatat`,
      )
      setPaying(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mencatat deposit.')
    } finally {
      setBusy(false)
    }
  }

  const runPending = async () => {
    if (!pendingAction) return
    setBusy(true)
    setError(null)
    try {
      if (pendingAction.kind === 'seat') {
        await crmApi.reservations.seat(pendingAction.row.id)
        setToast(`${pendingAction.row.customer_name} ditandai hadir`)
      } else if (pendingAction.kind === 'refund') {
        await crmApi.reservations.refund(pendingAction.row.id, 'Refund dari halaman reservasi')
        setToast(`Deposit ${pendingAction.row.customer_name} dikembalikan`)
      } else {
        await crmApi.reservations.cancel(pendingAction.row.id)
        setToast(`Reservasi ${pendingAction.row.customer_name} dibatalkan`)
      }
      setPendingAction(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aksi gagal diproses.')
    } finally {
      setBusy(false)
    }
  }

  const visibleRows = useMemo(() => {
    const term = filter.trim().toLowerCase()
    if (!term) return rows
    return rows.filter(
      (row) =>
        row.customer_name.toLowerCase().includes(term) ||
        row.phone.toLowerCase().includes(term),
    )
  }, [rows, filter])

  const columns = useMemo<ColumnDef<Reservation, unknown>[]>(
    () => [
      {
        accessorKey: 'customer_name',
        header: 'Tamu',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.customer_name}</span>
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
        id: 'slot',
        header: 'Slot',
        cell: ({ row }) => formatSlot(row.original.slot_start),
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
        id: 'deposit',
        header: 'Deposit',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="numeric">{rupiah(row.original.deposit_paid)}</span>
            <small>wajib {rupiah(row.original.deposit_required)}</small>
          </div>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => {
          const { status } = row.original

          return (
            <div className="ax-actions">
              {(status === 'pending' || status === 'confirmed') &&
                row.original.deposit_paid < row.original.deposit_required && (
                  <button type="button" className="btn-primary" onClick={() => openDeposit(row.original)}>
                    Catat deposit
                  </button>
                )}
              {status === 'pending' && (
                <button type="button" className="btn-ghost" onClick={() => openConfirm(row.original)}>
                  Konfirmasi
                </button>
              )}
              {row.original.deposit_paid > 0 && status !== 'cancelled' && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPendingAction({ kind: 'refund', row: row.original })}
                >
                  Refund
                </button>
              )}
              {(status === 'pending' || status === 'confirmed') && (
                <>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setPendingAction({ kind: 'seat', row: row.original })}
                  >
                    Tandai hadir
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setPendingAction({ kind: 'cancel', row: row.original })}
                  >
                    Batal
                  </button>
                </>
              )}
            </div>
          )
        },
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reservasi</h1>
          <p>Kelola booking meja, konfirmasi deposit, dan kehadiran tamu per cabang.</p>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate}>
          Buat reservasi
        </button>
      </div>

      <div className="ax-filters">
        <div className="field">
          <label htmlFor="res-branch">Cabang</label>
          <Select id="res-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            <option value="">Semua cabang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} · {branch.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <label htmlFor="res-date">Tanggal</label>
          <input
            id="res-date"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

        <DataTable
          title="Daftar reservasi"
          subtitle="Klik Catat deposit untuk mencatat pembayaran, atau Tandai hadir saat tamu datang."
          rowNumber
          columns={columns}
          data={visibleRows}
          loading={loading}
          query={filter}
          onQueryChange={setFilter}
          placeholder="Cari nama tamu atau nomor HP…"
          emptyText="Tidak ada reservasi pada tanggal ini."
        />

      {form && (
        <Drawer
          title="Buat reservasi"
          subtitle="Deposit mengikuti pengaturan cabang dan bisa disesuaikan saat konfirmasi."
          onClose={() => setForm(null)}
        >
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="rv-branch">Cabang</label>
              <Select
                id="rv-branch"
                required
                value={form.branch_id}
                onChange={(event) => setForm({ ...form, branch_id: event.target.value })}
              >
                <option value="">Pilih cabang</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.code} · {branch.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="rv-name">Nama tamu</label>
                <input
                  id="rv-name"
                  required
                  maxLength={100}
                  value={form.customer_name}
                  onChange={(event) => setForm({ ...form, customer_name: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="rv-phone">Telepon</label>
                <input
                  id="rv-phone"
                  required
                  maxLength={30}
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="rv-pax">Jumlah orang</label>
                <input
                  id="rv-pax"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={form.pax}
                  onChange={(event) => setForm({ ...form, pax: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="rv-slot">Waktu kedatangan</label>
                <input
                  id="rv-slot"
                  type="datetime-local"
                  required
                  value={form.slot_start}
                  onChange={(event) => setForm({ ...form, slot_start: event.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="rv-notes">Catatan (opsional)</label>
              <textarea
                id="rv-notes"
                maxLength={500}
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
              />
            </div>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Buat reservasi'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {paying && (
        <Drawer
          title="Catat deposit"
          subtitle={`${paying.customer_name} · wajib ${rupiah(paying.deposit_required)} · sudah ${rupiah(paying.deposit_paid)}`}
          onClose={() => setPaying(null)}
        >
          <form onSubmit={submitDeposit}>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <div className="field">
              <label htmlFor="rv-pay-amount">Nominal diterima (Rp)</label>
              <input
                id="rv-pay-amount"
                type="number"
                min={1}
                required
                value={payAmount}
                onChange={(event) => setPayAmount(event.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="rv-pay-method">Metode</label>
              <Select
                id="rv-pay-method"
                value={payMethod}
                onChange={(event) => setPayMethod(event.target.value as typeof payMethod)}
              >
                <option value="tunai">Tunai</option>
                <option value="qris">QRIS</option>
                <option value="card">Kartu</option>
                <option value="transfer">Transfer</option>
              </Select>
            </div>

            <div className="field">
              <label htmlFor="rv-pay-ref">Referensi (opsional)</label>
              <input
                id="rv-pay-ref"
                value={payReference}
                onChange={(event) => setPayReference(event.target.value)}
                placeholder="No. referensi / ID QRIS"
              />
            </div>

            <p className="ax-help">
              Deposit dicatat manual. Bila total mencapai kewajiban, reservasi otomatis terkonfirmasi.
            </p>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setPaying(null)} disabled={busy}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Memproses…' : 'Catat deposit'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {confirming && (
        <Drawer
          title="Konfirmasi reservasi"
          subtitle={`${confirming.customer_name} · ${confirming.pax} orang`}
          onClose={() => setConfirming(null)}
        >
          <form onSubmit={submitConfirm}>
            <div className="field">
              <label htmlFor="rv-deposit">Deposit dibayar (Rp)</label>
              <input
                id="rv-deposit"
                type="number"
                min={0}
                required
                value={deposit}
                onChange={(event) => setDeposit(event.target.value)}
              />
              <p className="ax-help">
                Nominal ini tercatat sebagai deposit diterima dan mengubah status menjadi terkonfirmasi.
              </p>
            </div>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setConfirming(null)} disabled={busy}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? 'Memproses…' : 'Konfirmasi & catat deposit'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {pendingAction && (
        <ConfirmModal
          title={
            pendingAction.kind === 'seat'
              ? 'Tandai tamu hadir?'
              : pendingAction.kind === 'refund'
                ? 'Kembalikan deposit & batalkan reservasi?'
                : 'Batalkan reservasi?'
          }
          description={
            pendingAction.kind === 'refund'
              ? `Deposit ${rupiah(pendingAction.row.deposit_paid)} ditandai dikembalikan dan reservasi dibatalkan.`
              : 
            pendingAction.kind === 'seat'
              ? `${pendingAction.row.customer_name} akan ditandai sudah duduk.`
              : `Reservasi ${pendingAction.row.customer_name} akan dibatalkan dan tidak bisa dikembalikan.`
          }
          confirmLabel={pendingAction.kind === 'seat' ? 'Ya, tandai hadir' : 'Ya, batalkan'}
          tone={pendingAction.kind === 'cancel' ? 'danger' : 'primary'}
          loading={busy}
          onConfirm={() => void runPending()}
          onClose={() => setPendingAction(null)}
        >
          <p style={{ fontSize: 13, color: 'var(--muted)' }}>
            <Icon name="alert" size={14} /> Pastikan data tamu sudah benar sebelum melanjutkan.
          </p>
        </ConfirmModal>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
