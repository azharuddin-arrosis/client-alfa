import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ConfirmModal } from '../../../components/ConfirmModal'
import { Icon } from '../../../components/Icon'
import { Drawer } from '../../../components/Drawer'
import { Toast } from '../../../components/Toast'
import { catalogApi } from '../../../lib/catalog'
import type { VariantGroup, VariantOption } from '../../../lib/catalog'
import type { ApiMenuItem } from '../../../lib/menu'
import { rupiah } from '../../../lib/format'
import '../admin-extra.css'

const groupForm = { name: '', required: false, min_select: '0', max_select: '1' }
const optionForm = { name: '', price_delta: '0', is_default: false }

const deltaLabel = (value: number) => {
  if (value === 0) return 'tanpa tambahan'
  return `${value > 0 ? '+' : '−'}${rupiah(Math.abs(value))}`
}

export function VariantsPage() {
  const { id } = useParams()
  const itemId = Number(id)

  const [item, setItem] = useState<ApiMenuItem | null>(null)
  const [groups, setGroups] = useState<VariantGroup[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const [groupModal, setGroupModal] = useState<typeof groupForm | null>(null)
  const [optionModal, setOptionModal] = useState<{ group: VariantGroup; form: typeof optionForm } | null>(null)
  const [saving, setSaving] = useState(false)

  const [deletingGroup, setDeletingGroup] = useState<VariantGroup | null>(null)
  const [deletingOption, setDeletingOption] = useState<VariantOption | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!Number.isFinite(itemId)) return
    setLoading(true)
    setError(null)
    try {
      const [itemResponse, groupResponse] = await Promise.all([
        catalogApi.menuItem(itemId),
        catalogApi.variants.list(itemId),
      ])
      setItem(itemResponse.data)
      setGroups(groupResponse.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat varian menu.')
    } finally {
      setLoading(false)
    }
  }, [itemId])

  useEffect(() => {
    void load()
  }, [load])

  const submitGroup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!groupModal) return
    setSaving(true)
    setError(null)
    try {
      await catalogApi.variants.createGroup(itemId, {
        name: groupModal.name.trim(),
        required: groupModal.required,
        min_select: Number(groupModal.min_select) || 0,
        max_select: Number(groupModal.max_select) || 1,
      })
      setToast('Grup varian ditambahkan')
      setGroupModal(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan grup varian.')
    } finally {
      setSaving(false)
    }
  }

  const submitOption = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!optionModal) return
    setSaving(true)
    setError(null)
    try {
      await catalogApi.variants.createOption(optionModal.group.id, {
        name: optionModal.form.name.trim(),
        price_delta: Number(optionModal.form.price_delta) || 0,
        is_default: optionModal.form.is_default,
      })
      setToast('Opsi varian ditambahkan')
      setOptionModal(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan opsi varian.')
    } finally {
      setSaving(false)
    }
  }

  const runDeleteGroup = async () => {
    if (!deletingGroup) return
    setBusy(true)
    setError(null)
    try {
      await catalogApi.variants.removeGroup(deletingGroup.id)
      setToast(`Grup "${deletingGroup.name}" dihapus`)
      setDeletingGroup(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus grup varian.')
    } finally {
      setBusy(false)
    }
  }

  const runDeleteOption = async () => {
    if (!deletingOption) return
    setBusy(true)
    setError(null)
    try {
      await catalogApi.variants.removeOption(deletingOption.id)
      setToast(`Opsi "${deletingOption.name}" dihapus`)
      setDeletingOption(null)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus opsi varian.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Varian &amp; add-on</h1>
          <p>
            {item ? (
              <>
                <Link to={`/admin/menu/${item.id}`} className="dt-link strong">
                  {item.name}
                </Link>{' '}
                — atur pilihan yang muncul di POS.
              </>
            ) : (
              'Atur pilihan varian dan add-on untuk menu ini.'
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to="/admin/menu" className="btn-ghost">
            Kembali ke menu
          </Link>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setGroupModal({ ...groupForm })}
            disabled={loading}
          >
            Tambah grup
          </button>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <section className="card">
          <p className="ax-empty">Memuat varian…</p>
        </section>
      ) : groups.length === 0 ? (
        <section className="card">
          <div className="ax-empty">
            Belum ada varian. Tambah grup pertama, misalnya “Level pedas” atau “Pilihan minuman”.
          </div>
        </section>
      ) : (
        groups.map((group: VariantGroup) => (
          <div className="ax-group" key={group.id}>
            <div className="ax-group-head">
              <div>
                <h3>{group.name}</h3>
                <div className="ax-group-meta">
                  <span className={`pill ${group.required ? 'warn' : 'neutral'}`}>
                    {group.required ? 'Wajib' : 'Opsional'}
                  </span>
                  <span className="pill neutral">
                    pilih {group.min_select}–{group.max_select}
                  </span>
                  <span className="pill neutral">{group.options.length} opsi</span>
                </div>
              </div>
              <div className="ax-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setOptionModal({ group, form: { ...optionForm } })}
                >
                  Tambah opsi
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setDeletingGroup(group)}
                  aria-label={`Hapus grup ${group.name}`}
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
            </div>

            {group.options.length === 0 ? (
              <p className="ax-empty" style={{ padding: '16px 0 6px' }}>
                Grup ini belum punya opsi.
              </p>
            ) : (
              <div style={{ marginTop: 8 }}>
                {group.options.map((option: VariantOption) => (
                  <div className="ax-option-row" key={option.id}>
                    <span className="ax-option-name">
                      {option.name}{' '}
                      {option.is_default && <span className="chip chip-muted">default</span>}
                    </span>
                    <span className="ax-price">{deltaLabel(option.price_delta)}</span>
                    <button
                      type="button"
                      className="icon-btn icon-btn-light is-danger"
                      aria-label={`Hapus opsi ${option.name}`}
                      onClick={() => setDeletingOption(option)}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))
      )}

      {groupModal && (
        <Drawer title="Tambah grup varian" subtitle="Contoh: Level pedas, Pilihan minuman, Add-on." onClose={() => setGroupModal(null)}>
          <form onSubmit={submitGroup}>
            <div className="field">
              <label htmlFor="vg-name">Nama grup</label>
              <input
                id="vg-name"
                required
                maxLength={60}
                value={groupModal.name}
                onChange={(event) => setGroupModal({ ...groupModal, name: event.target.value })}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="vg-min">Minimal pilih</label>
                <input
                  id="vg-min"
                  type="number"
                  min={0}
                  max={20}
                  value={groupModal.min_select}
                  onChange={(event) => setGroupModal({ ...groupModal, min_select: event.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="vg-max">Maksimal pilih</label>
                <input
                  id="vg-max"
                  type="number"
                  min={1}
                  max={20}
                  value={groupModal.max_select}
                  onChange={(event) => setGroupModal({ ...groupModal, max_select: event.target.value })}
                />
              </div>
            </div>
            <label className="ax-check">
              <input
                type="checkbox"
                checked={groupModal.required}
                onChange={(event) => setGroupModal({ ...groupModal, required: event.target.checked })}
              />
              Wajib dipilih sebelum item masuk keranjang
            </label>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setGroupModal(null)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan grup'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {optionModal && (
        <Drawer
          title={`Tambah opsi — ${optionModal.group.name}`}
          subtitle="Harga bisa ditambah atau dikurangi dari harga dasar menu."
          onClose={() => setOptionModal(null)}
        >
          <form onSubmit={submitOption}>
            <div className="field">
              <label htmlFor="vo-name">Nama opsi</label>
              <input
                id="vo-name"
                required
                maxLength={60}
                value={optionModal.form.name}
                onChange={(event) =>
                  setOptionModal({ ...optionModal, form: { ...optionModal.form, name: event.target.value } })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="vo-delta">Selisih harga (Rp)</label>
              <input
                id="vo-delta"
                type="number"
                value={optionModal.form.price_delta}
                onChange={(event) =>
                  setOptionModal({
                    ...optionModal,
                    form: { ...optionModal.form, price_delta: event.target.value },
                  })
                }
              />
              <p className="ax-help">Isi 0 bila gratis, angka negatif untuk potongan harga.</p>
            </div>
            <label className="ax-check">
              <input
                type="checkbox"
                checked={optionModal.form.is_default}
                onChange={(event) =>
                  setOptionModal({
                    ...optionModal,
                    form: { ...optionModal.form, is_default: event.target.checked },
                  })
                }
              />
              Jadikan pilihan default
            </label>

            <div className="ax-form-actions">
              <button type="button" className="btn-ghost" onClick={() => setOptionModal(null)} disabled={saving}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan opsi'}
              </button>
            </div>
          </form>
        </Drawer>
      )}

      {deletingGroup && (
        <ConfirmModal
          title="Hapus grup varian?"
          description={`Grup "${deletingGroup.name}" beserta opsinya akan dihapus. Grup yang sudah dipakai order tidak bisa dihapus.`}
          confirmLabel="Ya, hapus grup"
          tone="danger"
          loading={busy}
          onConfirm={() => void runDeleteGroup()}
          onClose={() => setDeletingGroup(null)}
        />
      )}

      {deletingOption && (
        <ConfirmModal
          title="Hapus opsi varian?"
          description={`Opsi "${deletingOption.name}" akan dihapus dari grup.`}
          confirmLabel="Ya, hapus opsi"
          tone="danger"
          loading={busy}
          onConfirm={() => void runDeleteOption()}
          onClose={() => setDeletingOption(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
