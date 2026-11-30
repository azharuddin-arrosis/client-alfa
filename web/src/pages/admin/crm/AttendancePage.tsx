import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { Icon } from '../../../components/Icon'
import { Toast } from '../../../components/Toast'
import { crmApi } from '../../../lib/crm'
import type { AttendanceRow, QrToken } from '../../../lib/crm'
import type { ApiBranch } from '../../../lib/menu'
import { opsApi } from '../../../lib/ops'
import type { OpsUserRow } from '../../../lib/ops'
import { Select } from '../../../components/Select'
import '../admin-extra.css'

const today = () => new Date().toISOString().slice(0, 10)

const METHOD_LABEL: Record<AttendanceRow['method'], string> = {
  pin: 'PIN',
  qr: 'QR',
  gps: 'GPS',
}

const formatTime = (value: string | null) =>
  value
    ? new Date(value).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    : '—'

function countdown(expiresAt: string | null, now: number) {
  if (!expiresAt) return '—'
  const remaining = Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000))
  if (remaining <= 0) return 'kedaluwarsa'
  const minutes = Math.floor(remaining / 60)
  const seconds = remaining % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function AttendancePage() {
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [branchId, setBranchId] = useState('')
  const [date, setDate] = useState(today())
  const [rows, setRows] = useState<AttendanceRow[]>([])
  const [users, setUsers] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [token, setToken] = useState<QrToken | null>(null)
  const [creatingToken, setCreatingToken] = useState(false)
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    opsApi
      .branches()
      .then((response) => {
        setBranches(response.data)
        setBranchId((current) => current || String(response.data[0]?.id ?? ''))
      })
      .catch(() => setBranches([]))

    opsApi
      .users()
      .then((response) =>
        setUsers(Object.fromEntries(response.data.map((user: OpsUserRow) => [user.id, user.name]))),
      )
      .catch(() => setUsers({}))
  }, [])

  const load = useCallback(async () => {
    if (!branchId) return
    setLoading(true)
    setError(null)
    try {
      const response = await crmApi.attendance.list({
        branchId: Number(branchId),
        date: date || undefined,
      })
      setRows(response.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat absensi.')
    } finally {
      setLoading(false)
    }
  }, [branchId, date])

  useEffect(() => {
    void load()
  }, [load])

  const createToken = async () => {
    if (!branchId) return
    setCreatingToken(true)
    setError(null)
    try {
      const response = await crmApi.attendance.qrToken(Number(branchId))
      setToken(response.data)
      setToast('Token QR absensi dibuat')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat token QR.')
    } finally {
      setCreatingToken(false)
    }
  }

  const columns = useMemo<ColumnDef<AttendanceRow, unknown>[]>(
    () => [
      {
        accessorKey: 'user_id',
        header: 'Nama',
        cell: ({ row }) => (
          <span className="strong">{users[row.original.user_id] ?? `Pengguna #${row.original.user_id}`}</span>
        ),
      },
      {
        id: 'type',
        header: 'Tipe',
        enableSorting: false,
        cell: ({ row }) => (
          <span className={`pill ${row.original.type === 'in' ? 'ok' : 'warn'}`}>
            {row.original.type === 'in' ? 'Masuk' : 'Keluar'}
          </span>
        ),
      },
      {
        id: 'method',
        header: 'Metode',
        enableSorting: false,
        cell: ({ row }) => METHOD_LABEL[row.original.method] ?? row.original.method,
      },
      {
        id: 'at',
        header: 'Waktu',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="numeric">{formatTime(row.original.at)}</span>
        ),
      },
      {
        id: 'device',
        header: 'Perangkat',
        enableSorting: false,
        cell: ({ row }) => row.original.device ?? <span style={{ color: 'var(--muted)' }}>—</span>,
      },
    ],
    [users],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Absensi</h1>
          <p>Rekap presensi karyawan per cabang. Token QR dipakai untuk clock in/out di perangkat.</p>
        </div>
        <button type="button" className="btn-primary" disabled={!branchId || creatingToken} onClick={() => void createToken()}>
          {creatingToken ? 'Membuat…' : 'Buat token QR'}
        </button>
      </div>

      <div className="ax-filters">
        <div className="field">
          <label htmlFor="att-branch">Cabang</label>
          <Select id="att-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            <option value="">Pilih cabang</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} · {branch.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="field">
          <label htmlFor="att-date">Tanggal</label>
          <input id="att-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
      </div>

      {token && (
        <div className="ax-token" role="status">
          <span style={{ fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#97a3b0' }}>
            Token QR cabang #{token.branch_id}
          </span>
          <code>{token.token}</code>
          <small>
            <Icon name="sync" size={12} /> Berlaku {countdown(token.expires_at, now)}
            {token.expires_at
              ? ` · sampai ${new Date(token.expires_at).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : ''}
          </small>
        </div>
      )}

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
          emptyText={branchId ? 'Belum ada presensi pada tanggal ini.' : 'Pilih cabang dulu.'}
        />

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
