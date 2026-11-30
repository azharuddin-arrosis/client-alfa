# Modul BOM / Resep + HPP

Resep per menu (`recipes`) berisi baris bahan (`recipe_items`). HPP dihitung
dari `inventory_items.average_cost` × qty (dikonversi ke satuan dasar via
`inventory_item_uoms.factor`) + wastage, lalu dibagi yield batch.

## Registrasi route (belum aktif)

File `routes/recipes.php` sengaja TIDAK didaftarkan. Tambahkan di
`bootstrap/app.php` pada `then:`:

```php
Route::middleware('api')
    ->prefix('api')
    ->group(base_path('routes/recipes.php'));
```

Route memakai `auth:sanctum`; otorisasi per-aksi di controller
(`menu.read` untuk baca, `recipe.manage` untuk tulis).

## Endpoint

| Method | Path | Keterangan |
| --- | --- | --- |
| GET | `/api/recipes?menu_item_id=` | Daftar resep (filter menu) |
| GET | `/api/recipes/{id}` | Detail resep + bahan + costing |
| POST | `/api/recipes` | Buat resep (`menu_item_id`, `name`, `yield_qty`, `yield_uom`) |
| PATCH | `/api/recipes/{id}` | Ubah header resep |
| DELETE | `/api/recipes/{id}` | Hapus resep (cascade item) |
| POST | `/api/recipes/{id}/items` | Tambah bahan (`inventory_item_id`, `qty`, `uom`, `wastage_pct`) |
| PATCH | `/api/recipe-items/{id}` | Ubah qty/uom/wastage baris |
| DELETE | `/api/recipe-items/{id}` | Hapus baris |
| GET | `/api/recipes/costing?menu_item_id=` | HPP, food cost %, margin |

## Rumus

```
baseQty   = qty × factor(uom → base_uom)
lineCost  = baseQty × average_cost × (1 + wastage_pct/100)
batchCost = Σ lineCost
hpp       = batchCost / yield_qty
foodCost% = hpp / effective_price × 100
margin    = effective_price − hpp
```

`has_recipe` pada `menu_items` disinkronkan otomatis saat create/update/delete resep.
