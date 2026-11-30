import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Spinner } from '../../components/LoadingOverlay'
import { saveSession } from '../../lib/tokenStore'
import {
  PosApiError,
  activateDevice,
  getDevice,
  shiftUsers,
} from '../../lib/posDevice'
import type { PosDeviceInfo, ShiftUser } from '../../lib/posDevice'
import type { User } from '../../lib/types'
import { waiterLogin } from '../../lib/waiter'

type Step = 'loading' | 'activate' | 'pick'

const PIN_PAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back']

export function WaiterOpenPage() {
  const [step, setStep] = useState<Step>('loading')
  const [device, setDevice] = useState<PosDeviceInfo | null>(null)
  const [users, setUsers] = useState<ShiftUser[]>([])
  const [selected, setSelected] = useState<ShiftUser | null>(null)
  const [pin, setPin] = useState('')
  const [activationCode, setActivationCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
        setError(cause instanceof Error ? cause.message : 'Gagal memuat daftar pramusaji.')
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
      if ((result as PosDeviceInfo & { mode?: string }).mode !== 'waiter') {
        setError('Perangkat ini bukan mode waiter. Minta admin membuat kode untuk mode waiter.')
        return
      }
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
      const response = await waiterLogin(device.token, {
        employee_code: selected.employee_code ?? selected.name,
        pin,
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

      await saveSession({ token: response.token, user }, 'waiter')
      window.location.assign('/waiter')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memulai sesi.')
      setPin('')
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

  return (
    <div className="pos-gate">
      {step === 'loading' && (
        <p className="pos-gate-loading">
          <Spinner size={18} /> Menyiapkan perangkat…
        </p>
      )}

      {step === 'activate' && (
        <div className="pos-gate-card">
          <span className="brand-mark">S</span>
          <h1>Aktivasi handheld pramusaji</h1>
          <p>Masukkan kode aktivasi mode waiter dari admin.</p>

          <label className="pos-gate-label" htmlFor="activation">
            Kode aktivasi
          </label>
          <input
            id="activation"
            value={activationCode}
            onChange={(event) => setActivationCode(event.target.value.toUpperCase())}
            placeholder="AKTIF-WTR01"
            autoFocus
          />

          {error && <p className="field-error">{error}</p>}

          <button type="button" className="btn-primary btn-block" disabled={busy} onClick={activate}>
            {busy ? 'Mengaktivasi…' : 'Aktivasi perangkat'}
          </button>
        </div>
      )}

      {step === 'pick' && (
        <div className="pos-gate-card is-wide">
          <header className="pos-gate-head">
            <div>
              <span className="brand-mark">S</span>
              <div>
                <strong>{device?.name ?? 'Handheld Pramusaji'}</strong>
                <small>
                  {device?.branch_code} · {device?.branch}
                </small>
              </div>
            </div>
            <span className="pill ok">Mode waiter</span>
          </header>

          {!selected ? (
            <>
              <h2>Pilih pramusaji</h2>
              <p className="pos-gate-hint">Klik nama, lalu masukkan PIN.</p>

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

                {users.length === 0 && (
                  <p className="pos-gate-hint">Belum ada pramusaji ditugaskan di cabang ini.</p>
                )}
              </div>
            </>
          ) : (
            <>
              <button type="button" className="back-link" onClick={() => setSelected(null)}>
                ← Ganti pramusaji
              </button>
              <h2>{selected.name}</h2>
              <p className="pos-gate-hint">Masukkan PIN untuk mulai tugas.</p>

              <div className="pin-display" aria-live="polite">
                {Array.from({ length: 6 }, (_, index) => (
                  <span key={index} className={index < pin.length ? 'is-filled' : ''} />
                ))}
              </div>

              {error && <p className="field-error">{error}</p>}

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

              <button
                type="button"
                className="btn-primary btn-block"
                disabled={pin.length < 4 || busy}
                onClick={submit}
              >
                {busy ? 'Memulai…' : 'Mulai tugas'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
