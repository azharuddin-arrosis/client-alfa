import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Spinner } from '../../components/LoadingOverlay'
import { saveSession } from '../../lib/tokenStore'
import {
  PosApiError,
  activateDevice,
  getDevice,
  handoverShift,
  openShiftByPin,
  shiftUsers,
} from '../../lib/posDevice'
import type { PosDeviceInfo, ShiftUser } from '../../lib/posDevice'
import { homeFor } from '../../lib/roles'
import type { User } from '../../lib/types'

type Step = 'loading' | 'activate' | 'pick'

const PIN_PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back']

export function PosOpenPage() {

  const [step, setStep] = useState<Step>('loading')
  const [device, setDevice] = useState<PosDeviceInfo | null>(null)
  const [users, setUsers] = useState<ShiftUser[]>([])
  const [selected, setSelected] = useState<ShiftUser | null>(null)
  const [pin, setPin] = useState('')
  const [openingFloat, setOpeningFloat] = useState('300000')
  const [activationCode, setActivationCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState<null | {
    shiftId: number
    userName: string
    openedAt: string | null
    expectedCash: number
  }>(null)
  const [countedCash, setCountedCash] = useState('')

  const loadUsers = useCallback(async (current: PosDeviceInfo) => {
    setBusy(true)
    try {
      const response = await shiftUsers(current.token)
      setUsers(response.data)
      setStep('pick')
      setError(null)
    } catch (cause) {
      if (cause instanceof PosApiError && cause.status === 401) {
        setStep('activate')
        setError('Perangkat perlu diaktivasi ulang.')
      } else {
        setError(cause instanceof Error ? cause.message : 'Gagal memuat daftar kasir.')
      }
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void (async () => {
      const stored = await getDevice()
      if (!stored) {
        setStep('activate')
        return
      }
      setDevice(stored)
      await loadUsers(stored)
    })()
  }, [loadUsers])

  const activate = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await activateDevice(activationCode.trim().toUpperCase())
      setDevice(result)
      await loadUsers(result)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Aktivasi gagal.')
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    if (!device || !selected) return
    setBusy(true)
    setError(null)

    try {
      const response = await openShiftByPin(device.token, {
        employee_code: selected.employee_code ?? selected.name,
        pin,
        opening_float: Number(openingFloat.replace(/\D/g, '') || 0),
      })

      const user: User = {
        id: response.user.id,
        name: response.user.name,
        email: '',
        branch_id: response.user.branch_id,
        branch: response.user.branch,
        roles: response.user.roles as User['roles'],
        permissions: response.user.permissions,
      }

      await saveSession({ token: response.token, user }, 'pos')
      // Reload penuh supaya AuthProvider memuat sesi baru dari IndexedDB.
      window.location.assign(homeFor(user))
    } catch (cause) {
      if (cause instanceof PosApiError && cause.status === 409) {
        const payload = cause.payload as {
          open_shift?: { id: number; user_name: string; opened_at: string | null; expected_cash: number }
        }
        if (payload.open_shift) {
          setConflict({
            shiftId: payload.open_shift.id,
            userName: payload.open_shift.user_name,
            openedAt: payload.open_shift.opened_at,
            expectedCash: payload.open_shift.expected_cash,
          })
          setCountedCash(String(payload.open_shift.expected_cash))
          setError(cause.message)
          return
        }
      }
      setError(cause instanceof Error ? cause.message : 'Gagal membuka shift.')
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  /** Serah terima: tutup shift lama (blind close) lalu buka shift baru untuk kasir ini. */
  const submitHandover = async () => {
    if (!device || !selected || !conflict) return
    setBusy(true)
    setError(null)

    try {
      const response = await handoverShift(device.token, conflict.shiftId, {
        counted_cash: Number(countedCash.replace(/\D/g, '') || 0),
        employee_code: selected.employee_code ?? selected.name,
        pin,
        opening_float: Number(openingFloat.replace(/\D/g, '') || 0),
      })

      const user: User = {
        id: response.user.id,
        name: response.user.name,
        email: '',
        branch_id: response.user.branch_id,
        branch: response.user.branch,
        roles: response.user.roles as User['roles'],
        permissions: response.user.permissions,
      }

      await saveSession({ token: response.token, user }, 'pos')
      window.location.assign(homeFor(user))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Serah terima gagal.')
    } finally {
      setBusy(false)
    }
  }

  const pressPin = (key: string) => {
    setError(null)
    if (key === 'clear') return setPin('')
    if (key === 'back') return setPin((value) => value.slice(0, -1))
    setPin((value) => (value.length >= 6 ? value : value + key))
  }

  if (step === 'loading') {
    return (
      <div className="pos-gate">
        <p className="pos-gate-loading">
          <Spinner size={18} /> Menyiapkan perangkat…
        </p>
      </div>
    )
  }

  if (step === 'activate') {
    return (
      <div className="pos-gate">
        <div className="pos-gate-card">
          <span className="brand-mark">S</span>
          <h1>Aktivasi perangkat POS</h1>
          <p>
            Masukkan kode aktivasi dari admin. Perangkat akan terikat ke satu cabang dan
            dipakai untuk buka/tutup shift tanpa login email.
          </p>

          <label className="pos-gate-label" htmlFor="activation">
            Kode aktivasi
          </label>
          <input
            id="activation"
            value={activationCode}
            onChange={(event) => setActivationCode(event.target.value.toUpperCase())}
            placeholder="AKTIF-CBG01"
            autoFocus
          />

          {error && <p className="field-error">{error}</p>}

          <button type="button" className="btn-primary btn-block" disabled={busy} onClick={activate}>
            {busy ? 'Mengaktivasi…' : 'Aktivasi perangkat'}
          </button>

          <p className="pos-gate-hint">Kode demo: <code>AKTIF-CBG01</code></p>
        </div>
      </div>
    )
  }

  return (
    <div className="pos-gate">
      <div className="pos-gate-card is-wide">
        <header className="pos-gate-head">
          <div>
            <span className="brand-mark">S</span>
            <div>
              <strong>{device?.name ?? 'Perangkat POS'}</strong>
              <small>
                {device?.branch_code} · {device?.branch}
              </small>
            </div>
          </div>
          <span className="pill ok">Perangkat aktif</span>
        </header>

        {!selected ? (
          <>
            <h2>Pilih kasir yang bertugas</h2>
            <p className="pos-gate-hint">Klik nama, lalu masukkan PIN untuk membuka shift.</p>

            <div className="pos-gate-users">
              {users.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  className="pos-gate-user"
                  onClick={() => {
                    setSelected(user)
                    setPin('')
                    setError(null)
                  }}
                >
                  <span className="avatar">
                    {user.name
                      .split(' ')
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join('')}
                  </span>
                  <span>
                    <strong>{user.name}</strong>
                    <small>
                      {user.employee_code ?? user.roles[0]} · {user.roles.join(', ')}
                    </small>
                  </span>
                  <Icon name="chevron" size={16} />
                </button>
              ))}

              {users.length === 0 && <p className="pos-gate-hint">Belum ada kasir di cabang ini.</p>}
            </div>
          </>
        ) : (
          <>
            <button type="button" className="back-link" onClick={() => setSelected(null)}>
              ← Ganti kasir
            </button>

            <h2>{selected.name}</h2>
            <p className="pos-gate-hint">
              {selected.employee_code ?? selected.roles[0]} · masukkan PIN untuk buka shift
            </p>

            <div className="pin-display" aria-live="polite">
              {Array.from({ length: 6 }, (_, index) => (
                <span key={index} className={index < pin.length ? 'is-filled' : ''} />
              ))}
            </div>

            {error && <p className="field-error">{error}</p>}

            {conflict && (
              <div className="pos-conflict">
                <strong>Shift sebelumnya masih terbuka</strong>
                <p>
                  {conflict.userName}
                  {conflict.openedAt
                    ? ` · dibuka ${new Date(conflict.openedAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}`
                    : ''}
                  {' · '}kas seharusnya Rp {conflict.expectedCash.toLocaleString('id-ID')}
                </p>
                <label className="pos-gate-label" htmlFor="counted-cash">
                  Kas fisik dihitung (Rp) — blind close
                </label>
                <input
                  id="counted-cash"
                  inputMode="numeric"
                  value={countedCash}
                  onChange={(event) => setCountedCash(event.target.value.replace(/\D/g, ''))}
                />
                <button
                  type="button"
                  className="btn-primary btn-block"
                  disabled={busy || pin.length < 4}
                  onClick={submitHandover}
                >
                  {busy ? 'Memproses serah terima…' : 'Tutup shift lama & buka shift baru'}
                </button>
              </div>
            )}

            <div className="pin-pad">
              {PIN_PAD.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={key === 'clear' || key === 'back' ? 'is-util' : ''}
                  onClick={() => pressPin(key)}
                >
                  {key === 'clear' ? 'C' : key === 'back' ? '⌫' : key}
                </button>
              ))}
            </div>

            <label className="pos-gate-label" htmlFor="float">
              Modal awal laci (Rp)
            </label>
            <input
              id="float"
              inputMode="numeric"
              value={openingFloat}
              onChange={(event) => setOpeningFloat(event.target.value.replace(/\D/g, ''))}
            />

            <button
              type="button"
              className="btn-primary btn-block"
              disabled={pin.length < 4 || busy}
              onClick={submit}
            >
              {busy ? 'Membuka shift…' : 'Buka shift'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
