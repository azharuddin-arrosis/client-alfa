import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { Toast } from '../../components/Toast'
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

export function BranchesPage() {
  const [branches, setBranches] = useState<ApiBranch[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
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
        const updated = (await api.branches.update(draft.id, payload)) as unknown as ApiBranch
        const record = 'data' in updated ? (updated as unknown as { data: ApiBranch }).data : updated
        setBranches((current) => current.map((branch) => (branch.id === draft.id ? record : branch)))
        setToast('Cabang diperbarui')
      } else {
        const created = (await api.branches.create(payload)) as unknown as {
          data: ApiBranch
        }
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

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card">
        <table className="table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama cabang</th>
              <th>Area</th>
              <th>Zona waktu</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {branches.map((branch) => (
              <tr key={branch.id}>
                <td className="strong">{branch.code}</td>
                <td>{branch.name}</td>
                <td style={{ color: 'var(--muted)' }}>{branch.area ?? '—'}</td>
                <td style={{ color: 'var(--muted)' }}>{branch.timezone}</td>
                <td>
                  <span className={`pill ${branch.is_active ? 'ok' : 'neutral'}`}>
                    {branch.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() =>
                      setDraft({
                        id: branch.id,
                        code: branch.code,
                        name: branch.name,
                        area: branch.area ?? '',
                        timezone: branch.timezone,
                        is_active: branch.is_active,
                      })
                    }
                  >
                    Ubah
                  </button>
                </td>
              </tr>
            ))}

            {!loading && branches.length === 0 && (
              <tr>
                <td colSpan={6} style={{ padding: 26, textAlign: 'center', color: 'var(--muted)' }}>
                  Belum ada cabang. Tambahkan cabang pertama.
                </td>
              </tr>
            )}

            {loading && (
              <tr>
                <td colSpan={6} style={{ padding: 26, textAlign: 'center', color: 'var(--muted)' }}>
                  Memuat cabang…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      {draft && (
        <Modal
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
        </Modal>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
