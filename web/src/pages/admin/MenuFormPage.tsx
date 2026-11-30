import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { ConfirmModal } from '../../components/ConfirmModal'
import { LoadingOverlay } from '../../components/LoadingOverlay'
import { SearchSelect } from '../../components/SearchSelect'
import { SuccessModal } from '../../components/SuccessModal'
import { Toast } from '../../components/Toast'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '../../lib/api'
import { qk } from '../../lib/queryClient'
import { rupiah } from '../../lib/format'
import { IMAGE_OPTIONS } from '../../lib/menu'
import type { ApiCategory, ApiMenuItem } from '../../lib/menu'

interface MenuImage {
  id: number
  url: string
  is_primary: boolean
}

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
  const queryClient = useQueryClient()

  const [categories, setCategories] = useState<ApiCategory[]>([])
  const [form, setForm] = useState<FormState>(emptyForm)
  const [images, setImages] = useState<MenuImage[]>([])
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [success, setSuccess] = useState<null | {
    title: string
    description: string
    primaryLabel: string
    secondaryLabel?: string
    onSecondary?: () => void
  }>(null)
  const [confirm, setConfirm] = useState<null | 'delete' | 'publish' | 'unpublish'>(null)

  const load = useCallback(async () => {
    try {
      const categoryResponse = await api.categories.list()
      const list = categoryResponse.data as ApiCategory[]
      setCategories(list)

      if (isEdit && id) {
        const response = (await api.menuItems.get(Number(id))) as {
          data: ApiMenuItem & { images?: MenuImage[] }
        }
        const item = response.data
        setImages(item.images ?? [])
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

  const uploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const list = Array.from(files).slice(0, 8)

    if (!(isEdit && id)) {
      setPendingFiles((current) => [...current, ...list].slice(0, 8))
      return
    }

    setUploading(true)
    setError(null)
    try {
      const response = (await api.menuImages.upload(Number(id), list)) as {
        data: { images?: MenuImage[]; image?: string }
      }
      setImages(response.data.images ?? [])
      if (response.data.image) setForm((current) => ({ ...current, image: response.data.image! }))
      setToast('Foto diunggah')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengunggah foto.')
    } finally {
      setUploading(false)
    }
  }

  const setPrimaryImage = async (image: MenuImage) => {
    if (!(isEdit && id)) return
    try {
      const response = (await api.menuImages.setPrimary(image.id)) as {
        data: { images?: MenuImage[]; image?: string }
      }
      setImages(response.data.images ?? [])
      if (response.data.image) setForm((current) => ({ ...current, image: response.data.image! }))
      setToast('Gambar utama diperbarui')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal mengubah gambar utama.')
    }
  }

  const removeImage = async (image: MenuImage) => {
    if (!(isEdit && id)) {
      setPendingFiles((current) => current.filter((_, index) => index !== image.id))
      return
    }
    try {
      const response = (await api.menuImages.remove(image.id)) as {
        data: { images?: MenuImage[]; image?: string | null }
      }
      setImages(response.data.images ?? [])
      setForm((current) => ({ ...current, image: response.data.image ?? current.image }))
      setToast('Foto dihapus')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus foto.')
    }
  }

  const previewImage = images.find((image) => image.is_primary)?.url ?? images[0]?.url ?? form.image
  const price = Number(form.price.replace(/\D/g, '') || 0)
  const promoValue = Number(form.promoValue.replace(/\D/g, '') || 0)
  const promoPrice =
    form.promoType === 'percent'
      ? Math.max(0, Math.round(price * (1 - promoValue / 100)))
      : form.promoType === 'nominal'
        ? Math.max(0, price - promoValue)
        : null

  const clearFieldError = (field: string) =>
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })

  /** Validasi per-field sebelum kirim ke server (inline, tanpa bubble native). */
  const validateForm = (): Record<string, string> => {
    const errors: Record<string, string> = {}
    const name = form.name.trim()

    if (!name) errors.name = 'Nama menu wajib diisi.'
    else if (name.length < 2) errors.name = 'Nama menu minimal 2 karakter.'
    else if (name.length > 120) errors.name = 'Nama menu maksimal 120 karakter.'

    if (!form.categoryId) errors.category = 'Pilih kategori menu.'

    if (!price || price < 1) errors.price = 'Harga jual minimal Rp 1.'

    if (form.promoType) {
      if (!promoValue) {
        errors.promoValue = 'Isi nilai promo.'
      } else if (form.promoType === 'percent' && (promoValue < 1 || promoValue > 100)) {
        errors.promoValue = 'Diskon persen harus 1–100.'
      } else if (form.promoType === 'nominal' && promoValue >= price) {
        errors.promoValue = 'Potongan harus lebih kecil dari harga jual.'
      }

      if (form.promoStart && form.promoEnd && form.promoEnd < form.promoStart) {
        errors.promoEnd = 'Tanggal selesai tidak boleh sebelum tanggal mulai.'
      }
    }

    return errors
  }

  const FOCUS_ID: Record<string, string> = {
    name: 'name',
    category: 'category_id',
    price: 'price',
    promoValue: 'promo-value',
    promoEnd: 'promo-end',
  }

  const applyFieldErrors = (errors: Record<string, string>) => {
    setFieldErrors(errors)
    const first = Object.keys(errors)[0]
    const target = first ? document.getElementById(FOCUS_ID[first] ?? first) : null
    target?.focus()
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const errors = validateForm()
    if (Object.keys(errors).length > 0) {
      applyFieldErrors(errors)
      return
    }
    await persist()
  }

  const persist = async (overrides: Partial<FormState> & { successTitle?: string } = {}) => {
    const current = { ...form, ...overrides }
    setSaving(true)
    setError(null)
    setFieldErrors({})

    const payload = {
      category_id: Number(current.categoryId),
      name: current.name.trim(),
      price,
      image: current.image,
      description: current.description.trim() || null,
      promo_type: current.promoType || null,
      promo_value: current.promoType ? promoValue : null,
      promo_label: current.promoType ? current.promoLabel.trim() || null : null,
      promo_start: current.promoType && current.promoStart ? current.promoStart : null,
      promo_end: current.promoType && current.promoEnd ? current.promoEnd : null,
      is_bestseller: current.isBestseller,
      is_available: current.isAvailable,
    }

    try {
      await queryClient.invalidateQueries({ queryKey: qk.menu })
      void queryClient.invalidateQueries({ queryKey: qk.dashboard })

      if (isEdit && id) {
        await api.menuItems.update(Number(id), payload)
        setSuccess({
          title: overrides.successTitle ?? 'Perubahan tersimpan',
          description: overrides.successTitle
            ? `"${current.name.trim()}" ${current.isAvailable ? 'sekarang bisa dijual kasir' : 'ditandai habis (86) sampai diterbitkan lagi'}.`
            : `"${current.name.trim()}" sudah diperbarui dan langsung dipakai di POS.`,
          primaryLabel: 'Kembali ke daftar menu',
        })
      } else {
        const created = (await api.menuItems.create(payload)) as { data: ApiMenuItem }
        if (pendingFiles.length > 0) {
          await api.menuImages.upload(created.data.id, pendingFiles)
        }
        setSuccess({
          title: 'Menu berhasil ditambahkan',
          description: `"${current.name.trim()}" sudah masuk ke katalog. Atur varian atau tambahkan foto kapan saja.`,
          primaryLabel: 'Kembali ke daftar menu',
          secondaryLabel: 'Tambah menu lagi',
          onSecondary: () => {
            setSuccess(null)
            navigate('/admin/menu/new', { replace: true })
          },
        })
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.errors) {
        const mapped: Record<string, string> = {}
        for (const [key, messages] of Object.entries(cause.errors)) {
          const field = key === 'category_id' ? 'category' : key
          mapped[field] = messages[0]
        }
        applyFieldErrors(mapped)
      }
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan menu.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!id) return
    setSaving(true)
    try {
      await api.menuItems.remove(Number(id))
      await queryClient.invalidateQueries({ queryKey: qk.menu })
      void queryClient.invalidateQueries({ queryKey: qk.dashboard })
      setSuccess({
        title: 'Menu dihapus',
        description: 'Menu dipindahkan ke recycle bin. Bisa dipulihkan dari daftar menu → Recycle bin.',
        primaryLabel: 'Kembali ke daftar menu',
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus menu.')
    } finally {
      setSaving(false)
      setConfirm(null)
    }
  }

  const runConfirm = async () => {
    if (confirm === 'delete') {
      await remove()
      return
    }

    if (confirm === 'publish' || confirm === 'unpublish') {
      const next = confirm === 'publish'
      setForm((current) => ({ ...current, isAvailable: next }))
      setConfirm(null)
      await persist({ isAvailable: next, successTitle: next ? 'Menu diterbitkan' : 'Menu ditarik dari POS' })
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
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setConfirm('delete')}
              style={{ color: 'var(--danger)' }}
            >
              Hapus menu
            </button>
          )}
          {isEdit && (
            <button
              type="button"
              className={form.isAvailable ? 'btn-ghost' : 'btn-primary'}
              onClick={() => setConfirm(form.isAvailable ? 'unpublish' : 'publish')}
            >
              {form.isAvailable ? 'Tarik dari POS' : 'Terbitkan ke POS'}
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
                    maxLength={120}
                    data-label="Nama menu"
                    className={fieldErrors.name ? 'is-invalid' : undefined}
                    value={form.name}
                    onChange={(event) => {
                      clearFieldError('name')
                      setForm({ ...form, name: event.target.value })
                    }}
                    placeholder="Contoh: Nasi Goreng Kampung"
                  />
                  {fieldErrors.name && (
                    <p className="field-error inline" role="alert">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="price">Harga jual (Rp)</label>
                  <input
                    id="price"
                    required
                    inputMode="numeric"
                    maxLength={9}
                    data-label="Harga jual"
                    className={fieldErrors.price ? 'is-invalid' : undefined}
                    value={form.price}
                    onChange={(event) => {
                      clearFieldError('price')
                      setForm({ ...form, price: event.target.value.replace(/\D/g, '') })
                    }}
                    placeholder="42000"
                  />
                  {fieldErrors.price && (
                    <p className="field-error inline" role="alert">
                      {fieldErrors.price}
                    </p>
                  )}
                </div>

                <div className={`field ${fieldErrors.category ? 'has-error' : ''}`}>
                  <SearchSelect
                    id="category_id"
                    label="Kategori"
                    value={form.categoryId}
                    onChange={(value) => {
                      clearFieldError('category')
                      setForm({ ...form, categoryId: value })
                    }}
                    options={categories.map((category) => ({
                      value: String(category.id),
                      label: category.name,
                      hint: `${category.items_count ?? 0} menu`,
                    }))}
                    placeholder="Pilih kategori…"
                  />
                  {fieldErrors.category && (
                    <p className="field-error inline" role="alert">
                      {fieldErrors.category}
                    </p>
                  )}
                </div>

                <div className="field span-2">
                  <label htmlFor="photo-upload">Foto menu</label>
                  <div className="uploader">
                    <label className={`upload-drop ${uploading ? 'is-busy' : ''}`} htmlFor="photo-upload">
                      <Icon name="plus" size={18} />
                      <span>{uploading ? 'Mengunggah…' : 'Unggah foto (bisa banyak)'}</span>
                      <small>JPG/PNG/WebP, maks 4 MB per file, hingga 8 foto</small>
                      <input
                        id="photo-upload"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        onChange={(event) => {
                          void uploadFiles(event.target.files)
                          event.target.value = ''
                        }}
                      />
                    </label>

                    <div className="upload-grid">
                      {images.map((image) => (
                        <figure key={image.id} className={`upload-tile ${image.is_primary ? 'is-primary' : ''}`}>
                          <img src={image.url} alt="" />
                          {image.is_primary && <figcaption>Utama</figcaption>}
                          <div className="upload-actions">
                            <button
                              type="button"
                              onClick={() => setPrimaryImage(image)}
                              disabled={image.is_primary}
                              title="Jadikan gambar utama"
                            >
                              <Icon name="check" size={14} />
                            </button>
                            <button type="button" onClick={() => removeImage(image)} title="Hapus foto">
                              <Icon name="close" size={14} />
                            </button>
                          </div>
                        </figure>
                      ))}

                      {pendingFiles.map((file, index) => (
                        <figure
                          key={`${file.name}-${index}`}
                          className={`upload-tile ${index === 0 && images.length === 0 ? 'is-primary' : ''}`}
                        >
                          <img src={URL.createObjectURL(file)} alt="" />
                          <figcaption>{index === 0 ? 'Utama (baru)' : 'Baru'}</figcaption>
                          <div className="upload-actions">
                            <button
                              type="button"
                              onClick={() =>
                                setPendingFiles((current) => current.filter((_, i) => i !== index))
                              }
                              title="Hapus"
                            >
                              <Icon name="close" size={14} />
                            </button>
                          </div>
                        </figure>
                      ))}
                    </div>

                    <div className="upload-hint">
                      <span>Atau pilih dari galeri:</span>
                      <SearchSelect
                        label=""
                        value={form.image}
                        onChange={(value) => setForm({ ...form, image: value })}
                        options={imageOptions}
                        placeholder="Cari foto galeri…"
                      />
                    </div>
                  </div>
                </div>

                <div className="field span-2">
                  <label htmlFor="description">Deskripsi (opsional)</label>
                  <input
                    id="description"
                    maxLength={500}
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

                <div className="publish-bar span-2">
                  <div>
                    <strong>Status di POS</strong>
                    <small>
                      {form.isAvailable
                        ? 'Menu tampil dan bisa dijual kasir.'
                        : 'Menu disembunyikan dari kasir (86).'}
                    </small>
                  </div>
                  <span className={`pill ${form.isAvailable ? 'ok' : 'danger'}`}>
                    {form.isAvailable ? 'Terbit' : 'Ditarik'}
                  </span>
                </div>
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
                <SearchSelect
                  label="Tipe promo"
                  value={form.promoType}
                  onChange={(value) =>
                    setForm({ ...form, promoType: value as FormState['promoType'] })
                  }
                  options={[
                    { value: '', label: 'Tanpa promo', hint: 'harga normal' },
                    { value: 'percent', label: 'Diskon persen (%)', hint: 'mis. 20%' },
                    { value: 'nominal', label: 'Potongan nominal (Rp)', hint: 'mis. Rp 5.000' },
                  ]}
                  placeholder="Pilih tipe promo…"
                />

                <div className="field">
                  <label htmlFor="promo-value">
                    {form.promoType === 'nominal' ? 'Potongan (Rp)' : 'Diskon (%)'}
                  </label>
                  <input
                    id="promo-value"
                    inputMode="numeric"
                    maxLength={9}
                    disabled={!form.promoType}
                    className={fieldErrors.promoValue ? 'is-invalid' : undefined}
                    value={form.promoValue}
                    onChange={(event) => {
                      clearFieldError('promoValue')
                      setForm({ ...form, promoValue: event.target.value.replace(/\D/g, '') })
                    }}
                    placeholder={form.promoType === 'nominal' ? '5000' : '20'}
                  />
                  {fieldErrors.promoValue && (
                    <p className="field-error inline" role="alert">
                      {fieldErrors.promoValue}
                    </p>
                  )}
                </div>

                <div className="field span-2">
                  <label htmlFor="promo-label">Label promo</label>
                  <input
                    id="promo-label"
                    maxLength={60}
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
                    min={form.promoStart || undefined}
                    disabled={!form.promoType}
                    className={fieldErrors.promoEnd ? 'is-invalid' : undefined}
                    value={form.promoEnd}
                    onChange={(event) => {
                      clearFieldError('promoEnd')
                      setForm({ ...form, promoEnd: event.target.value })
                    }}
                  />
                  {fieldErrors.promoEnd && (
                    <p className="field-error inline" role="alert">
                      {fieldErrors.promoEnd}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        <aside className="menu-form-aside">
          <p className="eyebrow">Pratinjau kartu POS</p>

          <article className={`menu-card preview ${form.isAvailable ? '' : 'is-out'}`}>
            <div className="menu-thumb">
              {previewImage ? <img src={previewImage} alt="" /> : null}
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

      <LoadingOverlay
        show={saving || uploading}
        label={uploading ? 'Mengunggah foto…' : isEdit ? 'Menyimpan perubahan…' : 'Menyimpan menu baru…'}
      />

      {confirm && (
        <ConfirmModal
          title={
            confirm === 'delete'
              ? 'Hapus menu?'
              : confirm === 'publish'
                ? 'Terbitkan menu ke POS?'
                : 'Tarik menu dari POS?'
          }
          description={
            confirm === 'delete'
              ? 'Menu dipindahkan ke recycle bin (soft delete) dan masih bisa dipulihkan.'
              : confirm === 'publish'
                ? `"${form.name || 'Menu ini'}" akan bisa dijual kasir di cabang yang terhubung.`
                : `"${form.name || 'Menu ini'}" akan ditandai habis (86) sampai diterbitkan lagi.`
          }
          confirmLabel={
            confirm === 'delete' ? 'Ya, hapus' : confirm === 'publish' ? 'Ya, terbitkan' : 'Ya, tarik'
          }
          tone={confirm === 'delete' ? 'danger' : confirm === 'publish' ? 'primary' : 'warn'}
          loading={saving}
          onConfirm={runConfirm}
          onClose={() => setConfirm(null)}
        />
      )}

      <Toast message={toast} onDone={() => setToast(null)} />

      {success && (
        <SuccessModal
          title={success.title}
          description={success.description}
          confirmLabel={success.primaryLabel}
          secondaryLabel={success.secondaryLabel}
          onSecondary={success.onSecondary}
          onConfirm={() => {
            setSuccess(null)
            navigate('/admin/menu')
          }}
          onClose={() => {
            setSuccess(null)
            navigate('/admin/menu')
          }}
        />
      )}
    </>
  )
}
