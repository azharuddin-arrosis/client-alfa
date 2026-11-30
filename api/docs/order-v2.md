# Order v2 — Varian Menu, Split/Merge Bill, Split Payment, Table Session, Order Events

Status: **implementasi backend selesai, migrasi BELUM dijalankan.**

Semua migrasi baru memakai prefix `2026_11_30_1210xx` dan belum dieksekusi di
database mana pun. Jalankan `php artisan migrate` setelah review.

## 1. Skema

### Varian menu (modul Menu)

`menu_variant_groups`
| kolom | tipe | catatan |
|---|---|---|
| id | bigint PK | |
| menu_item_id | FK menu_items | cascade delete |
| name | string(60) | mis. "Ukuran" |
| required | bool | wajib dipilih |
| min_select | smallint | default 0; dipaksa minimal 1 bila `required` |
| max_select | smallint | default 1 |
| sort_order | smallint | |
| is_active | bool | |

`menu_variant_options`
| kolom | tipe | catatan |
|---|---|---|
| id | bigint PK | |
| group_id | FK menu_variant_groups | cascade delete |
| name | string(60) | mis. "Large" |
| price_delta | integer | rupiah, **boleh negatif** |
| is_default | bool | |
| sort_order | smallint | |
| is_active | bool | |

### Order v2

`orders` tambahan kolom:

- `channel` string(10) default `pos` — `pos|waiter|qr|online`
- `customer_id` bigint nullable + index (tanpa FK: tabel `customers` milik modul CRM)
- `table_session_id` FK `table_sessions` nullable
- `parent_order_id` FK `orders` nullable (hasil merge)
- `split_from_order_id` FK `orders` nullable (cadangan untuk split berbasis order turunan)
- `source_token` string(64) nullable unique (order QR/online)
- `deposit_amount` bigint default 0

`order_items` tambahan kolom:

- `variant_summary` json nullable — `[{group_id, group, option_id, option, price_delta}]`
- `variants_total` bigint default 0 — Σ price_delta × qty
- `parent_item_id` FK `order_items` nullable
- `seat_no` unsigned tinyint nullable (1–50)
- `split_id` FK `order_splits` nullable

`order_splits`

| kolom | tipe |
|---|---|
| id | bigint PK |
| order_id | FK orders cascade |
| label | string(60) |
| type | string(10) `item\|seat\|custom` |
| amount | bigint |
| paid_total | bigint default 0 |
| status | string(10) `open\|paid` |

`payments` tambahan: `split_id` FK `order_splits` nullable, `guest_label` string(40) nullable.

`table_sessions`

| kolom | tipe |
|---|---|
| id | bigint PK |
| branch_id | FK branches cascade |
| table_id | FK dining_tables cascade |
| opened_by | FK users nullable |
| pax | smallint |
| status | string(10) `open\|closed` |
| opened_at | timestamp |
| closed_at | timestamp nullable |

`order_events`

| kolom | tipe |
|---|---|
| id | bigint PK |
| order_id | FK orders cascade |
| type | string(30) `created\|sent_to_kitchen\|cooking\|ready\|served\|paid\|void\|split\|merge` |
| payload | json nullable |
| user_id | FK users nullable |
| created_at | timestamp |

## 2. Aturan bisnis

**Varian.** `PricingService::quote` memvalidasi pilihan terhadap grup:
opsi harus milik item yang sama, `is_active`, jumlah pilihan dalam
`min_select..max_select`, grup `required` wajib terisi. `unit_price =
harga efektif (promo) + Σ price_delta`, `variants_total = Σ price_delta × qty`,
`line_total = unit_price × qty`. Subtotal, service, pajak, dan grand total ikut naik.

**Split bill.** Split **tidak** membuat order turunan. Split hanya membuat baris
`order_splits` dan menandai item lewat `order_items.split_id`. Nominal split
dialokasikan proporsional dari `grand_total` (yang sudah memuat service + pajak),
sehingga ketika seluruh item di-split, Σ amount split = `grand_total` persis
(pembulatan dikoreksi ke split terakhir).

- `splitByItems`: bobot = `line_total` item terpilih. `qty` divalidasi ≤ qty item;
  pembagian dilakukan per baris item (bukan per unit parsial).
- `splitBySeat`: bobot = Σ `line_total` item dengan `seat_no` tsb. Seat tanpa item
  menerima bagian rata dari sisa tagihan.
- `splitCustom`: Σ amount harus > 0 dan ≤ `grand_total`.

Split ditolak bila order tidak `open` atau sudah ada split berstatus `paid`.
Split ulang menghapus split lama (item `split_id` direset).

**Merge.** `merge(target, order_ids)` memindahkan `order_items`, `payments`, dan
`order_splits` ke order target, menjumlahkan kolom total, lalu menandai order asal
`status=void`, `void_reason=merged`, `parent_order_id=target`. Hanya order `open`
dari cabang yang sama yang bisa digabung.

**Split payment.** `POST /orders/{id}/payments` menerima `split_id` dan
`guest_label`. Bila `split_id` diisi: amount divalidasi terhadap sisa split dan
sisa order, `order_splits.paid_total` ditambah, status split menjadi `paid` saat
lunas. Order menjadi `paid` bila total pembayaran ≥ `grand_total`.
Tanpa `split_id`, perilaku lama dipertahankan (amount harus ≥ sisa tagihan order).

