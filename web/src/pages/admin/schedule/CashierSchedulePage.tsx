import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../components/DataTable'
import { Drawer } from '../../../components/Drawer'
import { Select } from '../../../components/Select'
import { Spinner } from '../../../components/LoadingOverlay'
import { Toast } from '../../../components/Toast'
import { opsApi } from '../../../lib/ops'
import { scheduleApi } from '../../../lib/schedule'
import type {
  ScheduleBoard,
  ScheduleEmployee,
  ScheduleReportRow,
  ScheduleRow,
  WorkShift,
  DutyNow,
} from '../../../lib/schedule'
import type { ApiBranch } from '../../../lib/menu'

type Tab = 'jadwal' | 'sekarang' | 'laporan'

const STATUS_LABEL: Record<ScheduleRow['status'], string> = {
  scheduled: 'Masuk',
  off: 'Off',
  leave: 'Cuti',
}

const isoDate = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const startOfWeek = (base: Date) => {
  const date = new Date(base)
  const day = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - day)
  return date
}

const shiftRange = (board: ScheduleBoard) => {
  const days: string[] = []
  const from = new Date(board.date_from)
  const to = new Date(board.date_to)
  for (let cursor = new Date(from); cursor <= to; cursor.setDate(cursor.getDate() + 1)) {
    days.push(isoDate(cursor))
  }
  return days
}

const dayLabel = (value: string) =>
  new Date(value).toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short' })

