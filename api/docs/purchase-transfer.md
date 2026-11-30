# Purchasing & Transfer Antar Cabang

Modul `app/Modules/Purchase` dan `app/Modules/Transfer`. Semua route ada di
`routes/purchase.php` dan **belum didaftarkan** di `bootstrap/app.php`.

## Aktivasi

Tambahkan `'purchase'` ke daftar file pada closure `withRouting()` di
`bootstrap/app.php`:

```php
foreach (['crm', 'order-v2', 'reservation', 'attendance', 'public', 'reports', 'admin-extra', 'monitoring', 'purchase'] as $file) {
```

Lalu jalankan migrasi (butuh konfirmasi karena mengubah skema):

```bash
php artisan migrate
```

Permission sudah ada di `RolePermissionSeeder`: `supplier.manage`, `po.create`,
`po.approve`, `grn.create`, `stock.transfer`.

## Alur

- **PO**: `draft` → `submitted` (Ajukan) → `approved` (Setujui) → `received`.
  PO di atas `settings.po.approval_threshold` (default 5.000.000) hanya bisa
  disetujui role `owner`, `area_manager`, atau `branch_manager`.
- **GRN**: menerima PO (menambah `received_qty`, menutup PO bila seluruh baris
  terpenuhi) atau DSD (penerimaan langsung tanpa PO). Stok masuk lewat
  `StockService::mutate` tipe `grn_in`; HPP moving average item diperbarui pada
  transaksi yang sama.
- **Transfer**: `draft` → `in_transit` (Kirim, stok keluar `transfer_out`) →
  `received` (Terima, stok masuk `transfer_in`). Partial receive didukung;
  status baru `received` bila semua baris terpenuhi.

## Endpoint

Base: `/api`, middleware `auth:sanctum` + `abilities:admin`.

| Method | Path | Permission |
| --- | --- | --- |
| GET/POST/PATCH/DELETE | `/suppliers[/{supplier}]` | `supplier.manage` |
| GET/POST | `/purchase-orders` | `po.create` |
| GET/PATCH | `/purchase-orders/{purchaseOrder}` | `po.create` |
| POST | `/purchase-orders/{purchaseOrder}/submit` | `po.create` |
| POST | `/purchase-orders/{purchaseOrder}/approve` | `po.approve` |
| POST | `/purchase-orders/{purchaseOrder}/receive` | `grn.create` |
| POST | `/purchase-orders/{purchaseOrder}/cancel` | `po.create` |
| GET/POST | `/goods-receipts` | `grn.create` |
| GET | `/goods-receipts/{goodsReceipt}` | `grn.create` |
| GET/POST | `/transfers` | `stock.transfer` |
| GET | `/transfers/{transfer}` | `stock.transfer` |
| POST | `/transfers/{transfer}/submit` | `stock.transfer` |
| POST | `/transfers/{transfer}/send` | `stock.transfer` |
| POST | `/transfers/{transfer}/receive` | `stock.transfer` |
| POST | `/transfers/{transfer}/cancel` | `stock.transfer` |

### Contoh payload

Buat PO:

```json
{
  "branch_id": 1,
  "supplier_id": 3,
  "order_date": "2026-11-30",
  "expected_date": "2026-12-02",
  "tax_total": 0,
  "items": [
    { "inventory_item_id": 10, "qty": 5, "uom": "kg", "unit_price": 45000 }
  ]
}
```

Terima PO (qty base UoM; `items` opsional, default sisa PO):

```json
{
  "warehouse_id": 2,
  "received_at": "2026-12-02",
  "items": [
    { "inventory_item_id": 10, "qty": 5, "unit_cost": 45000 }
  ]
}
```

DSD:

```json
{
  "type": "dsd",
  "supplier_id": 3,
  "warehouse_id": 2,
  "received_at": "2026-11-30",
  "photo_path": "https://…/nota.jpg",
  "items": [
    { "inventory_item_id": 10, "qty": 2, "unit_cost": 44000 }
  ]
}
```

Kirim transfer:

```json
{ "warehouse_id": 2 }
```

Terima transfer (opsional `items`; tanpa `items` semua sisa diterima):

```json
{
  "warehouse_id": 7,
  "items": [{ "stock_transfer_item_id": 12, "received_qty": 3 }]
}
```

## Catatan isolasi cabang

- `PurchaseOrder` dan `GoodsReceipt` memakai trait `BranchScoped`.
- `Supplier` bisa global (`branch_id` null) atau milik satu cabang.
- `StockTransfer` difilter manual: user hanya melihat transfer yang menyentuh
  cabang dalam `BranchScope::allowedBranchIds`.
- Owner melihat semua cabang; role lain terbatas cabang sendiri (area manager:
  se-area).

## Wiring frontend

`src/App.tsx` — letakkan route baru di dalam `/admin`:

```tsx
<Route path="inventory/suppliers" element={<SuppliersPage />} />
<Route path="inventory/purchase" element={<PurchaseListPage />} />
<Route path="inventory/purchase/receipts" element={<ReceiptsPage />} />
<Route path="inventory/purchase/:id" element={<PurchaseDetailPage />} />
<Route path="inventory/transfer" element={<TransferPage />} />
```

Import dari `./pages/admin/inventory/purchase/SuppliersPage`,
`./pages/admin/inventory/purchase/PurchaseListPage`,
`./pages/admin/inventory/purchase/ReceiptsPage`,
`./pages/admin/inventory/purchase/PurchaseDetailPage`, dan
`./pages/admin/inventory/transfer/TransferPage`.

`src/pages/admin/AdminLayout.tsx` — tambahkan item nav pada grup Inventory:

```tsx
{ label: 'Supplier', icon: 'inventory', to: '/admin/inventory/suppliers' },
{ label: 'Purchase Order', icon: 'inventory', to: '/admin/inventory/purchase' },
{ label: 'Penerimaan (GRN)', icon: 'inventory', to: '/admin/inventory/purchase/receipts' },
{ label: 'Transfer Cabang', icon: 'inventory', to: '/admin/inventory/transfer' },
```

dan entri `pageTitles` sesuai path di atas.
