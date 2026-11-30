# Inventory — Opname, Staff Meal & Laporan

Modul: `App\Modules\Inventory\Controllers`. Permission: `stock.opname`, `stock.waste`, `report.inventory`.
Isolasi data: `stock_opnames` dan `staff_meals` memakai global scope `BranchScoped` (`branch_id`);
laporan memfilter lewat relasi `warehouse` yang juga branch-scoped. Owner melihat semua cabang.

> Route file `routes/opname.php` **belum didaftarkan** di `bootstrap/app.php`.

## Stock Opname

Alur status: `draft` → `counting` → `submitted` → `approved`.

| Method | Path | Keterangan |
| ------ | ---- | ---------- |
| GET | `/api/opnames` | Daftar opname. Filter `warehouse_id`, `status`, `q`, paginasi `per_page`. |
| POST | `/api/opnames` | Buat opname `{ warehouse_id, note? }`. Kode otomatis `OPN-YYYYMMDD-XXXX`. |
| GET | `/api/opnames/{id}` | Detail + item. |
| PATCH | `/api/opnames/{id}` | Ubah `note` selama belum submitted. |
| POST | `/api/opnames/{id}/items` | Simpan hitung fisik. `system_qty` diambil dari `stock_levels`, `difference = counted - system`, `unit_cost = item.average_cost`. |
| POST | `/api/opnames/{id}/submit` | Ajukan; minimal 1 item. |
| POST | `/api/opnames/{id}/approve` | Setujui; buat mutasi `opname_adjust` per selisih via `StockService`. Selisih dihitung ulang dari stok terkini saat approve. |
| GET | `/api/opnames/{id}/variance` | Ringkasan qty & rupiah selisih. |

### Payload `POST /opnames/{id}/items`

```json
{
  "items": [
    { "inventory_item_id": 12, "counted_qty": 8.5, "note": "tumpah" }
  ]
}
```

Upsert per `(opname_id, inventory_item_id)`; aman dikirim berulang (idempoten per baris).

### Bentuk item

```json
{
  "id": 1,
  "inventory_item_id": 12,
  "system_qty": 10.0,
  "counted_qty": 8.5,
  "difference": -1.5,
  "unit_cost": 15000,
  "value_difference": -22500,
  "item": { "id": 12, "code": "BRG-001", "name": "Beras", "base_uom": "g" }
}
```

## Staff Meal

| Method | Path | Keterangan |
| ------ | ---- | ---------- |
| GET | `/api/staff-meals` | Riwayat. Filter `inventory_item_id`, `date_from`, `date_to`, paginasi. |
| POST | `/api/staff-meals` | Catat makan karyawan `{ inventory_item_id, qty, warehouse_id?, user_id?, note? }`. Mutasi `staff_meal_out` (delta negatif) via `StockService`. |

Bila `warehouse_id` kosong dipakai gudang aktif pertama pada cabang user.

## Laporan Inventory

| Method | Path | Keterangan |
| ------ | ---- | ---------- |
| GET | `/api/reports/inventory/valuation?branch_id=` | Nilai stok per gudang (`qty × average_cost`) + `meta.total_value`. |
| GET | `/api/reports/inventory/low-stock?branch_id=` | Item dengan `min_stock > qty` (aktif) + `deficit`. |
| GET | `/api/reports/inventory/mutations?date_from=&date_to=&type=&branch_id=` | Rekap per tipe: `count`, `qty_net`, `qty_abs`, `value`. |
| GET | `/api/reports/inventory/variance?date_from=&date_to=` | Opname `approved` pada periode: `variance_qty`, `variance_value`. |

## Catatan teknis

- `stock_opnames`: `branch_id`, `warehouse_id`, `code` (unique), `status`, `counted_by`, `approved_by`, `approved_at`, `note`.
- `stock_opname_items`: `opname_id`, `inventory_item_id`, `system_qty`, `counted_qty`, `difference`, `unit_cost`, `note`; unique `(opname_id, inventory_item_id)`.
- `staff_meals`: `branch_id`, `user_id`, `inventory_item_id`, `qty`, `unit_cost`, `note`.
- Approve bersifat atomik (`DB::transaction`) dan mencatat `opname_adjust` dengan `reference` ke opname untuk audit trail.
- Tanda `difference`: positif = stok fisik lebih banyak dari sistem, negatif = kurang.
- Nama permission sudah ada di `RolePermissionSeeder` (owner, gudang, purchasing, dst).
