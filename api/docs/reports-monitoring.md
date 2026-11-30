# Reports, Monitoring & Voucher Admin

Modul baru: `Report` dan `Monitoring`, plus CRUD voucher di modul `Pos`.

> **Status route: BELUM DIDAFTARKAN di `bootstrap/app.php`.**
> File route sudah dibuat dan siap dipasang. Lihat bagian "Pendaftaran Route" di bawah.

Semua endpoint report memakai `auth:sanctum` dan permission `report.sales`
(dicek di controller). Isolasi data per cabang memakai `BranchScope`
(`owner` = semua cabang, role lain = cabang sendiri / area).

Query parameter tanggal: `date_from`, `date_to` (format `YYYY-MM-DD`).
Default: 30 hari terakhir s.d. hari ini. `branch_id` opsional (owner/area manager).

---

## Reports

### `GET /api/reports/sales`
Ringkasan penjualan dari order berstatus `paid` (basis `orders.paid_at`).

Query: `branch_id`, `date_from`, `date_to`.

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:8010/api/reports/sales?date_from=2026-11-01&date_to=2026-11-30"
```

Contoh respons:

```json
{
  "data": {
    "summary": {
      "gross": 150200,
      "orders": 3,
      "aov": 50067,
      "discount": 0,
      "void_count": 1,
      "cash_total": 150200,
      "noncash_total": 0
    },
    "by_day": [{ "date": "2026-11-30", "gross": 150200, "orders": 3 }],
    "by_channel": [{ "channel": "pos", "orders": 3, "gross": 150200 }],
    "by_method": [{ "method": "tunai", "total": 150200 }]
  }
}
```

- `gross` = `sum(orders.grand_total)` order paid.
- `void_count` = order `void` dengan `voided_at` pada rentang.
- `cash_total` / `noncash_total` dari tabel `payments` (`tunai` vs lainnya).

### `GET /api/reports/top-products`
Query: `branch_id`, `date_from`, `date_to`, `limit` (default 20, maks 100).

```json
{ "data": [{ "name": "Nasi Ayam Bakar", "qty": 2, "revenue": 96000 }] }
```

### `GET /api/reports/peak-hours`
Order paid per jam (0–23), selalu 24 baris.

```json
{ "data": [{ "hour": 3, "orders": 2, "gross": 134000 }] }
```

### `GET /api/reports/service-level`
Dari `order_events`: selisih `ready` − `created` per order.

```json
{
  "data": {
    "avg_seconds": 342,
    "p90_seconds": 759,
    "by_station": { "kitchen": 509, "bar": 10 },
    "late_orders": 0
  }
}
```

- `by_station` memakai `order_events.payload->>'station'` pada event `ready`.
- `late_orders` = order unik dengan waktu siap > 900 detik (15 menit).

### `GET /api/reports/waiter-performance`
Gabungan pembuat order (`orders.user_id`) dan pengantar item
(`order_items.served_by`).

```json
{
  "data": [{
    "name": "Andi Pratama",
    "orders": 3,
    "served_items": 0,
    "avg_serve_seconds": 0,
    "revenue": 150200
  }]
}
```

### `GET /api/reports/shifts`
Daftar shift pada rentang `opened_at`, termasuk `difference` (selisih kas)
bila shift sudah ditutup.

### `GET /api/reports/outlets`
Per cabang: `branch_code`, `branch`, `orders`, `gross`, `aov`.

---

## Monitoring

Tabel `system_events`: `level` (debug|info|warning|error|critical),
`source` (api|client|job), `message`, `context` (json), `user_id`, `ip`, `url`,
`created_at`. Index: `(level, created_at)` dan `(source, created_at)`.

### `GET /api/monitoring/events`
Query: `level`, `source`, `date_from`, `date_to`, `q` (cari message/url),
`page`, `per_page`. Respons `{ data, meta:{current_page,per_page,last_page,total} }`.

### `GET /api/monitoring/stats`
Jumlah per level 24 jam terakhir + total hari ini.

```json
{
  "data": {
    "by_level": { "debug": 0, "info": 0, "warning": 0, "error": 1, "critical": 0 },
    "total_24h": 1,
    "total_today": 1,
    "generated_at": "2026-11-30T05:45:12+00:00"
  }
}
```

### `POST /api/monitoring/client-errors` — auth opsional
Body: `{ message (wajib), stack?, url?, user_agent?, level? }`.
Disimpan dengan `source=client`. Tanpa token tetap diterima; bila token
Sanctum valid, `user_id` ikut tercatat.

```bash
curl -X POST http://127.0.0.1:8010/api/monitoring/client-errors \
  -H 'Content-Type: application/json' \
  -d '{"message":"boom","url":"http://x/y","level":"error"}'
```

### `DELETE /api/monitoring/events?before=YYYY-MM-DD`
Hapus event lebih lama dari tanggal. Butuh permission `settings.manage`.
Respons `{ data: { deleted, before } }`.

### Exception hook
`bootstrap/app.php` → `withExceptions()` → `$exceptions->report(...)` mencatat
exception tak tertangani (`level=error`, `source=api`) via `EventLogger`.
Validation/authentication/HTTP exception dilewati agar tidak noise.
`EventLogger` menelan semua error DB sehingga tidak terjadi rekursi saat DB mati.

---

## Voucher & Promo Admin

Permission `promo.manage`, fallback `menu.manage` (dicek di controller).
Route memakai `auth:sanctum` + `ability:admin`.

| Method | Path | Keterangan |
|---|---|---|
| GET | `/api/vouchers` | List voucher (`q`, `is_active`, `page`, `per_page`) |
| POST | `/api/vouchers` | Buat voucher. `code` otomatis uppercase |
| PATCH | `/api/vouchers/{voucher}` | Update sebagian |
| DELETE | `/api/vouchers/{voucher}` | Hapus voucher |
| GET | `/api/promos` | Menu item dengan promo aktif hari ini |

Body voucher:
`{ code, label, type: percent|nominal, value, min_purchase?, max_discount?, valid_from?, valid_to?, usage_limit?, is_active? }`

```bash
curl -X POST http://127.0.0.1:8010/api/vouchers \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"code":"HEMAT10","label":"Diskon 10%","type":"percent","value":10,"min_purchase":50000,"max_discount":15000}'
```

---

## Pendaftaran Route

Tambahkan di `bootstrap/app.php` pada closure `then:` di `withRouting`:

```php
Route::middleware('api')
    ->prefix('api')
    ->group(base_path('routes/reports.php'));

Route::middleware('api')
    ->prefix('api')
    ->group(base_path('routes/admin-extra.php'));

Route::middleware('api')
    ->prefix('api')
    ->group(base_path('routes/monitoring.php'));
```

Atau satukan dengan pola `foreach` yang sudah ada:

```php
foreach (['reports', 'admin-extra', 'monitoring'] as $file) {
    Route::middleware('api')
        ->prefix('api')
        ->group(base_path("routes/{$file}.php"));
}
```

Setelah itu `php artisan route:clear` (jika route di-cache) lalu endpoint aktif.
