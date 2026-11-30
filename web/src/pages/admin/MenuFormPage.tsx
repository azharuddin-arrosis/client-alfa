import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SearchSelect } from '../../components/SearchSelect'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { rupiah } from '../../lib/format'
import { IMAGE_OPTIONS } from '../../lib/menu'
import type { ApiCategory, ApiMenuItem } from '../../lib/menu'

interface FormState {
  name: string
  categoryId: string
  price: string
  image: string
  description: string
  promoType: '' | 'percent' | 'nominal'
  promoValue: string
  promoLabel: string
  promoStart: string
  promoEnd: string
  isBestseller: boolean
  isAvailable: boolean
}

const emptyForm: FormState = {
  name: '',
  categoryId: '',
  price: '',
  image: IMAGE_OPTIONS[0],
  description: '',
  promoType: '',
  promoValue: '',
  promoLabel: '',
  promoStart: '',
  promoEnd: '',
  isBestseller: false,
  isAvailable: true,
}

const imageOptions = IMAGE_OPTIONS.map((path) => ({
  value: path,
  label: path.replace('/products/', '').replace('.jpg', '').replace(/-/g, ' '),
  hint: 'foto menu',
}))

export function MenuFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id) && id !== 'new'
  const navigate = useNavigate()

  const [categories, setCategories] = useState<ApiCategory[]>([])
  const [form, setForm] = useState<FormState>(emptyForm)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const categoryResponse = await api.categories.list()
      const list = categoryResponse.data as ApiCategory[]
      setCategories(list)

      if (isEdit && id) {
        const response = (await api.menuItems.get(Number(id))) as { data: ApiMenuItem }
        const item = response.data
        setForm({
          name: item.name,
          categoryId: String(item.category_id),
          price: String(item.price),
          image: item.image ?? IMAGE_OPTIONS[0],
          description: item.description ?? '',
          promoType: item.promo_type ?? '',
          promoValue: item.promo_value ? String(item.promo_value) : '',
          promoLabel: item.promo_label ?? '',
          promoStart: item.promo_start ?? '',
          promoEnd: item.promo_end ?? '',
          isBestseller: item.is_bestseller,
          isAvailable: item.is_available,
        })
      } else {
        setForm((current) => ({ ...current, categoryId: String(list[0]?.id ?? '') }))
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat data menu.')
    } finally {
      setLoading(false)
    }
  }, [id, isEdit])

  useEffect(() => {
    void load()
  }, [load])

  const price = Number(form.price.replace(/\D/g, '') || 0)
  const promoValue = Number(form.promoValue.replace(/\D/g, '') || 0)
  const promoPrice =
    form.promoType === 'percent'
      ? Math.max(0, Math.round(price * (1 - promoValue / 100)))
      : form.promoType === 'nominal'
        ? Math.max(0, price - promoValue)
        : null

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)

    const payload = {
      category_id: Number(form.categoryId),
      name: form.name.trim(),
      price,
      image: form.image,
      description: form.description.trim() || null,
      promo_type: form.promoType || null,
      promo_value: form.promoType ? promoValue : null,
      promo_label: form.promoType ? form.promoLabel.trim() || null : null,
      promo_start: form.promoType && form.promoStart ? form.promoStart : null,
      promo_end: form.promoType && form.promoEnd ? form.promoEnd : null,
      is_bestseller: form.isBestseller,
      is_available: form.isAvailable,
    }

    try {
      if (isEdit && id) {
        await api.menuItems.update(Number(id), payload)
        setToast('Menu diperbarui')
      } else {
        await api.menuItems.create(payload)
        setToast('Menu ditambahkan')
      }
      navigate('/admin/menu')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan menu.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!id || !window.confirm('Hapus menu ini? Tindakan tidak bisa dibatalkan.')) return
    try {
      await api.menuItems.remove(Number(id))
      navigate('/admin/menu')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus menu.')
    }
  }

  if (loading) {
    return <p style={{ color: 'var(--muted)' }}>Memuat menu…</p>
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/menu" className="back-link">
            ← Kembali ke daftar menu
          </Link>
          <h1>{isEdit ? 'Ubah menu' : 'Menu baru'}</h1>
          <p>
            Promo aktif otomatis memotong harga saat kasir memilih menu ini di POS.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {isEdit && (
            <button type="button" className="btn-ghost" onClick={remove} style={{ color: 'var(--danger)' }}>
              Hapus menu
            </button>
          )}
          <button type="submit" form="menu-form" className="btn-primary" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan menu'}
          </button>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <form id="menu-form" onSubmit={submit} className="menu-form">
        <div className="menu-form-main">
          <section className="card">
            <div className="card-head">
              <h2>Informasi menu</h2>
            </div>
            <div className="card-body" style={{ padding: 18 }}>
              <div className="form-grid">
                <div className="field span-2">
                  <label htmlFor="name">Nama menu</label>
                  <input
                    id="name"
                    required
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                    placeholder="Contoh: Nasi Goreng Kampung"
                  />
                </div>

                <div className="field">
                  <label htmlFor="price">Harga jual (Rp)</label>
                  <input
                    id="price"
                    required
                    inputMode="numeric"
                    value={form.price}
                    onChange={(event) =>
                      setForm({ ...form, price: event.target.value.replace(/\D/g, '') })
                    }
                    placeholder="42000"
                  />
                </div>

                <div className="field">
                  <SearchSelect
                    label="Kategori"
                    value={form.categoryId}
                    onChange={(value) => setForm({ ...form, categoryId: value })}
                    options={categories.map((category) => ({
                      value: String(category.id),
                      label: category.name,
                      hint: `${category.items_count ?? 0} menu`,
                    }))}
                    placeholder="Pilih kategori…"
                  />
                </div>

                <div className="field span-2">
                  <SearchSelect
                    label="Foto menu"
                    value={form.image}
                    onChange={(value) => setForm({ ...form, image: value })}
                    options={imageOptions}
                    placeholder="Cari foto…"
                  />
                </div>

                <div className="field span-2">
                  <label htmlFor="description">Deskripsi (opsional)</label>
                  <input
                    id="description"
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                    placeholder="Bahan utama, porsi, catatan dapur"
                  />
                </div>

                <label className="check span-2">
                  <input
                    type="checkbox"
                    checked={form.isBestseller}
                    onChange={(event) => setForm({ ...form, isBestseller: event.target.checked })}
                  />
                  Tandai sebagai menu terlaris
                </label>

                <label className="check span-2">
                  <input
                    type="checkbox"
                    checked={form.isAvailable}
                    onChange={(event) => setForm({ ...form, isAvailable: event.target.checked })}
                  />
                  Tersedia untuk dijual
                </label>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Promo &amp; diskon</h2>
              <span className="hint">Kosongkan bila tidak ada promo</span>
            </div>
            <div className="card-body" style={{ padding: 18 }}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="promo-type">Tipe promo</label>
                  <select
                    id="promo-type"
                    value={form.promoType}
                    onChange={(event) =>
                      setForm({ ...form, promoType: event.target.value as FormState['promoType'] })
                    }
                  >
                    <option value="">Tanpa promo</option>
                    <option value="percent">Diskon persen (%)</option>
                    <option value="nominal">Potongan nominal (Rp)</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="promo-value">
                    {form.promoType === 'nominal' ? 'Potongan (Rp)' : 'Diskon (%)'}
                  </label>
                  <input
                    id="promo-value"
                    inputMode="numeric"
                    disabled={!form.promoType}
                    value={form.promoValue}
                    onChange={(event) =>
                      setForm({ ...form, promoValue: event.target.value.replace(/\D/g, '') })
                    }
                    placeholder={form.promoType === 'nominal' ? '5000' : '20'}
                  />
                </div>

                <div className="field span-2">
                  <label htmlFor="promo-label">Label promo</label>
                  <input
                    id="promo-label"
                    disabled={!form.promoType}
                    value={form.promoLabel}
                    onChange={(event) => setForm({ ...form, promoLabel: event.target.value })}
                    placeholder="Contoh: Promo Akhir Bulan"
                  />
                </div>

                <div className="field">
                  <label htmlFor="promo-start">Mulai</label>
                  <input
                    id="promo-start"
                    type="date"
                    disabled={!form.promoType}
                    value={form.promoStart}
                    onChange={(event) => setForm({ ...form, promoStart: event.target.value })}
                  />
                </div>

                <div className="field">
                  <label htmlFor="promo-end">Selesai</label>
                  <input
                    id="promo-end"
                    type="date"
                    disabled={!form.promoType}
                    value={form.promoEnd}
                    onChange={(event) => setForm({ ...form, promoEnd: event.target.value })}
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside className="menu-form-aside">
          <p className="eyebrow">Pratinjau kartu POS</p>

          <article className={`menu-card preview ${form.isAvailable ? '' : 'is-out'}`}>
            <div className="menu-thumb">
              {form.image ? <img src={form.image} alt="" /> : null}
              {(form.promoType || form.isBestseller) && (
                <span className={`ribbon ${form.promoType ? 'ribbon-promo' : ''}`}>
                  {form.promoType ? 'Promo' : 'Terlaris'}
                </span>
              )}
              {form.promoType && promoValue > 0 && (
                <span className="discount-badge">
                  {form.promoType === 'percent'
                    ? `-${promoValue}%`
                    : `-${new Intl.NumberFormat('id-ID').format(promoValue)}`}
                </span>
              )}
              <span className={`status-badge ${form.isAvailable ? 'is-ok' : 'is-off'}`}>
                {form.isAvailable ? 'Tersedia' : 'Habis · 86'}
              </span>
            </div>

            <div className="menu-body">
              <span className="chip chip-muted">
                {categories.find((category) => String(category.id) === form.categoryId)?.name ?? 'Kategori'}
              </span>
              <strong className="menu-name">{form.name || 'Nama menu'}</strong>
              <div className="menu-price-row">
                {promoPrice !== null ? (
                  <>
                    <s className="price-strike">{rupiah(price)}</s>
                    <span className="menu-price">{rupiah(promoPrice)}</span>
                  </>
                ) : (
                  <span className="menu-price">{rupiah(price)}</span>
                )}
              </div>
              <div className="menu-foot">
                <span className="preview-hint">
                  {form.promoLabel || (form.promoType ? 'Label promo tampil di card' : 'Tanpa promo')}
                </span>
              </div>
            </div>
          </article>

          <section className="card preview-cost">
            <div className="card-head">
              <h2>Ringkasan harga</h2>
            </div>
            <div className="card-body" style={{ padding: 14 }}>
              <div className="shift-row">
                <span>Harga normal</span>
                <strong>{rupiah(price)}</strong>
              </div>
              <div className="shift-row">
                <span>Harga setelah promo</span>
                <strong>{rupiah(promoPrice ?? price)}</strong>
              </div>
              <div className="shift-row">
                <span>Potongan</span>
                <strong>{rupiah(price - (promoPrice ?? price))}</strong>
              </div>
            </div>
          </section>
        </aside>
      </form>

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