export function CashierSchedulePage() {
  const [tab, setTab] = useState<Tab>('jadwal')
  const [calendarView, setCalendarView] = useState<'kalender' | 'grid'>('kalender')
  const [block, setBlock] = useState<null | { date: string; shift: WorkShift; people: ScheduleRow[] }>(null)
  const [addUser, setAddUser] = useState('')
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [branchId, setBranchId] = useState('')
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [board, setBoard] = useState<ScheduleBoard | null>(null)
  const [shifts, setShifts] = useState<WorkShift[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [duty, setDuty] = useState<DutyNow | null>(null)

  const [editing, setEditing] = useState<{ employee: ScheduleEmployee; date: string; row?: ScheduleRow } | null>(null)
  const [status, setStatus] = useState<ScheduleRow['status']>('scheduled')
  const [shiftId, setShiftId] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const [reportFrom, setReportFrom] = useState(() => isoDate(new Date(Date.now() - 6 * 86400000)))
  const [reportTo, setReportTo] = useState(() => isoDate(new Date()))
  const [reportRows, setReportRows] = useState<ScheduleReportRow[]>([])
  const [reportLoading, setReportLoading] = useState(false)

  useEffect(() => {
    opsApi
      .branches()
      .then((response) => {
        setBranches(response.data)
        setBranchId((current) => current || String(response.data[0]?.id ?? ''))
      })
      .catch(() => setBranches([]))
  }, [])

  const loadBoard = useCallback(async () => {
    if (!branchId) return
    setLoading(true)
    setError(null)
    try {
      const from =
        calendarView === 'kalender'
          ? isoDate(new Date(month.getFullYear(), month.getMonth(), 1))
          : isoDate(weekStart)
      const to =
        calendarView === 'kalender'
          ? isoDate(new Date(month.getFullYear(), month.getMonth() + 1, 0))
          : isoDate(new Date(weekStart.getTime() + 6 * 86400000))
      const [boardData, shiftData] = await Promise.all([
        scheduleApi.board({ branchId: Number(branchId), dateFrom: from, dateTo: to }),
        scheduleApi.shifts(Number(branchId)),
      ])
      setBoard(boardData)
      setShifts(shiftData)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat jadwal.')
    } finally {
      setLoading(false)
    }
  }, [branchId, weekStart, month, calendarView])

  useEffect(() => {
    void loadBoard()
  }, [loadBoard])

  const loadDuty = useCallback(async () => {
    if (!branchId) return
    try {
      setDuty(await scheduleApi.now(Number(branchId)))
    } catch {
      setDuty(null)
    }
  }, [branchId])

  useEffect(() => {
    if (tab !== 'sekarang') return
    void loadDuty()
    const timer = setInterval(() => void loadDuty(), 60_000)
    return () => clearInterval(timer)
  }, [tab, loadDuty])

  const loadReport = useCallback(async () => {
    if (!branchId) return
    setReportLoading(true)
    try {
      setReportRows(
        await scheduleApi.report({
          branchId: Number(branchId),
          dateFrom: reportFrom,
          dateTo: reportTo,
        }),
      )
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat laporan jadwal.')
    } finally {
      setReportLoading(false)
    }
  }, [branchId, reportFrom, reportTo])

  useEffect(() => {
    if (tab === 'laporan') void loadReport()
  }, [tab, loadReport])

  const days = useMemo(() => (board ? shiftRange(board) : []), [board])

  const monthCells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
    const offset = (first.getDay() + 6) % 7
    const cells: (string | null)[] = Array.from({ length: offset }, () => null)
    for (let day = 1; day <= last.getDate(); day++) {
      cells.push(isoDate(new Date(month.getFullYear(), month.getMonth(), day)))
    }
    while (cells.length % 7 !== 0) cells.push(null)
    return cells
  }, [month])

  useEffect(() => {
    if (tab !== 'jadwal' || calendarView !== 'kalender') return
    const body = document.querySelector('.sch-cal-body')
    if (body) body.scrollTop = 6 * 48
  }, [tab, calendarView, board])

  const calendar = useMemo(() => {
    const map = new Map<string, { shift: WorkShift; people: ScheduleRow[] }[]>()
    if (!board) return map
    for (const row of board.schedules) {
      if (row.status !== 'scheduled' || !row.work_shift) continue
      const shift = shifts.find((item) => item.id === row.work_shift!.id)
      if (!shift) continue
      const list = map.get(row.date) ?? []
      const existing = list.find((entry) => entry.shift.id === shift.id)
      if (existing) existing.people.push(row)
      else list.push({ shift, people: [row] })
      map.set(row.date, list)
    }
    return map
  }, [board, shifts])

  const offByDate = useMemo(() => {
    const map = new Map<string, ScheduleRow[]>()
    for (const row of board?.schedules ?? []) {
      if (row.status === 'scheduled') continue
      map.set(row.date, [...(map.get(row.date) ?? []), row])
    }
    return map
  }, [board])

  const employeeName = (userId: number) =>
    board?.employees.find((employee) => employee.id === userId)?.name ?? `#${userId}`

  const cellFor = (userId: number, date: string) =>
    board?.schedules.find((row) => row.user_id === userId && row.date === date)

  const addToShift = async () => {
    if (!block || !addUser) return
    try {
      await scheduleApi.save({
        user_id: Number(addUser),
        date: block.date,
        status: 'scheduled',
        work_shift_id: block.shift.id,
      })
      setToast('Karyawan ditambahkan ke shift')
      setAddUser('')
      setBlock(null)
      await loadBoard()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menambahkan ke shift.')
    }
  }

  const openEditor = (employee: ScheduleEmployee, date: string) => {
    const row = cellFor(employee.id, date)
    setEditing({ employee, date, row })
    setStatus(row?.status ?? 'scheduled')
    setShiftId(String(row?.work_shift?.id ?? shifts[0]?.id ?? ''))
    setNote(row?.note ?? '')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    setError(null)
    try {
      await scheduleApi.save({
        user_id: editing.employee.id,
        date: editing.date,
        status,
        work_shift_id: status === 'scheduled' ? Number(shiftId) : null,
        note: note.trim() || null,
      })
      setToast(`Jadwal ${editing.employee.name} disimpan`)
      setEditing(null)
      await loadBoard()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan jadwal.')
    } finally {
      setSaving(false)
    }
  }

  const reportColumns = useMemo<ColumnDef<ScheduleReportRow, unknown>[]>(
    () => [
      { accessorKey: 'date', header: 'Tanggal' },
      {
        id: 'name',
        header: 'Karyawan',
        cell: ({ row }) => (
          <div className="branch-cell">
            <span className="strong">{row.original.name}</span>
            <small>{row.original.employee_code ?? '—'}</small>
          </div>
        ),
      },
      { accessorKey: 'shift', header: 'Jadwal' },
      {
        id: 'actual',
        header: 'Shift POS',
        cell: ({ row }) =>
          row.original.actual_status ? (
            <span className={`pill ${row.original.actual_status === 'closed' ? 'neutral' : 'ok'}`}>
              {row.original.actual_status}
            </span>
          ) : (
            <span className="pill warn">Tidak buka</span>
          ),
      },
      {
        id: 'difference',
        header: 'Selisih kas',
        cell: ({ row }) => (
          <span className="numeric">{row.original.difference.toLocaleString('id-ID')}</span>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Jadwal kasir</h1>
          <p>Rotasi shift 24 jam (3 × 8 jam), siapa jaga dan siapa off, plus rekap vs shift POS.</p>
        </div>
      </div>

      <div className="ax-filters">
        <div className="field">
          <label htmlFor="sch-branch">Cabang</label>
          <Select id="sch-branch" value={branchId} onChange={(event) => setBranchId(event.target.value)}>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.code} · {branch.name}
              </option>
            ))}
          </Select>
        </div>

        {tab === 'jadwal' && calendarView === 'kalender' && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Bulan</label>
            <div className="sch-week-nav">
              <button type="button" className="btn-ghost btn-sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
                «
              </button>
              <span>
                {month.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
              </span>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
                »
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>
                Bulan ini
              </button>
            </div>
          </div>
        )}

        {tab === 'jadwal' && calendarView === 'grid' && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Minggu</label>
            <div className="sch-week-nav">
              <button type="button" className="btn-ghost btn-sm" onClick={() => setWeekStart(new Date(weekStart.getTime() - 7 * 86400000))}>
                «
              </button>
              <span>
                {isoDate(weekStart)} — {isoDate(new Date(weekStart.getTime() + 6 * 86400000))}
              </span>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setWeekStart(new Date(weekStart.getTime() + 7 * 86400000))}>
                »
              </button>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>
                Minggu ini
              </button>
            </div>
          </div>
        )}

        {tab === 'laporan' && (
          <>
            <div className="field">
              <label htmlFor="sch-from">Dari</label>
              <input id="sch-from" type="date" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="sch-to">Sampai</label>
              <input id="sch-to" type="date" value={reportTo} onChange={(event) => setReportTo(event.target.value)} />
            </div>
          </>
        )}
      </div>

      <div className="dt-tabs" role="tablist" aria-label="Bagian jadwal">
        {(
          [
            ['jadwal', 'Jadwal mingguan'],
            ['sekarang', 'Siapa yang jaga'],
            ['laporan', 'Laporan jadwal'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`dt-tab ${tab === key ? 'is-active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {tab === 'jadwal' && (
        <section className="card sch-board">
          <div className="card-head">
            <h2>Rotasi shift · 3 × 8 jam</h2>
            <div className="seg seg-light" role="group" aria-label="Tampilan jadwal">
              <button type="button" className={calendarView === 'kalender' ? 'is-active' : ''} onClick={() => setCalendarView('kalender')}>
                Kalender
              </button>
              <button type="button" className={calendarView === 'grid' ? 'is-active' : ''} onClick={() => setCalendarView('grid')}>
                Grid
              </button>
            </div>
          </div>

          {calendarView === 'kalender' ? (
            loading ? (
              <p style={{ padding: 16, color: 'var(--muted)', display: 'flex', gap: 8 }}>
                <Spinner size={16} /> Memuat kalender…
              </p>
            ) : (
              <div className="sch-month">
                <div className="sch-month-head">
                  {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((label) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
                <div className="sch-month-grid">
                  {monthCells.map((day, index) =>
                    day === null ? (
                      <div key={`blank-${index}`} className="sch-month-day is-blank" />
                    ) : (
                      <div
                        key={day}
                        className={`sch-month-day ${day === isoDate(new Date()) ? 'is-today' : ''}`}
                      >
                        <header>
                          <span>{new Date(day).getDate()}</span>
                          {(offByDate.get(day) ?? []).length > 0 && (
                            <em title={(offByDate.get(day) ?? []).map((row) => employeeName(row.user_id)).join(', ')}>
                              off {(offByDate.get(day) ?? []).length}
                            </em>
                          )}
                        </header>

                        <div className="sch-month-events">
                          {(calendar.get(day) ?? []).map(({ shift, people }) => (
                            <button
                              key={shift.id}
                              type="button"
                              className={`sch-month-event is-${shift.name.toLowerCase()}`}
                              onClick={() => setBlock({ date: day, shift, people })}
                              title={people.map((row) => employeeName(row.user_id)).join(', ')}
                            >
                              <strong>{shift.name}</strong>
                              <span>{people.length} org</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              </div>
            )
          ) : loading ? (
            <p style={{ padding: 16, color: 'var(--muted)', display: 'flex', gap: 8 }}>
              <Spinner size={16} /> Memuat jadwal…
            </p>
          ) : (
            <div className="sch-grid-wrap">
              <table className="table sch-grid">
                <thead>
                  <tr>
                    <th>Karyawan</th>
                    {days.map((day) => (
                      <th key={day}>{dayLabel(day)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(board?.employees ?? []).map((employee) => (
                    <tr key={employee.id}>
                      <td>
                        <div className="branch-cell">
                          <span className="strong">{employee.name}</span>
                          <small>{employee.employee_code ?? employee.roles.join(', ')}</small>
                        </div>
                      </td>
                      {days.map((day) => {
                        const row = cellFor(employee.id, day)
                        return (
                          <td key={day}>
                            <button
                              type="button"
                              className={`sch-cell ${row ? `is-${row.status}` : 'is-empty'}`}
                              onClick={() => openEditor(employee, day)}
                              title={row?.work_shift ? `${row.work_shift.name} ${row.work_shift.start_time}–${row.work_shift.end_time}` : 'Atur jadwal'}
                            >
                              {row?.status === 'scheduled'
                                ? row.work_shift?.name ?? 'Shift'
                                : row
                                  ? STATUS_LABEL[row.status]
                                  : '—'}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === 'sekarang' && (
        <>
          {!duty ? (
            <p style={{ color: 'var(--muted)', display: 'flex', gap: 8 }}>
              <Spinner size={16} /> Memuat status jaga…
            </p>
          ) : (
            <div className="sch-now">
              <section className="card">
                <div className="card-head">
                  <h2>Sedang jaga</h2>
                  <span className="pill ok">{duty.on_duty.length} orang</span>
                </div>
                <div className="sch-people">
                  {duty.on_duty.map((person) => (
                    <div key={person.user_id} className="sch-person is-on">
                      <span className="sch-dot" />
                      <div>
                        <strong>{person.name}</strong>
                        <small>
                          {person.shift} · {person.start_time}–{person.end_time}
                        </small>
                      </div>
                    </div>
                  ))}
                  {duty.on_duty.length === 0 && (
                    <p style={{ color: 'var(--muted)', fontSize: 13 }}>Tidak ada yang dijadwalkan jaga saat ini.</p>
                  )}
                </div>
              </section>

              <section className="card">
                <div className="card-head">
                  <h2>Off / tidak jaga</h2>
                  <span className="pill neutral">{duty.off_duty.length} orang</span>
                </div>
                <div className="sch-people">
                  {duty.off_duty.map((person) => (
                    <div key={person.user_id} className="sch-person is-off">
                      <span className="sch-dot" />
                      <div>
                        <strong>{person.name}</strong>
                        <small>{person.reason}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <p className="hint" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                Diperbarui otomatis tiap 60 detik · waktu server {new Date(duty.at).toLocaleTimeString('id-ID')}
              </p>
            </div>
          )}
        </>
      )}

      {tab === 'laporan' && (
        <DataTable
          title="Rekap jadwal vs shift POS"
          subtitle="Membandingkan jadwal dengan shift kasir yang benar-benar dibuka."
          tableId="schedule-report"
          rowNumber
          columns={reportColumns}
          data={reportRows}
          loading={reportLoading}
          emptyText="Belum ada jadwal pada rentang ini."
        />
      )}

      {block && (
        <Drawer
          title={`${block.shift.name} · ${block.shift.start_time}–${block.shift.end_time}`}
          subtitle={new Date(block.date).toLocaleDateString('id-ID', {
            weekday: 'long',
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          })}
          size="md"
          onClose={() => setBlock(null)}
        >
          <div className="sch-people" style={{ padding: 0 }}>
            {block.people.map((row) => (
              <div key={row.id} className="sch-person is-on">
                <span className="sch-dot" />
                <div style={{ flex: 1 }}>
                  <strong>{employeeName(row.user_id)}</strong>
                  <small>{row.work_shift ? `${row.work_shift.start_time}–${row.work_shift.end_time}` : ''}</small>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => {
                    const employee = board?.employees.find((item) => item.id === row.user_id)
                    if (employee) {
                      setBlock(null)
                      openEditor(employee, block.date)
                    }
                  }}
                >
                  Ubah
                </button>
              </div>
            ))}
          </div>

          <div className="field" style={{ marginTop: 14 }}>
            <label htmlFor="sch-add">Tambahkan karyawan ke shift ini</label>
            <Select id="sch-add" value={addUser} onChange={(event) => setAddUser(event.target.value)}>
              <option value="">Pilih karyawan…</option>
              {(board?.employees ?? [])
                .filter((employee) => !block.people.some((row) => row.user_id === employee.id))
                .map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
            </Select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
            <button type="button" className="btn-primary" disabled={!addUser} onClick={() => void addToShift()}>
              Tambahkan
            </button>
          </div>
        </Drawer>
      )}

      {editing && (
        <Drawer
          title={`Jadwal ${editing.employee.name}`}
          subtitle={new Date(editing.date).toLocaleDateString('id-ID', {
            weekday: 'long',
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          })}
          size="md"
          onClose={() => setEditing(null)}
        >
          <form onSubmit={submit}>
            <div className="field">
              <label htmlFor="sch-status">Status</label>
              <Select
                id="sch-status"
                value={status}
                onChange={(event) => setStatus(event.target.value as ScheduleRow['status'])}
              >
                <option value="scheduled">Masuk shift</option>
                <option value="off">Off</option>
                <option value="leave">Cuti / izin</option>
              </Select>
            </div>

            {status === 'scheduled' && (
              <div className="field">
                <label htmlFor="sch-shift">Shift</label>
                <Select id="sch-shift" value={shiftId} onChange={(event) => setShiftId(event.target.value)}>
                  {shifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.name} · {shift.start_time}–{shift.end_time}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="field">
              <label htmlFor="sch-note">Catatan (opsional)</label>
              <input
                id="sch-note"
                maxLength={200}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Contoh: tukar shift dengan Budi"
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan jadwal'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
