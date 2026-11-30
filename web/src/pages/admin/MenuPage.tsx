import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Icon } from '../../components/Icon'
import { Modal } from '../../components/Modal'
import { Toast } from '../../components/Toast'
import { api } from '../../lib/api'
import { rupiah } from '../../lib/format'
import { IMAGE_OPTIONS } from '../../lib/menu'
import type { ApiCategory, ApiMenuItem } from '../../lib/menu'

interface Draft {
  id?: number
  name: string
  category_id: number | ''
  price: string
  image: string
  description: string
  is_bestseller: boolean
  is_available: boolean
}

const emptyDraft = (categoryId: number | ''): Draft => ({
  name: '',
  category_id: categoryId,
  price: '',
  image: IMAGE_OPTIONS[0],
  description: '',
  is_bestseller: false,
  is_available: true,
})

export function MenuPage() {
  const [categories, setCategories] = useState<ApiCategory[]>([])
  const [items, setItems] = useState<ApiMenuItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<'all' | number>('all')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [categoryResponse, itemResponse] = await Promise.all([
        api.categories.list(),
        api.menuItems.list(),
      ])
      setCategories(categoryResponse.data as ApiCategory[])
      setItems(itemResponse.data as ApiMenuItem[])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat menu.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const matchCategory = activeCategory === 'all' || item.category_id === activeCategory
        const matchQuery = item.name.toLowerCase().includes(query.trim().toLowerCase())
        return matchCategory && matchQuery
      }),
    [items, activeCategory, query],
  )

  const openCreate = () =>
    setDraft(emptyDraft(activeCategory === 'all' ? (categories[0]?.id ?? '') : activeCategory))

  const openEdit = (item: ApiMenuItem) =>
    setDraft({
      id: item.id,
      name: item.name,
      category_id: item.category_id,
      price: String(item.price),
      image: item.image ?? IMAGE_OPTIONS[0],
      description: item.description ?? '',
      is_bestseller: item.is_bestseller,
      is_available: item.is_available,
    })

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft || draft.category_id === '') return

    setSaving(true)
    setError(null)
    const payload = {
      category_id: Number(draft.category_id),
      name: draft.name.trim(),
      price: Number(draft.price.replace(/\D/g, '')),
      image: draft.image,
      description: draft.description.trim() || null,
      is_bestseller: draft.is_bestseller,
      is_available: draft.is_available,
    }

    try {
      if (draft.id) {
        const updated = (await api.menuItems.update(draft.id, payload)) as { data: ApiMenuItem }
        setItems((current) => current.map((item) => (item.id === draft.id ? updated.data : item)))
        setToast('Menu diperbarui')
      } else {
        const created = (await api.menuItems.create(payload)) as { data: ApiMenuItem }
        setItems((current) => [...current, created.data])
        setToast('Menu ditambahkan')
      }
      setDraft(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan menu.')
    } finally {
      setSaving(false)
    }
  }

  const toggleAvailability = async (item: ApiMenuItem) => {
    const next = !item.is_available
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, is_available: next } : row)),
    )
    try {
      await api.menuItems.setAvailability(item.id, next)
      setToast(next ? `${item.name} tersedia kembali` : `${item.name} ditandai habis (86)`)
    } catch (cause) {
      setItems((current) =>
        current.map((row) => (row.id === item.id ? { ...row, is_available: !next } : row)),
      )
      setError(cause instanceof Error ? cause.message : 'Gagal mengubah status menu.')
    }
  }

  const remove = async (item: ApiMenuItem) => {
    if (!window.confirm(`Hapus "${item.name}" dari menu?`)) return
    try {
      await api.menuItems.remove(item.id)
      setItems((current) => current.filter((row) => row.id !== item.id))
      setToast('Menu dihapus')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus menu.')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Menu &amp; harga</h1>
          <p>Data ini yang dipakai kasir di POS. Tandai menu habis agar tidak terjual.</p>
        </div>
        <button type="button" className="btn-primary" onClick={openCreate} disabled={categories.length === 0}>
          Tambah menu
        </button>
      </div>

      <div className="toolbar">
        <label className="search-field">
          <Icon name="search" size={17} />
          <span className="sr-only">Cari menu</span>
          <input
            placeholder="Cari nama menu…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className="cat-tabs" role="tablist" aria-label="Filter kategori">
          <button
            type="button"
            className={activeCategory === 'all' ? 'is-active' : ''}
            onClick={() => setActiveCategory('all')}
          >
            Semua
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className={activeCategory === category.id ? 'is-active' : ''}
              onClick={() => setActiveCategory(category.id)}
            >
              {category.name}
            </button>
          ))}
        </div>

        <span className="pill neutral">{filtered.length} menu</span>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Memuat menu…</p>
      ) : (
        <div className="menu-grid">
          {filtered.map((item) => (
            <article key={item.id} className={`menu-card ${item.is_available ? '' : 'is-out'}`}>
              <div className="menu-thumb">
                {item.image ? <img src={item.image} alt={item.name} loading="lazy" /> : null}
                {item.is_bestseller && <span className="badge-best">Terlaris</span>}
                {!item.is_available && <span className="badge-out">Habis · 86</span>}
              </div>
              <div className="menu-body">
                <span className="menu-cat">{item.category}</span>
                <strong className="menu-name">{item.name}</strong>
                <span className="menu-price">{rupiah(item.price)}</span>
                <div className="menu-actions">
                  <button
                    type="button"
                    className={`switch ${item.is_available ? 'is-on' : ''}`}
                    onClick={() => toggleAvailability(item)}
                    aria-pressed={item.is_available}
                    aria-label={`Ubah ketersediaan ${item.name}`}
                  >
                    <span />
                    {item.is_available ? 'Tersedia' : 'Habis'}
                  </button>
                  <button type="button" className="icon-btn icon-btn-light" onClick={() => openEdit(item)} aria-label={`Ubah ${item.name}`}>
                    <Icon name="settings" size={16} />
                  </button>
                  <button type="button" className="icon-btn icon-btn-light" onClick={() => remove(item)} aria-label={`Hapus ${item.name}`}>
                    <Icon name="close" size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))}

          {filtered.length === 0 && (
            <p style={{ color: 'var(--muted)' }}>Belum ada menu pada filter ini.</p>
          )}
        </div>
      )}

      {draft && (
        <Modal
          title={draft.id ? 'Ubah menu' : 'Tambah menu'}
          subtitle="Harga dalam rupiah tanpa desimal. Foto memakai galeri menu yang tersedia."
          onClose={() => setDraft(null)}
          size="lg"
        >
          <form onSubmit={save}>
            <div className="form-grid">
              <div className="field span-2">
                <label htmlFor="menu-name">Nama menu</label>
                <input
                  id="menu-name"
                  required
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  placeholder="Contoh: Nasi Goreng Kampung"
                />
              </div>

              <div className="field">
                <label htmlFor="menu-category">Kategori</label>
                <select
                  id="menu-category"
                  value={draft.category_id}
                  onChange={(event) => setDraft({ ...draft, category_id: Number(event.target.value) })}
                >
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="menu-price">Harga (Rp)</label>
                <input
                  id="menu-price"
                  required
                  inputMode="numeric"
                  value={draft.price}
                  onChange={(event) =>
                    setDraft({ ...draft, price: event.target.value.replace(/\D/g, '') })
                  }
                  placeholder="42000"
                />
              </div>

              <div className="field span-2">
                <label htmlFor="menu-image">Foto</label>
                <div className="image-picker">
                  <img src={draft.image} alt="Pratinjau" />
                  <select
                    id="menu-image"
                    value={draft.image}
                    onChange={(event) => setDraft({ ...draft, image: event.target.value })}
                  >
                    {IMAGE_OPTIONS.map((path) => (
                      <option key={path} value={path}>
                        {path.replace('/products/', '').replace('.jpg', '')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field span-2">
                <label htmlFor="menu-description">Deskripsi (opsional)</label>
                <input
                  id="menu-description"
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  placeholder="Bahan utama, porsi, catatan dapur"
                />
              </div>

              <label className="check span-2">
                <input
                  type="checkbox"
                  checked={draft.is_bestseller}
                  onChange={(event) => setDraft({ ...draft, is_bestseller: event.target.checked })}
                />
                Tandai sebagai menu terlaris
              </label>

              <label className="check span-2">
                <input
                  type="checkbox"
                  checked={draft.is_available}
                  onChange={(event) => setDraft({ ...draft, is_available: event.target.checked })}
                />
                Tersedia untuk dijual
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn-ghost" onClick={() => setDraft(null)}>
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan menu'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
