# KDS (Kitchen Display) + Floor Plan Meja

Modul POS lanjutan. Semua endpoint ada di `routes/pos-advanced.php` (**belum didaftarkan**).

## Status migrasi
Migration **ditulis tapi BELUM dijalankan** (ada agent lain yang juga migrasi di branch yang sama):

- `2026_11_30_100000_add_kds_fields_to_order_items_table.php`
  - `order_items`: `kitchen_status` (queued|cooking|ready|served, default `queued`), `station` (kitchen|bar, default `kitchen`),
    `started_at`, `ready_at`, index `(kitchen_status, station)`.
- `2026_11_30_100100_add_floor_plan_fields_to_dining_tables_table.php`
  - `dining_tables`: `status` (available|occupied|bill_printed|dirty, default `available`),
    `current_order_id` (nullable FK `orders`, null on delete), `occupied_at`, `pax`, index `(branch_id, status)`.

Jalankan setelah merge: `php artisan migrate`, lalu opsional `php artisan db:seed --class=DiningTableStatusSeeder`.

## Permission
| Aksi | Permission |
|---|---|
| Baca KDS & advance item | `order.read` (role `kitchen` sudah punya) |
| Baca floor plan | `order.read` |
| Ubah status / occupy / release / clean | `order.create` |

Semua endpoint dibatasi `BranchScope` (`owner` = semua cabang, `area_manager` = satu area, lainnya cabang sendiri).

## Endpoint

### `GET /api/kitchen/queue?branch_id=`
Daftar order `open`/`paid` yang masih punya item `queued`/`cooking`, dikelompokkan per order.

```json
{
  "data": [{
    "order_id": 12, "code": "INV-20261130-0007", "type": "dine_in", "status": "open",
    "guest_count": 2, "table": { "id": 3, "code": "A1", "area": "indoor" },
    "ordered_at": "2026-11-30T10:00:00+07:00", "aging_seconds": 320,
    "items": [{
      "id": 88, "menu_item_id": 14, "name": "Kopi Susu", "qty": 1, "note": "less sugar",
      "station": "bar", "kitchen_status": "queued", "next_status": "cooking",
      "ordered_at": "...", "started_at": null, "ready_at": null, "timer_seconds": 320
    }]
  }],
  "meta": { "branch_id": 1, "total_orders": 1, "total_items": 1, "generated_at": "..." }
}
```

Hanya item `queued`/`cooking` yang dikirim (item `ready` dianggap lepas dari papan dapur; `served` selesai).

### `PATCH /api/kitchen/items/{orderItem}`
Body: `{ "status": "cooking" }`.

Lifecycle: `queued → cooking → ready → served` (satu langkah, tidak boleh lompat; kirim status yang sama = idempoten, 200).

Efek samping:
- `station` ditentukan saat advance pertama: kategori menu mengandung `Minuman`/`Kopi`/`Coffee`/`Drink`/`Beverage` → `bar`, selain itu `kitchen`.
- `→ cooking` mengisi `started_at`, `→ ready` mengisi `ready_at`.

### `GET /api/floor-plan?branch_id=`
Meja aktif + status, `pax`, `occupied_at`, `current_order_code`, plus ringkasan:

```json
{ "data": [...], "meta": { "branch_id": 1, "summary": { "total": 12, "occupied": 5, "bill_printed": 1, "available": 4, "dirty": 2 } } }
```

### `PATCH /api/floor-plan/tables/{table}`
Body: `{ "status": "occupied", "pax": 2 }`.

Transisi yang diizinkan (selain ke status yang sama):

| dari | ke |
|---|---|
| available | occupied |
| occupied | bill_printed, dirty, available |
| bill_printed | occupied, dirty, available |
| dirty | occupied |

`dirty → available` sengaja hanya lewat `/clean`.

### `POST /api/floor-plan/tables/{table}/occupy`
Body: `{ "pax": 3, "order_id": 12 }` (`order_id` opsional, harus cabang yang sama). Set `occupied`, `occupied_at`, `pax`, `current_order_id`. 422 bila meja sudah `occupied`.

### `POST /api/floor-plan/tables/{table}/release`
Set `dirty`, kosongkan `occupied_at` + `current_order_id`.

### `POST /api/floor-plan/tables/{table}/clean`
Set `available`, `pax = 0`, kosongkan `occupied_at` + `current_order_id`.

## Mendaftarkan route
`routes/pos-advanced.php` sengaja tidak didaftarkan agar tidak bentrok dengan agent lain. Di `bootstrap/app.php`:

```php
->withRouting(
    web: __DIR__.'/../routes/web.php',
    api: __DIR__.'/../routes/api.php',
    commands: __DIR__.'/../routes/console.php',
    health: '/up',
    then: function ($router) {
        $router->middleware('api')
            ->prefix('api')
            ->group(base_path('routes/pos-advanced.php'));
    },
)
```

Prefix `api` wajib manual di sini karena hanya `api:` yang mendapat prefix otomatis.

## Test
`tests/Feature/KitchenFloorPlanTest.php` — `RefreshDatabase` membuat skema sendiri (termasuk kolom KDS),
jadi test jalan tanpa `migrate` di DB dev. Route didaftarkan di `setUp()` dengan prefix `api`.

```bash
php artisan test --filter=KitchenFloorPlanTest
```


## Papan pramusaji (Siap diantar)

```
GET   /api/service/ready?branch_id=     → item kitchen_status=ready (+ menunggu berapa detik)
PATCH /api/service/items/{orderItem}/served
```

- Item berpindah `ready → served` saat pramusaji menekan "Sudah diantar".
- **`served_by`** dicatat di `order_items` + `order_events` → ketahuan siapa pramusaji
  yang mengantar. Riwayat: `GET /api/service/history?date=&branch_id=` (dengan rekap
  `by_waiter`).
- Setiap perpindahan status KDS (`cooking`, `ready`, `served`) dicatat di `order_events`
  untuk perhitungan service level.
- Halaman `/service` (papan pramusaji) refresh tiap 5 detik, bunyi singkat saat ada item baru,
  timer menunggu (hijau → kuning > 2 menit → merah > 5 menit).
