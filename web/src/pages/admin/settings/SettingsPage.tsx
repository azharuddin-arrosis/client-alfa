import { useCallback, useEffect, useMemo, useState } from 'react'
import { Icon } from '../../../components/Icon'
import { Toast } from '../../../components/Toast'
import { castSetting, opsApi } from '../../../lib/ops'
import type { SettingRow } from '../../../lib/ops'
import { Select } from '../../../components/Select'
import '../admin-extra.css'

export function SettingsPage() {
  const [rows, setRows] = useState<SettingRow[]>([])
  const [values, setValues] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [savingGroup, setSavingGroup] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const settings = await opsApi.settings.get()
      setRows(settings)
      setValues(Object.fromEntries(settings.map((row) => [row.key, row.value])))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat pengaturan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const groups = useMemo(() => {
    const map = new Map<string, SettingRow[]>()
    for (const row of rows) {
      const list = map.get(row.group) ?? []
      list.push(row)
      map.set(row.group, list)
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [rows])

  const groupDirty = (groupRows: SettingRow[]) =>
    groupRows.some((row) => (values[row.key] ?? '') !== row.value)

  const saveGroup = async (group: string, groupRows: SettingRow[]) => {
    setSavingGroup(group)
    setError(null)
    try {
      const payload: Record<string, unknown> = {}
      for (const row of groupRows) {
        payload[row.key] = castSetting(row, values[row.key] ?? '')
      }
      await opsApi.settings.update(payload)
      setToast(`Pengaturan "${group}" disimpan`)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan pengaturan.')
    } finally {
      setSavingGroup(null)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Pengaturan</h1>
          <p>Nilai default sistem. Simpan per grup agar perubahan mudah ditelusuri.</p>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <section className="card">
          <p className="ax-empty">Memuat pengaturan…</p>
        </section>
      ) : groups.length === 0 ? (
        <section className="card">
          <div className="ax-empty">Belum ada pengaturan yang bisa diubah.</div>
        </section>
      ) : (
        groups.map(([group, groupRows]) => {
          const dirty = groupDirty(groupRows)

          return (
            <section className="card ax-setting-group" key={group}>
              <div className="card-head">
                <h2>{group}</h2>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={!dirty || savingGroup === group}
                  onClick={() => void saveGroup(group, groupRows)}
                >
                  {savingGroup === group ? 'Menyimpan…' : dirty ? 'Simpan grup' : 'Tersimpan'}
                </button>
              </div>
              <div className="card-body" style={{ padding: 16 }}>
                <div className="ax-setting-grid">
                  {groupRows.map((row) => {
                    const text = values[row.key] ?? ''

                    return (
                      <div className="field" key={row.key}>
                        <label htmlFor={`set-${row.key}`}>{row.label}</label>

                        {row.valueType === 'boolean' ? (
                          <Select
                            id={`set-${row.key}`}
                            value={text}
                            onChange={(event) => setValues({ ...values, [row.key]: event.target.value })}
                          >
                            <option value="true">Aktif / Ya</option>
                            <option value="false">Nonaktif / Tidak</option>
                          </Select>
                        ) : row.valueType === 'json' ? (
                          <textarea
                            id={`set-${row.key}`}
                            value={text}
                            onChange={(event) => setValues({ ...values, [row.key]: event.target.value })}
                          />
                        ) : (
                          <input
                            id={`set-${row.key}`}
                            type={row.valueType === 'number' ? 'number' : 'text'}
                            value={text}
                            onChange={(event) => setValues({ ...values, [row.key]: event.target.value })}
                          />
                        )}

                        <p className="ax-help">
                          <Icon name="settings" size={11} /> {row.key}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>
          )
        })
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
