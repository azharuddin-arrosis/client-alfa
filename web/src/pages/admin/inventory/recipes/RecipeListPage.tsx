import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '../../../../components/DataTable'
import { Icon } from '../../../../components/Icon'
import { ListToolbar } from '../../../../components/ListToolbar'
import { rupiah } from '../../../../lib/format'
import { recipesApi } from '../../../../lib/recipes'
import type { MenuItemLite, Recipe } from '../../../../lib/recipes'
import '../recipes.css'

interface Row {
  menu: MenuItemLite
  recipe: Recipe | null
}

const pct = (value: number) => `${value.toFixed(1).replace('.', ',')}%`

function foodCostTone(value: number | null): string {
  if (value == null) return 'is-none'
  if (value <= 35) return 'is-good'
  if (value <= 45) return 'is-warn'
  return 'is-bad'
}

export function RecipeListPage() {
  const [menus, setMenus] = useState<MenuItemLite[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const [menuResponse, recipeResponse] = await Promise.all([
        recipesApi.menuItems({ perPage: 100 }),
        recipesApi.list(),
      ])
      setMenus(menuResponse.data)
      setRecipes(recipeResponse.data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Gagal memuat data resep.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const rows = useMemo<Row[]>(() => {
    const byMenu = new Map(recipes.map((recipe) => [recipe.menu_item_id, recipe]))
    const term = query.trim().toLowerCase()

    return menus
      .filter((menu) => !term || menu.name.toLowerCase().includes(term))
      .map((menu) => ({ menu, recipe: byMenu.get(menu.id) ?? null }))
      .sort((a, b) => Number(Boolean(b.recipe)) - Number(Boolean(a.recipe)))
  }, [menus, recipes, query])

  const withRecipe = rows.filter((row) => row.recipe).length

  const columns = useMemo<ColumnDef<Row, unknown>[]>(
    () => [
      {
        id: 'menu',
        header: 'Menu',
        cell: ({ row }) => (
          <div className="rcp-menu-cell">
            <Link to={`/admin/inventory/recipes/${row.original.menu.id}`} className="strong dt-link">
              {row.original.menu.name}
            </Link>
            <small>{row.original.menu.category ?? 'Tanpa kategori'}</small>
          </div>
        ),
      },
      {
        id: 'price',
        header: 'Harga jual',
        cell: ({ row }) => <span className="rcp-num">{rupiah(row.original.menu.price)}</span>,
      },
      {
        id: 'status',
        header: 'Resep',
        cell: ({ row }) =>
          row.original.recipe ? (
            <span className={`rcp-chip ${row.original.recipe.is_active ? 'is-active' : 'is-draft'}`}>
              {row.original.recipe.is_active ? 'Aktif' : 'Nonaktif'}
            </span>
          ) : (
            <span className="rcp-chip is-none">Belum ada</span>
          ),
      },
      {
        id: 'yield',
        header: 'Yield',
        cell: ({ row }) =>
          row.original.recipe ? (
            <span className="rcp-num">
              {String(row.original.recipe.yield_qty).replace('.', ',')} {row.original.recipe.yield_uom}
            </span>
          ) : (
            <span className="rcp-muted">—</span>
          ),
      },
      {
        id: 'hpp',
        header: 'HPP / porsi',
        cell: ({ row }) =>
          row.original.recipe ? (
            <span className="rcp-num strong">{rupiah(Math.round(row.original.recipe.costing.hpp))}</span>
          ) : (
            <span className="rcp-muted">—</span>
          ),
      },
      {
        id: 'food_cost',
        header: 'Food cost',
        cell: ({ row }) => {
          const value = row.original.recipe?.costing.food_cost_pct ?? null
          return (
            <span className={`rcp-food ${foodCostTone(value)}`}>
              {value == null ? '—' : pct(value)}
            </span>
          )
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="rcp-actions">
            <Link
              to={`/admin/inventory/recipes/${row.original.menu.id}`}
              className="btn-ghost rcp-btn-sm"
            >
              <Icon name="settings" size={14} /> Atur resep
            </Link>
          </div>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Resep &amp; HPP</h1>
          <p>BOM per menu dari harga bahan rata-rata. Food cost dihitung terhadap harga jual efektif.</p>
        </div>
        <Link to="/admin/inventory" className="btn-ghost">
          Bahan baku
        </Link>
      </div>

      <div className="rcp-summary">
        <div>
          <span>Total menu</span>
          <strong>{menus.length}</strong>
        </div>
        <div>
          <span>Sudah punya resep</span>
          <strong>{withRecipe}</strong>
        </div>
        <div>
          <span>Belum diatur</span>
          <strong>{Math.max(0, menus.length - withRecipe)}</strong>
        </div>
      </div>

      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Cari nama menu…"
      />

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="card">
        <DataTable
          columns={columns}
          data={rows}
          loading={loading}
          emptyText="Belum ada menu pada pencarian ini."
        />
      </section>
    </>
  )
}