**Table session.** Membuat session mengisi meja (`status=occupied`, `occupied_at`,
`pax`, `current_order_id` bila `order_id` dikirim). Menutup session mengubah meja
menjadi `dirty` dan melepas `current_order_id`.

**Order events.** Ditulis otomatis pada `store` (`created`), `pay` saat order lunas
(`paid`), `void` (`void`), dan oleh `OrderSplitService` (`split`, `merge`).

## 3. Endpoint (`routes/order-v2.php`, **belum didaftarkan**)

Semua di bawah `auth:sanctum`.

| Method | Path | Permission | Handler |
|---|---|---|---|
| GET | `/menu/items/{item}/variant-groups` | `menu.manage` | `MenuVariantController@index` |
| POST | `/menu/items/{item}/variant-groups` | `menu.manage` | `storeGroup` |
| PATCH | `/menu/variant-groups/{group}` | `menu.manage` | `updateGroup` |
| DELETE | `/menu/variant-groups/{group}` | `menu.manage` | `destroyGroup` |
| POST | `/menu/variant-groups/{group}/options` | `menu.manage` | `storeOption` |
| PATCH | `/menu/variant-options/{option}` | `menu.manage` | `updateOption` |
| DELETE | `/menu/variant-options/{option}` | `menu.manage` | `destroyOption` |
| POST | `/orders/{order}/split` | `order.create` | `SplitController@split` |
| POST | `/orders/{order}/merge` | `order.create` | `SplitController@merge` |
| GET | `/orders/{order}/splits` | `order.read` | `OrderController@splits` |
| GET | `/orders/{order}/events` | `order.read` | `OrderController@events` |
| POST | `/table-sessions` | `order.create` | `TableSessionController@store` |
| POST | `/table-sessions/{tableSession}/close` | `order.create` | `TableSessionController@close` |

Varian tidak bisa dihapus bila sudah dipakai order (`variant_summary` pada item
yang sama memuat `group_id` tsb) → 422, nonaktifkan dengan `is_active=false`.

## 4. Contoh payload

Buat order dengan varian + seat:

```json
POST /api/orders
{
  "branch_id": 1,
  "type": "dine_in",
  "channel": "waiter",
  "table_id": 5,
  "table_session_id": 12,
  "customer_id": 7,
  "items": [
    {"menu_item_id": 3, "qty": 2, "variant_option_ids": [9], "seat_no": 1},
    {"menu_item_id": 4, "qty": 1, "seat_no": 2}
  ]
}
```

Split per item:

```json
POST /api/orders/101/split
{"type": "item", "items": [
  {"item_id": 501, "qty": 1, "label": "Budi"},
  {"item_id": 502, "qty": 1, "label": "Siti"}
]}
```

Split per seat:

```json
POST /api/orders/101/split
{"type": "seat", "seats": [{"seat_no": 1, "label": "Tamu 1"}, {"seat_no": 2, "label": "Tamu 2"}]}
```

Split custom:

```json
POST /api/orders/101/split
{"type": "custom", "custom": [{"label": "A", "amount": 50000}, {"label": "B", "amount": 30000}]}
```

Merge:

```json
POST /api/orders/101/merge
{"order_ids": [102, 103]}
```

Bayar split:

```json
POST /api/orders/101/payments
{"method": "qris", "amount": 57750, "split_id": 41, "guest_label": "Siti"}
```

Buka / tutup table session:

```json
POST /api/table-sessions
{"branch_id": 1, "table_id": 5, "pax": 3, "order_id": 101}

POST /api/table-sessions/12/close
```

## 5. Pendaftaran route

`bootstrap/app.php` **tidak diubah** oleh modul ini. Setelah migrasi dijalankan,
tambahkan grup berikut ke `->withRouting(...)`:

```php
then: function () {
    Route::middleware('api')
        ->prefix('api')
        ->group(base_path('routes/pos-advanced.php'));

    Route::middleware('api')            // tambahan Order v2
        ->prefix('api')
        ->group(base_path('routes/order-v2.php'));
},
```

## 6. Migrasi & seeder

Migrasi baru (belum dijalankan):

```
2026_11_30_121000_create_menu_variant_groups_table.php
2026_11_30_121001_create_menu_variant_options_table.php
2026_11_30_121002_create_table_sessions_table.php
2026_11_30_121003_create_order_splits_table.php
2026_11_30_121004_add_order_v2_fields_to_orders_table.php
2026_11_30_121005_add_order_v2_fields_to_order_items_table.php
2026_11_30_121006_add_split_fields_to_payments_table.php
2026_11_30_121007_create_order_events_table.php
```

Seeder contoh (tidak dijalankan otomatis):

```bash
php artisan db:seed --class=MenuVariantSeeder
```

Membuat grup "Ukuran" (Reguler +0, Large +8000) untuk item ber-nama Nasi/Mie/Kopi
dan "Level Pedas" (0–5, +0) untuk Ayam/Sate.

## 7. Test

`tests/Feature/OrderV2Test.php` menempuh 9 skenario: split per item (Σ = grand total),
split per seat, validasi split custom, merge, harga varian, varian wajib, split
payment lintas tamu, table session buka/tutup, dan order events.

```
php artisan test --filter=OrderV2Test
```
