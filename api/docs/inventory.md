# Inventory — Stok, Mutasi, Master Bahan

Semua endpoint butuh `Authorization: Bearer <token>`.

## Permission

| Aksi | Permission |
|---|---|
| Lihat bahan, kategori, gudang, stok, mutasi | `stock.read` |
| Buat/ubah bahan, kategori, gudang, adjust stok | `stock.adjust` |
| Catat waste | `stock.waste` |

`kasir` tidak punya permission inventory apa pun → semua endpoint 403.

## Tabel

| Tabel | Isi |
|---|---|
| `warehouses` | Gudang per cabang: `branch_id`, `code`, `name`, `type` (`central`/`branch`/`kitchen`), `is_active` |
| `inventory_categories` | Kategori bahan: `name`, `sort_order` |
| `inventory_items` | Master bahan: `code` (unique), `name`, `category_id`, `base_uom` (`g`/`ml`/`pcs`), `yield_pct`, `shelf_life_days`, `min_stock`, `average_cost` (rupiah integer per base UoM), `is_active` |
| `inventory_item_uoms` | Konversi bertingkat: `item_id`, `uom`, `factor`, `is_base` |
| `stock_levels` | Saldo berjalan per gudang+bahan: `qty` decimal(14,3), unique(`warehouse_id`,`item_id`) |
| `stock_mutations` | Event mutasi append-only: `type`, `qty` (signed), `qty_before`, `qty_after`, `unit_cost`, `reference_type`/`reference_id`, `note`, `user_id`, `occurred_at` |

Angka stok selalu decimal skala 3 (string di JSON, mis. `"10.000"`). Uang = integer rupiah.

## Rumus konversi UoM

```
qty_base = qty_uom × factor_uom
```

`factor` = jumlah base UoM dalam 1 UoM tersebut. Contoh beras base `g`:
`kg` factor 1000 → 1.5 kg = 1500 g; `sak` factor 25000 → 1 sak = 25000 g.
Base UoM sendiri selalu factor 1. Konversi bertingkat cukup didaftarkan per UoM ke base (tidak perlu rantai).

## Jenis mutasi

| `type` | Arti | Arah |
|---|---|---|
| `grn_in` | Penerimaan barang (GRN) | + |
| `stock_out` | Pemakaian/penjualan; boleh negatif (`allowNegative`) | − |
| `adjust` | Koreksi tambah hasil opname manual | ± |
| `transfer_in` / `transfer_out` | Transfer antar gudang | + / − |
| `waste_out` | Barang rusak/expired | − |
| `staff_meal_out` | Konsumsi karyawan | − |
| `production_in` / `production_out` | Hasil/proses produksi (semi-finished) | + / − |
| `opname_adjust` | Selisih stock opname | ± |

`StockService::mutate()` menolak hasil akhir negatif, kecuali `type = stock_out` dengan `allowNegative = true`.
Setiap mutasi menulis dalam satu transaksi DB dengan `lockForUpdate` pada baris `stock_levels`.

## Endpoint

### Bahan

```
GET   /api/inventory/items?q=beras&category_id=1&is_active=1&page=1&per_page=15
POST  /api/inventory/items
PATCH /api/inventory/items/{id}
```

`GET` → `{ data: [...], meta: { current_page, per_page, last_page, total } }`.

Contoh `POST` (UoM opsional, base otomatis ditandai `is_base`):

```json
{
  "code": "BRG-003",
  "name": "Beras Pandan Wangi",
  "category_id": 1,
  "base_uom": "g",
  "yield_pct": 100,
  "shelf_life_days": 180,
  "min_stock": 5000,
  "average_cost": 15,
  "uoms": [
    { "uom": "kg", "factor": 1000 },
    { "uom": "sak", "factor": 25000 }
  ]
}
```

### Kategori

```
GET   /api/inventory/categories
POST  /api/inventory/categories          { name, sort_order? }
PATCH /api/inventory/categories/{id}
```

### Gudang

```
GET  /api/inventory/warehouses?branch_id=1&is_active=1
POST /api/inventory/warehouses           { branch_id, code, name, type, is_active? }
```

Gudang otomatis ter-scope `branch_id` sesuai user (owner = semua cabang).

### Stok

```
GET /api/inventory/stock?warehouse_id=1&q=beras&low_stock=1
```

`low_stock: true` bila `qty <= min_stock`. Contoh respons:

```json
{
  "data": [
    {
      "id": 1,
      "warehouse_id": 1,
      "item_id": 1,
      "qty": "1500.000",
      "low_stock": true,
      "item": { "code": "SAY-001", "name": "Bawang Merah", "base_uom": "g", "min_stock": "2000.000" }
    }
  ]
}
```

### Adjust & waste

```
POST /api/inventory/stock/adjust
     { "warehouse_id": 1, "item_id": 1, "qty": 250, "note": "Koreksi hitung fisik" }

POST /api/inventory/stock/waste
     { "warehouse_id": 1, "item_id": 1, "qty": 500, "reason_code": "RUSAK", "note": "Bawang busuk" }
```

`waste` mengembalikan 422 `{ errors: { qty: [...] } }` bila stok tidak cukup. Keduanya membalas 201
dengan resource mutasi (`qty_before`, `qty_after`, `type`, `note`).

### Mutasi

```
GET /api/inventory/mutations?warehouse_id=1&item_id=1&type=waste_out&date_from=2026-11-01&date_to=2026-11-30&page=1&per_page=25
```

Respons paginasi `{ data, meta }`, urut `occurred_at` terbaru.

## Seeder

`InventorySeeder` membuat 2 gudang (pusat & cabang untuk `CBG-01`), 8 kategori, ~29 bahan realistis
dengan UoM bertingkat, stok awal via mutasi `grn_in`, plus contoh `waste_out` dan `adjust`.
