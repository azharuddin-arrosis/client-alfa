import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { LoadingOverlay } from '../../components/LoadingOverlay'
import { SearchSelect } from '../../components/SearchSelect'
import { Toast } from '../../components/Toast'
import { inventoryApi } from '../../lib/inventory'
import type { InventoryCategory, InventoryItemPayload } from '../../lib/inventory'
import './inventory.css'

interface UomRow {
  uom: string
  factor: string
  is_base: boolean
}

interface FormState {
  code: string
  name: string
  categoryId: string
  yieldPct: string
  minStock: string
  shelfLife: string
  isActive: boolean
  uoms: UomRow[]
}

const emptyForm: FormState = {
  code: '',
  name: '',
  categoryId: '',
  yieldPct: '100',
  minStock: '0',
  shelfLife: '',
  isActive: true,
  uoms: [{ uom: '', factor: '1', is_base: true }],
}

export function InventoryItemFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()

  const [categories, setCategories] = useState<InventoryCategory[]>([])
  const [form, setForm] = useState<FormState>(emptyForm)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const categoryResponse = await inventoryApi.categories.list()
      const list = categoryResponse.data
      setCategories(list)

      if (isEdit && id) {
        const { data: item } = await inventoryApi.items.get(Number(id))
        const uoms =
          item.uoms.length > 0
            ? item.uoms.map((uom) => ({
                uom: uom.uom,
                factor: String(uom.factor),
                is_base: uom.is_base,
              }))
            : [{ uom: item.base_uom, factor: '1', is_base: true }]

        setForm({
          code: item.code,
          name: item.name,
          categoryId: item.category_id ? String(item.category_id) : '',
          yieldPct: String(item.yield_pct),
          minStock: String(item.min_stock),
          shelfLife: item.shelf_life_days != null ? String(item.shelf_life_days) : '',
          isActive: item.is_active,
          uoms,
        })
      } else {
        setForm((current) => ({ ...current, categoryId: String(list[0]?.id ?? '') }))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat data bahan.')
    } finally {
      setLoading(false)
    }
  }, [id, isEdit])

  useEffect(() => {
    void load()
  }, [load])

  const setUom = (index: number, patch: Partial<UomRow>) => {
    setForm((current) => ({
      ...current,
      uoms: current.uoms.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    }))
  }

  const setBase = (index: number) => {
    setForm((current) => ({
      ...current,
      uoms: current.uoms.map((row, i) => ({
        ...row,
        is_base: i === index,
        factor: i === index ? '1' : row.factor,
      })),
    }))
  }

  const addUom = () => {
    setForm((current) => ({
      ...current,
      uoms: [...current.uoms, { uom: '', factor: '1', is_base: false }],
    }))
  }

  const removeUom = (index: number) => {
    setForm((current) => {
      if (current.uoms.length <= 1) return current
      const removed = current.uoms[index]
      const next = current.uoms.filter((_, i) => i !== index)
      if (removed.is_base && next.length > 0) next[0] = { ...next[0], is_base: true, factor: '1' }
      return { ...current, uoms: next }
    })
  }

  const baseUom = form.uoms.find((row) => row.is_base)?.uom.trim() || ''

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (!form.uoms.some((row) => row.is_base)) {
      setError('Tandai satu satuan sebagai satuan dasar.')
      return
    }
    if (form.uoms.some((row) => !row.uom.trim())) {
      setError('Nama satuan tidak boleh kosong.')
      return
    }
    if (!baseUom) {
      setError('Satuan dasar wajib diisi.')
      return
    }

    const payload: InventoryItemPayload = {
      code: form.code.trim(),
      name: form.name.trim(),
      category_id: Number(form.categoryId),
      base_uom: baseUom,
      yield_pct: Number(form.yieldPct || 0),
      min_stock: Number(form.minStock || 0),
      shelf_life_days: form.shelfLife ? Number(form.shelfLife) : null,
      is_active: form.isActive,
      uoms: form.uoms.map((row) => ({
        uom: row.uom.trim(),
        factor: row.is_base ? 1 : Number(row.factor || 1),
        is_base: row.is_base,
      })),
    }

    setSaving(true)
    try {
      if (isEdit && id) {
        await inventoryApi.items.update(Number(id), payload)
        setToast('Bahan diperbarui')
      } else {
        await inventoryApi.items.create(payload)
        setToast('Bahan ditambahkan')
      }
      navigate('/admin/inventory')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan bahan.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <p style={{ color: 'var(--muted)' }}>Memuat bahan…</p>
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory" className="back-link">
            ← Kembali ke daftar bahan
          </Link>
          <h1>{isEdit ? 'Ubah bahan' : 'Bahan baru'}</h1>
          <p>Satuan dasar dipakai untuk semua perhitungan stok dan HPP.</p>
        </div>
        <button type="submit" form="inventory-form" className="btn-primary" disabled={saving}>
          {saving ? 'Menyimpan…' : 'Simpan bahan'}
        </button>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <form id="inventory-form" onSubmit={submit}>
        <section className="card" style={{ marginBottom: 16 }}>
          <div className="card-head">
            <h2>Informasi bahan</h2>
          </div>
          <div className="card-body" style={{ padding: 18 }}>
            <div className="form-grid">
              <div className="inv-field">
                <label htmlFor="inv-code">Kode bahan</label>
                <input
                  id="inv-code"
                  required
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="Contoh: BAH-0001"
                />
              </div>

              <div className="inv-field">
                <label htmlFor="inv-name">Nama bahan</label>
                <input
                  id="inv-name"
                  required
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Contoh: Beras Premium"
                />
              </div>

              <SearchSelect
                label="Kategori"
                value={form.categoryId}
                onChange={(value) => setForm({ ...form, categoryId: value })}
                options={categories.map((category) => ({
                  value: String(category.id),
                  label: category.name,
                }))}
                placeholder="Pilih kategori…"
                emptyText="Belum ada kategori."
              />

              <div className="inv-field">
                <label htmlFor="inv-yield">Yield (%)</label>
                <input
                  id="inv-yield"
                  inputMode="decimal"
                  value={form.yieldPct}
                  onChange={(event) => setForm({ ...form, yieldPct: event.target.value })}
                  placeholder="100"
                />
                <p className="inv-hint">Persentase bagian bahan yang bisa dipakai setelah proses.</p>
              </div>

              <div className="inv-field">
                <label htmlFor="inv-min">Stok minimum</label>
                <input
                  id="inv-min"
                  inputMode="decimal"
                  value={form.minStock}
                  onChange={(event) => setForm({ ...form, minStock: event.target.value })}
                  placeholder="0"
                />
                <p className="inv-hint">Ambang peringatan stok kritis di gudang.</p>
              </div>

              <div className="inv-field">
                <label htmlFor="inv-shelf">Umur simpan (hari)</label>
                <input
                  id="inv-shelf"
                  inputMode="numeric"
                  value={form.shelfLife}
                  onChange={(event) => setForm({ ...form, shelfLife: event.target.value })}
                  placeholder="Opsional"
                />
              </div>

              <label className="check span-2">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                />
                Bahan aktif (tampil di POS &amp; form stok)
              </label>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Satuan (UoM) bertingkat</h2>
            <span className="hint">Faktor = jumlah satuan dasar per 1 satuan ini</span>
          </div>
          <div className="card-body" style={{ padding: 18 }}>
            <div className="inv-uom">
              <div className="inv-uom-head">
                <span>Satuan</span>
                <span>Faktor</span>
                <span>Dasar</span>
                <span />
              </div>

              {form.uoms.map((row, index) => (
                <div className="inv-uom-row" key={index}>
                  <input
                    aria-label={`Nama satuan ${index + 1}`}
                    value={row.uom}
                    onChange={(event) => setUom(index, { uom: event.target.value })}
                    placeholder={index === 0 ? 'mis. kg' : 'mis. gram'}
                  />
                  <input
                    aria-label={`Faktor satuan ${index + 1}`}
                    inputMode="decimal"
                    value={row.factor}
                    disabled={row.is_base}
                    onChange={(event) => setUom(index, { factor: event.target.value })}
                  />
                  <label className="inv-uom-base">
                    <input
                      type="radio"
                      name="base-uom"
                      checked={row.is_base}
                      onChange={() => setBase(index)}
                    />
                    {row.is_base ? 'Dasar' : ''}
                  </label>
                  <button
                    type="button"
                    className="icon-btn icon-btn-light"
                    onClick={() => removeUom(index)}
                    disabled={form.uoms.length <= 1}
                    aria-label={`Hapus satuan ${index + 1}`}
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, gap: 12, flexWrap: 'wrap' }}>
              <p className="inv-hint" style={{ margin: 0 }}>
                Satuan dasar: <strong className="inv-mono">{baseUom || '—'}</strong>
              </p>
              <button type="button" className="btn-ghost" onClick={addUom}>
                <Icon name="plus" size={15} /> Tambah satuan
              </button>
            </div>
          </div>
        </section>

        <div className="inv-form-actions" style={{ marginTop: 16 }}>
          <Link to="/admin/inventory" className="btn-ghost">
            Batal
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan bahan'}
          </button>
        </div>
      </form>

      <LoadingOverlay show={saving} label={isEdit ? 'Menyimpan perubahan…' : 'Menyimpan bahan baru…'} />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
