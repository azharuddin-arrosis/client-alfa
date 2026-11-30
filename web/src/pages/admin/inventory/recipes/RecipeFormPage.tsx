import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ConfirmModal } from '../../../../components/ConfirmModal'
import { Icon } from '../../../../components/Icon'
import { LoadingOverlay } from '../../../../components/LoadingOverlay'
import { SearchSelect } from '../../../../components/SearchSelect'
import { Toast } from '../../../../components/Toast'
import { rupiah } from '../../../../lib/format'
import { recipesApi } from '../../../../lib/recipes'
import type { InventoryItemLite, MenuItemLite, Recipe, RecipeLine } from '../../../../lib/recipes'
import { Select } from '../../../../components/Select'
import '../recipes.css'

interface LineDraft {
  qty: string
  uom: string
  wastage: string
}

const num = (value: string) => Number(value.replace(',', '.')) || 0
const pct = (value: number) => `${value.toFixed(1).replace('.', ',')}%`

function foodCostTone(value: number | null): string {
  if (value == null) return 'is-none'
  if (value <= 35) return 'is-good'
  if (value <= 45) return 'is-warn'
  return 'is-bad'
}

export function RecipeFormPage() {
  const { menuItemId } = useParams<{ menuItemId: string }>()
  const navigate = useNavigate()
  const id = Number(menuItemId)

  const [menu, setMenu] = useState<MenuItemLite | null>(null)
  const [inventory, setInventory] = useState<InventoryItemLite[]>([])
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [variants, setVariants] = useState<Recipe[]>([])
  const [newVariantId, setNewVariantId] = useState('')
  const [header, setHeader] = useState({ name: '', yieldQty: '1', yieldUom: 'porsi', isActive: true })
  const [drafts, setDrafts] = useState<Record<number, LineDraft>>({})

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [lineBusy, setLineBusy] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<{ kind: 'recipe' } | { kind: 'line'; line: RecipeLine } | null>(null)

  const [add, setAdd] = useState({ itemId: '', qty: '1', uom: '', wastage: '0' })
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const [menuResponse, inventoryResponse, recipeResponse] = await Promise.all([
        recipesApi.menuItem(id),
        recipesApi.inventoryItems(),
        recipesApi.list({ menuItemId: id }),
      ])

      setMenu(menuResponse.data)
      setInventory(inventoryResponse.data)

      const all = recipeResponse.data
      setVariants(all)
      const existing =
        all.find((row) => !row.variant_option_id) ?? all[0] ?? null
      setRecipe(existing)
      setDrafts({})

      setHeader({
        name: existing?.name ?? menuResponse.data.name,
        yieldQty: existing ? String(existing.yield_qty) : '1',
        yieldUom: existing?.yield_uom ?? 'porsi',
        isActive: existing?.is_active ?? true,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat resep.')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (Number.isFinite(id)) void load()
  }, [id, load])

  const inventoryById = useMemo(() => new Map(inventory.map((item) => [item.id, item])), [inventory])

  const draftOf = (line: RecipeLine): LineDraft =>
    drafts[line.id] ?? {
      qty: String(line.qty),
      uom: line.uom,
      wastage: String(line.wastage_pct),
    }

  const draftOfById = (current: Record<number, LineDraft>, lineId: number): LineDraft => {
    if (current[lineId]) return current[lineId]
    const line = recipe?.items.find((row) => row.id === lineId)
    return {
      qty: line ? String(line.qty) : '1',
      uom: line?.uom ?? '',
      wastage: line ? String(line.wastage_pct) : '0',
    }
  }

  const setDraft = (lineId: number, patch: Partial<LineDraft>) => {
    setDrafts((current) => ({
      ...current,
      [lineId]: { ...draftOfById(current, lineId), ...patch },
    }))
  }

  const baseQtyFor = (item: InventoryItemLite | undefined, qty: number, uom: string, fallbackBase: string) => {
    const baseUom = item?.base_uom ?? fallbackBase
    if (uom === baseUom) return qty
    const factor = item?.uoms.find((row) => row.uom === uom)?.factor ?? 1
    return qty * factor
  }

  const lineCostOf = (line: RecipeLine) => {
    const item = inventoryById.get(line.inventory_item_id)
    const draft = draftOf(line)
    const qty = Math.max(0, num(draft.qty))
    const wastage = Math.max(0, num(draft.wastage))
    const cost = item?.average_cost ?? line.average_cost
    return baseQtyFor(item, qty, draft.uom, line.base_uom ?? line.uom) * cost * (1 + wastage / 100)
  }

  const preview = useMemo(() => {
    if (!recipe) return null
    const batch = recipe.items.reduce((total, line) => total + lineCostOf(line), 0)
    const yieldQty = Math.max(0.001, num(header.yieldQty))
    const hpp = batch / yieldQty
    const price = menu?.effective_price ?? 0
    return {
      batch,
      hpp,
      price,
      foodCost: price > 0 ? (hpp / price) * 100 : null,
      margin: price - hpp,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipe, drafts, header.yieldQty, menu, inventoryById])

  const saveHeader = async () => {
    if (!recipe) return
    setSaving(true)
    setError(null)

    try {
      const { data } = await recipesApi.update(recipe.id, {
        name: header.name.trim() || recipe.name,
        yield_qty: Math.max(0.001, num(header.yieldQty)),
        yield_uom: header.yieldUom.trim() || 'porsi',
        is_active: header.isActive,
      })
      setRecipe(data)
      setToast('Resep diperbarui')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan resep.')
    } finally {
      setSaving(false)
    }
  }

  const createRecipe = async () => {
    setSaving(true)
    setError(null)

    try {
      const { data } = await recipesApi.create({
        menu_item_id: id,
        name: menu?.name ?? 'Resep baru',
        yield_qty: 1,
        yield_uom: 'porsi',
        is_active: true,
      })
      setRecipe(data)
      setHeader({ name: data.name, yieldQty: String(data.yield_qty), yieldUom: data.yield_uom, isActive: true })
      setToast('Resep dibuat')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat resep.')
    } finally {
      setSaving(false)
    }
  }

  const variantOptions = useMemo(
    () => (menu?.variant_groups ?? []).flatMap((group) => group.options),
    [menu],
  )

  const usedOptionIds = useMemo(
    () => variants.map((row) => row.variant_option_id).filter(Boolean),
    [variants],
  )

  const availableVariants = variantOptions.filter((option) => !usedOptionIds.includes(option.id))

  const switchRecipe = (recipeId: string) => {
    const next = variants.find((row) => row.id === Number(recipeId)) ?? null
    setRecipe(next)
    setDrafts({})
    if (next) {
      setHeader({
        name: next.name,
        yieldQty: String(next.yield_qty),
        yieldUom: next.yield_uom,
        isActive: next.is_active,
      })
    }
  }

  const createVariantRecipe = async () => {
    if (!newVariantId) return
    setSaving(true)
    setError(null)

    try {
      const option = variantOptions.find((row) => row.id === Number(newVariantId))
      const { data } = await recipesApi.create({
        menu_item_id: id,
        variant_option_id: Number(newVariantId),
        name: `${menu?.name ?? 'Menu'} — ${option?.name ?? 'Varian'}`,
        yield_qty: 1,
        yield_uom: 'porsi',
        is_active: true,
      })
      setVariants((current) => [...current, data])
      setRecipe(data)
      setNewVariantId('')
      setHeader({ name: data.name, yieldQty: String(data.yield_qty), yieldUom: data.yield_uom, isActive: true })
      setToast('Resep varian dibuat — kini punya bahan & HPP sendiri')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal membuat resep varian.')
    } finally {
      setSaving(false)
    }
  }

  const selectedAddItem = add.itemId ? inventoryById.get(Number(add.itemId)) : undefined

  const addLine = async () => {
    if (!recipe) return
    if (!selectedAddItem) {
      setError('Pilih bahan terlebih dahulu.')
      return
    }
    if (num(add.qty) <= 0) {
      setError('Qty bahan harus lebih dari 0.')
      return
    }

    setAdding(true)
    setError(null)

    try {
      const { data, item_id } = await recipesApi.addItem(recipe.id, {
        inventory_item_id: selectedAddItem.id,
        qty: num(add.qty),
        uom: add.uom || selectedAddItem.base_uom,
        wastage_pct: Math.max(0, num(add.wastage)),
      })
      setRecipe(data)
      setDrafts((current) => {
        const next = { ...current }
        delete next[item_id]
        return next
      })
      setAdd({ itemId: '', qty: '1', uom: '', wastage: '0' })
      setToast('Bahan ditambahkan')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menambah bahan.')
    } finally {
      setAdding(false)
    }
  }

  const saveLine = async (line: RecipeLine) => {
    const draft = draftOf(line)
    setLineBusy(line.id)
    setError(null)

    try {
      const { data } = await recipesApi.updateItem(line.id, {
        qty: Math.max(0.001, num(draft.qty)),
        uom: draft.uom,
        wastage_pct: Math.max(0, num(draft.wastage)),
      })
      setRecipe(data)
      setDrafts((current) => {
        const next = { ...current }
        delete next[line.id]
        return next
      })
      setToast('Bahan diperbarui')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menyimpan bahan.')
    } finally {
      setLineBusy(null)
    }
  }

  const removeLine = async (line: RecipeLine) => {
    setLineBusy(line.id)
    setError(null)

    try {
      await recipesApi.removeItem(line.id)
      setRecipe((current) =>
        current
          ? {
              ...current,
              items: current.items.filter((row) => row.id !== line.id),
            }
          : current,
      )
      setDrafts((current) => {
        const next = { ...current }
        delete next[line.id]
        return next
      })
      setToast('Bahan dihapus')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus bahan.')
    } finally {
      setLineBusy(null)
      setConfirm(null)
    }
  }

  const deleteRecipe = async () => {
    if (!recipe) return
    setSaving(true)

    try {
      await recipesApi.remove(recipe.id)
      navigate('/admin/inventory/recipes')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal menghapus resep.')
      setSaving(false)
      setConfirm(null)
    }
  }

  if (loading) {
    return <p style={{ color: 'var(--muted)' }}>Memuat resep…</p>
  }

  const uomOptions = (item: InventoryItemLite | undefined, current?: string) => {
    const set = new Set<string>()
    if (item) {
      set.add(item.base_uom)
      item.uoms.forEach((row) => set.add(row.uom))
    }
    if (current) set.add(current)
    return Array.from(set)
  }

  const addUomOptions = uomOptions(selectedAddItem)

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/inventory/recipes" className="back-link">
            ← Kembali ke daftar resep
          </Link>
          <h1>{menu?.name ?? 'Resep menu'}</h1>
          <p>
            Harga jual {rupiah(menu?.effective_price ?? 0)}
            {menu && menu.effective_price !== menu.price ? ' (harga promo)' : ''} · HPP dari harga bahan rata-rata.
          </p>
        </div>
        <div className="rcp-head-actions">
          {recipe && (
            <button type="button" className="btn-ghost rcp-danger" onClick={() => setConfirm({ kind: 'recipe' })}>
              Hapus resep
            </button>
          )}
          {recipe ? (
            <button type="button" className="btn-primary" onClick={() => void saveHeader()} disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan resep'}
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={() => void createRecipe()} disabled={saving}>
              Buat resep
            </button>
          )}
        </div>
      </div>

      {variants.length > 0 && (
        <div className="recipe-variant-bar">
          <div className="recipe-variant-pick">
            <label htmlFor="recipe-variant">Resep untuk</label>
            <Select
              id="recipe-variant"
              value={recipe?.id ?? ''}
              onChange={(event) => switchRecipe(event.target.value)}
            >
              {variants.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.variant_option_id ? `Varian: ${row.variant_option ?? '-'}` : 'Resep dasar'}
                </option>
              ))}
            </Select>
          </div>

          {availableVariants.length > 0 && (
            <div className="recipe-variant-pick">
              <Select value={newVariantId} onChange={(event) => setNewVariantId(event.target.value)}>
                <option value="">Pilih varian…</option>
                {availableVariants.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                className="btn-ghost"
                disabled={!newVariantId || saving}
                onClick={() => void createVariantRecipe()}
              >
                + Resep varian
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {!recipe ? (
        <section className="card rcp-empty">
          <Icon name="menu" size={28} />
          <h2>Menu ini belum punya resep</h2>
          <p>Buat resep untuk menghitung HPP dan food cost otomatis dari stok bahan.</p>
          <button type="button" className="btn-primary" onClick={() => void createRecipe()} disabled={saving}>
            Buat resep sekarang
          </button>
        </section>
      ) : (
        <>
          <section className="card rcp-header-card">
            <div className="rcp-field">
              <label htmlFor="recipe-name">Nama resep</label>
              <input
                id="recipe-name"
                value={header.name}
                onChange={(event) => setHeader((current) => ({ ...current, name: event.target.value }))}
              />
            </div>
            <div className="rcp-field">
              <label htmlFor="recipe-yield">Yield batch</label>
              <input
                id="recipe-yield"
                type="number"
                min="0.001"
                step="0.001"
                value={header.yieldQty}
                onChange={(event) => setHeader((current) => ({ ...current, yieldQty: event.target.value }))}
              />
            </div>
            <div className="rcp-field">
              <label htmlFor="recipe-yield-uom">Satuan yield</label>
              <input
                id="recipe-yield-uom"
                value={header.yieldUom}
                onChange={(event) => setHeader((current) => ({ ...current, yieldUom: event.target.value }))}
              />
            </div>
            <label className="rcp-toggle">
              <input
                type="checkbox"
                checked={header.isActive}
                onChange={(event) => setHeader((current) => ({ ...current, isActive: event.target.checked }))}
              />
              <span>Resep aktif</span>
            </label>
          </section>

          <section className="card rcp-cost-card">
            <div className="rcp-cost-main">
              <span className="rcp-cost-label">HPP per {header.yieldUom || 'porsi'}</span>
              <strong>{rupiah(Math.round(preview?.hpp ?? 0))}</strong>
              <small>Batch {rupiah(Math.round(preview?.batch ?? 0))}</small>
            </div>
            <div className="rcp-cost-side">
              <div className={`rcp-food-big ${foodCostTone(preview?.foodCost ?? null)}`}>
                <span>Food cost</span>
                <strong>{preview?.foodCost == null ? '—' : pct(preview.foodCost)}</strong>
              </div>
              <div className="rcp-cost-margin">
                <span>Margin / porsi</span>
                <strong className={preview && preview.margin < 0 ? 'is-bad' : ''}>
                  {rupiah(Math.round(preview?.margin ?? 0))}
                </strong>
              </div>
            </div>
            <div className="rcp-gauge" aria-hidden="true">
              <span
                className={`rcp-gauge-fill ${foodCostTone(preview?.foodCost ?? null)}`}
                style={{ width: `${Math.min(100, Math.max(0, preview?.foodCost ?? 0))}%` }}
              />
            </div>
          </section>

          <section className="card rcp-add-card">
            <h2>Tambah bahan</h2>
            <div className="rcp-add-grid">
              <SearchSelect
                label="Bahan"
                options={inventory.map((item) => ({
                  value: String(item.id),
                  label: item.name,
                  hint: `${item.code} · ${rupiah(item.average_cost)}/${item.base_uom}`,
                }))}
                value={add.itemId}
                onChange={(value) => {
                  const item = inventoryById.get(Number(value))
                  setAdd((current) => ({ ...current, itemId: value, uom: item?.base_uom ?? '' }))
                }}
                placeholder="Cari bahan…"
              />
              <div className="rcp-field">
                <label htmlFor="add-qty">Qty</label>
                <input
                  id="add-qty"
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={add.qty}
                  onChange={(event) => setAdd((current) => ({ ...current, qty: event.target.value }))}
                />
              </div>
              <div className="rcp-field">
                <label htmlFor="add-uom">Satuan</label>
                <Select
                  id="add-uom"
                  value={add.uom}
                  onChange={(event) => setAdd((current) => ({ ...current, uom: event.target.value }))}
                  disabled={!selectedAddItem}
                >
                  {addUomOptions.map((uom) => (
                    <option key={uom} value={uom}>
                      {uom}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="rcp-field">
                <label htmlFor="add-wastage">Wastage %</label>
                <input
                  id="add-wastage"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={add.wastage}
                  onChange={(event) => setAdd((current) => ({ ...current, wastage: event.target.value }))}
                />
              </div>
              <button type="button" className="btn-primary rcp-add-btn" onClick={() => void addLine()} disabled={adding}>
                {adding ? 'Menambah…' : 'Tambah bahan'}
              </button>
            </div>
          </section>

          <section className="card">
            <div className="rcp-table-head">
              <h2>Komposisi resep</h2>
              <span>{recipe.items.length} bahan</span>
            </div>

            {recipe.items.length === 0 ? (
              <p className="rcp-empty-text">Belum ada bahan. Tambahkan bahan di atas untuk menghitung HPP.</p>
            ) : (
              <div className="rcp-table-wrap">
                <table className="table rcp-table">
                  <thead>
                    <tr>
                      <th>Bahan</th>
                      <th>Qty</th>
                      <th>Satuan</th>
                      <th>Wastage</th>
                      <th>Subtotal</th>
                      <th aria-label="Aksi" />
                    </tr>
                  </thead>
                  <tbody>
                    {recipe.items.map((line) => {
                      const item = inventoryById.get(line.inventory_item_id)
                      const draft = draftOf(line)
                      const dirty =
                        draft.qty !== String(line.qty) ||
                        draft.uom !== line.uom ||
                        draft.wastage !== String(line.wastage_pct)

                      return (
                        <tr key={line.id}>
                          <td>
                            <div className="rcp-menu-cell">
                              <strong>{item?.name ?? line.name ?? `Bahan #${line.inventory_item_id}`}</strong>
                              <small>
                                {line.code ?? item?.code} · {rupiah(line.average_cost)}/{line.base_uom ?? item?.base_uom}
                              </small>
                            </div>
                          </td>
                          <td>
                            <input
                              className="rcp-input"
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={draft.qty}
                              onChange={(event) => setDraft(line.id, { qty: event.target.value })}
                            />
                          </td>
                          <td>
                            <Select
                              className="rcp-input"
                              value={draft.uom}
                              onChange={(event) => setDraft(line.id, { uom: event.target.value })}
                            >
                              {uomOptions(item, line.uom).map((uom) => (
                                <option key={uom} value={uom}>
                                  {uom}
                                </option>
                              ))}
                            </Select>
                          </td>
                          <td>
                            <input
                              className="rcp-input"
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={draft.wastage}
                              onChange={(event) => setDraft(line.id, { wastage: event.target.value })}
                            />
                          </td>
                          <td>
                            <span className="rcp-num strong">{rupiah(Math.round(lineCostOf(line)))}</span>
                          </td>
                          <td>
                            <div className="rcp-actions">
                              <button
                                type="button"
                                className="icon-btn icon-btn-light"
                                title="Simpan baris"
                                aria-label={`Simpan ${line.name ?? 'bahan'}`}
                                onClick={() => void saveLine(line)}
                                disabled={!dirty || lineBusy === line.id}
                              >
                                <Icon name="check" size={15} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn icon-btn-light rcp-danger"
                                title="Hapus bahan"
                                aria-label={`Hapus ${line.name ?? 'bahan'}`}
                                onClick={() => setConfirm({ kind: 'line', line })}
                                disabled={lineBusy === line.id}
                              >
                                <Icon name="close" size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {confirm && (
        <ConfirmModal
          title={confirm.kind === 'recipe' ? 'Hapus resep ini?' : 'Hapus bahan dari resep?'}
          description={
            confirm.kind === 'recipe'
              ? 'Semua bahan pada resep akan dihapus dan menu ditandai belum punya resep.'
              : 'Bahan akan dikeluarkan dari komposisi resep.'
          }
          confirmLabel="Ya, hapus"
          tone="danger"
          loading={saving || lineBusy !== null}
          onConfirm={() => {
            if (confirm.kind === 'recipe') void deleteRecipe()
            else void removeLine(confirm.line)
          }}
          onClose={() => setConfirm(null)}
        />
      )}

      <LoadingOverlay show={saving && confirm?.kind === 'recipe'} label="Menghapus resep…" />
      <Toast message={toast} onDone={() => setToast(null)} />
    </>
  )
}
